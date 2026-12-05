'use strict';

// ===================== 起動のいちばん最初（<head> の中で読み込む） =====================
// 画面を描く前にしたいこと。読み込み制限（CSP）のため、index.html に直接は書かずにこのファイルに置く。
// 自動テストのときは、読み込み中のエラーもテスト画面に知らせる
// テストモード：tests.html が埋め込んだ印（__KURASHI_TEST__）か、URL の ?test
window.KURASHI_TEST = window.__KURASHI_TEST__ || new URLSearchParams(location.search).get('test');
if (window.KURASHI_TEST != null) {
  addEventListener('error', (e) => parent.postMessage({
    type: 'kurashi-test-error',
    msg: e.target && e.target !== window ? `読み込めないファイル：${e.target.src || e.target.href}` : `${e.message} @${(e.filename || '').split('/').pop()}:${e.lineno}`,
  }, '*'), true);
  // 各スクリプトが読み込まれた順番も知らせる（どこで止まったか分かるように）
  document.addEventListener('load', (e) => { if (e.target.tagName === 'SCRIPT') parent.postMessage({ type: 'kurashi-test-progress', name: `読み込み：${e.target.src.split('/').pop()}` }, '*'); }, true);
  parent.postMessage({ type: 'kurashi-test-progress', name: 'アプリの読み込み開始' }, '*');
}
// 画面のちらつきを防ぐため、テーマ（ライト/ダーク）は最初に反映する
try {
  const ui0 = JSON.parse(localStorage.getItem('kurashi-ui-v1') || '{}');
  const t = ui0.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  if (ui0.font) document.documentElement.style.fontSize = `${ui0.font}%`;
  if (ui0.accent) document.documentElement.dataset.accent = ui0.accent;
  // ロックを設定している場合は、中身を表示する前に隠しておく
  if (JSON.parse(localStorage.getItem('kurashi-ui-v1') || '{}').lock) document.documentElement.classList.add('locked');
} catch (e) { /* 無視 */ }
