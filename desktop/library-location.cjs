const fs=require('node:fs')
const path=require('node:path')

const recordName=/^[a-f0-9]{64}\.(pdf|json)$/

async function entries(directory){
  const files=await fs.promises.readdir(directory,{withFileTypes:true})
  const records=files.filter(file=>recordName.test(file.name))
  const names=new Set(records.map(file=>file.name))
  for(const file of records){
    const id=path.parse(file.name).name
    const counterpart=file.name.endsWith('.pdf')?'.json':'.pdf'
    if(!file.isFile()||!names.has(id+counterpart)){
      throw Error('所选资料库缺少配对的 PDF 或记录')
    }
  }
  return {empty:files.length===0,names:[...names]}
}

async function prepareLibraryLocation(current,selected){
  const destination=await fs.promises.realpath(selected)
  const source=await fs.promises.realpath(current).catch(error=>{
    if(error.code==='ENOENT')return null
    throw error
  })
  if(destination===source)return null
  await fs.promises.access(destination,fs.constants.R_OK|fs.constants.W_OK|fs.constants.X_OK)
  const target=await entries(destination)
  if(target.names.length){
    for(const name of target.names.filter(name=>name.endsWith('.json'))){
      const record=await fs.promises.readFile(path.join(destination,name),'utf8')
      const paper=JSON.parse(record)
      if(paper?.id!==name.slice(0,-5)||!Array.isArray(paper.marks)){
        throw Error('所选资料库含有无效的论文记录')
      }
    }
    return {destination,created:[]}
  }
  if(!target.empty)throw Error('请选择空文件夹或已有的 Paper Digest 资料库')
  if(!source)return {destination,created:[]}

  const {names}=await entries(source)
  // Publish PDFs first so an interrupted copy cannot present a partial catalog.
  const copyOrder=[...names.filter(name=>name.endsWith('.pdf')),...names.filter(name=>name.endsWith('.json'))]
  const created=[]
  try{
    for(const name of copyOrder){
      const file=path.join(destination,name)
      await fs.promises.copyFile(path.join(source,name),file,fs.constants.COPYFILE_EXCL)
      created.push(file)
    }
    return {destination,created}
  }catch(error){
    await Promise.allSettled(created.map(file=>fs.promises.unlink(file)))
    throw error
  }
}
module.exports={prepareLibraryLocation}
