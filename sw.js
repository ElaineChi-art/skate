// 滑伴 · 離線快取（第一次打開後，課程與 3D 教練不用網路也能用）
const V = 'huaban-v3';
const CORE = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'js/app.js', 'js/skills.js', 'js/motions.js', 'js/rig.js', 'js/avatar.js', 'js/voice.js',
  'js/campage.js', 'js/coach.js', 'js/pose.js', 'js/ridepage.js', 'js/imu.js', 'js/analyze.js',
  'vendor/three/three.module.js', 'vendor/three/OrbitControls.js', 'icons/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// 程式：先拿網路最新版、失敗才用快取；模型等大檔：快取優先
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;
  const big = /vendor\/mediapipe\//.test(u.pathname);
  if (big) {
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((res) => { const cp = res.clone(); caches.open(V).then((c) => c.put(e.request, cp)); return res; })));
  } else {
    // 網路 3 秒沒回應就先用快取（滑板場訊號差時也能立刻打開），網路回來後背景更新
    const net = fetch(e.request).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(V).then((c) => c.put(e.request, cp)); } return res; });
    const slow = new Promise((ok) => setTimeout(ok, 3000)).then(() => caches.match(e.request)).then((r) => r || net);
    e.respondWith(Promise.race([net.catch(() => caches.match(e.request)), slow]));
  }
});
