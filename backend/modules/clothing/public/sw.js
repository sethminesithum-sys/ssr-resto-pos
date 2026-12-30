// Installation support only. Do not cache login responses, receipts or any shop data.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',()=>{ /* browser handles online requests; no app cache */ });
