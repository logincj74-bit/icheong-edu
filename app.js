import {nativePlatform,nativeClientOptions,authReturn,nativeMailHint} from './native-auth-config.js?v=native1';
import {setupNotices} from './notices.js?v=notices2';
import {curriculumOf, curriculumLabel} from './curriculum.js?v=2028';
import {setupAdmin} from './admin.js?v=sso1';
import {setupScores} from './scores.js?v=cmp113';
import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.50.0/+esm';
const supabaseUrl='https://atgduegsperebglquevq.supabase.co';
const publishableKey="sb_publishable_BVuacZ5YlxffqKvInerlbw_iAYWm9tC";
const native=nativePlatform();
const db=createClient(supabaseUrl,publishableKey,nativeClientOptions(native));
const el=id=>document.getElementById(id);const msg=s=>el('status').textContent=s;let user=null;let recovery=false;let busy=false;

for (const button of document.querySelectorAll('[data-password-toggle]')) {
  const input = el(button.dataset.passwordToggle);
  const label = document.querySelector('label[for="' + input.id + '"]').textContent;
  const hide = () => {
    input.type = 'password';
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', label + ' 표시');
  };
  button.onclick = () => {
    const visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(visible));
    button.setAttribute('aria-label', label + (visible ? ' 숨기기' : ' 표시'));
  };
  input.form.addEventListener('reset', hide);
  input.form.addEventListener('submit', hide);
}


function renderCalendar(){
  const output=el('calendarDates');
  if(el('calendarYear').value!=='2028'){
    output.textContent='이 학년도의 확정 일정은 아직 등록하지 않았습니다.';
    return;
  }
  const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
  const days=Math.round((Date.parse('2027-11-18T00:00:00+09:00')-Date.parse(today+'T00:00:00+09:00'))/86400000);
  const countdown=days>0?'D−'+days:days===0?'D-Day':'시행일 지남';
  output.textContent='수능 2027.11.18.(목) · '+countdown+' / 성적통지 2027.12.10.(금). 하반기 모의평가는 9월에서 8월로 변경됩니다.';
}
el('calendarYear').onchange=renderCalendar;
renderCalendar();

