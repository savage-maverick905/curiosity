const CACHE='curiosity-v18', FILES=['./','index.html','css/style.css','js/app.js','js/ai.js','js/cards.js','js/exam.js','vendor/pdf.js','vendor/pdf.worker.js','js/ui.js','fonts/Poppins-Regular.ttf','fonts/Poppins-Bold.ttf','js/settings.js','js/backup.js','js/core.js','js/db.js','js/search.js','js/compare.js','js/modes.js','js/review.js','js/insights.js','js/progress.js','manifest.webmanifest','icons/icon.svg','icons/192.png','icons/512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('curiosity-')&&x!==CACHE).map(x=>caches.delete(x))))));
self.addEventListener('fetch',e=>e.respondWith(caches.open(CACHE).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request))));
self.addEventListener('message',e=>{if(e.data==='skip')self.skipWaiting();});
