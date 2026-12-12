/* Service worker: cache only the explicit offline library shell, never session pages. */
const SHELL='athari-shell-v1';
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(['/offline.html','/offline-library.js','/athari-192.png']))));
self.addEventListener('activate',e=>e.waitUntil(Promise.all([self.clients.claim(),caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('athari-shell-')&&k!==SHELL).map(k=>caches.delete(k))))])));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin)return;if(['/offline.html','/offline-library.js','/athari-192.png'].includes(u.pathname)){e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)));return;}if(e.request.mode==='navigate'&&!/^\/(api|auth|account|login|register|forgot-password|reset-password)(\/|$)/.test(u.pathname))e.respondWith(fetch(e.request).catch(()=>caches.match('/offline.html')));});