const syncScores=setupScores(db,el);
const syncAdmin=setupAdmin(db,el,refresh);
const syncNotices=setupNotices(db,el);
el('changePassword').onclick=()=>guarded(async()=>{
  if(!user?.email||recovery)return;
  const account=user.id, button=el('changePassword'), status=el('changePasswordStatus');
  button.disabled=true;
  status.textContent='변경 메일을 요청하는 중입니다.';
  try{
    const result=await db.auth.resetPasswordForEmail(user.email,{redirectTo:redirect});
    if(user?.id!==account)return;
    status.textContent=result.error
      ?'변경 메일을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.'
      :'가입 이메일로 비밀번호 변경 링크를 보냈습니다. '+(native?nativeMailHint:'메일의 링크를 열어 새 비밀번호를 설정하세요.');
  }finally{button.disabled=false;}
});
el('copyPrivacyEmail').onclick=async()=>{
  const address=el('privacyEmail').textContent.trim();
  const status=el('privacyCopyStatus');
  try{
    await navigator.clipboard.writeText(address);
    status.textContent='문의 이메일 주소를 복사했습니다.';
  }catch{
    status.textContent='자동으로 복사할 수 없습니다. 위 주소를 길게 눌러 복사해 주세요.';
  }
};
let refreshVersion=0;
const redirect=authReturn(native,location.href);
const callback=new URLSearchParams(location.hash.slice(1));
const recoveryRequested=!native&&callback.get('type')==='recovery';
const callbackFailed=callback.has('error')||callback.has('error_code');
const recoveryKey='icheong-edu:password-recovery';
let recoveryUser;
try{recoveryUser=sessionStorage.getItem(recoveryKey);}catch{}
function markRecovery(id){
  recoveryUser=id;
  try{if(id)sessionStorage.setItem(recoveryKey,id);else sessionStorage.removeItem(recoveryKey);}catch{}
}
function showRecovery(){document.dispatchEvent(new CustomEvent('edu:auth',{detail:recovery?null:user}));el('recovery').hidden=!recovery;el('auth').hidden=recovery||!!user;el('account').hidden=recovery||!user;el('exams').hidden=recovery||!user;el('scorePanel').hidden=recovery;if(user||recovery)el('deletionComplete').hidden=true;}
function closeAccountDeletion(){
  el('accountDeletion').open=false;
  el('deletionForm').reset();
  el('deletionStatus').textContent='';
}
function clearAccountView(){
  ++refreshVersion;
  void syncScores(null);
  void syncAdmin(null);
  void syncNotices(null);
  user=null;
  markRecovery(null);
  recovery=false;
  closeAccountDeletion();
  showRecovery();
  el('examList').replaceChildren();
  el('examForm').reset();
  el('examStatus').textContent='';
  el('date').value=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
  el('who').textContent='';
  el('changePasswordStatus').textContent='';
  el('displayName').value='';
}
async function guarded(fn){if(busy)return;busy=true;try{await fn();}catch(e){msg('요청 처리 오류: '+e.message);}finally{busy=false;}}
db.auth.onAuthStateChange((event,session)=>{
  if(!native&&event==='PASSWORD_RECOVERY'&&session?.user){
    ++refreshVersion;
    void syncScores(null);
    void syncNotices(null);
    user=session.user;
    markRecovery(user.id);
    recovery=true;
    closeAccountDeletion();
    showRecovery();
    msg('새 비밀번호를 입력하세요.');
  }
  if(event==='SIGNED_OUT')clearAccountView();
});
const examFields = ['date', 'provider', 'title', 'year', 'round', 'curriculum'];
let examEdit = null;

function closeExamEdit() {
  if (!examEdit) return;
  for (const [index, id] of examFields.entries()) el(id).value = examEdit.draft[index];
  examEdit = null;
  el('saveExam').textContent = '시험 등록';
  el('cancelExamEdit').hidden = true;
  el('examEditHint').hidden = true;
}

function startExamEdit(exam) {
  if (el('saveExam').disabled) return;
  const draft = examEdit?.draft ?? examFields.map(id => el(id).value);
  examEdit = {id: exam.id, draft};
  const values = [exam.exam_date, exam.provider, exam.title, exam.admission_year, exam.round_no, curriculumOf(exam)];
  for (const [index, id] of examFields.entries()) el(id).value = values[index];
  el('saveExam').textContent = '시험 정보 저장';
  el('cancelExamEdit').hidden = false;
  el('examEditHint').hidden = false;
  el('examStatus').textContent = '';
  window.EduShell?.go('scores');
  el('examEditHint').focus();
}

el('year').onchange = () => {
  if (!examEdit) el('curriculum').value = Number(el('year').value) >= 2028 ? 'integrated' : 'selective';
};
el('cancelExamEdit').onclick = () => {
  if (el('saveExam').disabled) return;
  closeExamEdit();
  el('examStatus').textContent = '시험 정보 수정을 취소했습니다.';
  el('saveExam').focus();
};

function openExamScore(examId) {
  const selector = el('scoreExam');
  if (!Array.from(selector.options).some(option => option.value === examId)) return false;
  selector.value = examId;
  selector.dispatchEvent(new Event('change'));
  el('scoreStatus').textContent = '등록한 시험의 과목별 성적을 입력하세요.';
  window.EduShell?.go('scores');
  el('scoreHeading').focus();
  return true;
}

