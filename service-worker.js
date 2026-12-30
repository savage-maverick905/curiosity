const CACHE='curiosity-v23', FILES=['./','index.html','css/style.css','js/app.js','js/ai.js','js/providers.js','js/roxanne.js','vendor/6d-engine.js','js/cards.js','js/exam.js','vendor/pdf.js','vendor/pdf.worker.js','js/ui.js','fonts/Poppins-Regular.ttf','fonts/Poppins-Bold.ttf','js/settings.js','js/backup.js','js/core.js','js/db.js','js/search.js','js/compare.js','js/modes.js','js/review.js','js/insights.js','js/progress.js','manifest.webmanifest','icons/icon.svg','icons/192.png','icons/512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('curiosity-')&&x!==CACHE).map(x=>caches.delete(x))))));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='POST'||!new URL(e.request.url).pathname.endsWith('/share'))return;
  e.stopImmediatePropagation();
  e.respondWith((async()=>{let query='';
    try{const files=(await e.request.formData()).getAll('docs'),c=await caches.open('shared-files');let i=0;
      for(const f of files)await c.put('shared/'+Date.now()+'-'+i++,new Response(f,{headers:{'x-name':encodeURIComponent(f.name)}}));}
    catch(x){query='?shareError='+encodeURIComponent(x.name+': '+x.message);}
    return Response.redirect(new URL('./'+query+'#ai',self.registration.scope).href,303);})());
});
self.addEventListener('fetch',e=>e.request.url.includes('/api/engine?')?e.respondWith(caches.open('six-engine').then(async c=>{
  try{const r=await fetch(e.request);if(r.ok||r.type==='opaque'){await c.put(e.request,r.clone());return r;}await c.delete(e.request,{ignoreVary:true});return r;}
  catch(x){return await c.match(e.request,{ignoreVary:true})||Response.error();}})):e.respondWith(caches.open(CACHE).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request))));
self.addEventListener('message',e=>{if(e.data==='skip')self.skipWaiting();});
