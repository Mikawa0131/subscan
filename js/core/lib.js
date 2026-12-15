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
  'kurashi-events-v1',   // 予定
  'kurashi-shopping-v1', // 買い物リスト
  'kurashi-todo-log-v1', // ToDoを完了した日の記録（振り返り用）
  'kurashi-stock-v1',    // 在庫
  'kurashi-recipes-v1',  // レシピ・献立
  'kurashi-focus-v1',    // 集中タイマーの記録
  'kurashi-expiry-v1',   // 期限（保証・書類など）
  'kurashi-savings-v1',  // 貯金目標
  'kurashi-health-v1',   // 体調・気分
  'kurashi-meds-v1',     // お薬
  'kurashi-wish-v1',     // 欲しいもの
  'kurashi-split-v1',    // 割り勘
  'kurashi-media-v1',    // 読書・映画ログ
  'kurashi-cards-v1',    // 単語帳
  'kurashi-goals-v1',    // 目標
  'kurashi-chores-v1',   // 家事・お手入れ
  'kurashi-points-v1',   // ふるさと納税・ポイント
  'kurashi-trips-v1',    // 旅行・お出かけ
  'kurashi-family-v1',   // 家族・ペット
  'kurashi-emergency-v1', // もしものときのカード
  'kurashi-barcodes-v1', // バーコードと商品名の対応
  'kurashi-garbage-v1',  // ゴミ出しカレンダー
  'kurashi-fridge-v1',   // 冷蔵庫の中身
  'kurashi-bousai-v1',   // 防災備蓄
  'kurashi-bousai-conf-v1', // 防災備蓄の人数・日数
  'kurashi-loans-v1',    // ローン・分割払い
  'kurashi-tools-v1',    // 道具箱（くじの候補・カウンター）
  'kurashi-income-v1', // 定期収入
  'kurashi-assets-v1', // 資産の記録
  'kurashi-poikatsu-v1', // ポイ活
  'kurashi-allowance-v1', // お小遣い帳
  'kurashi-medical-v1', // 医療費控除
  'kurashi-exchange-v1', // 両替メモ
  'kurashi-mealprep-v1', // 作り置き
  'kurashi-meals-v1',    // 食事の記録
  'kurashi-plants-v1',   // 植物の水やり
  'kurashi-care-v1',     // 洗濯表示・お手入れ
  'kurashi-cycle-v1',    // 周期の記録
  'kurashi-checkup-v1',  // 健康診断の結果
  'kurashi-workout-v1',  // 運動ログ
  'kurashi-sleep-v1',    // 睡眠
  'kurashi-mind-v1',     // 呼吸・瞑想・目の休憩の記録
  'kurashi-til-v1', // 今日の学び（TIL）
  'kurashi-quotes-v1', // 名言・好きな言葉
  'kurashi-bucket-v1', // いつかやりたいこと（体験リスト）
  'kurashi-phrase-v1', // 1日1フレーズ（語学）
  'kurashi-practice-v1', // 練習ログ（楽器・語学・資格）
  'kurashi-where-v1',    // あれどこ？（しまった場所）
  'kurashi-car-v1',      // 車・バイク（給油・整備）
  'kurashi-repairs-v1',  // 修理・工事の履歴
  'kurashi-prices-v1',   // 底値メモ
  'kurashi-belongings-v1', // 持ち物台帳
  'kurashi-parcels-v1',  // 届く荷物
  'kurashi-utility-v1',  // 光熱費
  'kurashi-people-v1',   // 人のメモ
  'kurashi-gifts-v1',    // 贈り物の記録
  'kurashi-shugi-v1',    // ご祝儀・香典帳
  'kurashi-nenga-v1',    // 年賀状
  'kurashi-lend-v1',     // 貸し借りメモ
  'kurashi-shops-v1',    // お店リスト
  'kurashi-shift-v1',    // シフト・バイト代
  'kurashi-timelog-v1',  // 時間の記録
  'kurashi-timelog-run-v1', // 時間の記録：計っている途中のもの
  'kurashi-timetable-v1', // 時間割
  'kurashi-study-v1',    // 試験の学習計画
  'kurashi-clocks-v1',   // 世界時計の都市
  'kurashi-decide-v1',   // 比較して決める表
  'kurashi-vitals-v1',   // 血圧・体温
  'kurashi-symptoms-v1', // 症状の日記
  'kurashi-clinic-v1',   // 通院の記録
  'kurashi-quit-v1',     // 禁煙・禁酒カウンター
  'kurashi-lifts-v1',    // 筋トレメニュー
  'kurashi-loansim-v1',  // ローン返済の試算（最後に入れた条件）
  'kurashi-future-v1',   // 将来のお金の見通し
  'kurashi-challenge-v1', // 貯金チャレンジ
  'kurashi-sketch-v1',   // 手書きメモ（絵そのものは端末の IndexedDB）
  'kurashi-voice-v1',    // 録音メモ（音そのものは端末の IndexedDB）
  'kurashi-mindmap-v1',  // マインドマップ
  'kurashi-closet-v1',   // クローゼット
  'kurashi-brain-v1',    // 脳トレの記録
  'kurashi-typing-v1',   // タイピング練習の記録
];

