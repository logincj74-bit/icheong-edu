// 원장 전용: 원문 대조를 마친 입결 파일(JSON 배열)을 비공개 초안으로 넣는다.
// 서버 함수 edu_admin_import_results 가 권한·중복·형식을 검사하고, 기존 자료는 덮어쓰지 않는다.
import {node,resultBox,unavailable} from './release-data.js?v=cmp105';

export const CHUNK=200;
export function parseResultsFile(text){
 let rows;
 try{rows=JSON.parse(text);}catch{throw Error('파일을 읽지 못했습니다. 받은 입결 파일(.json)을 그대로 골라 주세요.');}
 if(!Array.isArray(rows)||!rows.length||rows.some(r=>!r||typeof r!=='object'||!r.university||!r.result_year||!r.unit))throw Error('입결 파일 형식이 아닙니다.');
 return rows;
}
export function summarize(rows){
 const map=new Map();
 for(const r of rows){const k=r.university;map.set(k,(map.get(k)||0)+1);}
 return [...map].map(([name,count])=>({name,count}));
}
// 나누어 보낸다. 한 묶음이 실패하면 멈추고, 다시 실행하면 이미 들어간 행은 '동일'로 건너뛴다.
export async function sendRows(call,rows,dryRun,progress=()=>{}){
 const total={created:0,unchanged:0,conflict:0,errors:[],conflicts:[],done:0};
 for(let at=0;at<rows.length;at+=CHUNK){
  const {data,error}=await call(rows.slice(at,at+CHUNK),dryRun);
  if(error)throw Object.assign(Error(error.message||'server'),{code:error.code,total});
  if(!data||!['invalid',dryRun?'dry_run':'ok'].includes(data.status))throw Object.assign(Error('response'),{total});
  for(const k of ['created','unchanged','conflict'])total[k]+=data.counts?.[k]||0;
  total.errors.push(...(data.errors||[]).map(e=>({...e,row:at+e.row})));
  total.conflicts.push(...(data.conflicts||[]).map(e=>({...e,row:at+e.row})));
  if(data.status==='invalid'&&!dryRun)break;
  total.done=Math.min(at+CHUNK,rows.length);progress(total.done,rows.length);
 }
 return total;
}

export function setupResultsImport(db,section){
 const panel=node('details',undefined,'content-record');panel.id='resultsImport';panel.hidden=true;
 const label=node('label','입결 파일 고르기'),file=node('input');file.type='file';file.accept='.json,application/json';file.id='resultsFile';label.append(file);
 const apply=node('button','비공개 초안으로 넣기');apply.type='button';apply.disabled=true;
 panel.append(node('summary','입결 파일 넣기'),node('p','원문 대조를 마친 입결 파일을 고르면 먼저 확인만 합니다. 넣은 자료는 비공개 초안이라 회원에게 보이지 않으며, 이미 있는 자료는 바꾸지 않습니다.'),label,apply);
 const output=resultBox(panel,'resultsImportStatus');section.append(panel);
 let sequence=0,rows=null;
 const call=(p_rows,p_dry_run)=>db.rpc('edu_admin_import_results',{p_rows,p_dry_run});
 const say=(...lines)=>output.replaceChildren(...lines.map(t=>node('p',t)));
 const counts=t=>`새로 넣을 자료 ${t.created}행 · 이미 같은 자료 ${t.unchanged}행 · 기존과 값이 달라 건너뛸 자료 ${t.conflict}행`;
 const problems=t=>[...t.errors.slice(0,5).map(e=>`${e.row}행 오류: ${e.message}`),...t.conflicts.slice(0,5).map(c=>`값이 다름: ${c.key}`)];
 const failed=e=>unavailable(e)?'이 기능은 서버 적용 준비 중입니다.':e.code==='42501'?'원장 권한을 확인하세요.':'연결이 끊겨 끝까지 확인하지 못했습니다.';
 file.onchange=async()=>{
  const current=++sequence;rows=null;apply.disabled=true;output.replaceChildren();
  if(!file.files[0])return;
  try{
   const parsed=parseResultsFile(await file.files[0].text());
   if(current!==sequence)return;
   say('파일을 확인하고 있습니다.');
   const t=await sendRows(call,parsed,true,(done,all)=>{if(current===sequence)say(`확인 중 ${done} / ${all}행`);});
   if(current!==sequence)return;
   const list=summarize(parsed).map(u=>`${u.name} ${u.count}행`).join(' · ');
   if(t.errors.length){say(`오류 ${t.errors.length}건이 있어 넣을 수 없습니다. 저장된 자료는 없습니다.`,...problems(t));return;}
   say(`확인을 마쳤습니다. 아직 저장된 자료는 없습니다.`,counts(t),list,...problems(t));
   rows=parsed;apply.disabled=t.created===0;
  }catch(e){if(current===sequence)say(e.total?failed(e):e.message,'저장된 자료는 없습니다. 파일을 다시 골라 주세요.');}
 };
 apply.onclick=async()=>{
  if(!rows||!confirm(`입결 ${rows.length}행을 비공개 초안으로 넣을까요?`))return;
  const current=++sequence,sending=rows;rows=null;apply.disabled=file.disabled=true;
  try{
   const t=await sendRows(call,sending,false,(done,all)=>{if(current===sequence)say(`넣는 중 ${done} / ${all}행 — 화면을 닫지 마세요.`);});
   if(current!==sequence)return;
   if(t.errors.length)say(`${t.done}행까지 처리하고 멈췄습니다.`,...problems(t));
   else say('모두 넣었습니다. 회원에게는 아직 보이지 않습니다.',`새로 넣은 자료 ${t.created}행 · 이미 같은 자료 ${t.unchanged}행 · 건너뛴 자료 ${t.conflict}행`,...problems(t));
  }catch(e){if(current===sequence)say(failed(e),`${e.total?.done||0}행까지 처리했습니다. 같은 파일을 다시 고르면 남은 자료만 이어서 넣습니다.`);}
  finally{if(current===sequence){file.disabled=false;file.value='';}}
 };
 return {show(){panel.hidden=false;},reset(){sequence++;rows=null;file.value='';file.disabled=false;apply.disabled=true;output.replaceChildren();panel.open=false;panel.hidden=true;}};
}
