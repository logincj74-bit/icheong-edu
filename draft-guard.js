/* Dirty fields stay in memory only; credentials are never persisted. */
(() => {
  const states=new Map();
  function snapshot(form){return JSON.stringify(Array.from(form.elements).filter(e=>e.matches('input,textarea,select')&&!e.disabled).map(e=>[e.name||e.id,e.type==='checkbox'?e.checked:e.value]));}
  const saved=form=>{if(form)states.delete(form);};
  const dirty=()=>[...states].some(([form,baseline])=>form.isConnected&&snapshot(form)!==baseline);
  const confirmLeave=()=>!dirty()||confirm('저장하지 않은 변경사항이 있습니다. 화면을 이동할까요?');
  document.addEventListener('focusin',e=>{const form=e.target.form;if(form&&['loginForm','profileForm','examForm','scoreForm','goalForm','deletionForm','resetForm','noticeForm','adminEditForm','favoriteForm','planForm','releaseContentForm'].includes(form.id)&&!states.has(form))states.set(form,snapshot(form));},true);
  document.addEventListener('reset',e=>saved(e.target),true);
  document.addEventListener('click',e=>{
    const target=e.target.closest?.('a[href],#logout,#cancelReset');if(!target)return;
    if(target.matches('a')&&(target.hasAttribute('download')||target.href===location.href||target.hash==='#dashboard'))return;
    if(!confirmLeave()){e.preventDefault();e.stopImmediatePropagation();}
  },true);
  window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue='';}});
  window.EduDrafts={saved,dirty,confirmLeave};
})();
