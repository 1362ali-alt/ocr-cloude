const V='case-ocr-v2';
const FILES=['./','./index.html','./app.js','./manifest.json','./icon-192.png','./icon-512.png','./lib/tesseract.min.js','./lib/worker.min.js','./core/tesseract-core-lstm.js','./core/tesseract-core-lstm.wasm','./core/tesseract-core-lstm.wasm.js','./core/tesseract-core-simd-lstm.wasm.js','./core/tesseract-core-simd-lstm.js','./core/tesseract-core-simd-lstm.wasm','./lang/eng.traineddata.gz','./lang_best/fas.traineddata.gz','./lang_best/ara.traineddata.gz','./lang_best/eng.traineddata.gz'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});
