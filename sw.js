/* رسمة ← DXF — Service Worker
   - يخزّن قشرة الموقع (الصفحة + المانيفست + الأيقونات) عشان يفتح أوفلاين.
   - الصفحة الرئيسية: الشبكة الأول (عشان التحديثات توصل)، والكاش وقت انقطاع النت.
   - باقي الملفات: الكاش الأول مع تحديث في الخلفية.
*/
const VERSION = 'v5';
const CACHE = 'rasm-dxf-' + VERSION;
const SHELL = [
  './', './index.html', './manifest.json',
  './icon-192.png', './icon-512.png', './icon-maskable-512.png',
  // قارئ PDF محلي (تخزينه معناه إن تحويل PDF يشتغل أوفلاين من أول مرة)
  './pdf.min.mjs', './pdf.worker.min.mjs'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // كل ملف لوحده: لو واحد فشل ما يفشّلش التثبيت كله
    await Promise.all(SHELL.map(async (url) => {
      try { await cache.add(new Request(url, { cache: 'reload' })); } catch (e) { /* تجاهل */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // ملفات CDN تروح للشبكة زي ما هي

  // طلبات التنقل (فتح الصفحة): شبكة الأول -> كاش
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(CACHE);
        cache.put('./index.html', fresh.clone());
        return fresh;
      } catch (e) {
        const cache = await caches.open(CACHE);
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }
    })());
    return;
  }

  // باقي الملفات: كاش الأول + تحديث خلفي
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    const network = fetch(req).then((res) => {
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    return hit || (await network) || Response.error();
  })());
});