// CSV ファイルとして保存（Excel で文字化けしないよう BOM つき UTF-8）
function toCSV(rows) {
  const cell = (v) => {
    const s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
function downloadCSV(filename, rows) {
  const text = toCSV(rows);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
// 端末ごとの設定（同期・バックアップの対象外）
const UI_KEY = 'kurashi-ui-v1';

// 1日1回などの「同じ通知を何度も出さない」ための通知。支払いリマインダーと同じ設定・記録を使う
function notifyOnce(key, title, body) {
  if (!settings.notify || !notifyAvailable || Notification.permission !== 'granted') return;
  const sent = loadJSON(NOTIFIED_KEY, {});
  if (sent[key]) return;
  try {
    new Notification(title, { body, tag: key });
    sent[key] = true;
    saveJSON(NOTIFIED_KEY, sent);
  } catch { /* 通知できない環境 */ }
}

function readStore(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
// 保存に失敗したとき：容量がいっぱいなら知らせる。
// テスト用の隔離環境のように「そもそも保存できない」ときは、毎回出ると邪魔なので何もしない。
function isQuotaError(e) {
  return !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
}
function reportSaveError(e) {
  if (!isQuotaError(e)) return false;
  // 続けて失敗しても、お知らせは15秒に1回まで
  if (Date.now() - (reportSaveError.at || 0) < 15000) return true;
  reportSaveError.at = Date.now();
  toast('⚠️ 容量がいっぱいで保存できませんでした。このまま閉じると今の変更は消えます',
    { label: '整理する', run: () => Pages.openSettings?.('cleanup') }, 12000);
  return true;
}

function writeStore(key, value) {
  let saved = false;
  try { localStorage.setItem(key, JSON.stringify(value)); saved = true; } catch (e) { reportSaveError(e); }
  // データが変わったら、少し後にレベル・バッジを確認する（まとめて1回）
  if (DATA_KEYS.includes(key)) {
    clearTimeout(writeStore.t);
    writeStore.t = setTimeout(() => Pages.game?.check(), 300);
  }
  return saved;
}

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
const WEEKDAY = '日月火水木金土';

// 画面下に短いお知らせを出す。action を渡すと「取り消し」などのボタンを付ける。ms で表示する長さ（ミリ秒）を変えられる
let toastTimer = null;
function toast(msg, action, ms) {
  const el = $('#toast');
  el.textContent = msg;
  if (action) {
    const b = document.createElement('button');
    b.className = 'toast-btn';
    b.textContent = action.label;
    b.addEventListener('click', () => { el.hidden = true; action.run(); });
    el.append(b);
  }
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms || (action ? 5000 : 2600));
}

// 線画アイコン（index.html の先頭の部品集 <symbol id="i-…"> を使う）。ボタンの文字の前に置く
//   `<button>${lineIcon('share')}送る</button>`
function lineIcon(name) { return `<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`; }

// ---------- アプリ内の確認・お知らせ・入力（ブラウザ標準の confirm / alert / prompt の代わり） ----------
// 見た目がアプリ（テーマ・ダーク・文字の大きさ）とそろう。どれも Promise を返すので await して使う。
//   if (!(await ask('削除しますか？'))) return;     … OK なら true
//   await notice('保存しました');                    … 閉じるまで待つ
//   const v = await askText('名前', '初期値');       … キャンセルなら null
// 削除・置き換え・上書きの確認は、OK ボタンを赤（危険）にする。
function askDialog({ message, input = null, ok = 'OK', cancel = 'キャンセル', danger = false }) {
  let dlg = document.querySelector('#dlg-ask');
  if (!dlg) {
    document.body.insertAdjacentHTML('beforeend', `<dialog id="dlg-ask" class="ask-dialog" aria-labelledby="ask-msg">
      <form method="dialog" class="dlg-form ask-form">
        <p id="ask-msg" class="ask-msg"></p>
        <input id="ask-input" autocomplete="off" />
        <div class="dlg-actions"><button type="button" class="ghost" id="ask-cancel"></button><button id="ask-ok" class="primary"></button></div>
      </form></dialog>`);
    dlg = document.querySelector('#dlg-ask');
  }
  const field = dlg.querySelector('#ask-input');
  const okBtn = dlg.querySelector('#ask-ok');
  const cancelBtn = dlg.querySelector('#ask-cancel');
  dlg.querySelector('#ask-msg').textContent = message;
  field.hidden = input == null;
  field.value = input ?? '';
  okBtn.textContent = ok;
  okBtn.classList.toggle('danger-fill', danger);
  cancelBtn.textContent = cancel;
  cancelBtn.hidden = cancel == null;
  return new Promise((resolve) => {
    const done = (v) => { cleanup(); if (dlg.open) dlg.close(); resolve(v); };
    const onOk = (e) => { e.preventDefault(); done(input == null ? true : field.value); };
    const onCancel = (e) => { e.preventDefault(); done(input == null ? false : null); };
    const cleanup = () => { okBtn.removeEventListener('click', onOk); cancelBtn.removeEventListener('click', onCancel); dlg.removeEventListener('cancel', onCancel); };
    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    dlg.addEventListener('cancel', onCancel); // Esc
    dlg.showModal();
    (input == null ? (danger ? cancelBtn : okBtn) : field).focus(); // 危険な確認は「キャンセル」を選んだ状態で開く
    if (input != null) field.select();
  });
}
const DANGER_WORDS = /削除|消し|消え|置き換え|上書き|リセット|やめ/;
// 関数宣言にしているのは、テストで window.ask などを差し替えられるようにするため
function ask(message, opts = {}) { return askDialog({ message, danger: DANGER_WORDS.test(message), ok: /削除/.test(message) ? '削除する' : 'OK', ...opts }); }
function notice(message) { return askDialog({ message, cancel: null }).then(() => undefined); }
function askText(message, value = '', opts = {}) { return askDialog({ message, input: String(value ?? ''), ...opts }); }

// LINE などへ送る：スマホの共有メニューを開く。使えない環境ではコピーする
async function shareText(title, text) {
  if (navigator.share) {
    try { await navigator.share({ title, text }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  try { await navigator.clipboard.writeText(text); toast('📋 コピーしました（LINEなどに貼り付けできます）'); return true; }
  catch { await askText('コピーしてください', text, { cancel: null, ok: '閉じる' }); return false; }
}

// 各ページの描画関数を登録しておく場所（shell.js が切り替え時に呼ぶ）
const Pages = {};
