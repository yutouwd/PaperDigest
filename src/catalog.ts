import type {Summary} from './types'
export type Filters={query:string,year:string,minimum:number,tags:string[],sort:'recent'|'year'|'rating'}
export const initialFilters:Filters={query:'',year:'',minimum:0,tags:[],sort:'recent'}
export function visiblePapers(papers:Summary[],filters:Filters){
 const words=filters.query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
 return papers.filter(p=>{
   const text=[p.title,...p.authors,...p.tags,p.remark].join(' ').toLocaleLowerCase()
   return words.every(word=>text.includes(word)) && (!filters.year||String(p.year??'unknown')===filters.year) &&
     p.rating>=filters.minimum && filters.tags.every(tag=>p.tags.includes(tag))
 }).sort((a,b)=>{
   const key=filters.sort
   if(key!=='recent' && a[key]!==b[key])return (b[key]??0)-(a[key]??0)
   return b.opened-a.opened||a.title.localeCompare(b.title)
 })
}
