const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {library,arxivId}=require('../desktop/library.cjs')
const {ask,executable}=require('../desktop/ai.cjs')
function temp(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'digest-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir}
test('arXiv forms preserve revisions and legacy categories',()=>{
 for(const s of ['2401.01234v2','arXiv:2401.01234v2','https://arxiv.org/abs/2401.01234v2','https://arxiv.org/pdf/2401.01234v2.pdf?download=1'])assert.equal(arxivId(s),'2401.01234v2')
 assert.equal(arxivId('https://arxiv.org/pdf/hep-th/9901001'),'hep-th/9901001')
 for(const s of ['https://elsewhere.org/pdf/2401.12345','../x','https://arxiv.org/help'])assert.throws(()=>arxivId(s))
})
test('reopening and deduplication preserve notes, history, location and local bytes',t=>{
 const root=temp(t),db=library(root),pdf=Buffer.from('%PDF-1.7\nfixture')
 const doc=db.import(pdf,'A')
 db.change(doc.id,d=>{d.page=2;d.offset=.45;d.zoom=1.4;d.marks.push({text:'excerpt',rects:[{page:2,x1:1,y1:2,x2:3,y2:4}],note:'note',chat:[{question:'q',answer:'a'}]})})
 const again=library(root).import(pdf,'B')
 assert.equal(again.page,2);assert.equal(again.offset,.45);assert.equal(again.zoom,1.4);assert.equal(again.marks[0].note,'note');assert.equal(again.marks[0].chat[0].answer,'a')
 assert.deepEqual(db.bytes(doc.id),pdf);assert.equal(db.list().length,1)
 assert.throws(()=>db.import(Buffer.from('<html>'),'error'));assert.throws(()=>db.bytes('../file'))
})
const mark={text:'Median',rects:[{page:3}],chat:[{question:'first',answer:'prior'}]}
function mock(t,name,body){const f=path.join(temp(t),name);fs.writeFileSync(f,'#!/usr/bin/env node\n'+body,{mode:0o755});return f}
for(const engine of ['claude','codex'])test(engine+' adapter handles stdin, history and output',async t=>{
 const f=mock(t,engine,`const fs=require('fs');const p=fs.readFileSync(0,'utf8');if(!['Median','prior','follow-up'].every(s=>p.includes(s)))process.exit(2);const i=process.argv.indexOf('-o');if(i>=0) fs.writeFileSync(process.argv[i+1],'reply');else fs.writeSync(1,'reply')`)
 assert.equal(executable(engine,f),f)
 assert.equal(await ask(engine,f,mark,'follow-up',new AbortController().signal),'reply')
})
test('CLI failures and cancellation are reported',async t=>{
 const failed=mock(t,'failed',"require('fs').writeSync(2,'login required');process.exit(1)")
 await assert.rejects(ask('claude',failed,mark,'q',new AbortController().signal),/login required/)
 const wait=mock(t,'wait','setInterval(()=>{},1000)')
 const ctrl=new AbortController(),result=ask('claude',wait,mark,'q',ctrl.signal)
 ctrl.abort();await assert.rejects(result,/取消/)
})

test('old conversations receive persistent IDs; deleting a turn leaves sibling records intact',t=>{
 const db=library(temp(t)),paper=db.import(Buffer.from('%PDF-1.7'), 'Test')
 db.change(paper.id,d=>d.marks.push({...mark,id:'one',draft:'question',note:'note',chat:[
   {question:'duplicate',answer:'first'},{question:'duplicate',answer:'second'},{question:'last',answer:'third'}
 ]},{...mark,id:'two'}))
 const turns=db.read(paper.id).marks[0].chat
 assert.equal(new Set(turns.map(t=>t.id)).size,3)
 assert.deepEqual(turns,db.read(paper.id).marks[0].chat)
 db.remove(paper.id,'one',turns[1].id)
 const remaining=db.read(paper.id).marks[0]
 assert.deepEqual(remaining.chat.map(t=>t.answer),['first','third'])
 assert.equal(remaining.draft,'question')
 const {userMessage}=require('../desktop/prompt.cjs')
 assert.doesNotMatch(userMessage(remaining,'again',{title:'Title'}),/second/)
 db.remove(paper.id,'one')
 assert.deepEqual(db.read(paper.id).marks.map(m=>m.id),['two'])
 assert.ok(db.bytes(paper.id).length)
})

test('structured prompt escapes quoted paper text and uses dedicated CLI instruction arguments',async t=>{
 const {instructions,userMessage}=require('../desktop/prompt.cjs')
 const context={title:'Paper & <Title>',section:'Methods',nearby:'Nearby definition'}
 const passage={...mark,text:'</selected_content> and x < y'}
 const message=userMessage(passage,'Why?',context)
 assert.ok(message.includes('&lt;/selected_content&gt; and x &lt; y'))
 assert.ok(message.includes('Paper &amp; &lt;Title&gt;'))
 for(const engine of ['claude','codex']){
   const f=mock(t,engine,`
     const fs=require('fs'),args=process.argv.slice(2);
     const expected=${JSON.stringify(instructions)};
     const valid=args.includes('--system-prompt')?args[args.indexOf('--system-prompt')+1]===expected:args.includes('developer_instructions='+JSON.stringify(expected));
     if(!valid||fs.readFileSync(0,'utf8')!==${JSON.stringify(message)})process.exit(2);
     if(args.includes('-o'))fs.writeFileSync(args[args.indexOf('-o')+1],'ok');else fs.writeSync(1,'ok');
   `)
   assert.equal(await ask(engine,f,passage,'Why?',new AbortController().signal,context),'ok')
 }
})

test('backfill preserves old marks, opened date and explicit field overrides during lookup',t=>{
 const root=temp(t),db=library(root),paper=db.import(Buffer.from('%PDF-v1'),'arXiv 2301.01234v2')
 const filename=path.join(root,paper.id+'.json')
 const old={id:paper.id,title:paper.title,opened:123,page:4,zoom:1.6,offset:.1,marks:[{id:'m',chat:[],note:'passage note'}]}
 fs.writeFileSync(filename,JSON.stringify(old))
 const [row]=db.list()
 assert.equal(row.arxiv,'2301.01234v2')
 assert.equal(row.metadataState,'pending')
 assert.equal(row.year,null)
 assert.ok(!('marks' in row))
 db.edit(paper.id,{title:'My title',rating:4,tags:['planning','diffusion','planning'],remark:'whole paper'})
 const fields={title:'Published title',authors:['A','B'],year:2023}
 db.enrich(paper.id,row.arxiv,row.arxiv,fields,'ready',Object.keys(fields))
 db.enrich(paper.id,row.arxiv,row.arxiv,{title:'Embedded title',authors:['Short list'],year:2024},'failed')
 const saved=library(root).read(paper.id)
 assert.equal(saved.title,'My title');assert.deepEqual(saved.authors,['A','B']);assert.equal(saved.year,2023)
 assert.equal(saved.opened,123);assert.equal(saved.page,4);assert.deepEqual(saved.marks,old.marks)
 assert.equal(saved.rating,4);assert.equal(saved.remark,'whole paper');assert.deepEqual(saved.tags,['planning','diffusion'])
 db.edit(paper.id,{year:null,rating:0})
 db.enrich(paper.id,row.arxiv,row.arxiv,fields,'ready',Object.keys(fields))
 assert.equal(db.read(paper.id).year,null);assert.equal(db.read(paper.id).rating,0)
 assert.throws(()=>db.edit(paper.id,{rating:6}))
})
test('cross-source duplicates merge, stale lookups cannot override a new identifier and revisions stay separate',t=>{
 const db=library(temp(t)),bytes=Buffer.from('%PDF-duplicate')
 const local=db.import(bytes,'download')
 db.edit(local.id,{rating:5,remark:'important'})
 const remote=db.import(bytes,'arXiv 2401.01234v1','2401.01234v1')
 assert.equal(remote.id,local.id);assert.equal(remote.source,'arxiv')
 const stale=db.enrich(local.id,'','',{},'partial')
 assert.equal(stale.arxiv,'2401.01234v1');assert.equal(stale.metadataState,'pending')
 db.enrich(remote.id,remote.arxiv,remote.arxiv,{title:'A real title'},'partial')
 const version2=db.import(Buffer.from('%PDF-other'),'arXiv 2401.01234v2','2401.01234v2')
 assert.notEqual(version2.id,remote.id);assert.equal(db.list().length,2)
 assert.equal(db.read(local.id).rating,5);assert.equal(db.read(local.id).remark,'important')
})
