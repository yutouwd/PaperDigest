import {useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Reader} from './Reader'
import type {Engine,Mark,Paper,Passage,Summary} from './types'
import './style.css'
const api=window.digest
const explain='请解释这段文字，包括关键概念和作者想表达的意思。'
function App(){
 const [recent,setRecent]=useState<Summary[]>([]),[paper,setPaper]=useState<Paper|null>(null)
 const [active,setActive]=useState(''),[jump,setJump]=useState<{mark:Mark,seq:number}|null>(null)
 const [source,setSource]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[asking,setAsking]=useState(false)
 const [engine,setEngine]=useState<Engine>('codex'),[paths,setPaths]=useState({codex:'',claude:''}),[settings,setSettings]=useState(false)
 const [question,setQuestion]=useState(''),[note,setNote]=useState(''),noteRef=useRef<HTMLTextAreaElement>(null)
 const mark=paper?.marks.find(m=>m.id===active)
 function fail(e:unknown){setError(String(e instanceof Error?e.message:e).replace(/^Error invoking remote method '[^']+': Error: /,''))}
 useEffect(()=>{api.list().then(setRecent).catch(fail);api.status().then(s=>{setPaths(s);if(!s.codex&&s.claude)setEngine('claude')}).catch(fail)},[])
 function update(id:string,m:Mark){setPaper(p=>p?.id===id?{...p,marks:p.marks.some(x=>x.id===m.id)?p.marks.map(x=>x.id===m.id?m:x):[...p.marks,m]}:p)}
 function choose(m:Mark){setActive(m.id);setNote(m.note);setQuestion(m.draft)}
 async function open(load:()=>Promise<Paper|null>){setBusy(true);setError('')
   try{const p=await load();if(p){setPaper(p);setActive('');setJump(null);setQuestion('');setSource('');setRecent(await api.list())}}catch(e){fail(e)}finally{setBusy(false)}
 }
 async function ask(id:string,m:Mark,q:string){
   setQuestion(q);setError('');setAsking(true)
   try{update(id,await api.ask(id,m.id,engine,q));setQuestion('')}catch(e){fail(e);update(id,{...m,draft:q})}finally{setAsking(false)}
 }
 async function add(p:Passage,action:string){
   if(!paper||asking)return
   try{
     const m=await api.mark(paper.id,p);update(paper.id,m);choose(m)
     if(action==='写笔记')requestAnimationFrame(()=>noteRef.current?.focus())
     if(action==='Explain here')await ask(paper.id,m,explain)
   }catch(e){fail(e)}
 }
 return <><header><button className="brand" disabled={asking||busy} onClick={()=>{setPaper(null);setError('');api.list().then(setRecent).catch(fail)}}><em>¶</em> Paper Digest</button>{paper&&<strong>{paper.title}</strong>}<button className="settings" onClick={()=>setSettings(!settings)}>CLI 设置</button></header>
 {settings&&<section className="config"><h2>本机 AI 工具</h2>{(['codex','claude'] as const).map(e=><div key={e}><b>{e}</b><code>{paths[e]||'未检测到'}</code><button onClick={()=>api.configure(e).then(setPaths).catch(fail)}>选择程序</button></div>)}<button onClick={()=>setSettings(false)}>完成</button></section>}
 {error&&<div role="alert">{error}<button onClick={()=>setError('')}>关闭</button></div>}
 {!paper?<main className="library"><h1>论文资料库</h1><div className="imports"><section><h2>本地 PDF</h2><button className="primary" disabled={busy} onClick={()=>open(api.local)}>选择 PDF 文件</button></section><form onSubmit={e=>{e.preventDefault();open(()=>api.arxiv(source))}}><h2>从 arXiv 导入</h2><div><input aria-label="arXiv 编号或链接" placeholder="论文编号或 arXiv 链接" value={source} onChange={e=>setSource(e.target.value)}/><button disabled={busy||!source.trim()}>导入</button></div></form></div>{busy&&<p role="status">正在导入论文…</p>}<h2>最近阅读</h2>{recent.length?recent.map(p=><button className="row" key={p.id} disabled={busy} onClick={()=>open(()=>api.open(p.id))}><span>{p.title}</span><time>{new Date(p.opened).toLocaleDateString()}</time></button>):<p className="muted">导入第一篇论文后，可以在这里继续阅读。</p>}</main>:
 <main className="workspace"><Reader key={paper.id} paper={paper} active={active} jump={jump} onMark={add} onError={fail}/><aside><h2>阅读笔记 <small>{paper.marks.length}</small></h2>
 {paper.marks.length===0&&<p className="muted">选中原文，即可高亮、写笔记或询问 AI。</p>}
 <div className="passages">{paper.marks.map(m=><button key={m.id} disabled={asking} className={m.id===active?'selected':''} onClick={()=>{choose(m);setJump({mark:m,seq:Date.now()})}}><small>第 {m.rects[0].page} 页</small><span>{m.text}</span></button>)}</div>
 {mark&&<><blockquote>{mark.text}</blockquote><label>笔记<textarea ref={noteRef} value={note} disabled={asking} onChange={e=>setNote(e.target.value)} onBlur={()=>{if(note!==mark.note)api.note(paper.id,mark.id,note).then(m=>update(paper.id,m)).catch(fail)}} placeholder="写下你的理解…"/></label><div className="askhead"><h2>选段问答</h2><select aria-label="AI 工具" value={engine} disabled={asking} onChange={e=>setEngine(e.target.value as Engine)}><option value="codex">Codex</option><option value="claude">Claude Code</option></select></div>
 {mark.chat.map((t,i)=><article key={i}><b>{t.question}</b><small>{t.engine}</small><p>{t.answer}</p></article>)}
 <textarea aria-label="问题" placeholder="针对这段原文提问…" disabled={asking} value={question} onChange={e=>setQuestion(e.target.value)}/>{asking?<div role="status">正在生成… <button onClick={()=>api.cancel().catch(fail)}>取消</button></div>:<button className="primary" onClick={()=>ask(paper.id,mark,question.trim()||explain)}>{question.trim()?'发送问题':'Explain here'}</button>}</>}</aside></main>}</>
}
createRoot(document.getElementById('root')!).render(<App/>)
