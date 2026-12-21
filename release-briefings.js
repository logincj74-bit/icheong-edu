import {$,node,empty,source,safeSource,unavailable} from './release-data.js?v=unit31';

// 입시 주간 브리핑 매거진: 최신호 특집, 카드 목록(하나만 펼침), 통합 검색, 학년도·주제 필터,
// 월별 아카이브, 전체 화면 읽기, 공유 링크(?b=<id>#briefings), PDF·인쇄.
// 본문은 저장된 그대로 보여 주며, 요약·호수·주제는 본문과 제목에서 읽어 낸다(DB 변경 없음).
const TOPICS=[
 ['수시',/수시/],['정시',/정시/],['학생부교과',/학생부\s?교과|교과전형/],['학생부종합',/학생부\s?종합|종합전형|학종/],
 ['논술',/논술/],['수능최저',/수능\s?최저|최저학력/],['지역인재',/지역인재/],['지역의사',/지역의사/],
 ['의약학계열',/의예|의과대학|의대|치의|한의|약학|약대|수의/],['모집인원',/모집인원/],
 ['입시제도 변경',/입시\s?제도|대입\s?제도|제도\s?(변경|개편)|개편/],['입시 일정',/일정|원서\s?접수|합격자\s?발표/]
];
const PAGE=10;
const issueOf=(b,rank)=>{const m=/제\s*(\d+)\s*호/.exec(b.title||'');return m?Number(m[1]):rank;};
const dateText=d=>{const t=new Date(d+'T00:00:00');return isNaN(t)?'':`${t.getFullYear()}.${t.getMonth()+1}.${t.getDate()}`;};
function summaryOf(body){
 const lines=String(body||'').split('\n').map(l=>l.trim());
 let i=lines.findIndex(l=>/^\[이번 주 핵심\]/.test(l));
 const pick=[];for(let k=i>=0?i+1:0;k<lines.length&&pick.join(' ').length<170;k++){const l=lines[k];if(!l){if(pick.length)break;continue;}if(/^\[.*\]$/.test(l)){if(pick.length)break;continue;}if(i<0&&/보고 기준일|청라 독학재수학원/.test(l))continue;pick.push(l);}
 const s=pick.join(' ');return s.length>170?s.slice(0,168)+'…':s;
}
const topicsOf=b=>TOPICS.filter(([,re])=>re.test(b.body||'')).map(([t])=>t);
function renderBody(parent,body){
 let list=null;
 for(const raw of String(body||'').split('\n')){
  const l=raw.trim();if(!l){list=null;continue;}
  const h=/^\[(.+)\]$/.exec(l);
  if(h){parent.append(node('h4',h[1],'brief-section'));list=null;continue;}
  const li=/^([-•·※▶◦]|\d+[.)])\s*(.+)$/.exec(l);
  if(li&&!/^\d+\.\d/.test(l)){if(!list){list=node('ul','','brief-list');parent.append(list);}list.append(node('li',(li[1]==='※'?'※ ':'')+li[2]));continue;}
  list=null;parent.append(node('p',l));
 }
}
function sourcesOf(b){return (Array.isArray(b.source_links)?b.source_links:[]).map(s=>typeof s==='string'?{url:s,title:'공식 출처'}:{url:s?.url,title:s?.title||'공식 출처'}).filter(s=>safeSource(s.url));}

