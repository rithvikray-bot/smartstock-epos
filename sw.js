/* Offline app shell. All checkout code and styles are embedded in index.html. */
const CACHE='smartstock-shell-v41';
const HOME=new URL('./',self.registration.scope).href;
const assets=['','manifest.webmanifest','icon-192.png','icon-512.png','zxing.min.js','zxing-LICENSE.txt'].map(p=>new URL(p,HOME).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await cache.addAll(assets.map(url=>new Request(url,{cache:'reload'})));
 const page=await cache.match(HOME);
 if(!page||!(page.headers.get('content-type')||'').includes('text/html'))throw Error('Invalid app shell');
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('smartstock-shell-')&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('message',event=>{
 if(event.data?.type==='CHECK_OFFLINE'&&event.ports[0])event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  const checks=await Promise.all(assets.map(url=>cache.match(url)));
  event.ports[0].postMessage({ready:checks.every(Boolean),version:CACHE});
 })());
});
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
 const homePath=new URL(HOME).pathname,indexPath=new URL('index.html',HOME).pathname;
 if(req.mode==='navigate'&&(url.pathname===homePath||url.pathname===indexPath)){
  event.respondWith((async()=>{
   const cache=await caches.open(CACHE),fallback=await cache.match(HOME);
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),2500);
   try{
    const res=await fetch(req,{signal:controller.signal,cache:'no-cache'});
    if(res.ok&&(res.headers.get('content-type')||'').includes('text/html')){
     await cache.put(HOME,res.clone());return res;
    }
    return fallback||res;
   }catch(e){return fallback||new Response('Connect once to install Retail Buddy.',{status:503,headers:{'Content-Type':'text/plain'}});}
   finally{clearTimeout(timer);}
  })());return;
 }
 if(/^\/(?:retail-ai-worker\.js|retail-buddy-files\.js|retail-excel\.js|retail-pdfjs\/pdf(?:\.worker)?\.mjs)$/.test(url.pathname)){event.respondWith((async()=>{const cache=await caches.open(CACHE);const saved=await cache.match(req);if(saved)return saved;const res=await fetch(req);if(res.ok&&/javascript|ecmascript/i.test(res.headers.get('content-type')||''))await cache.put(req,res.clone());return res;})());return;}
 if(assets.includes(url.href)&&url.href!==HOME)event.respondWith((async()=>{
  const cache=await caches.open(CACHE);return (await cache.match(url.href))||fetch(req);
 })());
});
