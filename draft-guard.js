/* Dirty fields stay in memory only; credentials are never persisted. */
(() => {
  const states=new Map();
  function snapshot(form){return JSON.stringify(Array.from(form.elements).filter(e=>e.matches('input,textarea,select')&&!e.disabled).map(e=>[e.name||e.id,e.type==='checkbox'?e.checked:e.value]));}
  const saved=form=>{if(form)states.delete(form);};
  const dirty=(scope)=>[...states].some(([form,baseline])=>(!scope||scope===form)&&form.isConnected&&snapshot(form)!==baseline);
  const confirmLeave=()=>!dirty()||confirm('저장하지 않은 변경사항이 있습니다. 화면을 이동할까요?');
  document.addEventListener('focusin',e=>{const form=e.target.form;if(form&&['loginForm','profileForm','examForm','scoreForm','goalForm','deletionForm','resetForm','noticeForm','adminEditForm','favoriteForm','planForm','releaseContentForm','materialEditor','briefingImportForm'].includes(form.id)&&!states.has(form))states.set(form,snapshot(form));},true);
  document.addEventListener('reset',e=>saved(e.target),true);
  document.addEventListener('click',e=>{
    const target=e.target.closest?.('a[href],#logout,#cancelReset,.exam-actions button,#noticeNew,#noticeCancel,#adminEditCancel');if(!target)return;
    if(target.matches('a')&&(target.hasAttribute('download')||target.href===location.href||target.hash==='#dashboard'))return;
    if(!confirmLeave()){e.preventDefault();e.stopImmediatePropagation();}
  },true);
  window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue='';}});

  const scopeFields=new Map();
  const scopeFor=el=>['scoreExam','scoreSubject'].includes(el.id)?document.getElementById('scoreForm'):['trendCurriculum','trendSubject','trendMetric','trendProvider'].includes(el.id)?document.getElementById('goalForm'):null;
  const remember=e=>{if(e.target instanceof HTMLSelectElement&&scopeFor(e.target))scopeFields.set(e.target,e.target.value);};
  document.addEventListener('focusin',remember,true);document.addEventListener('pointerdown',remember,true);
  document.addEventListener('change',e=>{const form=scopeFor(e.target);if(!form)return;const next=e.target.value,previous=scopeFields.get(e.target);if(previous!==undefined)e.target.value=previous;const changed=dirty(form);e.target.value=next;if(e.isTrusted&&changed&&!confirm('저장하지 않은 입력이 있습니다. 선택을 바꾸고 입력을 지울까요?')){if(scopeFields.has(e.target))e.target.value=scopeFields.get(e.target);e.stopImmediatePropagation();return;}scopeFields.set(e.target,e.target.value);queueMicrotask(()=>saved(form));},true);
  window.EduDrafts={saved,dirty,confirmLeave};
})();
