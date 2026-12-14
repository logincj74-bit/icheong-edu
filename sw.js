/* Public shell only. Never cache Supabase calls, credentials, private scores or callback URLs. */
const CACHE='icheong-edu-public-shell-2';
const FILES=['./','./index.html','./release.css?v=admissions-review1','./release-shell.js?v=release1','./release-runtime.js?v=release1','./draft-guard.js?v=release1','./navigation.js?v=nav1','./icheong-one-id.js?v=2','./icheong-one-id.css?v=2','./icheong-sso.js?v=1','./manifest.webmanifest','./assets/cheongla-icon-192-v2.png','./assets/cheongla-icon-512-v2.png','./support.html','./terms.html','./offline.html'];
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
