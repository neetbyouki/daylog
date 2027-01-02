// Daylog のサービスワーカー
// ・画面のファイルを覚えておき、電波がなくても開けるようにする（記録は store.js が端末に覚えている）
// ・Daylogからの通知（Web Push）を受け取って出す
const CACHE = 'daylog-shell-v76';
const SHELL = ['./', './index.html', './boot.js', './store.js', './galaxy.js', './app/parts.json', './manifest.webmanifest', './icons/icon-192.png'];
const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(async c => {
    await c.addAll(SHELL);
    // 本体の部品（app/parts.json に書いてあるファイル）も覚えておく
    const parts = await (await fetch('./app/parts.json', { cache: 'no-cache' })).json();
    await c.addAll(parts.map(p => './app/' + p));
    try { await c.add(LIB); } catch (_) {}
  }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // 部品（supabase-js など、版を固定しているもの）は覚えている方を先に使う
  if (u.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })));
    return;
  }
  if (u.origin !== location.origin) return;
  // PC画面の組み立て済みのファイル（名前に中身の印が入っていて、変わらない）とホワイトボードの字は、覚えている方を先に使う（ホワイトボードを電波なしでも開けるように）
  if (/\/desk\/(assets|fonts)\//.test(u.pathname)) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })));
    return;
  }
  // 画面のファイルは新しい版を優先し、つながらないときだけ覚えている版を出す。ブラウザの控え（Pages は10分）も毎回確かめ直す（古い boot.js が残って、古い部品が読まれないように）
  // 画面を開く要求（navigate）には RequestInit を付けられないので、URL から作り直す
  const fresh = e.request.mode === 'navigate' ? new Request(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(e.request, { cache: 'no-cache' });
  e.respondWith(fetch(fresh).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(hit => hit || caches.match('./index.html'))));
});

// ── Daylogからの通知
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : '' }; }
  const show = () => self.registration.showNotification(d.title || 'Daylog', {
    body: d.body || '', tag: d.tag || undefined, renotify: !!d.tag, requireInteraction: !!d.sticky,
    icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: d.url || './' }, vibrate: d.vibrate || undefined,
  });
  // タイマーの終わりは、Daylogを開いて見ている端末では画面の方が知らせるので、通知は出さない
  if (d.kind === 'timer') e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => (ws.some(w => w.visibilityState === 'visible') ? null : show())));
  else e.waitUntil(show());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    for (const w of ws) if (w.url.startsWith(self.registration.scope) && 'focus' in w) return w.focus();
    return self.clients.openWindow(url);
  }));
});
