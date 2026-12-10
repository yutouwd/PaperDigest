const {contextBridge,ipcRenderer}=require('electron')
const channels=['editPaper','enrichPaper','arxivEntry','list','open','bytes','local','arxiv','position','mark','note','ask','cancel','status','configure','draft','remove','libraryPath','openLibrary','chooseLibrary']
contextBridge.exposeInMainWorld('digest',Object.fromEntries(channels.map(name=>[name,(...args)=>ipcRenderer.invoke(name,...args)])))
