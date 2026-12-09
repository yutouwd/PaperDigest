export type Engine='codex'|'claude'
export type Box={page:number,x1:number,y1:number,x2:number,y2:number}
export type Passage={text:string,rects:Box[]}
export type Context={title:string,section:string,nearby:string}
export type Mark=Passage & {id:string,note:string,draft:string,chat:{id:string,question:string,answer:string,engine:Engine}[]}
export type Position={page:number,zoom:number,offset:number}
export type Summary={id:string,title:string,opened:number}
export type Paper=Summary & Position & {marks:Mark[]}
type Status=Record<Engine,string>
declare global {interface Window {digest:{
 libraryPath():Promise<string>;openLibrary():Promise<void>;draft(id:string,mid:string,value:string):Promise<void>;remove(id:string,mid:string,tid?:string):Promise<Paper>;
 list():Promise<Summary[]>;open(id:string):Promise<Paper>;bytes(id:string):Promise<Uint8Array>;local():Promise<Paper|null>;arxiv(input:string):Promise<Paper>;
 position(id:string,pos:Position):Promise<number>;mark(id:string,p:Passage,draft?:string):Promise<Mark>;note(id:string,mid:string,value:string):Promise<Mark>;
 ask(id:string,mid:string,e:Engine,q:string,context:Context):Promise<Mark>;cancel():Promise<void>;status():Promise<Status>;configure(e:Engine,lang:string):Promise<Status>
}}}
