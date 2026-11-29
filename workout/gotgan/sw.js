// 앱 파일은 항상 새로 받고(네트워크 먼저), 인터넷이 안 될 때만 휴대폰에 저장해 둔 것을 쓴다.
// 저장본을 먼저 주면 새 버전이 나왔을 때 예전 화면 코드와 새 디자인 파일이 섞여 깨질 수 있어서.
// 글꼴(jsdelivr)은 바뀌지 않으니 저장본 먼저. 구글 시트(script.google.com)는 저장하지 않는다.
const CACHE = 'gotgan-v3-1';
const SKIP = /script\.google(usercontent)?\.com/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || SKIP.test(req.url)) return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === location.origin;
  if (!sameOrigin && !/cdn\.jsdelivr\.net/.test(req.url)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // 주소의 #… 이나 ?… 와 상관없이 같은 페이지로
    const key = req.mode === 'navigate' ? new Request(new URL('./', location).href) : req;
    if (!sameOrigin) {
      const hit = await cache.match(key);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') cache.put(key, res.clone());
      return res;
    }
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok) cache.put(key, res.clone());
      return res;
    } catch {
      return (await cache.match(key)) ?? Response.error();
    }
  })());
});
