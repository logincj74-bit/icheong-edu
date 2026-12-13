(() => {
  const banner=document.createElement('p');banner.id='networkStatus';banner.setAttribute('role','status');banner.className='network-banner';document.querySelector('main').prepend(banner);
  const sync=()=>{banner.hidden=navigator.onLine;banner.textContent=navigator.onLine?'':'오프라인입니다. 계정 조회와 저장은 인터넷 연결이 필요합니다. 저장 성공 안내가 표시되기 전에는 화면을 닫지 마세요.';};
  addEventListener('online',sync);addEventListener('offline',sync);sync();
  if('serviceWorker' in navigator&&!window.Capacitor?.isNativePlatform?.()&&location.protocol==='https:'&&!location.hostname.endsWith('.invalid'))navigator.serviceWorker.register('./sw.js').catch(()=>{});
})();
