const {app,BrowserWindow,ipcMain,dialog,protocol,net,shell}=require('electron')
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {randomUUID}=require('node:crypto')
const {library,arxivId,atomic}=require('./library.cjs')
const {prepareLibraryLocation}=require('./library-location.cjs')
const {ask,executable}=require('./ai.cjs')
protocol.registerSchemesAsPrivileged([{scheme:'digest',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true}}])
let win, job
const maxBytes=200*1024*1024
if(!app.requestSingleInstanceLock()) app.quit()
else app.whenReady().then(()=>{
  const root=app.getPath('userData')
  const locationFile=path.join(root,'library-location.json')
  const customLocation=fs.existsSync(locationFile)?JSON.parse(fs.readFileSync(locationFile,'utf8')).path:null
  const libraryRoot=customLocation||path.join(root,'library')
  const db=library(libraryRoot,{create:!customLocation})
  let choosingLocation=false,transferring=false,imports=0
  const settingsFile=path.join(root,'cli.json')
  const settings=fs.existsSync(settingsFile)?JSON.parse(fs.readFileSync(settingsFile,'utf8')):{}
  const dist=path.resolve(__dirname,'../dist')
  protocol.handle('digest',req=>{
    const url=new URL(req.url)
    const file=path.resolve(dist,'.'+decodeURIComponent(url.pathname))
    if(url.host!=='reader'||!file.startsWith(dist+path.sep)) return new Response(null,{status:403})
    return net.fetch(pathToFileURL(file).href)
  })
  function handle(name,fn){ipcMain.handle(name,(event,...args)=>{
    if(event.senderFrame!==win.webContents.mainFrame||!event.senderFrame.url.startsWith('digest://reader/')) throw Error('请求来源无效')
    if(transferring)throw Error('正在切换资料库，请稍候')
    return fn(...args)
  })}
  function status(){return Object.fromEntries(['codex','claude'].map(e=>[e,executable(e,settings[e])||'']))}
  handle('status',status)
  handle('libraryPath',()=>libraryRoot)
  handle('openLibrary',async()=>{const error=await shell.openPath(libraryRoot);if(error) throw Error(error)})
  handle('chooseLibrary',async lang=>{
    if(choosingLocation||imports||job)throw Error('请等待当前操作完成')
    choosingLocation=true
    let restarting=false
    try{
      const {filePaths}=await dialog.showOpenDialog(win,{
        title:lang==='en'?'Choose library folder':'选择资料库文件夹',
        defaultPath:libraryRoot,
        properties:['openDirectory','createDirectory']
      })
      if(!filePaths[0])return
      if(imports||job)throw Error('请等待当前操作完成')
      transferring=true
      const next=await prepareLibraryLocation(libraryRoot,filePaths[0])
      if(!next)return
      const {destination,created}=next
      try{
        atomic(locationFile,JSON.stringify({path:destination}))
      }catch(error){
        await Promise.allSettled(created.map(file=>fs.promises.unlink(file)))
        throw error
      }
      // Restart both processes so pending renderer work stays bound to the old library.
      app.relaunch(process.env.APPIMAGE?{execPath:process.env.APPIMAGE}:undefined)
      restarting=true
      app.quit()
    }finally{
      choosingLocation=false
      if(!restarting)transferring=false
    }
  })
  handle('configure',async (engine,lang)=>{
    executable(engine)
    const {filePaths}=await dialog.showOpenDialog(win,{title:lang==='en'?'Select '+engine+' executable':'选择 '+engine+' 可执行文件',properties:['openFile']})
    if(filePaths[0]){
      if(!executable(engine,filePaths[0])) throw Error('请选择可执行文件')
      settings[engine]=filePaths[0];atomic(settingsFile,JSON.stringify(settings))
    }
    return status()
  })
  handle('list',db.list)
  handle('editPaper',db.edit)
  handle('enrichPaper',db.enrich)
  let nextLookup=0
  handle('arxivEntry',async input=>{
    const id=arxivId(input)
    const start=Math.max(Date.now(),nextLookup)
    nextLookup=start+3100
    if(start>Date.now())await new Promise(resolve=>setTimeout(resolve,start-Date.now()))
    const url='https://export.arxiv.org/api/query?id_list='+encodeURIComponent(id)
    const response=await net.fetch(url,{signal:AbortSignal.timeout(12000)})
    if(!response.ok)throw Error('arXiv HTTP '+response.status)
    return response.text()
  })
  function importPaper(name,run){
    handle(name,async(...args)=>{
      if(choosingLocation)throw Error('请等待当前操作完成')
      imports++
      try{return await run(...args)}finally{imports--}
    })
  }
  importPaper('local',async()=>{
    const {filePaths}=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'PDF',extensions:['pdf']}]})
    if(!filePaths[0]) return null
    if(fs.statSync(filePaths[0]).size>maxBytes) throw Error('PDF 超过 200 MB')
    return db.import(await fs.promises.readFile(filePaths[0]),path.basename(filePaths[0],path.extname(filePaths[0])))
  })
  importPaper('arxiv',async input=>{
    const id=arxivId(input)
    const res=await net.fetch('https://arxiv.org/pdf/'+id,{signal:AbortSignal.timeout(120000)})
    if(!res.ok) throw Error('arXiv 下载失败（HTTP '+res.status+'）')
    const chunks=[]
    let total=0
    for await(const chunk of res.body){total+=chunk.length;if(total>maxBytes) throw Error('PDF 超过 200 MB');chunks.push(chunk)}
    return db.import(Buffer.concat(chunks),'arXiv '+id,id)
  })
  handle('open',id=>db.change(id,d=>d.opened=Date.now()))
  handle('bytes',db.bytes)
  handle('position',(id,pos)=>db.change(id,d=>{
    if(Number.isInteger(pos.page)&&pos.page>0&&Number.isFinite(pos.offset)&&pos.zoom>=0.4&&pos.zoom<=3) Object.assign(d,{page:pos.page,offset:pos.offset,zoom:pos.zoom})
  }).page)
  handle('mark',(id,selection,draft='')=>{
    const mark={id:randomUUID(),text:selection.text,rects:selection.rects,note:'',chat:[],draft}
    db.change(id,d=>d.marks.push(mark))
    return mark
  })
  function edit(id,mid,fn){
    let mark
    db.change(id,d=>{mark=d.marks.find(m=>m.id===mid);if(!mark) throw Error('找不到选段');fn(mark)})
    return mark
  }
  handle('note',(id,mid,note)=>edit(id,mid,m=>m.note=note))
  handle('draft',(id,mid,value)=>{edit(id,mid,m=>m.draft=value)})
  handle('remove',(id,mid,tid)=>{
    if(job?.paper===id && job?.mark===mid) throw Error('已有问答正在进行')
    return db.remove(id,mid,tid)
  })
  handle('ask',async(id,mid,engine,q,context)=>{
    if(job) throw Error('已有问答正在进行')
    if(!q.trim()) throw Error('请输入问题')
    const mark=edit(id,mid,m=>m.draft=q)
    const bin=executable(engine,settings[engine])
    if(!bin) throw Error('请先安装 '+engine+' 或指定可执行文件')
    job=Object.assign(new AbortController(),{paper:id,mark:mid})
    try{
      const answer=await ask(engine,bin,mark,q,job.signal,{...context,title:context?.title||db.read(id).title})
      return edit(id,mid,m=>{m.chat.push({id:randomUUID(),question:q,answer,engine});m.draft=''})
    }finally{job=null}
  })
  handle('cancel',()=>job?.abort())
  win=new BrowserWindow({width:1380,height:900,minWidth:840,minHeight:580,backgroundColor:'#202022',autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.on('closed',()=>job?.abort())
  app.on('second-instance',()=>{if(win.isMinimized())win.restore();win.focus()})
  win.loadURL('digest://reader/index.html')
})
app.on('window-all-closed',()=>app.quit())
