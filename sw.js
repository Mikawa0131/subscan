'use strict';

// アプリ本体をキャッシュしてオフラインでも開けるようにする。
// 方針：ネット優先（更新がすぐ反映される）→ つながらなければキャッシュ。
// ファイルを追加したら APP_FILES に足し、VERSION を上げてください（パスは js/<タブ>/ファイル名）。
const VERSION = 'v38';
const CACHE = `subscan-${VERSION}`;
const APP_FILES = [
  './',
  'index.html',
  'css/style.css',
  'js/core/migrate.js',
  'js/core/app.js',
  'js/money/presets.js',
  'js/core/lib.js',
  'js/core/crud.js',
  'js/todo/garbage.js',
  'js/shopping/fridge.js',
  'js/shopping/bousai.js',
  'js/money/loans.js',
  'js/home/tools.js',
  'js/money/money2.js',
  'js/shopping/food.js',
  'js/health/body.js',
  'js/notes/learn.js',
  'js/money/budget.js',
  'js/todo/todo.js',
  'js/health/habits.js',
  'js/notes/notes.js',
  'js/calendar/events.js',
  'js/calendar/anniv.js',
  'js/calendar/expiry.js',
  'js/money/savings.js',
  'js/health/health.js',
  'js/health/meds.js',
  'js/money/import.js',
  'js/money/wish.js',
  'js/money/points.js',
  'js/money/split.js',
  'js/notes/media.js',
  'js/notes/cards.js',
  'js/notes/goals.js',
  'js/todo/chores.js',
  'js/todo/templates.js',
  'js/calendar/trips.js',
  'js/notes/family.js',
  'js/calendar/icsimport.js',
  'js/shopping/barcode.js',
  'js/money/receipt.js',
  'js/notes/emergency.js',
  'js/home/yearly.js',
  'js/home/today.js',
  'js/core/features.js',
  'js/core/cleanup.js',
  'js/shopping/shopping.js',
  'js/shopping/stock.js',
  'js/shopping/recipes.js',
  'js/todo/focus.js',
  'js/home/report.js',
  'js/home/game.js',
  'js/home/weather.js',
  'js/core/sync.js',
  'js/core/nlp.js',
  'js/core/search.js',
  'js/core/photos.js',
  'js/core/lock.js',
  'js/home/smart.js',
  'js/home/start.js',
  'js/core/shell.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
  'icons/icon.svg',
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
