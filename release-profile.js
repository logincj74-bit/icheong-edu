// 프로필 카드: 사진·이름·요약을 마이페이지와 더보기 맨 위에 보여 준다(이청Trip과 같은 모양).
// 사진은 기기에서 256px로 줄여 본인 프로필 행(edu_profiles.avatar_data)에만 저장한다.
import {node} from './release-data.js?v=prof27';
const MAX=256;
function shrink(file){return new Promise((ok,no)=>{const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{const s=Math.min(img.width,img.height),c=document.createElement('canvas');c.width=c.height=Math.min(MAX,s);const g=c.getContext('2d');g.drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,c.width,c.height);URL.revokeObjectURL(url);ok(c.toDataURL('image/jpeg',0.82));};img.onerror=()=>{URL.revokeObjectURL(url);no(Error('image'));};img.src=url;});}
export function setupProfile(db){
  const cards=[];let user=null,data={name:'',avatar:null},token=0;
  function make(compact){
    const card=node('section',undefined,'profile-card'+(compact?' compact':''));card.setAttribute('aria-label','내 프로필');
    const pic=node('div',undefined,'profile-pic');const img=node('img');img.alt='';img.hidden=true;const ini=node('span',undefined,'profile-initial');pic.append(img,ini);
    const cam=node('label',undefined,'profile-cam');cam.setAttribute('aria-label','프로필 사진 바꾸기');cam.append(node('span','📷'));const file=node('input');file.type='file';file.accept='image/*';file.hidden=true;cam.append(file);
    const text=node('div',undefined,'profile-text');const name=node('strong');const sub=node('small');text.append(name,sub);
    const edit=node('button',compact?'마이페이지':'프로필 편집','profile-edit');edit.type='button';
    const status=node('p',undefined,'profile-status');status.setAttribute('role','status');
    const wrap=node('div',undefined,'profile-pic-wrap');wrap.append(pic,cam);
    card.append(wrap,text,edit,status);
    file.onchange=()=>{const f=file.files?.[0];file.value='';if(f)savePhoto(f,status);};
    edit.onclick=()=>{if(compact){window.EduShell?.go('my-page');return;}const form=document.getElementById('profileForm');if(!form)return;form.hidden=false;form.dataset.touched='1';form.scrollIntoView({block:'center',behavior:'smooth'});document.getElementById('displayName')?.focus({preventScroll:true});};
    const c={card,img,ini,name,sub,cam,edit};cards.push(c);paint(c);return card;
  }
  function paint(c){
    const signed=!!user?.id;c.cam.hidden=!signed;c.edit.hidden=!signed&&!c.card.classList.contains('compact');
    const nm=signed?(data.name||'이름을 정해 주세요'):'로그인하면 프로필을 만들 수 있어요';
    c.name.textContent=nm;c.ini.textContent=signed&&data.name?[...data.name][0]:'🙂';
    if(data.avatar&&signed){c.img.src=data.avatar;c.img.hidden=false;c.ini.hidden=true;}else{c.img.removeAttribute('src');c.img.hidden=true;c.ini.hidden=false;}
    c.sub.textContent=signed?(data.stats||'이청 Edu 회원'):'';
  }
  const paintAll=()=>cards.forEach(paint);
  async function load(){
    const t=++token;if(!user?.id){data={name:'',avatar:null};paintAll();return;}
    const safe=async f=>{try{return await f();}catch{return {error:true};}};
    const [p,g,e]=await Promise.all([
      safe(()=>db.from('edu_profiles').select('display_name,avatar_data').eq('user_id',user.id).maybeSingle()),
      safe(()=>db.from('edu_target_universities').select('id').eq('user_id',user.id)),
      safe(()=>db.from('edu_exams').select('id').eq('user_id',user.id))]);
    if(t!==token)return;
    let avatar=null;if(!p.error)avatar=p.data?.avatar_data||null;
    else{const q=await safe(()=>db.from('edu_profiles').select('display_name').eq('user_id',user.id).maybeSingle());p.data=q.data;}
    const parts=[];if(Array.isArray(g.data))parts.push(`목표 ${g.data.length}곳`);if(Array.isArray(e.data))parts.push(`모의고사 ${e.data.length}회`);
    data={name:p.data?.display_name||'',avatar,stats:parts.join(' · ')};paintAll();
    const form=document.getElementById('profileForm');if(form&&data.name&&!form.dataset.touched)form.hidden=true;
  }
  async function savePhoto(f,status){
    if(!user?.id)return;if(!/^image\//.test(f.type)){status.textContent='사진 파일을 골라 주세요.';return;}
    status.textContent='사진을 줄이는 중…';
    try{const url=await shrink(f);const name=data.name||document.getElementById('displayName')?.value.trim()||'이청 회원';
      const r=await db.from('edu_profiles').upsert({user_id:user.id,display_name:name,avatar_data:url},{onConflict:'user_id'});
      if(r.error)throw r.error;data.avatar=url;data.name=name;paintAll();status.textContent='프로필 사진을 바꿨어요.';}
    catch{status.textContent='사진을 저장하지 못했어요. 다른 사진으로 다시 시도해 주세요.';}
  }
  // 놓을 자리: 마이페이지 계정 영역 맨 위, 더보기 맨 위(작게).
  let tries=0;(function place(){const more=document.getElementById('more');let done=true;
    const menu=document.getElementById('accountMenu');
    if(menu&&!document.getElementById('profileTop')){const top=make(false);top.id='profileTop';top.dataset.screen='my-page';if(document.body.dataset.route!=='my-page')top.classList.add('screen-inactive');menu.before(top);}else if(!menu)done=false;
    const moreHead=more?.querySelector('h2');if(moreHead&&!more.querySelector('.profile-card'))moreHead.after(make(true));else if(!more)done=false;
    if(!done&&++tries<60)setTimeout(place,150);})();
  document.getElementById('profileForm')?.addEventListener('submit',()=>{const f=document.getElementById('profileForm');f.dataset.touched='1';setTimeout(load,900);});
  document.addEventListener('edu:auth',e=>{user=e.detail||null;load();});
  document.addEventListener('edu:plans-changed',()=>load());
  db.auth.getUser().then(r=>{user=r.data?.user||null;load();}).catch(()=>{});
}
