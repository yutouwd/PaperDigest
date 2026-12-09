import type {PDFDocumentProxy} from 'pdfjs-dist'
import type {Box,Context,Mark} from './types'

type Chunk={text:string,x:number,y:number,w:number,h:number}
function anchor(chunks:Chunk[],box:Box,end:boolean){
 const x=(box.x1+box.x2)/2,y=(box.y1+box.y2)/2
 let best=-1,score=Infinity
 chunks.forEach((c,i)=>{
   if(!c.text.trim()) return
   const dx=Math.max(c.x-x,x-c.x-c.w,0), dy=Math.abs(y-(c.y+c.h*.35))
   if(dx>3||dy>c.h*1.2)return
   const distance=dx+dy
   if(distance<score){score=distance;best=i}
 })
 if(best<0)return null
 const c=chunks[best]
 const edge=end?Math.max(box.x1,box.x2):Math.min(box.x1,box.x2)
 const offset=Math.round(c.text.trimEnd().length*Math.min(1,Math.max(0,(edge-c.x)/Math.max(1,c.w))))
 return chunks.slice(0,best).reduce((n,item)=>n+item.text.length,0)+offset
}
async function sectionAt(doc:PDFDocumentProxy,box:Box){
 const roots=await doc.getOutline()
 const pending=[...(roots||[])]
 let bestPage=0,bestY=Infinity,result=''
 while(pending.length){
   const item=pending.shift()!
   pending.unshift(...item.items)
   const dest=typeof item.dest==='string'?await doc.getDestination(item.dest):item.dest
   if(!dest)continue
   const page=typeof dest[0]==='number'?dest[0]+1:(await doc.getPageIndex(dest[0]))+1
   const y=dest[1]?.name==='XYZ'?dest[3]:dest[1]?.name==='FitH'?dest[2]:null
   if(page>box.page||page===box.page&&(y==null||y<Math.max(box.y1,box.y2)-2))continue
   const top=y??Infinity
   if(page>bestPage||page===bestPage&&top<=bestY){bestPage=page;bestY=top;result=item.title}
 }
 return result
}
export async function contextFor(doc:PDFDocumentProxy|null,mark:Mark,title:string):Promise<Context>{
 const result={title,section:'',nearby:''}
 if(!doc||!mark.rects.length)return result
 const first=mark.rects[0],last=mark.rects[mark.rects.length-1]
 try{const {info}=await doc.getMetadata();const name=(info as {Title?:string}).Title?.trim();if(name)result.title=name}catch{}
 try{result.section=await sectionAt(doc,first)}catch{}
 const cache=new Map<number,Chunk[]>()
 async function chunks(n:number){
   if(!cache.has(n)){
     const page=await doc!.getPage(n)
     const content=await page.getTextContent()
     cache.set(n,content.items.flatMap(item=>'str' in item?[{text:item.str+(item.hasEOL?'\n':' '),x:item.transform[4],y:item.transform[5],w:item.width,h:Math.max(item.height,1)}]:[]))
   }
   return cache.get(n)!
 }
 const text=(items:Chunk[])=>items.map(i=>i.text).join('')
 try{
   const a=await chunks(first.page),b=await chunks(last.page)
   const start=anchor(a,first,false),end=anchor(b,last,true)
   if(start===null||end===null)return result
   let before=text(a).slice(0,start),after=text(b).slice(end)
   if(before.length<1500&&first.page>1)before=text(await chunks(first.page-1))+'\n'+before
   if(after.length<1500&&last.page<doc.numPages)after+='\n'+text(await chunks(last.page+1))
   const left=before.slice(-1500),right=after.slice(0,1500)
   result.nearby=(before.length>1500?left.replace(/^[^\n]{0,180}\n/,''):left)+'\n[selected passage]\n'+(after.length>1500?right.replace(/\n[^\n]{0,180}$/,''):right)
 }catch{}
 return result
}
