// 홈 2단계: 나의 오늘(로그인 시 내 관심 대학·최근 시험)과 최근 업데이트(공개 자료 현황·최신 브리핑).
// 읽기 전용이다. 합격 가능성이나 환산점수는 계산하지 않는다.
import {node} from './release-data.js?v=notice18';
const fmt=d=>{const t=new Date(d);return isNaN(t)?'':t.toLocaleDateString('ko-KR',{year:'numeric',month:'long',day:'numeric'});};
export function setupHome(db){
  const wrap=node('section',undefined,'home-today');wrap.setAttribute('aria-label','오늘의 요약');
  const mine=node('article',undefined,'today-card today-mine'),news=node('article',undefined,'today-card today-news');
  mine.append(node('h3','나의 오늘'));news.append(node('h3','최근 업데이트'));
  const mineBody=node('div',undefined,'today-body'),newsBody=node('div',undefined,'today-body');mine.append(mineBody);news.append(newsBody);wrap.append(mine,news);
  let tries=0;(function place(){const home=document.getElementById('dashboard'),after=home?.querySelector('.welcome');if(after){after.after(wrap);return;}if(++tries<50)setTimeout(place,100);})();
  const link=(href,text)=>{const a=node('a',text,'today-link');a.href=href;return a;};
  const line=(label,value)=>{const p=node('p',undefined,'today-line');p.append(node('span',label,'today-label'),node('strong',value));return p;};
  let token=0;
  async function loadMine(user){
    const t=++token;mineBody.replaceChildren();
    if(!user?.id){mineBody.append(node('p','로그인하면 관심 대학과 최근 시험을 여기서 바로 볼 수 있어요.','today-empty'),link('#my-page','로그인하기 →'));return;}
    mineBody.append(node('p','불러오는 중…','today-empty'));
    const safe=async f=>{try{return await f();}catch{return {error:true};}};
    const [fav,exam]=await Promise.all([
      safe(()=>db.from('edu_favorites').select('university,unit').eq('user_id',user.id).order('admission_year',{ascending:false})),
      safe(()=>db.from('edu_exams').select('title,exam_date').eq('user_id',user.id).order('exam_date',{ascending:false}).limit(1))
    ]);
    if(t!==token)return;mineBody.replaceChildren();
    if(fav.error&&exam.error){mineBody.append(node('p','지금은 내 정보를 불러오지 못했어요.','today-empty'));return;}
    const all=(fav.data||[]).map(r=>r.unit?`${r.university} ${r.unit}`:r.university),names=all.slice(0,3);
    mineBody.append(line('관심 대학',names.length?names.join(', ')+(all.length>3?` 외 ${all.length-3}곳`:''):'아직 없어요'));
    const e=exam.data?.[0];mineBody.append(line('최근 시험',e?`${e.title||'모의고사'}${e.exam_date?' · '+fmt(e.exam_date):''}`:'아직 기록이 없어요'));
    const acts=node('div',undefined,'today-actions');acts.append(link('#universities','목표 대학 →'),link('#analysis','성적 분석 →'));if(!e)acts.prepend(link('#scores','성적 기록 →'));mineBody.append(acts);
  }
  async function loadNews(){
    newsBody.replaceChildren(node('p','불러오는 중…','today-empty'));
    const safe=async f=>{try{return await f();}catch{return {error:true};}};
    const [st,br]=await Promise.all([safe(()=>db.rpc('edu_public_admission_stats',{p_year:2028})),safe(()=>db.rpc('edu_public_search_briefings',{p_query:'',p_admission_year:null,p_university:'',p_limit:1,p_offset:0}))]);
    newsBody.replaceChildren();
    const s=st.data;
    if(!st.error&&s){
      if(s.last_updated)newsBody.append(line('입시자료 갱신',fmt(s.last_updated)));
      if(Number.isFinite(s.programs)&&Number.isFinite(s.universities))newsBody.append(line('2028 공개 자료',`대학·캠퍼스 ${s.universities.toLocaleString('ko-KR')}곳 · 전형 ${s.programs.toLocaleString('ko-KR')}건`));
    }
    const b=br.data?.records?.[0];
    newsBody.append(line('주간 브리핑',b?`${b.title}${b.week_start?' ('+fmt(b.week_start)+' 주)':''}`:'이번 주 브리핑 준비 중'));
    const acts=node('div',undefined,'today-actions');acts.append(link('#admissions','입시정보 →'),link('#briefings','브리핑 →'));newsBody.append(acts);
  }
  loadNews();loadMine(null);
  return {setUser:loadMine};
}
