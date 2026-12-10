const fs = require('node:fs')
const path = require('node:path')
const {createHash,randomUUID} = require('node:crypto')

const catalog=require('./catalog.cjs')

function arxivId(input) {
  let id = input.trim()
  if (/^https?:/i.test(id)) {
    const url = new URL(id)
    if (!['arxiv.org','www.arxiv.org'].includes(url.hostname) || !/^\/(abs|pdf)\//.test(url.pathname)) throw Error('请输入 arXiv 摘要页或 PDF 链接')
    id = url.pathname.replace(/^\/(abs|pdf)\//,'')
  }
  id = id.replace(/^arxiv:/i,'').replace(/\.pdf$/i,'')
  if (!/^(?:\d{4}\.\d{4,5}|[a-z][a-z.\-]+\/\d{7})(?:v[1-9]\d*)?$/i.test(id)) throw Error('arXiv 编号格式无效')
  return id
}
function atomic(file, data) {
  const tmp = file+'.'+randomUUID()+'.tmp'
  try { fs.writeFileSync(tmp,data); fs.renameSync(tmp,file) } finally { fs.rmSync(tmp,{force:true}) }
}
function library(root,{create=true}={}) {
  if(create)fs.mkdirSync(root,{recursive:true})
  function file(id, ext) {
    if (!/^[a-f0-9]{64}$/.test(id)) throw Error('论文编号无效')
    return path.join(root,id+ext)
  }
  function initial(title,sourceId=''){
    const data=catalog.defaults(sourceId)
    if(!sourceId){
      try{data.arxiv=arxivId(title)}catch{}
    }
    return data
  }
  function read(id) {
    const doc=JSON.parse(fs.readFileSync(file(id,'.json'),'utf8'))
    if (!doc.metadataState) {
      let legacyId=''
      if(doc.title.startsWith('arXiv ')){
        try{legacyId=arxivId(doc.title.slice(6))}catch{}
      }
      Object.assign(doc,initial(doc.title,legacyId))
    }
    let migrated=false
    for(const mark of doc.marks) for(const turn of mark.chat) {
      if(!turn.id){turn.id=randomUUID();migrated=true}
    }
    if(migrated) save(doc)
    return doc
  }
  function save(doc) { atomic(file(doc.id,'.json'),JSON.stringify(doc)); return doc }
  function change(id,apply) { const doc=read(id); apply(doc); return save(doc) }
  return {
    read, change,
    edit(id,patch){return catalog.summary(change(id,d=>catalog.edit(d,patch)))},
    enrich(id,originalId,sourceId,fields,state,remoteFields=[]){
      return catalog.summary(change(id,d=>{
        if(d.arxiv!==originalId)return
        if(sourceId)d.arxiv=arxivId(sourceId)
        // Keep fields previously retrieved from arXiv if a later lookup is offline.
        const prior=d.remoteFields??[]
        const updates=Object.fromEntries(Object.entries(fields).filter(([key])=>remoteFields.includes(key)||!prior.includes(key)))
        catalog.edit(d,updates,true)
        d.remoteFields=[...new Set([...prior,...remoteFields])]
        if(!['ready','partial','failed'].includes(state))throw Error('Invalid metadata state')
        d.metadataState=state
      }))
    },
    remove(id,mid,tid) {
      return change(id,doc=>{
        if(tid===undefined) doc.marks=doc.marks.filter(m=>m.id!==mid)
        else {
          const mark=doc.marks.find(m=>m.id===mid)
          if(mark) mark.chat=mark.chat.filter(turn=>turn.id!==tid)
        }
      })
    },
    bytes:id=>fs.readFileSync(file(id,'.pdf')),
    list:()=>fs.readdirSync(root).filter(n=>/^[a-f0-9]{64}\.json$/.test(n)).map(n=>read(n.slice(0,-5))).sort((a,b)=>b.opened-a.opened).map(catalog.summary),
    import(bytes,title,sourceId='') {
      if(!bytes.subarray(0,1024).includes(Buffer.from('%PDF-'))) throw Error('文件缺少 PDF 标识')
      const id=createHash('sha256').update(bytes).digest('hex')
      if(fs.existsSync(file(id,'.json'))) return change(id,d=>{
        d.opened=Date.now()
        if(sourceId){
          if(d.source!=='arxiv'||d.metadataState==='failed') d.metadataState='pending'
          d.source='arxiv'
          if(!d.arxiv || (/v\d+$/.test(sourceId)&&sourceId!==d.arxiv)){
            d.arxiv=sourceId;d.metadataState='pending'
          }
        }
      })
      atomic(file(id,'.pdf'),bytes)
      return save({...initial(title,sourceId),id,title,opened:Date.now(),page:1,offset:0,zoom:1,marks:[]})
    }
  }
}
module.exports={arxivId,library,atomic}
