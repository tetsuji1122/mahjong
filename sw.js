'use strict';
/* Service Worker：オフラインでも遊べるようにする。HTMLは Network First、その他は Cache First。
 * ASSETS のファイルを変更したら VERSION を更新する（tests/pwa.test.js が新しい値を教えてくれる） */
const VERSION = '58dba793';
const PREFIX = 'mahjong-';
const CACHE = PREFIX + VERSION;

// ここに無いファイル（tiles-preview.html・tests/ など）はキャッシュも横取りもしない
const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/base.css',
  'css/table.css',
  'css/tile.css',
  'css/panel.css',
  'css/hand.css',
  'css/meld.css',
  'css/modal.css',
  'css/effects.css',
  'js/tiles.js',
  'js/tile-svg.js',
  'js/state.js',
  'js/agari.js',
  'js/score.js',
  'js/flow.js',
  'js/cpu.js',
  'js/result.js',
  'js/render.js',
  'js/save.js',
  'js/effects.js',
  'js/menu.js',
  'js/fit.js',
  'js/main.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-192.png',
  'icons/maskable-512.png',
];
const URLS = new Set(ASSETS.map(a => new URL(a, self.location).href));

self.addEventListener('install', e => {
  self.skipWaiting();
  // HTTPキャッシュに残った古いファイルを取り込まないように取り直す
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/** HTML：通信を優先し、つながらない・エラーのときはキャッシュを返す */
async function networkFirst(request, url) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    if (res.type === 'opaqueredirect') return res;           // ログイン画面などへの転送はそのまま
    if (res.ok) { await cache.put(url, res.clone()); return res; }
    return (await cache.match(url)) || res;
  } catch (err) {
    const hit = await cache.match(url);
    if (hit) return hit;
    throw err;
  }
}

/** 静的ファイル：キャッシュを優先し、無ければ取得して保存する */
async function cacheFirst(request, url) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(url);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) await cache.put(url, res.clone());
  return res;
}

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  const url = u.origin + u.pathname;
  if (!URLS.has(url)) return;
  const isHtml = e.request.mode === 'navigate' || url.endsWith('/') || url.endsWith('.html');
  e.respondWith((isHtml ? networkFirst : cacheFirst)(e.request, url));
});
