import {getDocument} from 'pdfjs-dist'
import type {Bibliography,MetadataState,Summary} from './types'

type Fields=Partial<Bibliography>
const idPattern='(?:\\d{4}\\.\\d{4,5}|[a-z][a-z.\\-]+/\\d{7})(?:v[1-9]\\d*)?'
const identifier=new RegExp('^(?:(?:arxiv:\\s*|(?:https?://)?(?:www\\.)?arxiv\\.org/(?:abs|pdf)/|(?:https?://doi\\.org/)?10\\.48550/arxiv\\.))?('+idPattern+')(?:\\.pdf)?$','i')
const base=(id:string)=>id.replace(/v\d+$/i,'').toLowerCase()
const clean=(value:unknown)=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const ownId=(value:unknown)=>clean(value).match(identifier)?.[1]||''

export function atomEntry(xml:string,expected:string){
 const doc=new DOMParser().parseFromString(xml,'application/xml')
 const atom='http://www.w3.org/2005/Atom'
 const entry=doc.getElementsByTagNameNS(atom,'entry')[0]
 if(!entry)throw Error('Missing arXiv entry')
 const value=(name:string)=>clean(entry.getElementsByTagNameNS(atom,name)[0]?.textContent)
 const id=ownId(value('id')),title=value('title')
 if(!id || base(id)!==base(expected) || (/v\d+$/i.test(expected) && id.toLowerCase()!==expected.toLowerCase()) || !title)throw Error('Unexpected arXiv entry')
 const authors=Array.from(entry.getElementsByTagNameNS(atom,'author'),node=>clean(node.getElementsByTagNameNS(atom,'name')[0]?.textContent)).filter(Boolean)
 const year=Number(value('published').match(/^(\d{4})-/)?.[1])
 return {title,...(authors.length?{authors}:{}),...(year?{year}:{})}
}

async function embedded(paper:Summary){
 const bytes=await window.digest.bytes(paper.id)
 const task=getDocument({data:new Uint8Array(bytes),isEvalSupported:false,cMapUrl:'digest://reader/cmaps/',cMapPacked:true,standardFontDataUrl:'digest://reader/standard_fonts/'})
 const fields:Fields={}
 let id=''
 try{
   const doc=await task.promise
   const {info,metadata}=await doc.getMetadata()
   const details=info as Record<string,unknown>
   const title=[metadata?.get('dc:title'),details.Title].map(clean).find(value=>value && !/^(untitled|document|microsoft (word|powerpoint)\b|main\.(tex|pdf)$)/i.test(value))
   if(title)fields.title=title
   const creators=metadata?.get('dc:creator')
   const authors=Array.isArray(creators)?creators:[creators||details.Author]
   const names=authors.flatMap(name=>clean(name).split(/\s*(?:;|\band\b|、)\s*/i)).filter(Boolean)
   if(names.length)fields.authors=names
   const issued=clean(metadata?.get('dcterms:issued')||metadata?.get('prism:publicationdate'))
   if(/^\d{4}(?:$|[-T])/.test(issued))fields.year=Number(issued.slice(0,4))
   id=ownId(metadata?.get('dc:identifier'))||ownId(metadata?.get('prism:doi'))
   // arXiv stamps the first page vertically in its margin. Ignore body citations.
   const page=await doc.getPage(1)
   const items=(await page.getTextContent()).items
   const margin=items.flatMap(item=>'str' in item && item.transform[4]<page.view[0]+(page.view[2]-page.view[0])*.16 &&
     Math.abs(item.transform[1])>Math.abs(item.transform[0])?[item.str]:[]).join(' ')
   const stamp=margin.match(new RegExp('arXiv:\\s*('+idPattern+')(?=\\s|\\[|$)','i'))?.[1]
   if(stamp)id=stamp
   return {fields,id}
 }finally{await task.destroy()}
}
const running=new Map<string,Promise<Summary>>()
export function refreshPaper(paper:Summary):Promise<Summary>{
 const key=paper.id+':'+paper.arxiv
 const current=running.get(key)
 if(current)return current
 const request=collect(paper).finally(()=>running.delete(key))
 running.set(key,request)
 return request
}
async function collect(paper:Summary){
 let fields:Fields={},id=paper.arxiv,state:MetadataState='ready'
 let remoteFields:string[]=[]
 try{
   const local=await embedded(paper)
   fields=local.fields
   if(local.id && (!id||base(id)===base(local.id)&&!/v\d+$/i.test(id)))id=local.id
 }catch{state='failed'}
 if(id){
   try{
     const remote=atomEntry(await window.digest.arxivEntry(id),id)
     remoteFields=Object.keys(remote)
     fields={...fields,...remote}
     state='ready'
   }catch{state='failed'}
 }
 if(state==='ready' && !(fields.title&&fields.authors?.length&&fields.year))state='partial'
 return window.digest.enrichPaper(paper.id,paper.arxiv,id,fields,state,remoteFields)
}
