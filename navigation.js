// Browser-tab history only; no credentials or page contents are stored.
(() => {
  'use strict';
  const KEY='icheong-edu-navigation-v1', FIELD='eduNavigation';
  const uid=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  const fromHome=()=>{try{return ['https://icheong.com','https://www.icheong.com'].includes(new URL(document.referrer).origin);}catch{return false;}};
  const read=()=>{try{return JSON.parse(sessionStorage.getItem(KEY));}catch{return null;}};
  const write=()=>{try{sessionStorage.setItem(KEY,JSON.stringify(journal));}catch{}};
  const originalPush=history.pushState.bind(history), originalReplace=history.replaceState.bind(history);
  let journal=read(), current=history.state?.[FIELD], currentUrl=location.href;
  const valid=value=>value&&journal&&value.id===journal.id&&Number.isInteger(value.index)&&value.index>=0&&value.index<=journal.end;
  const mark=()=>originalReplace({...history.state,[FIELD]:current},'');
  if(!valid(current)){journal={id:uid(),end:0,fromHome:fromHome()};current={id:journal.id,index:0};mark();write();}
  const nav=document.createElement('nav');nav.className='edu-tools';nav.setAttribute('aria-label','화면 이동');
  nav.innerHTML='<button type="button" data-edu-back>← 뒤로</button><button type="button" data-edu-forward>앞으로 →</button><a href="https://icheong.com/" aria-label="이청닷컴 홈페이지로 가기">이청닷컴</a><a href="#home">Edu 홈</a>';
  document.body.prepend(nav);
  const previous=nav.querySelector('[data-edu-back]'), next=nav.querySelector('[data-edu-forward]');
  const can=d=>d===-1?(current.index>0||current.index===0&&journal.fromHome&&history.length>1):current.index<journal.end;
  const sync=()=>{previous.disabled=!can(-1);next.disabled=!can(1);};
  let moving=false;
  const step=d=>{if(moving||!can(d)||window.EduDrafts&&!window.EduDrafts.confirmLeave())return false;moving=true;history.go(d);setTimeout(()=>moving=false,1000);return true;};
  previous.onclick=()=>step(-1);next.onclick=()=>step(1);
  history.pushState=function(state,title,url){const next={id:journal.id,index:current.index+1};const result=originalPush({...state,[FIELD]:next},title,url);current=next;journal.end=current.index;currentUrl=location.href;write();sync();return result;};
  history.replaceState=function(state,title,url){const result=originalReplace({...state,[FIELD]:current},title,url);currentUrl=location.href;sync();return result;};
  function changed(event){
    const expected=moving;
    const destination=history.state?.[FIELD];
    if(event?.type==='popstate'&&!expected&&valid(destination)&&destination.index!==current.index&&window.EduDrafts?.dirty()&&!window.EduDrafts.confirmLeave()){moving=true;history.go(current.index-destination.index);return;}
    moving=false;
    const saved=read();if(saved?.id===journal.id)journal=saved;
    const state=history.state?.[FIELD];
    if(valid(state)){current=state;}
    else {current={id:journal.id,index:current.index+1};journal.end=current.index;mark();write();}
    currentUrl=location.href;sync();
  }
  window.addEventListener('popstate',changed);
  window.addEventListener('pageshow',changed);
  window.addEventListener('hashchange',()=>{if(location.href!==currentUrl)changed();});
  document.addEventListener('click',e=>{
    if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    const a=e.target.closest?.('a[href]');if(!a||a.target&&a.target!=='_self'||a.hasAttribute('download'))return;
    const url=new URL(a.href,location.href);
    if(url.origin!==location.origin||url.pathname!==location.pathname||url.search!==location.search||!url.hash||url.href===location.href)return;
    const target=document.getElementById(decodeURIComponent(url.hash.slice(1)));if(!target)return;
    e.preventDefault();history.pushState(history.state,'',url.href);window.dispatchEvent(new HashChangeEvent('hashchange'));target.scrollIntoView();
  });
  const edited=new WeakSet();
  document.addEventListener('input',e=>{if(e.isTrusted&&e.target?.matches('input,textarea,select')&&e.target.closest('form'))edited.add(e.target);},true);
  const dirty=()=>Array.from(document.querySelectorAll('input,textarea,select')).some(el=>edited.has(el)&&(el.type==='checkbox'?el.checked!==el.defaultChecked:el.value!==el.defaultValue));
  // Swipes may start on cards, links and buttons (a moved finger never clicks); only editing and media controls keep the gesture.
  const excluded='input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="slider"],canvas,video,iframe,dialog,[data-no-swipe]';
  let touch=null;
  const blocked=()=>document.querySelector('dialog[open],[aria-modal="true"]')||(window.visualViewport?.scale||1)>1.01;
  const scroller=target=>{for(let n=target;n&&n!==document.body;n=n.parentElement)if(n.scrollWidth>n.clientWidth+3&&/auto|scroll/.test(getComputedStyle(n).overflowX))return true;return false;};
  document.addEventListener('touchstart',e=>{
    touch=null;if(e.touches.length!==1||blocked()||e.target.closest?.(excluded)||scroller(e.target)||dirty())return;
    const t=e.touches[0];if(t.clientX<24||t.clientX>innerWidth-24)return;
    touch={id:t.identifier,x:t.clientX,y:t.clientY,at:Date.now()};
  },{passive:true});
  document.addEventListener('touchmove',e=>{
    if(!touch)return;if(e.touches.length!==1||blocked()){touch=null;return;}
    const t=e.touches[0],dx=t.clientX-touch.x,dy=t.clientY-touch.y;
    if(Math.abs(dy)>12&&Math.abs(dy)>=Math.abs(dx)){touch=null;return;}
    if(Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)*1.5&&can(dx<0?-1:1)&&e.cancelable)e.preventDefault();
  },{passive:false});
  document.addEventListener('touchend',e=>{
    const s=touch;touch=null;if(!s||e.touches.length||blocked()||dirty()||getSelection()?.toString())return;
    const t=Array.from(e.changedTouches).find(t=>t.identifier===s.id);if(!t)return;
    const dx=t.clientX-s.x,dy=t.clientY-s.y;
    if(Date.now()-s.at<1000&&Math.abs(dx)>=70&&Math.abs(dx)>Math.abs(dy)*1.5){if(step(dx<0?-1:1)&&e.cancelable)e.preventDefault();}
  },{passive:false});
  document.addEventListener('touchcancel',()=>touch=null,{passive:true});
  sync();
})();