async function refresh(){
  const version=++refreshVersion;
  const {data}=await db.auth.getUser();
  if(version!==refreshVersion)return;
  const nextUser = data?.user || null;
  if (nextUser?.id !== user?.id) closeExamEdit();
  user=nextUser;
  recovery=!!user&&recoveryUser===user.id;
  showRecovery();
  el('who').textContent=user?.email||'';
  el('displayName').value='';
  el('examList').replaceChildren();
  await syncScores(user&&!recovery?user:null);
  void syncAdmin(user&&!recovery?user:null);
  void syncNotices(user&&!recovery?user:null);
  if(version!==refreshVersion||!user||recovery)return;
  const activeUser=user;
  const [profile,exams]=await Promise.all([
    db.from('edu_profiles').select('display_name').eq('user_id',activeUser.id).maybeSingle(),
    db.from('edu_exams').select('id,exam_date,provider,title,admission_year,round_no,curriculum').eq('user_id',activeUser.id)
      .order('exam_date',{ascending:false}).order('created_at',{ascending:false}).order('id')
  ]);
  if(version!==refreshVersion)return;
  if(!profile.error)el('displayName').value=profile.data?.display_name||'';
  if(exams.error){msg('시험 기록을 불러오지 못했습니다.');return;}
  await syncScores(activeUser,exams.data);
  if(version!==refreshVersion)return;
  for(const exam of exams.data){
    const li=document.createElement('li');
    li.textContent=[exam.exam_date,exam.provider,exam.title,exam.round_no+'회',curriculumLabel(curriculumOf(exam))].join(' · ');
    const editScore = document.createElement('button');
    editScore.type = 'button';
    editScore.textContent = '성적 입력';
    editScore.setAttribute('aria-label', exam.title + ' 성적 입력');
    editScore.onclick = () => {
      if (!openExamScore(exam.id)) el('examStatus').textContent = '성적을 불러오지 못했습니다. 새로고침해 다시 시도하세요.';
    };
    const actions = document.createElement('div');
    actions.className = 'exam-actions';
    const editDetails = document.createElement('button');
    editDetails.type = 'button';
    editDetails.className = 'alt';
    editDetails.textContent = '시험 정보 수정';
    editDetails.setAttribute('aria-label', exam.title + ' 시험 정보 수정');
    editDetails.onclick = () => startExamEdit(exam);
    actions.append(editScore, editDetails);
    li.append(actions);
    el('examList').append(li);
  }
}
// 회원가입: '회원가입'을 누르면 비밀번호 확인 칸이 열리고, 두 비밀번호가 같을 때만 가입을 요청한다.
let signupMode=false;
const authText=e=>{const t=(e?.code||'')+' '+(e?.message||'');return /invalid_credentials|Invalid login/i.test(t)?'이메일 또는 비밀번호가 맞지 않아요. 비밀번호가 생각나지 않으면 "비밀번호 찾기"를 눌러 주세요.':/not_confirmed|not confirmed/i.test(t)?'이메일 인증이 아직 안 됐어요. 받은 편지함과 스팸함에서 확인 메일을 열어 주세요.':/rate_limit|rate limit|too many|security purposes/i.test(t)?'요청이 많아요. 잠시 후 다시 시도해 주세요.':/already registered|already_exists/i.test(t)?'이미 가입된 이메일이에요. "비밀번호 찾기"를 이용해 주세요.':/weak_password|Password should/i.test(t)?'더 안전한 비밀번호로 정해 주세요. 8자 이상이어야 해요.':e?.message||'잠시 후 다시 시도해 주세요.';};
const signupGuide='비밀번호는 8자 이상이에요. 같은 비밀번호를 한 번 더 입력해 주세요.';
function showSignupMatch(){
  const first=el('pw').value,second=el('signupPw2').value,same=first===second,note=el('signupMatch');
  note.textContent=!second?signupGuide:same?'비밀번호가 일치해요.':'비밀번호가 서로 달라요. 다시 확인해 주세요.';
  note.dataset.state=!second?'':same?'ok':'error';
  return !!second&&same;
}
function setSignupMode(on){
  signupMode=on;
  el('signupConfirm').hidden=!on;
  el('signupPw2').disabled=!on;
  el('signupPw2').value='';
  for(const id of ['signupPhone','signupAgree','signupNews'])el(id).disabled=!on;
  if(!on){el('signupPhone').value='';el('signupAgree').checked=el('signupNews').checked=false;}
  el('pw').autocomplete=on?'new-password':'current-password';
  el('loginSubmit').textContent=on?'가입하기':'로그인';
  el('signup').textContent=on?'로그인으로 돌아가기':'회원가입';
  el('forgot').hidden=on;
  showSignupMatch();
  if(!el('email').value&&!el('pw').value)window.EduDrafts?.saved(el('loginForm'));
}
el('pw').addEventListener('input',showSignupMatch);
el('signupPw2').addEventListener('input',showSignupMatch);
el('loginForm').onsubmit=e=>{e.preventDefault();if(signupMode)return requestSignup();return guarded(async()=>{const r=await db.auth.signInWithPassword({email:el('email').value,password:el('pw').value});msg(r.error?authText(r.error):'로그인 완료');if(!r.error){el('pw').value='';window.EduDrafts?.saved(el('loginForm'));await refresh();}});};
el('signup').onclick=()=>{setSignupMode(!signupMode);if(signupMode)el(!el('email').value?'email':!el('pw').value?'pw':'signupPw2').focus();};
const requestSignup=()=>guarded(async()=>{if(!el('loginForm').reportValidity())return;if(!showSignupMatch()){el('signupPw2').focus();return;}const phone=el('signupPhone').value.replace(/[^0-9]/g,'');if(!/^01[016789][0-9]{7,8}$/.test(phone)){msg('휴대전화 번호를 확인해 주세요. (예: 010-1234-5678)');el('signupPhone').focus();return;}const r=await db.auth.signUp({email:el('email').value,password:el('pw').value,options:{emailRedirectTo:redirect,data:{signup_phone:phone,signup_news:el('signupNews').checked}}});
// 이미 가입된 이메일이면 서버는 오류 없이 빈 계정을 돌려준다. 비밀번호는 바뀌지 않으므로 분명히 알린다.
if(!r.error&&Array.isArray(r.data?.user?.identities)&&!r.data.user.identities.length){el('pw').value='';setSignupMode(false);msg('이미 가입된 이메일이에요. 새로 적은 비밀번호로 바뀌지 않았어요. 비밀번호가 생각나지 않으면 "비밀번호 찾기"를 눌러 주세요.');return;}msg(r.error?authText(r.error):'가입 요청 완료. '+(native?nativeMailHint:'이메일 인증이 필요한 경우 확인 메일을 열어주세요.'));if(!r.error){el('pw').value='';setSignupMode(false);window.EduDrafts?.saved(el('loginForm'));await refresh();}});
// 자동 로그인(SSO)으로 들어온 원장: 이 기기 묶음(이청닷컴·Edu·Trip 관리자)만 함께 로그아웃. 학생·학부모 로그아웃은 그대로.
el('logout').onclick=async()=>{const {data:{session}}=await db.auth.getSession();if(session&&window.IcheongSso&&localStorage.getItem('icheong-sso-edu')===session.user.id){localStorage.removeItem('icheong-sso-edu');const s=await window.IcheongSso.logoutDevice(db);msg(s.central==='failed'||s.trip==='failed'?'이 기기에서 로그아웃했어요. 일부 서비스의 로그아웃 확인이 끝나지 않았어요. 이청닷컴 계정 설정에서 다시 시도해 주세요.':'이 기기의 이청닷컴·이청 Edu·이청 Trip 관리자 로그인이 끝났어요.');await refresh();return;}const r=await db.auth.signOut(native?{scope:'local'}:undefined);msg(r.error?r.error.message:'로그아웃 완료');await refresh();};
el('examForm').onsubmit=async event=>{
  event.preventDefault();
  const account=user;
  const button=el('saveExam');
  const status=el('examStatus');
  if(!account||recovery||button.disabled)return;
  const provider=el('provider').value.trim();
  const title=el('title').value.trim();
  if(!provider||!title){
    status.textContent='시행기관과 시험명을 입력하세요.';
    return;
  }
  const editing = examEdit;
  button.disabled=true;
  status.textContent='시험을 저장 중입니다.';
  try{
    const table = db.from('edu_exams');
    const fields = {
      exam_date:el('date').value, provider, title,
      admission_year:Number(el('year').value), round_no:Number(el('round').value), curriculum:el('curriculum').value
    };
    const result = editing
      ? await table.update(fields).eq('id',editing.id).eq('user_id',account.id).select('id').maybeSingle()
      : await table.insert({user_id:account.id,...fields}).select('id').single();
    if(user?.id!==account.id||recovery)return;
    if(result.error){
      const errors = {
        '23505': '같은 날짜·시행기관·시험명·회차로 등록한 시험이 이미 있습니다.',
        '23514': '학년도·회차를 확인하세요. 체제를 바꿀 때는 기존 성적이 새 체제의 과목·점수 규칙에 맞아야 합니다.',
        '23503': '시험과 성적의 연결을 확인한 뒤 다시 시도하세요.',
        '42501': '이 시험을 변경할 권한이 없습니다.'
      };
      status.textContent=errors[result.error.code] ?? '시험을 저장하지 못했습니다. 잠시 후 다시 시도하세요.';
      return;
    }
    if (editing && !result.data) {
      closeExamEdit();
      status.textContent = '시험을 찾을 수 없습니다. 목록을 다시 불러왔습니다.';
      await refresh();
      return;
    }
    if (editing) closeExamEdit();
    else el('title').value='';
    window.EduDrafts?.saved(el('examForm'));
    status.textContent = editing ? '시험 정보를 수정했습니다.' : '시험을 등록했습니다.';
    await refresh().catch(()=>{});
    if(user?.id!==account.id||recovery)return;
    if(!editing&&!openExamScore(result.data?.id)){
      status.textContent='시험은 등록됐습니다. 화면을 새로고침한 뒤 성적을 입력하세요.';
    }
  }catch{
    if(user?.id===account.id&&!recovery)status.textContent='저장 결과를 확인하지 못했습니다. 시험 목록을 확인한 뒤 다시 시도하세요.';
  }finally{button.disabled=false;}
};
async function legacyBrief(){const r=await db.from('edu_briefings').select('title,body,week_start').eq('published',true).order('week_start',{ascending:false}).limit(3);if(r.error){el('brief').textContent='브리핑 조회 오류';return;}if(!r.data.length){el('brief').textContent='게시된 주간 브리핑이 아직 없습니다.';return;}for(const b of r.data){const h=document.createElement('h3');h.textContent=b.title;const p=document.createElement('p');p.textContent=b.body;p.style.whiteSpace='pre-wrap';el('brief').append(h,p);}}
el('forgot').onclick=()=>guarded(async()=>{const email=el('email');if(!email.reportValidity())return;const r=await db.auth.resetPasswordForEmail(email.value.trim(),{redirectTo:redirect});msg(r.error?'재설정 요청 실패: '+r.error.message:'등록된 계정이라면 비밀번호 재설정 메일이 발송됩니다. '+(native?nativeMailHint:''));});
el('resetForm').onsubmit=e=>{e.preventDefault();guarded(async()=>{if(!recovery)return;if(el('newPw').value!==el('confirmPw').value){msg('비밀번호가 일치하지 않습니다.');return;}const r=await db.auth.updateUser({password:el('newPw').value});if(r.error){msg(r.error.message);return;}el('resetForm').reset();const trip=await (window.IcheongOneId?.revokeTripIfAdmin?.(db)??Promise.resolve('skipped')).catch(()=>'failed');const out=await db.auth.signOut();if(out.error){msg('비밀번호가 변경되었습니다. 취소 및 로그아웃을 눌러 다시 시도하세요.');return;}recovery=false;await refresh();msg(trip==='failed'?'비밀번호는 변경되었지만 이청 Trip 관리자 세션 종료가 끝나지 않았습니다. 새 비밀번호로 로그인한 뒤 원장 관리의 계정 설정에서 "남은 단계 다시 시도"를 눌러 주세요.':'비밀번호 변경 완료. 새 비밀번호로 로그인하세요.');});};
el('cancelReset').onclick=()=>guarded(async()=>{const r=await db.auth.signOut();if(r.error){msg(r.error.message);return;}recovery=false;el('resetForm').reset();await refresh();});
el('profileForm').onsubmit=e=>{e.preventDefault();guarded(async()=>{if(!user||recovery)return;const name=el('displayName').value.trim();if(!name||name.length>80){msg('이름은 1~80자로 입력하세요.');return;}const r=await db.from('edu_profiles').upsert({user_id:user.id,display_name:name},{onConflict:'user_id'});msg(r.error?r.error.message:'프로필 저장 완료');if(!r.error)window.EduDrafts?.saved(el('profileForm'));});};
el('accountDeletion').addEventListener('toggle',()=>{
  if(!el('accountDeletion').open&&!el('confirmAccountDeletion').disabled)closeAccountDeletion();
});
el('accountDeletion').querySelector('summary').onclick=event=>{
  if(el('confirmAccountDeletion').disabled)event.preventDefault();
};
el('cancelAccountDeletion').onclick=()=>{
  closeAccountDeletion();
  el('accountDeletion').querySelector('summary').focus();
};
el('deletionForm').onsubmit=event=>{
  event.preventDefault();
  return guarded(async()=>{
    const activeUser=user;
    const confirmation=el('deletionPhrase');
    const passwordInput=el('deletionPassword');
    const status=el('deletionStatus');
    if(!activeUser?.email||recovery){
      status.textContent='로그인한 뒤 다시 시도해 주세요.';
      return;
    }
    if(confirmation.value!=='탈퇴'){
      status.textContent='확인 문구에 탈퇴를 정확히 입력해 주세요.';
      confirmation.focus();
      return;
    }
    const password=passwordInput.value;
    passwordInput.value='';
    const fieldset=[passwordInput,confirmation,el('confirmAccountDeletion'),el('cancelAccountDeletion'),el('logout')];
    fieldset.forEach(control=>control.disabled=true);
    status.textContent='본인 확인 중입니다.';
    try{
      const deletionClient=createClient(supabaseUrl,publishableKey,{
        auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'icheong-edu:deletion'}
      });
      const verification=await deletionClient.auth.signInWithPassword({email:activeUser.email,password});
      if(verification.error){
        status.textContent=verification.error.code==='invalid_credentials'
          ?'비밀번호가 일치하지 않습니다. 다시 입력해 주세요.'
          :'본인 확인에 실패했습니다. 잠시 후 다시 시도해 주세요.';
        return;
      }
      if(!verification.data?.session||verification.data.user?.id!==activeUser.id||user?.id!==activeUser.id||recovery){
        status.textContent='로그인 상태가 바뀌었습니다. 다시 로그인해 주세요.';
        return;
      }
      status.textContent='계정 삭제 요청을 처리 중입니다.';
      const {data,error}=await deletionClient.rpc('delete_my_account',{p_confirm:confirmation.value});
      if(error){
        const messages={
          '28000':'로그인한 뒤 다시 시도해 주세요.',
          '42501':'로그인 상태를 확인한 뒤 다시 시도해 주세요.',
          '22023':'확인 문구에 탈퇴를 정확히 입력해 주세요.',
          'P0001':'계정 삭제가 취소됐습니다. 운영자에게 문의해 주세요.',
          'PGRST202':'앱에서 바로 탈퇴할 수 없습니다. 계정 삭제 요청 방법을 이용해 주세요.'
        };
        status.textContent=error.message==='recent_password_required'
          ?'현재 비밀번호를 다시 확인한 뒤 탈퇴를 요청해 주세요.'
          :messages[error.code]||'계정 삭제 결과를 확인할 수 없습니다. 운영자에게 문의해 주세요.';
        return;
      }
      if(data?.status!=='deleted'&&data?.status!=='already_deleted'){
        status.textContent='계정 삭제 결과를 확인할 수 없습니다. 운영자에게 문의해 주세요.';
        return;
      }
      if(user?.id!==activeUser.id)return;
      clearAccountView();
      el('loginForm').reset();
      let localSignOutFailed=false;
      try{
        const result=await db.auth.signOut({scope:'local'});
        localSignOutFailed=!!result.error;
      }catch{localSignOutFailed=true;}
      if(user)return;
      msg('');
      el('deletionCompleteMessage').textContent=localSignOutFailed
        ?'이용 기록은 삭제됐습니다. 기기의 로그인 정리를 마치려면 화면을 닫았다가 다시 열어주세요.'
        :'계정과 프로필, 모의고사, 성적, 관심 대학 기록이 삭제됐습니다.';
      el('deletionComplete').hidden=false;
      el('deletionComplete').focus();
    }catch{
      status.textContent='요청을 처리하지 못했습니다. 잠시 후 다시 시도하거나 운영자에게 문의해 주세요.';
    }finally{
      fieldset.forEach(control=>control.disabled=false);
      if(user?.id===activeUser.id&&el('accountDeletion').open)passwordInput.focus();
    }
  });
};
el('date').value=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
try{
  await refresh();
  if(recovery)msg('새 비밀번호를 입력하세요.');
  else if(callbackFailed||recoveryRequested)msg('이메일 링크를 확인할 수 없습니다. 앱에서 새 링크를 요청하세요.');
  else if(el('status').textContent==='서버 연결 준비 중')msg('');
  if(window.EduShell){const {setupReleaseContent}=await import('./release-content.js?v=cmp113');setupReleaseContent(db);}else await legacyBrief();
}catch(e){msg('연결 오류: '+e.message);}

