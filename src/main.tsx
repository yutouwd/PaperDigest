import {useContext,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import type {PDFDocumentProxy} from 'pdfjs-dist'
import {Catalog} from './PaperCatalog'
import {refreshPaper} from './metadata'
import {Reader} from './Reader'
import {Answer} from './Answer'
import {Locale,useText} from './i18n'
import {contextFor} from './context'
import type {Engine,Mark,Paper,Passage,Summary} from './types'
import './style.css'

const api=window.digest
type Target={mid:string,tid?:string,excerpt:string,x:number,y:number,confirm:boolean}
function App({setLanguage}:{setLanguage:(lang:'zh'|'en')=>void}){
 const lang=useContext(Locale),t=useText()
 const [night,setNight]=useState(()=>localStorage.getItem('theme')!=='light')
 useLayoutEffect(()=>{
   document.documentElement.dataset.theme=night?'dark':'light'
   localStorage.setItem('theme',night?'dark':'light')
 },[night])
 const [recent,setRecent]=useState<Summary[]>([]),[paper,setPaper]=useState<Paper|null>(null)
 const [active,setActive]=useState(''),[jump,setJump]=useState<{mark:Mark,seq:number}|null>(null)
 const [source,setSource]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[asking,setAsking]=useState(false)
 const [engine,setEngine]=useState<Engine>('codex'),[paths,setPaths]=useState({codex:'',claude:''}),[settings,setSettings]=useState(false)
 const [movingLibrary,setMovingLibrary]=useState(false)
 const [location,setLocation]=useState(''),[target,setTarget]=useState<Target|null>(null)
 const [notesVisible,setNotesVisible]=useState(()=>localStorage.getItem('notesVisible')!=='false')
 useEffect(()=>{localStorage.setItem('notesVisible',String(notesVisible))},[notesVisible])
 const noteRef=useRef<HTMLTextAreaElement>(null),questionRef=useRef<HTMLTextAreaElement>(null),doc=useRef<PDFDocumentProxy|null>(null)
 const pending=useRef<AbortController|null>(null)
 const mark=paper?.marks.find(m=>m.id===active)
 function fail(e:unknown){setError(String(e instanceof Error?e.message:e).replace(/^Error invoking remote method '[^']+': Error: /,''))}
 useEffect(()=>{
   api.list().then(setRecent).catch(fail)
   api.libraryPath().then(setLocation).catch(fail)
   api.status().then(s=>{setPaths(s);if(!s.codex&&s.claude)setEngine('claude')}).catch(fail)
 },[])
 useEffect(()=>{
   if(!target)return
   const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')setTarget(null)}
   window.addEventListener('keydown',escape)
   return ()=>window.removeEventListener('keydown',escape)
 },[target])
 function updateSummary(summary:Summary){
   setRecent(list=>list.map(p=>p.id===summary.id?summary:p))
   setPaper(p=>p?.id===summary.id?{...p,...summary}:p)
 }
 const skipped=useRef(new Set<string>())
 const next=recent.find(p=>p.metadataState==='pending'&&!skipped.current.has(p.id))
 useEffect(()=>{
   if(!next)return
   let active=true
   refreshPaper(next).then(summary=>{if(active)updateSummary(summary)}).catch(error=>{
     if(active){skipped.current.add(next.id);fail(error);setRecent(list=>[...list])}
   })
   return ()=>{active=false}
 },[next?.id,next?.arxiv])
 function patch(id:string,mid:string,change:Partial<Mark>){
   setPaper(p=>p?.id===id?{...p,marks:p.marks.map(m=>m.id===mid?{...m,...change}:m)}:p)
 }
 async function chooseLibrary(){
   setMovingLibrary(true)
   setError('')
   try{await api.chooseLibrary(lang)}catch(e){fail(e)}finally{setMovingLibrary(false)}
 }
 async function open(load:()=>Promise<Paper|null>){
   setBusy(true);setError('')
   try{const p=await load();if(p){setPaper(p);setActive('');setJump(null);setSource('');setRecent(await api.list())}}catch(e){fail(e)}finally{setBusy(false)}
 }
 async function send(){
   if(!paper||!mark||!mark.draft.trim()||pending.current)return
   const ctrl=new AbortController()
   pending.current=ctrl;setError('');setAsking(true)
   try{
     const context=await contextFor(doc.current,mark,paper.title)
     if(ctrl.signal.aborted)return
     const saved=await api.ask(paper.id,mark.id,engine,mark.draft.trim(),context)
     patch(paper.id,mark.id,{draft:'',chat:saved.chat})
   }catch(e){fail(e)}finally{pending.current=null;setAsking(false)}
 }
 function edit(field:'note'|'draft',value:string){
   if(!paper||!mark)return
   patch(paper.id,mark.id,{[field]:value})
   api[field](paper.id,mark.id,value).catch(fail)
 }
 async function add(p:Passage,action:string){
   if(!paper||asking)return
   try{
     const same=action==='问 AI'?paper.marks.find(m=>m.text===p.text&&JSON.stringify(m.rects)===JSON.stringify(p.rects)):undefined
     const initial=action==='问 AI'?t('请解释这段内容。'):''
     const m=same||await api.mark(paper.id,p,initial)
     if(!same)setPaper(previous=>previous?.id===paper.id?{...previous,marks:[...previous.marks,m]}:previous)
     else if(!same.draft){await api.draft(paper.id,m.id,initial);patch(paper.id,m.id,{draft:initial})}
     setActive(m.id)
     if(action==='写笔记'||action==='问 AI')setNotesVisible(true)
     requestAnimationFrame(()=>{if(action==='写笔记')noteRef.current?.focus();if(action==='问 AI'){questionRef.current?.focus();questionRef.current?.select()}})
   }catch(e){fail(e)}
 }
 function menu(e:React.MouseEvent,mid:string,excerpt:string,tid?:string){
   e.preventDefault()
   if(!asking)setTarget({mid,tid,excerpt,x:Math.min(e.clientX,innerWidth-210),y:Math.min(e.clientY,innerHeight-62),confirm:false})
 }
 async function remove(){
   if(!target||!paper)return
   try{
     const saved=await api.remove(paper.id,target.mid,target.tid)
     setPaper(saved)
     if(!target.tid&&active===target.mid){setActive('');setJump(null)}
     setTarget(null)
   }catch(e){fail(e)}
 }
 const deletion=t(target?.tid?'删除这轮问答':'删除整条记录')
 const themeLabel=t(night?'切换到日间模式':'切换到夜间模式')
 return <><header><button className="brand" disabled={asking||busy} onClick={()=>{setPaper(null);setError('');api.list().then(setRecent).catch(fail)}}><em>¶</em> Paper Digest</button>{paper&&<strong>{paper.title}</strong>}<div className="header-actions"><button type="button" onClick={()=>setNight(value=>!value)} className="theme-toggle" aria-label={themeLabel} title={themeLabel}>
 <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
   {night?<><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>:<path d="M20.5 14A8.5 8.5 0 0 1 10 3.5 8.7 8.7 0 1 0 20.5 14Z"/>}
 </svg></button><button className="settings" onClick={()=>setSettings(!settings)}>{t('设置')}</button></div></header>
 {settings&&<section className="config"><label>界面语言 / Language <select value={lang} onChange={e=>setLanguage(e.target.value as 'en'|'zh')}><option value="zh">简体中文</option><option value="en">English</option></select></label>
 <h2>{t('本机 AI 工具')}</h2>{(['codex','claude'] as const).map(e=><div key={e}><b>{e}</b><code>{paths[e]||t('未检测到')}</code><button onClick={()=>api.configure(e,lang).then(setPaths).catch(fail)}>{t('选择程序')}</button></div>)}
 <h2>{t('资料库位置')}</h2>
 <div className="library-location"><code>{location}</code>
 <button type="button" disabled={busy||asking||movingLibrary} onClick={chooseLibrary}>{t('选择文件夹')}</button>
 <button type="button" disabled={movingLibrary} onClick={()=>api.openLibrary().catch(fail)}>{t('打开资料库文件夹')}</button></div>
 <p className="muted">{t('选择空文件夹可复制当前资料库，也可以打开已有资料库。更改后应用会重新启动。')}</p>
 {movingLibrary&&<p role="status">{t('正在更改资料库位置…')}</p>}
 <button disabled={movingLibrary} onClick={()=>setSettings(false)}>{t('完成')}</button></section>}
 {error&&<div role="alert">{t(error)}<button onClick={()=>setError('')}>{t('关闭')}</button></div>}
 {!paper?<main className="library"><h1>{t('论文资料库')}</h1><div className="imports"><section><h2>{t('本地 PDF')}</h2><button className="primary" disabled={busy||movingLibrary} onClick={()=>open(api.local)}>{t('选择 PDF 文件')}</button></section><form onSubmit={e=>{e.preventDefault();open(()=>api.arxiv(source))}}><h2>{t('从 arXiv 导入')}</h2><div><input aria-label={t('论文编号或 arXiv 链接')} placeholder={t('论文编号或 arXiv 链接')} value={source} onChange={e=>setSource(e.target.value)}/><button disabled={busy||movingLibrary||!source.trim()}>{t('导入')}</button></div></form></div>{busy&&<p role="status">{t('正在导入论文…')}</p>}<Catalog papers={recent} busy={busy||movingLibrary} open={id=>open(()=>api.open(id))} updated={updateSummary} fail={fail}/></main>:
 <main className="workspace"><Reader key={paper.id} notesVisible={notesVisible} onToggleNotes={()=>setNotesVisible(visible=>!visible)} docRef={doc} paper={paper} active={active} jump={jump} onMark={add} onError={fail}/><aside id="reading-notes" hidden={!notesVisible}><h2>{t('阅读笔记')} <small>{paper.marks.length}</small></h2>
 {!paper.marks.length&&<p className="muted">{t('选中原文，即可高亮、写笔记或询问 AI。')}</p>}
 <div className="passages">{paper.marks.map(m=><button key={m.id} disabled={asking} className={m.id===active?'selected':''} onContextMenu={e=>menu(e,m.id,m.text)} onClick={()=>{setActive(m.id);setJump({mark:m,seq:Date.now()})}}><small>{lang==='en'?'Page '+m.rects[0].page:'第 '+m.rects[0].page+' 页'}</small><span>{m.text}</span></button>)}</div>
 {mark&&<><blockquote>{mark.text}</blockquote><label>{t('笔记')}<textarea ref={noteRef} value={mark.note} disabled={asking} onChange={e=>edit('note',e.target.value)} placeholder={t('写下你的理解…')}/></label><div className="askhead"><h2>{t('选段问答')}</h2><select aria-label={t('AI 工具')} value={engine} disabled={asking} onChange={e=>setEngine(e.target.value as Engine)}><option value="codex">Codex</option><option value="claude">Claude Code</option></select></div>
 {mark.chat.map(turn=><article key={turn.id} onContextMenu={e=>menu(e,mark.id,turn.question,turn.id)}><b>{turn.question}</b><small>{turn.engine}</small><Answer text={turn.answer}/></article>)}
 <textarea ref={questionRef} aria-label={t('问题')} placeholder={t('针对这段原文提问…')} disabled={asking} value={mark.draft} onChange={e=>edit('draft',e.target.value)}/>{asking?<div role="status">{t('正在生成…')} <button onClick={()=>{pending.current?.abort();api.cancel().catch(fail)}}>{t('取消')}</button></div>:<button disabled={!mark.draft.trim()} className="primary" onClick={send}>{t('发送问题')}</button>}</>}</aside></main>}
 {target&&<div className={'interaction '+(target.confirm?'modal':'')} onMouseDown={e=>{if(e.target===e.currentTarget)setTarget(null)}}>{target.confirm?<section role="alertdialog" aria-label={deletion}><h2>{deletion}?</h2><blockquote>{target.excerpt.slice(0,160)}</blockquote>{!target.tid&&<p>{t('将同时移除高亮、笔记、草稿及全部问答。')}</p>}<button autoFocus onClick={()=>setTarget(null)}>{t('取消')}</button> <button onClick={remove}>{t('删除')}</button></section>:<button autoFocus className="deleteAction" style={{left:target.x,top:target.y}} onClick={()=>setTarget({...target,confirm:true})}>{deletion}</button>}</div>}</>
}
function Root(){
 const [lang,setLang]=useState<'zh'|'en'>(()=>localStorage.getItem('language')==='en'?'en':'zh')
 useEffect(()=>{document.documentElement.lang=lang==='zh'?'zh-CN':'en';localStorage.setItem('language',lang)},[lang])
 return <Locale.Provider value={lang}><App setLanguage={setLang}/></Locale.Provider>
}
createRoot(document.getElementById('root')!).render(<Root/>)
