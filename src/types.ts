export type Engine='codex'|'claude'
export type Box={page:number,x1:number,y1:number,x2:number,y2:number}
export type Passage={text:string,rects:Box[]}
export type Context={title:string,section:string,nearby:string}
export type Mark=Passage & {id:string,note:string,draft:string,chat:{id:string,question:string,answer:string,engine:Engine}[]}
export type Position={page:number,zoom:number,offset:number}
export type Bibliography={title:string,authors:string[],year:number|null}
export type CatalogFields=Bibliography & {rating:number,tags:string[],remark:string}
export type MetadataState='pending'|'ready'|'partial'|'failed'
export type Summary=CatalogFields & {id:string,opened:number,source:'arxiv'|'local',arxiv:string,metadataState:MetadataState}
export type Paper=Summary & Position & {marks:Mark[]}
type Status=Record<Engine,string>
declare global {interface Window {digest:{
 libraryPath():Promise<string>;openLibrary():Promise<void>;draft(id:string,mid:string,value:string):Promise<void>;remove(id:string,mid:string,tid?:string):Promise<Paper>;
 chooseLibrary(lang:'zh'|'en'):Promise<void>;
 editPaper(id:string,patch:Partial<CatalogFields>):Promise<Summary>; arxivEntry(id:string):Promise<string>; enrichPaper(id:string,originalId:string,sourceId:string,fields:Partial<Bibliography>,state:MetadataState,remoteFields:string[]):Promise<Summary>;
 list():Promise<Summary[]>;open(id:string):Promise<Paper>;bytes(id:string):Promise<Uint8Array>;local():Promise<Paper|null>;arxiv(input:string):Promise<Paper>;
 position(id:string,pos:Position):Promise<number>;mark(id:string,p:Passage,draft?:string):Promise<Mark>;note(id:string,mid:string,value:string):Promise<Mark>;
 ask(id:string,mid:string,e:Engine,q:string,context:Context):Promise<Mark>;cancel():Promise<void>;status():Promise<Status>;configure(e:Engine,lang:string):Promise<Status>
}}}