if(native){
 const hint=document.createElement('p');hint.id='nativeAuthHint';hint.textContent=nativeMailHint+' 원장은 통합 계정으로 이 앱에 로그인할 수 있습니다. 홈페이지에서 시작하는 자동 로그인은 웹에서 이용하세요.';el('auth').append(hint);
 const account=el('account'),status=document.createElement('p');status.id='nativeSessionStatus';status.setAttribute('role','status');
 for(const [scope,label]of [['others','다른 기기 모두 로그아웃'],['global','모든 기기 로그아웃']]){const b=document.createElement('button');b.type='button';b.textContent=label;b.className='alt';b.onclick=()=>guarded(async()=>{if(window.EduDrafts?.dirty()&&!window.EduDrafts.confirmLeave())return;if(!confirm(label+'할까요? 기존 토큰은 만료까지 유효할 수 있습니다.'))return;const r=await db.auth.signOut({scope});if(r.error)status.textContent='세션을 종료하지 못했습니다. 연결을 확인하고 다시 시도하세요.';else{status.textContent=scope==='others'?'다른 기기의 세션을 종료했습니다. 이 기기는 유지됩니다.':'모든 기기의 세션을 종료했습니다.';if(scope==='global')await refresh();}});account.append(b);}account.append(status);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')return;db.auth.getUser().then(({data,error})=>{if(error){msg('세션을 확인하지 못했습니다. 인터넷 연결을 확인하세요. 입력은 유지됩니다.');return;}if(!data?.user)clearAccountView();else if(data.user.id!==user?.id)refresh();}).catch(()=>msg('세션을 확인하지 못했습니다. 인터넷 연결을 확인하세요. 입력은 유지됩니다.'));});
}
