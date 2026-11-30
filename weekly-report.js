/* 주간업무보고: 매주 월요일 AI가 저장소에 쓴 초안을 불러와 보여주고,
 * PC에서 코닥으로 만든 HWPX(실제 한글 2024에서 열기 확인)를 내려받는다.
 * 브라우저에서 HWP를 직접 조립하는 예전 방식은 쓰지 않는다.
 */
(function(){'use strict';
const $=id=>document.getElementById(id),fields=['actual','plan','start','end','nextStart','nextEnd'];
const people=[{name:'임윤지',done:false},{name:'강석정',done:false},{name:'김지연',done:false}];
const API='https://api.github.com/repos/kangsj2667-coder/ksj95';
const token=()=>{try{return localStorage.getItem('swmc_token')||''}catch{return ''}};
let revision=1,dirty=false,draft=null,edited=false,loadIssue='';
const koreaDate=()=>Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
const offset=(date,n)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const mondayFor=date=>offset(date,-(new Date(date+'T12:00:00Z').getUTCDay()+6)%7);
const {year,month,day}=koreaDate(), expectedWeek=mondayFor(year+'-'+month+'-'+day);
function setWeek(mondayIso){['start','end','nextStart','nextEnd'].forEach((key,i)=>$(key).value=offset(mondayIso,[-7,-3,0,4][i]))}
setWeek(expectedWeek);
function snapshot(){return Object.fromEntries(fields.map(key=>[key,$(key).value]))}
function error(message=''){$('error').textContent=message;$('error').hidden=!message}
function validate(data){if(!data.actual.trim()||!data.plan.trim())throw Error('주간실적과 주간계획을 모두 작성한 뒤 검토해 주세요.');for(const key of fields.slice(2)){if(!/^\d{4}-\d{2}-\d{2}$/.test(data[key]))throw Error('보고 기간을 입력해 주세요.')}if(data.start>data.end||data.nextStart>data.nextEnd)throw Error('보고 기간의 종료일이 시작일보다 빠릅니다.');if(data.nextStart<=data.end)throw Error('차주 주간계획은 금주 주간실적 종료일 이후로 설정해 주세요.')}
async function request(_token,path,options={}){const res=await fetch(API+path,{cache:options.cache||'no-store',headers:{Authorization:'Bearer '+token(),Accept:options.raw?'application/vnd.github.raw+json':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}});if(!res.ok){const e=new Error('GitHub '+res.status);e.status=res.status;throw e}return options.raw?res.text():res.json()}
function section(markdown,name){
 const headings=Array.from(markdown.matchAll(/^ {0,3}##[ \t]+([^\r\n]+?)[ \t]*\r?$/gm));
 const aliases={'주간실적':['주간실적','금주실적','금주추진실적'],'주간계획':['주간계획','차주계획','차주추진계획'],'확인 필요':['확인필요','주요현안']};
 const index=headings.findIndex(match=>{
  const heading=match[1].replace(/^\d+[.)][ \t]*/,'').split(/[(:：]/,1)[0].replace(/[ \t]+/g,'').trim();
  return aliases[name]?.includes(heading);
 });
 if(index<0)return '';
 return markdown.slice(headings[index].index+headings[index][0].length,headings[index+1]?.index).trim();
}
function issueMessage(e){
 if(e.status===401)return 'GitHub 연결이 만료됐습니다. SW 미래체험 본부에서 다시 연결해 주세요.';
 if(e.status===403||e.status===429)return 'GitHub 접근 권한 또는 요청 한도를 확인해 주세요.';
 if(e.status===404)return '주간 초안 위치를 읽을 수 없습니다. GitHub 연결과 저장소 권한을 확인해 주세요.';
 return 'AI 초안을 불러오지 못했습니다. 잠시 후 새로고침해 주세요.';
}
function exportEdited(){
 const x=snapshot(), heading=(label,from,to)=>'## '+label+' ('+from+' ~ '+to+')';
 const content=['# 주간업무보고 · 소프트웨어(SW) 미래채움사업',heading('주간실적',x.start,x.end),x.actual.trim(),heading('주간계획',x.nextStart,x.nextEnd),x.plan.trim()].join('\n\n')+'\n';
 const url=URL.createObjectURL(new Blob([content],{type:'text/markdown;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download='주간업무보고_수정본_'+x.nextStart+'.md';document.body.appendChild(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function downloadState(){
 const d=$('download'),s=$('download-state');
 if(!token()){d.disabled=true;d.textContent='한글(HWPX) 내려받기';s.textContent='먼저 SW 미래체험 본부 화면에서 GitHub 연결을 해 주세요.';return}
 if(!draft){d.disabled=true;d.textContent='한글(HWPX) 내려받기';s.textContent=loadIssue||'AI 초안을 불러오는 중입니다.';return}
 d.disabled=false;d.textContent='한글(HWPX) 내려받기';
 s.textContent=edited?'한글은 AI 원본만 내려받습니다. 화면에서 고친 내용은 수정본 MD로 저장하세요.':draft.date+' AI 초안 · 한글 파일로 받을 수 있습니다.';
}
function render(){
 $('export-edited').disabled=!$('actual').value.trim()||!$('plan').value.trim();
 $('reviewers').replaceChildren();people.forEach((p,i)=>{const row=document.createElement('div');row.className='reviewer';const name=document.createElement('strong');name.textContent=p.name;const button=document.createElement('button');button.type='button';button.textContent=p.done?'완료':'검토';button.className=p.done?'review-done':'primary';button.disabled=p.done;button.setAttribute('aria-label',p.name+' '+(p.done?'완료':'검토'));button.onclick=()=>review(i);row.append(name,button);$('reviewers').append(row)});
 const count=people.filter(p=>p.done).length;$('review-status').textContent=count===3?'전원 검토 완료 · 3/3':'검토 중 · '+count+'/3';$('revision').textContent=draft?draft.date+' 초안 · 수정본 '+revision:'수정본 '+revision;
 downloadState();
}
function review(index){if(people[index].done)return;error();try{validate(snapshot());people[index].done=true;dirty=true;render()}catch(e){error(e.message)}}
fields.forEach(key=>$(key).addEventListener('input',()=>{revision++;dirty=true;edited=true;people.forEach(p=>p.done=false);error();render()}));
$('download').onclick=async()=>{if(!draft)return;error();const b=$('download');b.disabled=true;b.textContent='파일 확인 중…';try{await window.AIOfficeHwpx.download(token(),draft,request)}catch(e){error(e.message)}finally{downloadState()}};
$('export-edited').onclick=()=>{error();try{validate(snapshot());exportEdited()}catch(e){error(e.message)}};
$('settings-toggle').onclick=()=>{const show=$('settings').hidden;$('settings').hidden=!show;$('settings-toggle').setAttribute('aria-expanded',String(show));if(show)$('settings').scrollIntoView({behavior:'smooth',block:'start'})};
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
async function load(){
 const status=$('draft-state');
 if(!token()){status.textContent='SW 미래체험 본부 화면에서 GitHub 연결을 먼저 해 주세요. 연결하면 이 화면에 AI 초안이 자동으로 들어옵니다.';render();return}
 try{
  const week=expectedWeek, expected=week+'.md';
  const list=await request('','/contents/outputs/weekly');
  if(!Array.isArray(list))throw new Error('Invalid draft list');
  const name=list.filter(f=>(!f.type||f.type==='file')&&/^\d{4}-\d{2}-\d{2}\.md$/.test(f.name)&&f.name<=expected).map(f=>f.name).sort().pop();
  if(!name){loadIssue='내려받을 주간 초안이 없습니다.';status.textContent=week+' 주차 초안이 아직 도착하지 않았습니다.';render();return}
  const date=name.slice(0,10);
  const path='outputs/weekly/'+name,markdown=await request('','/contents/'+path,{raw:true});
  const actual=section(markdown,'주간실적'),plan=section(markdown,'주간계획');
  if(!actual||!plan){loadIssue='주간실적 또는 주간계획 항목을 인식하지 못했습니다.';status.textContent=date+' 초안의 형식을 확인해 주세요.';render();return}
  draft={path,markdown,title:'주간업무보고',date};
  if(!edited){$('actual').value=actual;$('plan').value=plan;setWeek(date)}
  const check=section(markdown,'확인 필요');$('check').textContent=check;$('check-box').hidden=!check;
  status.textContent=(name===expected?date+' 주차 AI 초안을 불러왔습니다.':week+' 주차 초안이 아직 없습니다. 대신 '+date+' 주차의 이전 초안을 표시합니다.')+(edited?' 입력 중인 수정본은 덮어쓰지 않았습니다.':'');
 }catch(e){loadIssue='한글 원본을 사용할 수 없습니다.';status.textContent=issueMessage(e)}
 render();
}
render();load();
})();
