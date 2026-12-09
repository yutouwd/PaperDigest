import {useContext,useEffect,useRef,useState} from 'react'
import {Locale,useText} from './i18n'
import {initialFilters,visiblePapers} from './catalog'
import {refreshPaper} from './metadata'
import type {CatalogFields,Summary} from './types'

type Props={papers:Summary[],busy:boolean,open:(id:string)=>void,updated:(paper:Summary)=>void,fail:(e:unknown)=>void}

function Editor({paper,tags,updated,close,fail}:{paper:Summary,tags:string[],updated:Props['updated'],close:()=>void,fail:Props['fail']}){
 const t=useText()
 const dialog=useRef<HTMLDialogElement>(null)
 const [draft,setDraft]=useState<Partial<CatalogFields>>({})
 const [authorText,setAuthorText]=useState<string|null>(null)
 const [tag,setTag]=useState(''),[saving,setSaving]=useState(false),[refreshing,setRefreshing]=useState(false)
 const current={...paper,...draft}
 useEffect(()=>{dialog.current?.showModal()},[])
 function change<K extends keyof CatalogFields>(field:K,value:CatalogFields[K]){
   setDraft(old=>({...old,[field]:value}))
 }
 function withTag(){
   const name=tag.trim()
   const known=tags.find(item=>item.toLowerCase()===name.toLowerCase())??name
   return known?[...new Set([...current.tags,known])]:current.tags
 }
 async function save(e:React.FormEvent){
   e.preventDefault();setSaving(true)
   try{
     const patch={...draft}
     if(tag.trim())patch.tags=withTag()
     if(authorText!==null)patch.authors=authorText.split('\n').map(a=>a.trim()).filter(Boolean)
     updated(await window.digest.editPaper(paper.id,patch))
     close()
   }catch(error){fail(error);setSaving(false)}
 }
 async function refresh(){
   setRefreshing(true)
   try{updated(await refreshPaper(paper))}catch(error){fail(error)}finally{setRefreshing(false)}
 }
 return <dialog className="paper-editor" ref={dialog} onCancel={close} aria-labelledby="editor-title">
 <form onSubmit={save}><h2 id="editor-title">{t('编辑资料')}</h2>
 <label>{t('论文标题')}<input required value={current.title} onChange={e=>change('title',e.target.value)}/></label>
 <label>{t('作者（每行一位）')}<textarea value={authorText??paper.authors.join('\n')} onChange={e=>setAuthorText(e.target.value)}/></label>
 <label>{t('发布年份')}<input type="number" min="1000" max="9999" placeholder={t('年份未知')} value={current.year??''} onChange={e=>change('year',e.target.value?Number(e.target.value):null)}/></label>
 <label htmlFor="tag-entry">{t('标签')}</label>
 <div className="chips">{current.tags.map(name=><button type="button" key={name} aria-label={t('移除标签')+' '+name} onClick={()=>change('tags',current.tags.filter(x=>x!==name))}>{name} ×</button>)}</div>
 <div className="tag-entry"><input id="tag-entry" list="known-tags" value={tag} onChange={e=>setTag(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();change('tags',withTag());setTag('')}}}/>
 <datalist id="known-tags">{tags.map(name=><option key={name} value={name}/>)}</datalist>
 <button type="button" disabled={!tag.trim()} onClick={()=>{change('tags',withTag());setTag('')}}>{t('添加标签')}</button></div>
 <label>{t('整篇备注')}<textarea value={current.remark} onChange={e=>change('remark',e.target.value)}/></label>
 <div className="metadata-info"><small>{paper.arxiv?'arXiv '+paper.arxiv:t('本地 PDF')} · {t(({pending:'等待补全',partial:'部分资料缺失',ready:'资料已获取',failed:'获取未完成，可重试'})[paper.metadataState])}</small>
 <button type="button" disabled={refreshing} onClick={refresh}>{t(refreshing?'正在获取…':'重新获取')}</button></div>
 <footer><button type="button" onClick={close}>{t('取消')}</button><button className="primary" disabled={saving||!current.title.trim()}>{t('保存')}</button></footer>
 </form></dialog>
}

