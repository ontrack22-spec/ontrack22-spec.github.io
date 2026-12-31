const cacheName='car-maintenance-cache-v62';
const scope=new URL(self.registration.scope);
const scheduleRoot=new URL('./maintenance-schedules/',scope).href;
const catalog=new URL('./vehicle-types.txt',scope).href;
const urls=['./','./index.html','./privacy.html','./vehicle-types.txt','./style.css?v=57','./app.js?v=60','./schedule-viewer.js?v=56','./maintenance-match.js?v=50','./car-catalog-view.js?v=62','./push-ui.js?v=51','./car-system-map.js?v=1','./car-system-map.css?v=1','./car-models.js?v=31','./brand-logos.js?v=29','./brand-logos.webp?v=29','./app.webmanifest?v=20','./icon.svg','./icon-192.png','./icon-512.png'].map(p=>new URL(p,scope).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(cacheName);await cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})));await self.skipWaiting()})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const k of await caches.keys()){if(k.startsWith('car-maintenance-cache-')&&k!==cacheName)await caches.delete(k)}await self.clients.claim()})()));
self.addEventListener('fetch',event=>{const r=event.request;if(r.method!=='GET'||!r.url.startsWith(scope.href))return;if(r.url.startsWith(scheduleRoot)&&new URL(r.url).pathname.endsWith('.json')){event.respondWith((async()=>{const cache=await caches.open(cacheName);try{const response=await fetch(r);if(response.ok){await cache.put(r,response.clone()).catch(()=>{});return response}}catch{}return await cache.match(r)||Response.error()})());return}if(r.url===catalog){event.respondWith((async()=>{
 const cache=await caches.open(cacheName);
 try{const response=await fetch(r);if(response.ok&&!response.headers.get('content-type')?.includes('text/html')){await cache.put(catalog,response.clone()).catch(()=>{});return response}}catch{}
 return await cache.match(catalog)||Response.error();
 })());return}if(r.mode==='navigate'){event.respondWith(fetch(r).catch(async()=>await caches.match(new URL(r.url).pathname===new URL('./privacy.html',scope).pathname?new URL('./privacy.html',scope).href:new URL('./index.html',scope).href)||Response.error()));return}if(urls.includes(r.url))event.respondWith(caches.match(r).then(hit=>hit||fetch(r)))});

self.addEventListener('push',event=>{
 let data;
 try{data=event.data?.json()}catch{return}
 if(!['test','maintenance'].includes(data?.kind))return;
 const test=data.kind==='test';
 const date=Number.isSafeInteger(data.dueAt)?new Intl.DateTimeFormat('ar-EG',{dateStyle:'medium',timeStyle:'short'}).format(new Date(data.dueAt)):'';
 event.waitUntil(self.registration.showNotification(test?'تجربة إشعار Ontrack':'تذكير معاد الصيانة',{
  body:test?'الإشعار التجريبي وصل من Ontrack.':date?'ميعاد التذكير: '+date+'. افتح Ontrack للمراجعة.':'راجع ميعاد الصيانة في Ontrack.',
  icon:new URL('./icon-192.png',scope).href,tag:test?'ontrack-test':'ontrack-maintenance',lang:'ar',dir:'rtl',data:{ontrack:true,test}
 }));
});
self.addEventListener('notificationclick',event=>{
 if(!event.notification.data?.ontrack)return;
 event.notification.close();
 const target=new URL('./#more',scope).href;
 event.waitUntil((async()=>{
  const open=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).find(c=>c.url.startsWith(scope.href));
  if(open){await open.navigate(target);await open.focus();return}
  await self.clients.openWindow(target);
 })());
});
