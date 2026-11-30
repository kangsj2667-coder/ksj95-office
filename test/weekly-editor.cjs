const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const src=readFileSync('weekly-report.js','utf8');
const html=readFileSync('weekly-report.html','utf8');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
const words=n=>String.fromCharCode(...n);
const actual=words([51452,44036,49892,51201]),plan=words([51452,44036,44228,54925]);
const md='## '+actual+'\r\n\r\n| school | people |\r\n| --- | --- |\r\n|  |  |\r\n\r\n## '+plan+'\r\n\r\n- Test plan.\r\n';
function h({names=[],markdown=md,code=200,token='test'}={}){
 const el=()=>({value:'',hidden:false,textContent:'',children:[],events:{},append(x){this.children.push(x)},appendChild(x){this.children.push(x)},replaceChildren(){this.children=[]},setAttribute(){},addEventListener(k,v){this.events[k]=v},click(){this.clicked=true},remove(){}});
 const nodes=Object.fromEntries(ids.map(id=>[id,el()]));
 const body=el(), gets=[], blobs=[];
 const now=new Date('2026-11-29T15:01:00Z');
 class Fixed extends Date{constructor(...args){super(...(args.length?args:[now]))}}
 const context={Date:Fixed,Intl,Blob,URL:{createObjectURL(b){blobs.push(b);return 'blob:test'},revokeObjectURL(){}},setTimeout(){},document:{getElementById:id=>nodes[id],createElement:el,body},localStorage:{getItem:()=>token},window:{addEventListener(){}},fetch:async(path)=>{
  gets.push(path);
  const raw=!path.endsWith('/weekly');
  return {ok:code===200,status:code,json:async()=>names.map(name=>({name,type:'file'})),text:async()=>markdown};
 }};
 vm.runInNewContext(src,context);
 return {nodes,gets,blobs,body};
}
const wait=()=>new Promise(setImmediate);
(async()=>{
 const x=h({names:['2026-11-23.md','2026-11-30.md','2026-12-07.md']});await wait();
 assert.equal(x.nodes.nextStart.value,'2026-11-30');assert.equal(x.nodes.start.value,'2026-11-23');assert(x.gets[1].endsWith('/2026-11-30.md'));assert.match(x.nodes.actual.value,/\|  \|  \|/);
 x.nodes.actual.value='manually edited';x.nodes.actual.events.input();x.nodes['export-edited'].onclick();
 assert.match(await x.blobs[0].text(),/manually edited/);
 const waiting=h({names:['2026-11-23.md']});await wait();
 assert.match(waiting.nodes['draft-state'].textContent,/2026-11-30.*2026-11-23/);assert.equal(waiting.nodes.nextStart.value,'2026-11-23');
 const errors=h({code:401});await wait();
 assert.notEqual(errors.nodes['draft-state'].textContent,errors.nodes['download-state'].textContent);assert.equal(errors.nodes.download.disabled,true);
 const alternate=h({names:['2026-11-30.md'],markdown:md.replace(actual,'1. 금주 실적 (11/23 ~ 11/27)').replace(plan,'2. 차주 계획 (11/30 ~ 12/4)')});await wait();
 assert.match(alternate.nodes.actual.value,/school/);assert.match(alternate.nodes.plan.value,/Test plan/);
 const malformed=h({names:['2026-11-30.md'],markdown:'wrong'});await wait();
 assert.equal(malformed.nodes.download.disabled,true);assert.equal(malformed.nodes.actual.value,'');
 const editing=h({names:['2026-11-30.md']});editing.nodes.actual.value='typing';editing.nodes.actual.events.input();await wait();
 assert.equal(editing.nodes.actual.value,'typing');
 console.log('Weekly editor: Korea timezone, current/prior/future, blank tables, edits, export and error states');
})().catch(error=>{console.error(error);process.exitCode=1});