export function Catalog({papers,busy,open,updated,fail}:Props){
 const t=useText(),lang=useContext(Locale)
 const [filters,setFilters]=useState(initialFilters),[editing,setEditing]=useState('')
 const allTags=[...new Set(papers.flatMap(p=>p.tags))].sort((a,b)=>a.localeCompare(b,lang))
 const years=[...new Set(papers.flatMap(p=>p.year===null?[]:[p.year]))].sort((a,b)=>b-a)
 const rows=visiblePapers(papers,filters),selected=papers.find(p=>p.id===editing)
 const filtered=!!(filters.query||filters.year||filters.minimum||filters.tags.length)
 async function rate(p:Summary,rating:number){
   try{updated(await window.digest.editPaper(p.id,{rating:p.rating===rating?0:rating}))}catch(e){fail(e)}
 }
 return <section className="catalog"><h2>{t('全部论文')} <small>{filtered?rows.length+' / ':''}{papers.length}</small></h2>
 {papers.length>0&&<div className="catalog-filters">
 <input type="search" placeholder={t('搜索标题、作者、标签或备注')} aria-label={t('搜索标题、作者、标签或备注')} value={filters.query} onChange={e=>setFilters({...filters,query:e.target.value})}/>
 <select aria-label={t('发布年份')} value={filters.year} onChange={e=>setFilters({...filters,year:e.target.value})}><option value="">{t('所有年份')}</option>{years.map(y=><option key={y}>{y}</option>)}<option value="unknown">{t('年份未知')}</option></select>
 <select aria-label={t('最低评分')} value={filters.minimum} onChange={e=>setFilters({...filters,minimum:Number(e.target.value)})}><option value="0">{t('所有评分')}</option>{[1,2,3,4,5].map(n=><option value={n} key={n}>≥ {n} ★</option>)}</select>
 <details className="tag-filter"><summary>{t('标签')}{filters.tags.length?' ('+filters.tags.length+')':''}</summary>
 <div>{allTags.length===0&&<small>{t('暂无标签')}</small>}{allTags.map(tag=><label key={tag}><input type="checkbox" checked={filters.tags.includes(tag)} onChange={e=>setFilters({...filters,tags:e.target.checked?[...filters.tags,tag]:filters.tags.filter(x=>x!==tag)})}/>{tag}</label>)}</div></details>
 <select aria-label={t('排序')} value={filters.sort} onChange={e=>setFilters({...filters,sort:e.target.value as typeof filters.sort})}><option value="recent">{t('最近阅读')}</option><option value="rating">{t('评分优先')}</option><option value="year">{t('年份优先')}</option></select>
 {filtered&&<button onClick={()=>setFilters({...initialFilters,sort:filters.sort})}>{t('清除筛选')}</button>}</div>}
 {rows.map(p=><article className="paper-row" key={p.id}>
 <div className="paper-heading"><button className="paper-title" disabled={busy} onClick={()=>open(p.id)}>{p.title}</button>
 {/v\d+$/.test(p.arxiv)&&<small className="version">{p.arxiv.match(/v\d+$/)?.[0]}</small>}
 <time title={t('最后阅读日期')}>{new Date(p.opened).toLocaleDateString(lang)}</time></div>
 <div className="paper-details"><small>{p.year??t('年份未知')}</small>{p.authors.length>0&&<small className="authors" title={p.authors.join(', ')}>{p.authors.join(', ')}</small>}
 <div className="stars" role="group" aria-label={t('评分')}>{[1,2,3,4,5].map(n=><button key={n} aria-pressed={p.rating===n} title={p.rating===n?t('清除评分'):n+' / 5'} aria-label={p.rating===n?t('清除评分'):t('评分')+' '+n+' / 5'} onClick={()=>rate(p,n)}>{p.rating>=n?'★':'☆'}</button>)}</div>
 {p.tags.map(tag=><small key={tag} className="paper-tag">{tag}</small>)}<button className="edit-paper" onClick={()=>setEditing(p.id)}>{t('编辑资料')}</button></div>
 {p.remark&&<p className="remark" title={p.remark}>{p.remark}</p>}</article>)}
 {!rows.length&&<p className="muted">{t(papers.length?'没有符合条件的论文':'导入第一篇论文后，可以在这里继续阅读。')}</p>}
 {selected&&<Editor key={selected.id} paper={selected} updated={updated} tags={allTags} fail={fail} close={()=>setEditing('')}/>}
 </section>
}
