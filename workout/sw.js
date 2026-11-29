// 앱 껍데기(HTML·CSS·JS·아이콘·글꼴)를 휴대폰에 저장해 두고 바로 띄운다.
// 저장본을 먼저 주고, 뒤에서 새 파일을 받아 저장본을 바꾼다 → 새 버전은 다음에 열 때 보인다.
// 구글 시트(script.google.com)와 글자 인식 도구는 저장하지 않는다.
const CACHE = 'badagym-v1';
const SKIP = /script\.google(usercontent)?\.com|tesseract|traineddata/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || SKIP.test(req.url)) return;
  const sameOrigin = new URL(req.url).origin === location.origin;
  // /gotgan 은 같은 주소에 얹은 바다네 곳간 v2 (자기 서비스 워커가 따로 있다). 끝에 / 가 없는 주소도 비켜 간다
  if (sameOrigin && /^\/gotgan(\/|$)/.test(new URL(req.url).pathname)) return;
  if (!sameOrigin && !/cdn\.jsdelivr\.net/.test(req.url)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // 주소의 #… 이나 ?… 와 상관없이 같은 페이지로
    const key = req.mode === 'navigate' ? new Request(new URL('./', location).href) : req;
    const cached = await cache.match(key);
    const fresh = fetch(req).then((res) => {
      if (res.ok || res.type === 'opaque') cache.put(key, res.clone());
      return res;
    }).catch(() => null);
    if (cached) {
      e.waitUntil(fresh);
      return cached;
    }
    return (await fresh) ?? Response.error();
  })());
});
