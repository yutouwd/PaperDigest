declare module 'katex' {
  export function renderToString(
    latex:string,
    options:{displayMode:boolean,trust:false,maxExpand:number,maxSize:number}
  ):string
}
