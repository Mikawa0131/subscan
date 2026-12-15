'use strict';

// アプリ本体を保存して、すぐ・オフラインでも開けるようにする。
// 方針：保存してある版を使う（電波が弱くても待たない）。新しい版は VERSION が変わったときに
//       全ファイルをまとめて受け取り、入れ替わったら画面に「新しい版が届きました」を出す（js/core/app.js）。
// アプリのファイルを変えたら、必ず VERSION を上げてください（上げ忘れると、使っている人に届きません。
// 自動テストが上げ忘れを見つけます：tests/check-version.sh）。ファイルを足したら APP_FILES にも足す。
// 開発用の localhost だけはネット優先（書き換えがすぐ見えるように）。
const VERSION = 'v53';
const CACHE = `subscan-${VERSION}`;
const APP_FILES = [
  './',
  'index.html',
  'css/style.css',
  'js/core/boot.js',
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
  'js/home/directory.js',
  'js/todo/house.js',
  'js/shopping/things.js',
  'js/money/utility.js',
  'js/notes/social.js',
  'js/money/shift.js',
  'js/todo/time.js',
  'js/todo/decide.js',
  'js/health/body2.js',
  'js/money/plan.js',
  'js/notes/create.js',
  'js/shopping/closet.js',
  'js/notes/play.js',
  'js/core/shell.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
  'icons/icon.svg',
];

const DEV = location.hostname === 'localhost';

self.addEventListener('install', (e) => {
  // ブラウザの一時保存（GitHub Pages は10分）を通さず、必ずサーバーから最新を取る
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(APP_FILES.map((u) => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('subscan-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// ネットから取って保存する。つながらなければ保存してあるものを使う
const fromNetwork = (req) => fetch(req, { cache: 'no-cache' })
  .then((res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
    }
    return res;
  })
  .catch(() => caches.match(req, { ignoreSearch: true })
    .then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())));

// 保存してある版を使う。なければ（APP_FILES にないファイルなど）ネットから
const fromCache = (req) => caches.open(CACHE)
  .then((c) => c.match(req, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit || (req.mode === 'navigate' ? c.match('index.html') : undefined)))
  .then((hit) => hit || fromNetwork(req));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  // GitHub API（同期）など、ほかのサイトへの通信には手を出さない
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // 自動テスト（隔離環境）のページはキャッシュを通さない
  if (new URL(req.url).searchParams.has('test') || req.url.includes('tests.')) return;
  e.respondWith(DEV ? fromNetwork(req) : fromCache(req));
});
