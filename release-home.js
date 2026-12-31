// 홈: 오늘 볼 것만 — 수능 D-day, 내 목표(최대 3), 최근 성적, 이번 주 브리핑 1편.
// 읽기 전용이다. 합격 가능성이나 환산점수는 계산하지 않는다.
import {node} from './release-data.js?v=cmp116';
const CSAT={date:'2027-11-18',label:'2028 수능'};
const fmt=d=>{const t=new Date(d);return isNaN(t)?'':t.toLocaleDateString('ko-KR',{month:'long',day:'numeric'});};
function dday(iso){const t=new Date(iso+'T00:00:00+09:00'),now=new Date(Date.now()+9*3600e3);const today=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate())-9*3600e3;const n=Math.round((t-today)/864e5);return n>0?'D-'+n:n===0?'D-day':'';}
export function setupHome(db){
  const wrap=node('section',undefined,'home-today');wrap.setAttribute('aria-label','오늘 볼 것');
  const mine=node('article',undefined,'today-card today-mine'),news=node('article',undefined,'today-card today-news');
  const mineHead=node('div',undefined,'today-head');mineHead.append(node('h3','내 목표'));const all=node('a','전체 보기','today-link');all.href='#universities';mineHead.append(all);
  const mineBody=node('div',undefined,'today-body'),newsBody=node('div',undefined,'today-body');
  const newsHead=node('div',undefined,'today-head'),acts=node('div',undefined,'today-actions');const older=node('a','지난 브리핑','today-link');older.href='#briefings';acts.append(older);newsHead.append(node('h3','이번 주 입시 브리핑'),acts);
  mine.append(mineHead,mineBody);news.append(newsHead,newsBody);
  const scores=node('article',undefined,'today-card today-scores'),scoreHead=node('div',undefined,'today-head'),scoreBody=node('div',undefined,'today-body');
  const scoreLink=node('a','성적 입력','today-link');scoreLink.href='#scores';scoreHead.append(node('h3','최근 성적'),scoreLink);scores.append(scoreHead,scoreBody);
  const csat=node('a',undefined,'today-dday');csat.href='#calendar';
  wrap.append(mine,scores,news);
  let viewer=null,shown='home';
  let tries=0;(function place(){const home=document.getElementById('dashboard'),after=home?.querySelector('.welcome');if(after){after.after(wrap);after.querySelector('.welcome-head')?.append(csat);return;}if(++tries<50)setTimeout(place,100);})();
  const link=(href,text,cls='today-link')=>{const a=node('a',text,cls);a.href=href;return a;};
  const goal=(rank,title,sub,query,uni,del)=>{const w=node('div',undefined,'goal-row');const a=node('a',undefined,'goal-card');a.href='#admissions';
    a.append(node('span',rank?String(rank):'☆','goal-rank'+(rank===1?' first':'')));const t=node('span',undefined,'goal-text');t.append(node('strong',title),node('small',sub||' '));a.append(t);
    a.onclick=e=>{e.preventDefault();if(window.EduOpenUniversity){window.EduOpenUniversity(uni,'results');return;}const f=document.querySelector('.home-search'),i=document.getElementById('homeSearch');if(f&&i){i.value=query;f.requestSubmit?f.requestSubmit():f.dispatchEvent(new Event('submit',{cancelable:true}));}};
    const x=node('button','✕','goal-del');x.type='button';x.setAttribute('aria-label',title+' 목표에서 빼기');x.onclick=async()=>{if(!confirm(`'${title}' 목표를 지울까요?`))return;x.disabled=true;try{const r=await del();if(r?.error)throw r.error;document.dispatchEvent(new CustomEvent('edu:plans-changed'));document.dispatchEvent(new CustomEvent('edu:favorites-changed'));loadMine(current);}catch{x.disabled=false;alert('지우지 못했어요. 다시 시도해 주세요.');}};
    w.append(a,x);return w;};
  let current=null;
  let token=0;
  async function loadMine(user){
    const t=++token;current=user;mineBody.replaceChildren();
    if(!user?.id){mineBody.append(node('p','로그인하면 내 목표 대학이 여기에 보여요.','today-empty'),link('#my-page','로그인하기 →'));return;}
    mineBody.append(node('p','불러오는 중…','today-empty'));
    const safe=async f=>{try{return await f();}catch{return {error:true};}};
    const [plan,fav]=await Promise.all([
      safe(()=>db.from('edu_target_universities').select('id,university,department,priority').eq('user_id',user.id).order('priority',{ascending:true,nullsFirst:false})),
      safe(()=>db.from('edu_favorites').select('id,university,unit,program_name').eq('user_id',user.id).order('admission_year',{ascending:false}))
    ]);
    if(t!==token)return;mineBody.replaceChildren();
    if(plan.error&&fav.error){mineBody.append(node('p','지금은 내 목표를 불러오지 못했어요.','today-empty'));return;}
    const seen=new Set(),rows=[];
    for(const r of plan.data||[]){const k=r.university+'|'+(r.department||'');if(seen.has(k))continue;seen.add(k);rows.push({rank:r.priority||null,title:[r.university,r.department].filter(Boolean).join(' '),sub:r.priority?r.priority+'순위':'관심',q:r.department||r.university,uni:r.university,del:()=>db.from('edu_target_universities').delete().eq('id',r.id).eq('user_id',user.id)});}
    for(const r of fav.data||[]){const k=r.university+'|'+(r.unit||'');if(seen.has(k))continue;seen.add(k);rows.push({rank:null,title:[r.university,r.unit].filter(Boolean).join(' '),sub:r.program_name||'관심',q:r.unit||r.university,uni:r.university,del:()=>db.from('edu_favorites').delete().eq('id',r.id).eq('user_id',user.id)});}
    if(!rows.length){mineBody.append(node('p','입시정보에서 ☆를 누르면 여기에 모여요.','today-empty'),link('#admissions','대학·학과 찾기 →'));return;}
    rows.sort((a,b)=>(a.rank||9)-(b.rank||9));for(const r of rows.slice(0,3))mineBody.append(goal(r.rank,r.title,r.sub,r.q,r.uni,r.del));
    if(rows.length>3)mineBody.append(node('p',`외 ${rows.length-3}곳`,'today-empty'));
  }
  const SUBJECTS=['국어','수학','영어','탐구 1','탐구 2'];
  let scoreToken=0;
  async function loadScores(user){
    const t=++scoreToken;scoreBody.replaceChildren();
    if(!user?.id){scoreBody.append(node('p','로그인하면 최근 모의고사 점수가 여기에 보여요.','today-empty'),link('#my-page','로그인하기 →'));return;}
    scoreBody.append(node('p','불러오는 중…','today-empty'));
    let exam=null,rows=[],failed=false;
    try{
      const ex=await db.from('edu_exams').select('id,exam_date,title').eq('user_id',user.id).order('exam_date',{ascending:false}).limit(1);
      if(ex.error)throw ex.error;exam=ex.data?.[0]||null;
      if(exam){const sc=await db.from('edu_scores').select('subject,percentile,grade').eq('exam_id',exam.id).eq('user_id',user.id);if(sc.error)throw sc.error;rows=sc.data||[];}
    }catch{failed=true;}
    if(t!==scoreToken)return;scoreBody.replaceChildren();
    if(failed){scoreBody.append(node('p','지금은 성적을 불러오지 못했어요.','today-empty'));return;}
    if(!exam){scoreBody.append(node('p','아직 기록한 모의고사가 없어요.','today-empty'),link('#scores','첫 성적 입력하기 →'));return;}
    scoreBody.append(node('p',[exam.title,exam.exam_date&&fmt(exam.exam_date)].filter(Boolean).join(' · '),'today-empty'));
    const list=node('ul',undefined,'today-score-list');
    for(const r of rows.filter(r=>SUBJECTS.includes(r.subject)).sort((a,b)=>SUBJECTS.indexOf(a.subject)-SUBJECTS.indexOf(b.subject))){
      const value=r.percentile!=null?'백분위 '+Number(r.percentile):r.grade!=null?Number(r.grade)+'등급':'-';
      const li=node('li');li.append(node('span',r.subject),node('strong',value));list.append(li);
    }
    scoreBody.append(list.children.length?list:node('p','이 시험에 입력한 점수가 없어요.','today-empty'),link('#analysis','성적 변화 보기 →'));
  }
  async function loadNews(){
    newsBody.replaceChildren(node('p','불러오는 중…','today-empty'));
    let b=null;try{const r=await db.rpc('edu_public_search_briefings',{p_query:'',p_admission_year:null,p_university:'',p_limit:1,p_offset:0});b=r.data?.records?.[0]||null;}catch{}
    newsBody.replaceChildren();
    if(b){const a=link('#briefings',undefined,'home-brief');a.append(node('small',b.week_start?fmt(b.week_start)+' 주':'최신호'),node('strong',b.title));newsBody.append(a);}
    else newsBody.append(node('p','이번 주 브리핑을 준비하고 있어요.','today-empty'));
  }
  const d=dday(CSAT.date);csat.replaceChildren(node('span','수능'),node('strong',d||'종료'));csat.setAttribute('aria-label',`${CSAT.label} 11월 18일 ${d||'종료'}`);
  loadNews();loadMine(null);loadScores(null);
  document.addEventListener('edu:plans-changed',()=>{if(current)loadMine(current);});
  // 성적을 저장하고 홈으로 돌아오면 새 점수가 보이게 다시 읽는다.
  document.addEventListener('edu:screen',e=>{if(e.detail==='home'&&viewer?.id&&shown!=='home')loadScores(viewer);shown=e.detail;});
  return {setUser(user){viewer=user;loadMine(user);loadScores(user);}};
}
