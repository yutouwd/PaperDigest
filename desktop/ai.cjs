const {spawn}=require('node:child_process')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
function executable(engine, custom) {
  if(!['codex','claude'].includes(engine)) throw Error('未知 AI 工具')
  const directories=[...(process.env.PATH||'').split(path.delimiter),path.join(os.homedir(),'.local/bin'),'/usr/local/bin','/usr/bin']
  const files=custom ? [custom] : directories.filter(Boolean).map(d=>path.join(d,engine))
  return files.find(f=>{try{fs.accessSync(f,fs.constants.X_OK);return path.isAbsolute(f)&&fs.statSync(f).isFile()}catch{return false}})
}
const {instructions,userMessage}=require('./prompt.cjs')
function ask(engine,bin,mark,question,signal,context={title:'Unknown'}) {
  const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'paper-digest-'))
  const answer=path.join(cwd,'answer.txt')
  const args=engine==='codex' ? ['exec','--ignore-user-config','--skip-git-repo-check','--ephemeral','-s','read-only','-c','features.shell_tool=false','-c','developer_instructions='+JSON.stringify(instructions),'-o',answer,'-'] : ['-p','--system-prompt',instructions,'--tools','','--output-format','text','--no-session-persistence']
  const prompt=userMessage(mark,question,context)
  return new Promise((resolve,reject)=>{
    const child=spawn(bin,args,{cwd,detached:true,stdio:['pipe','pipe','pipe']})
    let stdout='',stderr='',failure=''
    function stop(reason){failure=reason;try{process.kill(-child.pid,'SIGKILL')}catch{}}
    const cancel=()=>stop('问答已取消')
    const timer=setTimeout(()=>stop('请求超时，请重试'),300000)
    signal.addEventListener('abort',cancel,{once:true})
    if(signal.aborted) cancel()
    child.stdout.setEncoding('utf8').on('data',b=>{stdout+=b;if(stdout.length>2000000) stop('回复过长')})
    child.stderr.setEncoding('utf8').on('data',b=>stderr=(stderr+b).slice(-4000))
    child.on('error',e=>failure=e.message)
    child.stdin.on('error',()=>{})
    child.stdin.end(prompt)
    child.on('close',code=>{
      clearTimeout(timer);signal.removeEventListener('abort',cancel)
      try {
        if(failure||code!==0) throw Error(failure||stderr.trim()||'CLI 调用失败')
        const result=(engine==='codex'?fs.readFileSync(answer,'utf8'):stdout).trim()
        if(!result) throw Error('CLI 返回了空回复')
        resolve(result)
      } catch(e){reject(e)} finally {fs.rmSync(cwd,{recursive:true,force:true})}
    })
  })
}
module.exports={executable,ask}
