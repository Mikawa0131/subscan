'use strict';

// 各機能で共通に使う小道具。
// app.js で定義済みの $, yen, esc, toISO, today, parseDate, daysBetween, fmtDate, addMonths もそのまま使える。

const DATA_KEYS = [
  'subscan-v1',          // 支払い（サブスク・固定費）
  'subscan-settings-v1', // リマインダー設定
  'kurashi-budget-v1',   // 家計簿
  'kurashi-todos-v1',    // ToDo
  'kurashi-habits-v1',   // 習慣
  'kurashi-notes-v1',    // メモ・日記
];

function readStore(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function writeStore(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 保存できない環境 */ }
}

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
const WEEKDAY = '日月火水木金土';

// 画面下に短いお知らせを出す
let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

// 各ページの描画関数を登録しておく場所（shell.js が切り替え時に呼ぶ）
const Pages = {};
