/* MD 변환기 — 오프라인용 서비스 워커
 *
 * 파일을 고친 뒤 다시 올릴 때는 아래 CACHE_VERSION 숫자를 하나 올리세요.
 * 그래야 아이폰이 새 파일을 받아 갑니다.
 */
const CACHE_VERSION = 1;
const CACHE_NAME = 'md-converter-v' + CACHE_VERSION;

// 앱 실행에 필요한 파일 전부 (mammoth 포함 — 오프라인에서도 .docx 변환 가능)
const PRECACHE_URLS = [
  './',
  'index.html',
  'app.js',
  'styles.css',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'vendor/purify.min.js',
  'vendor/marked.min.js',
  'vendor/turndown.min.js',
  'vendor/turndown-plugin-gfm.min.js',
  'vendor/mammoth.browser.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // cache: 'reload' → 브라우저 HTTP 캐시를 건너뛰고 서버의 최신 파일을 받음
      .then((cache) => cache.addAll(PRECACHE_URLS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith('md-converter-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // 다른 사이트 요청은 건드리지 않음

  // 페이지 열기: 캐시된 index.html 을 바로 보여줌 (오프라인에서도 실행)
  if (request.mode === 'navigate' && (url.pathname.endsWith('/') || url.pathname.endsWith('/index.html'))) {
    event.respondWith(
      caches.match('index.html').then((cached) => cached || fetch(request))
    );
    return;
  }

  // 나머지 파일: 캐시 우선, 없으면 네트워크에서 받아 캐시에 저장
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