export function setupBriefings(db){
 const parent=$('briefings'),host=$('brief');
 const wrap=node('div',undefined,'brief-mag');
 wrap.append(node('p','매주 월요일, 한눈에 읽는 대학입시의 변화','brief-intro'));
 const form=node('form',undefined,'brief-search');form.setAttribute('role','search');
 const q=node('input');q.type='search';q.id='briefingSearch';q.placeholder='대학명, 전형, 키워드 (예: 전북대학교, 지역인재, 수능최저)';q.setAttribute('aria-label','브리핑 통합 검색');q.maxLength=100;
 const go=node('button','검색');const reset=node('button','초기화');reset.type='button';reset.className='alt';
 form.append(q,go,reset);
 const years=node('div',undefined,'brief-chips');years.setAttribute('aria-label','학년도');
 const topics=node('div',undefined,'brief-chips brief-topics');topics.setAttribute('aria-label','주제');
 const status=node('p','','source-note brief-status');status.setAttribute('aria-live','polite');
 const feature=node('div',undefined,'brief-feature-wrap');
 const listHead=node('div',undefined,'brief-list-head');const listTitle=node('h3','지난 브리핑');const sort=node('button','최신순');sort.type='button';sort.className='alt brief-sort';listHead.append(listTitle,sort);
 const cards=node('div',undefined,'brief-cards');const more=node('button','브리핑 더 보기');more.type='button';more.className='alt';more.hidden=true;
 const archive=node('div',undefined,'brief-archive');
 const reader=node('article',undefined,'brief-reader');reader.hidden=true;reader.id='briefingReader';
 wrap.append(form,years,topics,status,feature,listHead,cards,more,archive);
 parent.insertBefore(wrap,host);parent.insertBefore(reader,host);host.hidden=true;
 let saved=new Set(),favs=[],user=null,onlySaved=false;
 let all=[],loaded=false,loading=null,year='',topic='',term='',newest=true,shown=PAGE,openId=null,readerFrom=null,pushed=false;

 const meta=(b)=>[b.issue?`제${b.issue}호`:'',dateText(b.week_start),b.admission_year?b.admission_year+'학년도':''].filter(Boolean).join(' · ');
 function tagRow(b){const r=node('div',undefined,'brief-tags');for(const t of b.topics.slice(0,6))r.append(node('span','#'+t,'brief-tag'));return r;}
 function shareUrl(b){const u=new URL(location.href);u.search='';u.searchParams.set('b',b.id);u.hash='briefings';return u.href;}
 function actions(b){
  const row=node('div',undefined,'brief-actions');
  const read=node('button','전체 화면');read.type='button';read.onclick=e=>{e.stopPropagation();openReader(b);};
  const share=node('button','공유하기');share.type='button';share.className='alt';share.onclick=e=>{e.stopPropagation();shareBriefing(b,row);};
  const pdf=node('button','PDF·인쇄');pdf.type='button';pdf.className='alt';pdf.onclick=e=>{e.stopPropagation();printBriefing(b);};
  const save=node('button',saved.has(b.id)?'★ 보관됨':'☆ 보관하기');save.type='button';save.className='alt brief-save';save.dataset.id=b.id;save.setAttribute('aria-pressed',String(saved.has(b.id)));save.onclick=e=>{e.stopPropagation();toggleSave(b);};
  row.append(read,save,share,pdf);return row;
 }
 async function shareBriefing(b,row){
  const url=shareUrl(b),title=`이청 Edu 입시 주간 브리핑 ${b.issue?`제${b.issue}호`:''}`.trim();
  if(navigator.share){try{await navigator.share({title,text:b.title,url});return;}catch(e){if(e?.name==='AbortError')return;}}
  row.querySelector('.brief-share')?.remove();
  const box=node('div',undefined,'brief-share');
  const copy=node('button','링크 복사');copy.type='button';
  copy.onclick=async()=>{try{await navigator.clipboard.writeText(url);copy.textContent='복사했어요';}catch{const i=node('input');i.value=url;i.readOnly=true;box.append(i);i.select();copy.textContent='위 주소를 길게 눌러 복사하세요';}};
  const sms=node('a','문자로 보내기');sms.href='sms:?&body='+encodeURIComponent(`${b.title}\n${url}`);
  box.append(copy,sms,node('small','카카오톡은 휴대폰의 공유하기 메뉴에서 선택하세요.','source-note'));row.append(box);
 }
 function printBriefing(b){
  document.getElementById('briefingPrint')?.remove();
  const p=node('div',undefined);p.id='briefingPrint';
  p.append(node('p','이청(以聽) Edu · 입시 주간 브리핑','brief-print-brand'),node('h1',b.title),node('p',meta(b)));
  if(b.summary){p.append(node('h2','핵심 요약'),node('p',b.summary));}
  const body=node('div');renderBody(body,b.body);p.append(node('h2','브리핑 본문'),body);
  const src=sourcesOf(b);if(src.length){p.append(node('h2','공식 출처'));const ul=node('ul');for(const s of src)ul.append(node('li',`${s.title} — ${s.url}`));p.append(ul);}
  p.append(node('p',`이청 Edu · ${location.origin}${location.pathname} · 공식 원문을 함께 확인하세요.`,'brief-print-foot'));
  document.body.append(p);document.body.classList.add('briefing-printing');
  const done=()=>{document.body.classList.remove('briefing-printing');p.remove();removeEventListener('afterprint',done);};
  addEventListener('afterprint',done);window.print();
 }
 function fullView(parent,b){
  parent.append(node('p',meta(b),'brief-meta'),node('h3',b.title,'brief-title'));
  if(b.summary){const s=node('div',undefined,'brief-summary');s.append(node('strong','핵심 요약'),node('p',b.summary));parent.append(s);}
  parent.append(tagRow(b));
  const body=node('div',undefined,'brief-body');renderBody(body,b.body);parent.append(body);
  const unis=uniNames(b);if(unis.length){const u=node('div',undefined,'brief-unis');u.append(node('h4','이 브리핑의 대학 — 누르면 입시정보로 이동'));for(const n of unis){const a=node('button',n,'brief-uni');a.type='button';a.onclick=e=>{e.stopPropagation();openUniversity(n);};u.append(a);}parent.append(u);}
  if(isAdmin)parent.append(topicEditor(b));
  const src=sourcesOf(b);if(src.length){const s=node('div',undefined,'brief-sources');s.append(node('h4','공식 출처'));for(const x of src)source(s,x.url,x.title);parent.append(s);}
 }
 function card(b,isFeature=false){
  const c=node('article',undefined,isFeature?'brief-card brief-feature':'brief-card');c.dataset.id=b.id;
  const head=node('button',undefined,'brief-card-head');head.type='button';head.setAttribute('aria-expanded','false');
  if(isFeature)head.append(node('span','최신 브리핑','brief-badge'));
  if(isMine(b))head.append(node('span','내 목표대학 소식','brief-badge brief-mine'));
  head.append(node('span',meta(b),'brief-meta'),node('strong',b.title,'brief-title'),node('span',b.summary,'brief-card-summary'));
  c.append(head,tagRow(b));
  const detail=node('div',undefined,'brief-detail');detail.hidden=true;c.append(detail,actions(b));
  head.onclick=()=>toggle(c,b);
  return c;
 }
 function toggle(c,b){
  const opening=openId!==b.id;
  for(const other of wrap.querySelectorAll('.brief-card')){const d=other.querySelector('.brief-detail');d.hidden=true;d.replaceChildren();other.querySelector('.brief-card-head').setAttribute('aria-expanded','false');other.classList.remove('open');}
  openId=opening?b.id:null;
  if(opening){const d=c.querySelector('.brief-detail');const body=node('div',undefined,'brief-body');renderBody(body,b.body);d.append(body);const src=sourcesOf(b);if(src.length){const s=node('div',undefined,'brief-sources');s.append(node('h4','공식 출처'));for(const x of src)source(s,x.url,x.title);d.append(s);}d.hidden=false;c.classList.add('open');c.querySelector('.brief-card-head').setAttribute('aria-expanded','true');c.scrollIntoView?.({block:'nearest'});}
 }
 function openReader(b,fromLink=false){
  readerFrom=scrollY;reader.replaceChildren();
  const back=node('button','← 브리핑 목록으로');back.type='button';back.className='alt';back.onclick=()=>closeReader(true);
  reader.append(back);fullView(reader,b);reader.append(actions(b));reader.querySelector('.brief-actions button')?.remove();
  wrap.hidden=true;reader.hidden=false;scrollTo(0,0);
  if(!fromLink){const u=new URL(location.href);u.searchParams.set('b',b.id);history.pushState(history.state,'',u.href);pushed=true;}
 }
 function closeReader(viaButton){
  if(reader.hidden)return;
  if(viaButton&&pushed){pushed=false;history.back();return;}
  reader.hidden=true;wrap.hidden=false;reader.replaceChildren();
  const u=new URL(location.href);if(u.searchParams.has('b')){u.searchParams.delete('b');history.replaceState(history.state,'',u.href);}
  if(readerFrom!==null)requestAnimationFrame(()=>scrollTo(0,readerFrom));
 }
 addEventListener('popstate',()=>{if(!new URL(location.href).searchParams.has('b')){pushed=false;closeReader(false);}});

 function matches(b){
  if(year&&String(b.admission_year)!==year)return false;
  if(topic&&!b.topics.includes(topic))return false;
  if(term){const hay=`${b.title} ${b.body} ${(b.universities||[]).join(' ')} ${b.admission_year||''}학년도 ${b.topics.join(' ')} 제${b.issue}호`.toLowerCase();return term.toLowerCase().split(/\s+/).filter(Boolean).every(w=>hay.includes(w));}
  return true;
 }
 function chips(){
  years.replaceChildren();const ys=[...new Set(all.map(b=>b.admission_year).filter(Boolean))].sort((a,b)=>b-a);
  for(const [v,t] of [['','전체'],...ys.map(y=>[String(y),y+'학년도'])]){const c=node('button',t,'brief-chip');c.type='button';c.setAttribute('aria-pressed',String(year===v));c.onclick=()=>{year=v;shown=PAGE;render();};years.append(c);}
  topics.replaceChildren();
  for(const t of ['',...TOPICS.map(([x])=>x)]){const n=t?all.filter(b=>b.topics.includes(t)).length:all.length;const c=node('button',(t||'전체')+(t?` ${n}`:''),'brief-chip');c.type='button';if(t!==''&&n===0&&topic!==t)continue;c.setAttribute('aria-pressed',String(topic===t));c.onclick=()=>{topic=t;shown=PAGE;render();};topics.append(c);}
 }
 function render(){
  chips();openId=null;
  const filtered=all.filter(matches).sort((a,b)=>newest?b.week_start.localeCompare(a.week_start):a.week_start.localeCompare(b.week_start));
  const filtering=Boolean(year||topic||term||onlySaved);
  feature.replaceChildren();cards.replaceChildren();archive.replaceChildren();
  if(!all.length){empty(cards,'아직 공개된 브리핑이 없습니다. 매주 월요일에 새 브리핑이 올라옵니다.');listHead.hidden=true;more.hidden=true;status.textContent='';return;}
  const latest=[...all].sort((a,b)=>b.week_start.localeCompare(a.week_start))[0];
  let rest=filtered;
  if(!filtering){feature.append(card(latest,true));rest=filtered.filter(b=>b.id!==latest.id);}
  listTitle.textContent=onlySaved?'내 보관함':filtering?'검색 결과':'지난 브리핑';listHead.hidden=!rest.length&&!filtering;
  status.textContent=filtering?`${filtered.length}건의 브리핑을 찾았습니다.`:`공개 브리핑 ${all.length}편`;
  if(filtering&&!filtered.length){empty(cards,'조건에 맞는 브리핑이 없습니다. 검색어를 줄이거나 필터를 초기화해 보세요.');}
  for(const b of rest.slice(0,shown))cards.append(card(b));
  more.hidden=rest.length<=shown;
  // 월별 아카이브(발행일 기준)
  const groups=new Map();for(const b of filtered){const d=new Date(b.week_start+'T00:00:00');if(isNaN(d))continue;const y=d.getFullYear(),m=d.getMonth()+1;if(!groups.has(y))groups.set(y,new Map());const ym=groups.get(y);if(!ym.has(m))ym.set(m,[]);ym.get(m).push(b);}
  if(groups.size){archive.append(node('h3','월별 아카이브'),node('p','발행일 기준입니다. 학년도와는 다를 수 있어요.','source-note'));
   for(const [y,ms] of groups){const d=node('details',undefined,'brief-archive-year');d.open=y===[...groups.keys()][0];d.append(node('summary',`${y}년 (${[...ms.values()].reduce((n,a)=>n+a.length,0)}편)`));
    for(const [m,list] of ms){const row=node('div',undefined,'brief-archive-month');row.append(node('strong',m+'월'));for(const b of list){const a=node('button',`${b.issue?`제${b.issue}호`:''} ${dateText(b.week_start)}`.trim(),'brief-chip');a.type='button';a.onclick=()=>openReader(b);row.append(a);}d.append(row);}
    archive.append(d);}}
 }
 async function fetchAll(){
  const rows=[];let offset=0,more=true,legacy=false;
  while(more&&offset<1000){
   let r=await db.rpc('edu_public_search_briefings',{p_query:'',p_admission_year:null,p_university:'',p_limit:20,p_offset:offset});
   if(unavailable(r.error)){legacy=true;r=await db.from('edu_briefings').select('id,title,body,week_start,source_links').eq('published',true).order('week_start',{ascending:false}).range(0,499);}
   if(r.error)throw r.error;const list=legacy?r.data:r.data?.records;if(!Array.isArray(list))throw Error('response');rows.push(...list);
   if(legacy)break;more=r.data.has_more;offset+=20;
  }
  const asc=[...rows].sort((a,b)=>String(a.week_start).localeCompare(String(b.week_start)));
  return rows.map(b=>({...b,issue:issueOf(b,asc.indexOf(b)+1),summary:summaryOf(b.body),topicsSet:Array.isArray(b.topics)?b.topics:[],topics:Array.isArray(b.topics)&&b.topics.length?b.topics:topicsOf(b)}));
 }
 async function load(){
  if(loading)return loading;
  status.textContent='브리핑을 불러오고 있습니다.';
  loading=(async()=>{try{all=await fetchAll();loaded=true;render();const id=new URL(location.href).searchParams.get('b');const hit=id&&all.find(b=>b.id===id);if(hit)openReader(hit,true);}catch{empty(cards,'브리핑을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');status.textContent='';}finally{loading=null;}})();
  return loading;
 }
 form.onsubmit=e=>{e.preventDefault();term=q.value.trim();shown=PAGE;if(loaded)render();else load();};
 q.addEventListener('search',()=>{if(!q.value){term='';shown=PAGE;if(loaded)render();}});
 reset.onclick=()=>{q.value='';term='';year='';topic='';onlySaved=false;document.querySelector('.brief-saved-chip')?.setAttribute('aria-pressed','false');shown=PAGE;if(loaded)render();};
 sort.onclick=()=>{newest=!newest;sort.textContent=newest?'최신순':'오래된순';render();};
 more.onclick=()=>{shown+=PAGE;render();};


 // 대학 이름 → 입시정보 검색
 let uniList=[];
 db.rpc('edu_public_list_universities',{p_query:'',p_limit:100,p_offset:0}).then(r=>{uniList=(r.data?.records||[]).map(u=>u.name).filter(Boolean);},()=>{});
 function uniNames(b){const text=`${b.title||''}\n${b.body||''}`;const set=new Set((b.universities||[]).filter(Boolean));for(const n of uniList)if(text.includes(n))set.add(n);return [...set].slice(0,20);}
 function openUniversity(name){
  if(!reader.hidden)closeReader(false);
  location.hash='#admissions';
  let n=0;(function go(){const q=document.getElementById('universitySearch'),f=document.getElementById('admissionFilters');
   if(q&&f&&!document.getElementById('admissions')?.hidden){q.value=name;const d=document.getElementById('admissionDepartment');if(d)d.value='';f.requestSubmit?f.requestSubmit():f.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));q.scrollIntoView?.({block:'start'});}
   else if(++n<40)setTimeout(go,100);})();
 }
 // 관리자: 주제 지정
 let isAdmin=false;
 function topicEditor(b){
  const box=node('details',undefined,'brief-topic-admin');box.append(node('summary','주제 지정 (관리자)'));
  const grid=node('div',undefined,'brief-topic-grid');
  for(const [t] of TOPICS){const l=node('label');const c=node('input');c.type='checkbox';c.value=t;c.checked=(b.topicsSet||[]).includes(t);l.append(c,' '+t);grid.append(l);}
  const note=node('p',(b.topicsSet||[]).length?'원장님이 지정한 주제로 표시 중입니다.':'지정 전에는 본문 키워드로 자동 분류됩니다.','source-note');
  const save=node('button','주제 저장');save.type='button';
  save.onclick=async e=>{e.stopPropagation();save.disabled=true;const picked=[...grid.querySelectorAll('input:checked')].map(x=>x.value);
   const r=await db.rpc('edu_admin_set_briefing_topics',{p_id:b.id,p_topics:picked}).then(x=>x,()=>({error:true}));save.disabled=false;
   if(r.error){note.textContent='주제를 저장하지 못했어요. 다시 로그인한 뒤 시도해 주세요.';return;}
   b.topicsSet=picked;b.topics=picked.length?picked:topicsOf(b);note.textContent=picked.length?'저장했어요. 목록과 주제 필터에 바로 반영됩니다.':'지정을 지웠어요. 본문 키워드로 자동 분류됩니다.';render();};
  box.append(grid,save,note);box.addEventListener('click',e=>e.stopPropagation());return box;
 }
 // ── 2단계: 보관함·목표대학·새 브리핑 배지·알림 ──
 const isMine=b=>favs.length>0&&favs.some(u=>(b.universities||[]).includes(u)||String(b.body||'').includes(u)||String(b.title||'').includes(u));
 const pushBox=node('div',undefined,'brief-push');wrap.insertBefore(pushBox,form);
 const savedChip=node('button','★ 내 보관함','brief-chip brief-saved-chip');savedChip.type='button';savedChip.setAttribute('aria-pressed','false');
 savedChip.onclick=()=>{if(!user){status.textContent='로그인하면 브리핑을 보관하고 다른 기기에서도 볼 수 있어요.';return;}onlySaved=!onlySaved;savedChip.setAttribute('aria-pressed',String(onlySaved));shown=PAGE;render();};
 wrap.insertBefore(savedChip,status);
 const baseMatches=matches;
 matches=b=>(!onlySaved||saved.has(b.id))&&baseMatches(b);
 function refreshSaveButtons(){for(const btn of document.querySelectorAll('.brief-save')){const on=saved.has(btn.dataset.id);btn.textContent=on?'★ 보관됨':'☆ 보관하기';btn.setAttribute('aria-pressed',String(on));}renderMyBox();}
 async function toggleSave(b){
  if(!user){status.textContent='보관하기는 로그인한 회원만 쓸 수 있어요. 마이페이지에서 로그인해 주세요.';return;}
  const on=saved.has(b.id);
  const r=on?await db.from('edu_briefing_bookmarks').delete().eq('user_id',user.id).eq('briefing_id',b.id)
            :await db.from('edu_briefing_bookmarks').insert({user_id:user.id,briefing_id:b.id});
  if(r.error&&!(r.error.code==='23505')){status.textContent='보관함에 저장하지 못했어요. 잠시 후 다시 시도해 주세요.';return;}
  on?saved.delete(b.id):saved.add(b.id);status.textContent=on?'보관함에서 뺐어요.':'보관함에 저장했어요. 마이페이지에서도 볼 수 있어요.';
  refreshSaveButtons();if(onlySaved)render();
 }
 // 마이페이지 보관함
 const myBox=node('section',undefined,'brief-my-box');myBox.setAttribute('aria-label','관심 브리핑 보관함');
 myBox.dataset.screen='my-page';(function place(n=0){const menu=document.getElementById('accountMenu');if(menu){menu.after(myBox);myBox.classList.toggle('screen-inactive',location.hash!=='#my-page');renderMyBox();}else if(n<50)setTimeout(()=>place(n+1),100);})();
 async function renderMyBox(){
  myBox.replaceChildren(node('h3','관심 브리핑 보관함'));
  if(!user){myBox.append(node('p','로그인하면 보관한 브리핑을 어느 기기에서나 볼 수 있어요.','source-note'));return;}
  if(!saved.size){myBox.append(node('p','아직 보관한 브리핑이 없어요. 브리핑의 ☆ 보관하기를 눌러 보세요.','source-note'));return;}
  if(!loaded){try{await load();}catch{}}
  const list=node('ul',undefined,'brief-my-list');
  for(const b of all.filter(x=>saved.has(x.id))){const li=node('li');const a=node('button',`${meta(b)} — ${b.title}`,'linklike');a.type='button';a.onclick=()=>{location.hash='#briefings';setTimeout(()=>openReader(b),50);};li.append(a);list.append(li);}
  myBox.append(list.childElementCount?list:node('p','보관한 브리핑이 지금은 공개되어 있지 않아요.','source-note'));
 }
 async function loadUserData(){
  saved=new Set();favs=[];
  if(user){
   const [bm,fv]=await Promise.all([
    db.from('edu_briefing_bookmarks').select('briefing_id').then(r=>r,()=>({error:true})),
    db.from('edu_favorites').select('university').eq('user_id',user.id).then(r=>r,()=>({error:true}))]);
   if(!bm.error)saved=new Set((bm.data||[]).map(r=>r.briefing_id));
   if(!fv.error)favs=[...new Set((fv.data||[]).map(r=>r.university).filter(Boolean))];
  }
  if(!user&&onlySaved){onlySaved=false;savedChip.setAttribute('aria-pressed','false');}
  isAdmin=false;if(user){const a=await db.rpc('edu_admin_context').then(r=>r,()=>({}));isAdmin=a.data?.is_admin===true;}
  refreshSaveButtons();if(loaded)render();setupPush();
 }
 // 새 브리핑 배지 (마지막으로 본 최신 발행 주를 이 기기에 기억)
 const SEEN='icheong-edu-brief-seen';let latestWeek='';
 function paintBadges(n){for(const a of document.querySelectorAll('a[href="#briefings"]')){let s=a.querySelector('.brief-new');if(!n){s?.remove();continue;}if(!s){s=node('span','','brief-new');a.append(s);}s.textContent=`새 ${n}`;s.setAttribute('aria-label',`새 브리핑 ${n}편`);}}
 function updateBadge(weeks){
  if(!weeks.length)return;latestWeek=weeks.reduce((a,b)=>a>b?a:b);
  let seen='';try{seen=localStorage.getItem(SEEN)||'';}catch{}
  if(!seen){try{localStorage.setItem(SEEN,latestWeek);}catch{}seen=latestWeek;}
  if(location.hash==='#briefings'){markSeen();return;}
  paintBadges(weeks.filter(w=>w>seen).length);
 }
 function markSeen(){if(latestWeek){try{localStorage.setItem(SEEN,latestWeek);}catch{}}paintBadges(0);}
 addEventListener('hashchange',()=>{if(location.hash==='#briefings')markSeen();});
 setTimeout(()=>{db.rpc('edu_public_search_briefings',{p_query:'',p_admission_year:null,p_university:'',p_limit:20,p_offset:0})
  .then(r=>updateBadge((r.data?.records||[]).map(b=>String(b.week_start||'')).filter(Boolean)),()=>{});},600);
 // 새 브리핑 알림 (웹 푸시)
 const b64=s=>{const p='='.repeat((4-s.length%4)%4),raw=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(raw,c=>c.charCodeAt(0));};
 const pushSupported=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
 let pushSeq=0;
 async function callPush(action){
  if(!db.functions?.invoke)throw Error('unsupported');
  const r=await db.functions.invoke('edu-push',{body:{action}});if(r.error)throw r.error;return r.data;
 }
 async function setupPush(){
  const t=++pushSeq;pushBox.replaceChildren();pushBox.hidden=false;
  const label=node('span','🔔 새 브리핑 알림','brief-push-label');pushBox.append(label);
  const say=txt=>{if(t===pushSeq)pushBox.append(node('span',txt,'brief-push-note'));};
  if(!user){say('로그인하면 새 브리핑이 올라올 때 알림을 받을 수 있어요.');return;}
  if(!pushSupported()){say('이 기기에서는 알림을 켤 수 없어요. 아이폰은 iOS 16.4 이상에서 홈 화면에 설치한 앱으로 열어 주세요.');return;}
  const cfg=await db.rpc('edu_push_config').then(r=>r,()=>({error:true}));if(t!==pushSeq)return;
  if(cfg.error){say('알림 상태를 확인하지 못했어요.');return;}
  if(!cfg.data?.enabled){
   const adm=await db.rpc('edu_admin_context').then(r=>r,()=>({error:true}));if(t!==pushSeq)return;
   if(adm.data?.is_admin){const b=node('button','알림 서버 켜기 (관리자)','alt');b.type='button';b.onclick=async()=>{b.disabled=true;try{await callPush('setup');setupPush();}catch{b.disabled=false;say('알림 서버를 켜지 못했어요.');}};pushBox.append(b);}
   else pushBox.hidden=true;return;
  }
  const reg=await navigator.serviceWorker.ready.catch(()=>null);if(t!==pushSeq)return;
  if(!reg){say('앱을 새로 고친 뒤 다시 시도해 주세요.');return;}
  let sub=await reg.pushManager.getSubscription().catch(()=>null);
  const on=!!sub&&Notification.permission==='granted'&&(await db.rpc('edu_push_device_status',{push_endpoint:sub.endpoint}).then(r=>r.data===true,()=>false));
  if(t!==pushSeq)return;
  const btn=node('button',on?'알림 끄기':'알림 켜기',on?'alt':'');btn.type='button';pushBox.append(btn);
  if(on){say('이 기기에서 알림을 받고 있어요.');const test=node('button','시험 알림','alt');test.type='button';test.onclick=async()=>{test.disabled=true;try{await callPush('test');status.textContent='시험 알림을 보냈어요.';}catch{status.textContent='시험 알림을 보내지 못했어요.';}test.disabled=false;};pushBox.append(test);}
  btn.onclick=async()=>{
   btn.disabled=true;
   try{
    if(on){await db.rpc('edu_disable_push_subscription',{push_endpoint:sub.endpoint});await sub.unsubscribe().catch(()=>{});}
    else{
     if(await Notification.requestPermission()!=='granted'){status.textContent='알림 권한을 허용해야 받을 수 있어요. 기기 설정에서 허용해 주세요.';btn.disabled=false;return;}
     sub=sub||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(cfg.data.public_key)});
     const j=sub.toJSON();const r=await db.rpc('edu_save_push_subscription',{push_endpoint:j.endpoint,push_p256dh:j.keys?.p256dh,push_auth:j.keys?.auth});if(r.error)throw r.error;
     status.textContent='알림을 켰어요. 새 브리핑이 공개되면 알려 드릴게요.';
    }
   }catch{status.textContent='알림 설정을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.';}
   setupPush();
  };
 }
 load.setUser=next=>{if((next?.id||null)===(user?.id||null)&&next!==undefined&&pushBox.childElementCount)return;user=next||null;loadUserData();};
 setupPush();renderMyBox();
 return load;
}
