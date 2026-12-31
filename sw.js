/* Public shell only. Never cache Supabase calls, credentials, private scores or callback URLs. */
const CACHE='icheong-edu-public-shell-126';
const FILES=['./','./index.html','./release.css?v=home52','./release-shell.js?v=home41','./release-runtime.js?v=release1','./draft-guard.js?v=release1','./navigation.js?v=nav2','./icheong-one-id.js?v=2','./icheong-one-id.css?v=2','./icheong-sso.js?v=1','./manifest.webmanifest','./assets/icheong-edu-icon-192.png?v=3','./assets/icheong-edu-mark.png?v=1','./assets/icheong-edu-icon-512.png?v=3','./support.html','./terms.html','./offline.html'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('icheong-edu-public-shell-')&&key!==CACHE).map(key=>caches.delete(key))))));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url),scope=new URL(self.registration.scope);
 if(req.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 // Auth callbacks are never cached. Offline callback failure gets a neutral page only.
 if(req.mode==='navigate'){
  event.respondWith(fetch(req).catch(async()=>{
   if(url.search||url.hash)return(await caches.match(new URL('offline.html',scope)))||Response.error();
   return(await caches.match(new URL('index.html',scope)))||Response.error();
  }));return;
 }
 if(!FILES.some(file=>new URL(file,scope).href===url.href))return;
 event.respondWith(fetch(req).then(response=>{if(response.ok){const clone=response.clone();caches.open(CACHE).then(cache=>cache.put(req,clone));}return response;}).catch(()=>caches.match(req)));
});
// 새 브리핑 웹 푸시: 알림을 누르면 해당 브리핑으로 이동
self.addEventListener('push',event=>{
 let d={};try{d=event.data?event.data.json():{};}catch{}
 const title=String(d.title||'이청 Edu 입시 주간 브리핑').slice(0,80),body=String(d.body||'이번 주 대학입시 주요 변경사항이 업데이트되었습니다.').slice(0,200);
 const id=/^[0-9a-f-]{36}$/i.test(String(d.briefingId||''))?d.briefingId:'';
 event.waitUntil(self.registration.showNotification(title,{body,icon:new URL('assets/icheong-edu-icon-192.png',self.registration.scope).href,tag:id?'brief-'+id:'edu-test',data:{id}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const id=event.notification.data?.id||'',dest=new URL(self.registration.scope);if(id)dest.searchParams.set('b',id);dest.hash='briefings';
 event.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{for(const c of list){if(c.url.startsWith(self.registration.scope)&&'navigate' in c)return c.navigate(dest.href).then(w=>(w||c).focus());}return clients.openWindow(dest.href);}));
});
