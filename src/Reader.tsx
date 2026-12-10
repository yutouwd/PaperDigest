import {useEffect,useRef,useState} from 'react'
import {getDocument,GlobalWorkerOptions} from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {PDFViewer,EventBus,PDFLinkService,PDFFindController} from 'pdfjs-dist/web/pdf_viewer.mjs'
import 'pdfjs-dist/web/pdf_viewer.css'
import type {Paper,Passage,Mark} from './types'
import {useText} from './i18n'
import {PdfSearch} from './PdfSearch'
GlobalWorkerOptions.workerSrc=worker

type Props={notesVisible:boolean,onToggleNotes:()=>void,docRef:React.MutableRefObject<import('pdfjs-dist').PDFDocumentProxy|null>,paper:Paper,active:string,jump:{mark:Mark,seq:number}|null,onMark:(p:Passage,action:string)=>void,onError:(e:unknown)=>void}
export function Reader(props:Props){
 const t=useText()
 const {paper,jump}=props
 const [bus]=useState(()=>new EventBus())
 const host=useRef<HTMLDivElement>(null), pages=useRef<HTMLDivElement>(null)
 const viewer=useRef<PDFViewer|null>(null),latest=useRef(props)
 latest.current=props
 const [page,setPage]=useState(paper.page),[count,setCount]=useState(0),[zoom,setZoom]=useState(paper.zoom),[scan,setScan]=useState(false)
 const [menu,setMenu]=useState<{x:number,y:number,p:Passage}|null>(null)
 function paint(){
   const v=viewer.current
   if(!v)return
   for(const el of pages.current!.querySelectorAll<HTMLElement>('.page[data-loaded]')){
     const view=v.getPageView(Number(el.dataset.pageNumber)-1)
     el.querySelector('.marks')?.remove()
     const layer=document.createElement('div');layer.className='marks'
     for(const mark of latest.current.paper.marks){
       for(const b of mark.rects.filter(r=>r.page===view.id)){
         const [x,y,X,Y]=view.viewport.convertToViewportRectangle([b.x1,b.y1,b.x2,b.y2])
         const box=document.createElement('i')
         if(mark.id===latest.current.active)box.className='active'
         Object.assign(box.style,{left:100*Math.min(x,X)/view.viewport.width+'%',top:100*Math.min(y,Y)/view.viewport.height+'%',width:100*Math.abs(X-x)/view.viewport.width+'%',height:100*Math.abs(Y-y)/view.viewport.height+'%'})
         layer.appendChild(box)
       }
     }
     el.appendChild(layer)
   }
 }
 useEffect(()=>{
   const container=host.current!, links=new PDFLinkService({eventBus:bus})
   const findController=new PDFFindController({eventBus:bus,linkService:links})
   const v=new PDFViewer({container,viewer:pages.current!,eventBus:bus,linkService:links,findController,annotationMode:0,textLayerMode:1,removePageBorders:true})
   viewer.current=v;links.setViewer(v)
   let disposed=false,ready=false,timer:ReturnType<typeof setTimeout>,task:ReturnType<typeof getDocument>|undefined
   function save(){if(!ready)return;const el=v.getPageView(v.currentPageNumber-1)?.div;if(!el)return
     const offset=(container.getBoundingClientRect().top-el.getBoundingClientRect().top)/el.clientHeight
     window.digest.position(paper.id,{page:v.currentPageNumber,offset,zoom:v.currentScale}).catch(latest.current.onError)
   }
   function scroll(){setMenu(null);clearTimeout(timer);timer=setTimeout(save,200)}
   function scanState(){const layer=v.getPageView(v.currentPageNumber-1)?.div.querySelector('.textLayer');setScan(!!layer&&!layer.textContent?.trim())}
   bus.on('pagesinit',()=>{v.currentScale=paper.zoom;v.currentPageNumber=paper.page;const el=v.getPageView(v.currentPageNumber-1).div;container.scrollTop+=paper.offset*el.clientHeight;ready=true})
   bus.on('pagechanging',({pageNumber}:{pageNumber:number})=>{setPage(pageNumber);scanState()})
   bus.on('pagerendered',paint);bus.on('textlayerrendered',scanState)
   container.addEventListener('scroll',scroll);window.addEventListener('beforeunload',save)
   ;(async()=>{
     const data=await window.digest.bytes(paper.id);if(disposed)return
     task=getDocument({data:new Uint8Array(data),isEvalSupported:false,cMapUrl:'digest://reader/cmaps/',cMapPacked:true,standardFontDataUrl:'digest://reader/standard_fonts/'})
     const doc=await task.promise;if(disposed)return
     props.docRef.current=doc;setCount(doc.numPages);links.setDocument(doc);v.setDocument(doc)
   })().catch(e=>{if(!disposed)latest.current.onError(e)})
   return()=>{props.docRef.current=null;save();disposed=true;clearTimeout(timer);container.removeEventListener('scroll',scroll);window.removeEventListener('beforeunload',save);v.setDocument(null!);viewer.current=null;void task?.destroy()}
 },[paper.id,bus])
 useEffect(paint,[paper.marks,props.active])
 useEffect(()=>{
   const b=jump?.mark.rects[0],v=viewer.current
   if(!b||!v||!count)return
   v.scrollPageIntoView({pageNumber:b.page,destArray:[null,{name:'XYZ'},Math.min(b.x1,b.x2),Math.max(b.y1,b.y2)+32,null]})
 },[jump,count])
 function select(){
   const s=window.getSelection(),v=viewer.current
   if(!s?.rangeCount||s.isCollapsed||!v){setMenu(null);return}
   const range=s.getRangeAt(0)
   const text=s.toString().trim()
   if(!text||!pages.current?.contains(range.commonAncestorContainer)){setMenu(null);return}
   const rects:Passage['rects']=[]
   for(const layer of pages.current.querySelectorAll<HTMLElement>('.textLayer')){
     if(!range.intersectsNode(layer))continue
     const el=layer.closest<HTMLElement>('.page')!,page=Number(el.dataset.pageNumber),vp=v.getPageView(page-1).viewport,area=el.getBoundingClientRect()
     const walker=document.createTreeWalker(layer,NodeFilter.SHOW_TEXT)
     let node
     while((node=walker.nextNode())){
       if(!range.intersectsNode(node))continue
       const r=document.createRange();r.selectNodeContents(node)
       if(node===range.startContainer)r.setStart(node,range.startOffset)
       if(node===range.endContainer)r.setEnd(node,range.endOffset)
       for(const box of r.getClientRects()){
         if(!box.width||!box.height)continue
         const point=(x:number,y:number)=>vp.convertToPdfPoint((x-area.left)*vp.width/area.width,(y-area.top)*vp.height/area.height)
         const [x1,y1]=point(box.left,box.top),[x2,y2]=point(box.right,box.bottom)
         rects.push({page,x1,y1,x2,y2})
       }
     }
   }
   if(!rects.length){setMenu(null);return}
   const b=range.getBoundingClientRect()
   setMenu({p:{text,rects},x:Math.max(8,Math.min(innerWidth-265,b.left)),y:Math.max(8,Math.min(innerHeight-52,b.bottom+5))})
 }
 function scale(delta:number){const v=viewer.current;if(!v||!count)return;v.currentScale=Math.min(3,Math.max(.4,Math.round((zoom+delta)*10)/10));setZoom(v.currentScale);host.current?.dispatchEvent(new Event('scroll'))}
 return <section className="reading"><div className="toolbar"><button disabled={page<=1} onClick={()=>viewer.current!.currentPageNumber=page-1}>{t('上一页')}</button><span>{page} / {count||'…'}</span><button disabled={page>=count} onClick={()=>viewer.current!.currentPageNumber=page+1}>{t('下一页')}</button><b/><button aria-label={t('缩小')} onClick={()=>scale(-.2)}>−</button><span>{Math.round(zoom*100)}%</span><button aria-label={t('放大')} onClick={()=>scale(.2)}>＋</button><b/><button type="button" aria-expanded={props.notesVisible} aria-controls="reading-notes" onClick={props.onToggleNotes}>{t(props.notesVisible?'隐藏笔记':'显示笔记')}</button><PdfSearch bus={bus} ready={count>0}/></div>{scan&&<small>{t('本页缺少可选择的文本层')}</small>}<div className="canvas"><div className="scroll" ref={host} onMouseUp={select} onKeyUp={select}><div ref={pages} className="pdfViewer"/></div></div>{menu&&<div className="menu" style={{left:menu.x,top:menu.y}} onMouseDown={e=>e.preventDefault()}>{['高亮','写笔记','问 AI'].map(a=><button key={a} onClick={()=>{props.onMark(menu.p,a);setMenu(null);window.getSelection()?.removeAllRanges()}}>{t(a)}</button>)}</div>}</section>
}
