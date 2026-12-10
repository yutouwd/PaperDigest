import {useEffect,useRef,useState} from 'react'
import {FindState} from 'pdfjs-dist/web/pdf_viewer.mjs'
import type {EventBus} from 'pdfjs-dist/web/pdf_viewer.mjs'
import {useText} from './i18n'

type MatchCount={current:number,total:number}
const emptyCount={current:0,total:0}

export function PdfSearch({bus,ready}:{bus:EventBus,ready:boolean}){
 const t=useText()
 const [open,setOpen]=useState(false)
 const [query,setQuery]=useState('')
 const [composing,setComposing]=useState(false)
 const [matches,setMatches]=useState<MatchCount>(emptyCount)
 const [state,setState]=useState(FindState.FOUND)
 const button=useRef<HTMLButtonElement>(null)
 const input=useRef<HTMLInputElement>(null)
 const term=query.trim()

 useEffect(()=>{
   function shortcut(event:KeyboardEvent){
     if(event.isComposing || !(event.ctrlKey||event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase()!=='f')return
     event.preventDefault()
     setOpen(true)
     input.current?.focus()
     input.current?.select()
   }
   window.addEventListener('keydown',shortcut)
   return ()=>window.removeEventListener('keydown',shortcut)
 },[])

 useEffect(()=>{
   if(open)input.current?.focus()
 },[open])

 useEffect(()=>{
   if(!open)return
   function updateCount({matchesCount}:{matchesCount:MatchCount}){
     setMatches(matchesCount)
   }
   function updateState(event:{state:number,matchesCount:MatchCount,rawQuery:string|null}){
     if(event.rawQuery!==term)return
     setState(event.state)
     setMatches(event.matchesCount)
   }
   bus.on('updatefindmatchescount',updateCount)
   bus.on('updatefindcontrolstate',updateState)
   return ()=>{
     bus.off('updatefindmatchescount',updateCount)
     bus.off('updatefindcontrolstate',updateState)
   }
 },[bus,open,term])

 useEffect(()=>{
   if(!open||!ready||composing)return
   setMatches(emptyCount)
   setState(term?FindState.PENDING:FindState.FOUND)
   if(term)dispatchFind(bus,term,'')
   else bus.dispatch('findbarclose',{})
 },[bus,open,ready,term,composing])

 function close(){
   setOpen(false)
   setQuery('')
   setComposing(false)
   bus.dispatch('findbarclose',{})
   button.current?.focus()
 }

 const canNavigate=ready && !composing && !!term && matches.total>0 && state!==FindState.PENDING
 function move(previous:boolean){
   if(canNavigate)dispatchFind(bus,term,'again',previous)
 }

 let status=''
 if(term && !composing){
   if(!ready||state===FindState.PENDING)status=t('正在搜索…')
   else if(state===FindState.NOT_FOUND)status=t('没有找到匹配内容')
   else if(matches.total>0)status=matches.current+' / '+matches.total
 }

 return <>
   <button ref={button} type="button" aria-expanded={open} aria-controls="pdf-search"
     aria-keyshortcuts="Control+F Meta+F" onClick={()=>open?close():setOpen(true)}>
     {t('搜索 PDF')}
   </button>
   {open&&<div id="pdf-search" className="pdf-search" role="search" aria-label={t('搜索 PDF')}
     onKeyDown={event=>{
       if(event.nativeEvent.isComposing||composing)return
       if(event.key==='Escape'){event.preventDefault();close()}
     }}>
     <input ref={input} type="search" value={query} aria-label={t('搜索 PDF')}
       placeholder={t('输入关键词')} onChange={event=>setQuery(event.target.value)}
       onCompositionStart={()=>setComposing(true)} onCompositionEnd={()=>setComposing(false)}
       onKeyDown={event=>{
         if(event.key==='Enter' && !event.nativeEvent.isComposing && !composing){
           event.preventDefault()
           move(event.shiftKey)
         }
       }}/>
     <span className="pdf-search-status" role="status">{status}</span>
     <button type="button" disabled={!canNavigate} aria-label={t('上一个匹配')} title={t('上一个匹配')} onClick={()=>move(true)}>↑</button>
     <button type="button" disabled={!canNavigate} aria-label={t('下一个匹配')} title={t('下一个匹配')} onClick={()=>move(false)}>↓</button>
     <button type="button" aria-label={t('关闭搜索')} title={t('关闭搜索')} onClick={close}>×</button>
   </div>}
 </>
}

function dispatchFind(bus:EventBus,query:string,type:''|'again',findPrevious=false){
 bus.dispatch('find',{query,type,findPrevious,caseSensitive:false,entireWord:false,highlightAll:true,matchDiacritics:false})
}
