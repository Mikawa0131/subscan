'use strict';

// アプリ本体をキャッシュしてオフラインでも開けるようにする。
// 方針：ネット優先（更新がすぐ反映される）→ つながらなければキャッシュ。
// ファイルを追加したら APP_FILES に足し、VERSION を上げてください。
const VERSION = 'v29';
const CACHE = `subscan-${VERSION}`;
const APP_FILES = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'presets.js',
  'lib.js',
  'crud.js',
  'garbage.js',
  'fridge.js',
  'bousai.js',
  'loans.js',
  'tools.js',
  'money2.js',
  'food.js',
  'body.js',
  'learn.js',
  'budget.js',
  'todo.js',
  'habits.js',
  'notes.js',
  'events.js',
  'anniv.js',
  'expiry.js',
  'savings.js',
  'health.js',
  'meds.js',
  'import.js',
  'wish.js',
  'points.js',
  'split.js',
  'media.js',
  'cards.js',
  'goals.js',
  'chores.js',
  'templates.js',
  'trips.js',
  'family.js',
  'icsimport.js',
  'barcode.js',
  'receipt.js',
  'emergency.js',
  'yearly.js',
  'today.js',
  'features.js',
  'cleanup.js',
  'shopping.js',
  'stock.js',
  'recipes.js',
  'focus.js',
  'report.js',
  'game.js',
  'weather.js',
  'sync.js',
  'nlp.js',
  'search.js',
  'photos.js',
  'lock.js',
  'smart.js',
  'shell.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('subscan-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  // GitHub API（同期）など、ほかのサイトへの通信には手を出さない
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // 自動テスト（隔離環境）のページはキャッシュを通さない
  if (new URL(req.url).searchParams.has('test') || req.url.includes('tests.')) return;
  e.respondWith(
    // ブラウザのHTTPキャッシュに古い版が残っていても、必ずサーバーに最新か確認する
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))),
  );
});
