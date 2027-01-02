// 내 목표: 한 줄로 추가하고, 1·2·3을 눌러 순위를 정하고, ✕로 지운다.
// 기존 표 두 개(edu_target_universities, edu_favorites)를 그대로 쓰며 DB 구조는 바꾸지 않는다.
import {node} from './release-data.js?v=cmp125';
const YEAR=2028;
// 받침에 맞춰 '을/를'
const eul=w=>{const c=String(w).trim().slice(-1).charCodeAt(0);return w+(c>=0xAC00&&c<=0xD7A3&&(c-0xAC00)%28?'을':'를');};
const ROUND={susi:'수시',jeongsi:'정시'};

// "전북대 의예과" → {university:'전북대', department:'의예과'}
export function splitGoal(text){
  const words=String(text||'').trim().split(/\s+/).filter(Boolean);if(!words.length)return null;
  const i=words.findIndex(w=>/(대|대학|대학교)$/.test(w)&&!/^(의|치|한의|약|수의|간호)대$/.test(w));
  if(i<0)return {university:words.join(' '),department:null};
  const rest=words.filter((_,j)=>j!==i).join(' ');return {university:words[i],department:rest||null};
}

export function setupGoals(db,parent){
  // 예전 입력 화면(전형·메모·학년도)은 '자세히' 안으로 접어 둔다.
  const adv=node('details',undefined,'goals-advanced');adv.append(node('summary','자세히 입력·편집 (전형·메모·학년도)'));
  for(const el of [...parent.children]){if(/^H[12]$/.test(el.tagName))continue;adv.append(el);}
  const box=node('section',undefined,'goals-easy');
  box.append(node('p','대학과 학과를 한 줄로 적고 추가를 누르세요. 숫자를 누르면 1·2·3순위가 정해져요.','goals-hint'));
  const form=node('form',undefined,'goals-add');form.id='goalQuick';
  const input=node('input');input.id='goalInput';input.type='search';input.maxLength=100;input.placeholder='예: 전북대 의예과';input.setAttribute('aria-label','추가할 대학과 학과');
  const addBtn=node('button','추가');addBtn.type='submit';form.append(input,addBtn);
  const status=node('p',undefined,'goals-status');status.setAttribute('role','status');
  const list=node('div',undefined,'goals-list');list.id='goalList';
  box.append(form,status,list);
  const h=parent.querySelector('h2,h1');if(h)h.after(box,adv);else parent.prepend(box,adv);

  let user=null,token=0,busy=false,items=[];
  const say=t=>{status.textContent=t||'';};
  const changed=()=>{document.dispatchEvent(new CustomEvent('edu:plans-changed'));document.dispatchEvent(new CustomEvent('edu:favorites-changed'));document.dispatchEvent(new CustomEvent('edu:goals-changed'));};

  async function load(){
    const t=++token;list.replaceChildren();
    if(!user?.id){form.hidden=true;list.append(node('p','로그인하면 목표 대학을 저장할 수 있어요.','today-empty'));const a=node('a','로그인하기 →','today-link');a.href='#my-page';list.append(a);return;}
    form.hidden=false;list.append(node('p','불러오는 중…','today-empty'));
    const safe=async f=>{try{return await f();}catch{return {error:true};}};
    const [tg,fv]=await Promise.all([
      safe(()=>db.from('edu_target_universities').select('id,university,university_id,department,program_type,admission_year,priority,note,updated_at').eq('user_id',user.id).order('admission_year').order('priority',{nullsFirst:false})),
      safe(()=>db.from('edu_favorites').select('id,university,admission_year,unit,round,program_name').eq('user_id',user.id).order('admission_year',{ascending:false}))]);
    if(t!==token)return;list.replaceChildren();
    if(tg.error&&fv.error){list.append(node('p','내 목표를 불러오지 못했어요. 잠시 후 다시 열어 주세요.','today-empty'));return;}
    const seen=new Set();items=[];
    for(const r of tg.data||[]){const k=r.university+'|'+(r.department||'')+'|'+r.admission_year;seen.add(k);items.push({kind:'target',row:r,rank:r.priority||null,year:r.admission_year,university:r.university,title:[r.university,r.department].filter(Boolean).join(' '),sub:''});}
    for(const r of fv.data||[]){const k=r.university+'|'+(r.program_name?'':(r.unit||''))+'|'+r.admission_year;if(!r.program_name&&seen.has(k))continue;seen.add(k);
      items.push({kind:'fav',row:r,rank:null,year:r.admission_year,university:r.university,title:[r.university,r.unit].filter(Boolean).join(' '),sub:r.program_name?[ROUND[r.round],r.program_name].filter(Boolean).join(' · '):''});}
    items.sort((a,b)=>(a.rank||9)-(b.rank||9));
    if(!items.length){list.append(node('p','아직 저장한 목표가 없어요. 위에 적거나, 찾기에서 ☆를 누르세요.','today-empty'));return;}
    for(const it of items)list.append(card(it));
    compare(t);
  }

  // 참고 비교: 내 최근 모의고사와 작년 입결을 나란히 보여 준다(판정·확률·환산 계산 없음).
  // 입결은 원장 전용 함수로만 읽히므로 그 밖의 계정에는 '상담에서 확인' 안내만 보인다.
  const SHOW=['국어','수학','영어','탐구 1','탐구 2'];
  const fmtN=v=>v==null?'':String(Number(v));
  async function compare(t){
    const safe=async f=>{try{return await f();}catch{return {error:true};}};
    const ex=await safe(()=>db.from('edu_exams').select('id,exam_date,title').eq('user_id',user.id).order('exam_date',{ascending:false}).limit(1));
    let mine='';
    if(Array.isArray(ex.data)&&ex.data[0]){const e=ex.data[0];const sc=await safe(()=>db.from('edu_scores').select('subject,percentile,grade').eq('exam_id',e.id).eq('user_id',user.id));
      const parts=(Array.isArray(sc.data)?sc.data:[]).filter(r=>SHOW.includes(r.subject)).sort((a,b)=>SHOW.indexOf(a.subject)-SHOW.indexOf(b.subject)).map(r=>`${r.subject} ${r.percentile!=null?'백분위 '+fmtN(r.percentile):r.grade!=null?fmtN(r.grade)+'등급':'-'}`);
      if(parts.length)mine=`내 최근 모의고사(${e.title||e.exam_date}): ${parts.join(' · ')}`;}
    if(t!==token)return;
    const cache=new Map();
    for(const it of items){if(t!==token)return;const ref=it.ref;if(!ref)continue;ref.replaceChildren();
      const dep=it.kind==='target'?it.row.department:it.row.unit;
      let rows=cache.get(it.university);if(rows===undefined){const acc=await import('./release-access.js?v=cmp125').catch(()=>null);const r=acc?await acc.loadResults(db,it.university).catch(()=>({rows:null})):{rows:null};rows=r.rows;cache.set(it.university,rows);}
      if(t!==token)return;
      const lines=[];
      if(rows&&dep){const key=String(dep).replace(/\s/g,'');const hit=rows.filter(r=>String(r.unit||'').replace(/\s/g,'').includes(key));
        const latest=Math.max(0,...hit.map(r=>r.result_year||0));
        for(const r of hit.filter(r=>r.result_year===latest)){const cut=r.final_cut_70??r.final_cut_50;if(cut==null)continue;
          lines.push(`${latest} ${r.round==='jeongsi'?'정시':'수시'} ${r.program_name||''}: ${r.final_cut_70!=null?'70% 컷':'50% 컷'} ${fmtN(cut)}${r.round==='jeongsi'?'(환산점수)':'등급'}${r.competition_rate!=null?' · 경쟁률 '+fmtN(r.competition_rate):''}`);}}
      if(!mine&&!lines.length&&rows)continue;
      ref.append(node('strong','참고: 내 성적과 작년 입결'));
      ref.append(node('p',mine||'모의고사 성적을 입력하면 여기에 함께 보여요.'));
      if(rows===null)ref.append(node('p','작년 입결(합격선·충원·수시이월)은 유료 상담 회원에게 상담 기간에만 보여요.'));
      else if(!dep)ref.append(node('p','학과를 정하면 그 학과의 작년 입결이 보여요.'));
      else if(!lines.length)ref.append(node('p','아직 이 학과의 입결 자료가 없어요.'));
      else{const ul=node('ul');for(const l of lines.slice(0,4))ul.append(node('li',l));ref.append(ul);ref.append(node('small','대학마다 점수 기준이 달라 직접 비교·판정하지 않아요. 합격 가능성은 상담에서 함께 봐요.'));}
      ref.hidden=false;}
  }
  function card(it){
    const c=node('article',undefined,'goal-item'+(it.rank===1?' first':''));
    const head=node('div',undefined,'goal-item-head');const t=node('div',undefined,'goal-item-text');
    t.append(node('strong',it.title));const meta=[it.rank?it.rank+'순위':'관심',it.year&&it.year!==YEAR?it.year+'학년도':'',it.sub].filter(Boolean).join(' · ');t.append(node('small',meta));
    const del=node('button','✕','goal-del');del.type='button';del.setAttribute('aria-label',it.title+' 목표에서 빼기');del.onclick=()=>remove(it);
    head.append(t,del);c.append(head);
    const ranks=node('div',undefined,'goal-ranks');ranks.setAttribute('role','group');ranks.setAttribute('aria-label','순위 정하기');
    for(const p of [1,2,3]){const b=node('button',p+'순위','goal-rank-btn');b.type='button';b.setAttribute('aria-pressed',String(it.rank===p));b.onclick=()=>setRank(it,p);ranks.append(b);}
    const open=node('button','입시정보·입결 보기 →','goal-open');open.type='button';open.onclick=()=>window.EduOpenUniversity?.(it.university,'results');
    const ref=node('div',undefined,'goal-ref');ref.hidden=true;it.ref=ref;
    c.append(ranks,ref,open);return c;
  }

  async function run(work,done){if(busy)return;busy=true;say('저장 중…');try{const msg=await work();say(msg||done);changed();await load();}catch(e){say(e?.message==='exists'?'이미 내 목표에 있어요.':'저장하지 못했어요. 연결을 확인하고 다시 시도해 주세요.');}finally{busy=false;}}
  const must=r=>{if(r?.error){if(r.error.code==='23505')throw Error('exists');throw r.error;}return r;};
  const upd=(id,v)=>db.from('edu_target_universities').update(v).eq('id',id).eq('user_id',user.id).select('id').maybeSingle();

  function setRank(it,p){
    run(async()=>{
      const year=it.year||YEAR;
      if(it.kind==='target'&&it.rank===p){must(await upd(it.row.id,{priority:null}));return '순위를 풀었어요.';}
      const other=items.find(x=>x.kind==='target'&&x!==it&&x.year===year&&x.rank===p);
      if(other)must(await upd(other.row.id,{priority:null}));
      if(it.kind==='target'){must(await upd(it.row.id,{priority:p}));if(other&&it.rank)must(await upd(other.row.id,{priority:it.rank}));}
      else{const r=it.row;must(await db.from('edu_target_universities').insert({university:r.university,department:r.program_name?null:(r.unit||null),admission_year:year,priority:p,program_type:null}).select('id').maybeSingle());
        if(!r.program_name)must(await db.from('edu_favorites').delete().eq('id',r.id).eq('user_id',user.id));}
      return `${eul(it.title)} ${p}순위로 정했어요.`;
    });
  }
  function remove(it){
    if(!confirm(`${eul(it.title)} 내 목표에서 뺄까요?`))return;
    run(async()=>{const table=it.kind==='target'?'edu_target_universities':'edu_favorites';must(await db.from(table).delete().eq('id',it.row.id).eq('user_id',user.id));return '내 목표에서 뺐어요.';});
  }
  form.onsubmit=e=>{e.preventDefault();const g=splitGoal(input.value);if(!g||!user?.id){say('대학 이름을 적어 주세요. 예: 전북대 의예과');return;}
    run(async()=>{const u=await window.EduResolveUniversity?.(g.university).catch(()=>null);const name=u?.name||g.university;
      let q=db.from('edu_target_universities').select('id').eq('user_id',user.id).eq('university',name).eq('admission_year',YEAR);q=g.department?q.eq('department',g.department):q.is('department',null);
      const ex=await q.limit(1);if(!ex.error&&ex.data?.length)throw Error('exists');
      const used=new Set(items.filter(x=>x.kind==='target'&&x.year===YEAR&&x.rank).map(x=>x.rank));const free=[1,2,3].find(p=>!used.has(p))||null;
      must(await db.from('edu_target_universities').insert({university:name,university_id:u?.id||null,department:g.department,admission_year:YEAR,priority:free,program_type:null}).select('id').maybeSingle());
      input.value='';return `${eul([name,g.department].filter(Boolean).join(' '))} ${free?free+'순위로 ':''}추가했어요.`;});};

  document.addEventListener('edu:auth',e=>{if((e.detail?.id||null)===(user?.id||null))return;user=e.detail||null;load();});
  document.addEventListener('edu:screen',e=>{if(e.detail==='universities'&&!busy)load();});
  document.addEventListener('edu:plans-changed',()=>{if(!busy)load();});
  db.auth.getUser().then(r=>{user=r.data?.user||null;load();}).catch(()=>load());
}
