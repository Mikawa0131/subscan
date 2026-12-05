'use strict';

// ===================== はじめかた（ホームのいちばん上） =====================
// 初めての人のホームは空のカードが並ぶだけになりがちなので、最初にやることを3〜4つだけ示す。
// 「使う機能」で選んだものだけを出し、やった手順にはチェックが付く。全部済むか「閉じる」で消える。
(() => {
  const focusLater = (sel) => setTimeout(() => document.querySelector(sel)?.focus(), 120);
  const STEPS = [
    { id: 'todo', group: 'todo', icon: '✅', text: '今日やることを1つ書く', hint: 'ToDo に追加',
      done: () => Pages.todo.all().length > 0, go: () => { location.hash = '#todo'; focusLater('#td-form [name="title"]'); } },
    { id: 'event', group: 'events', icon: '📅', text: '予定を1つ入れる', hint: '🔍 に「明日10時に歯医者」のように書くだけ',
      done: () => Pages.events.all().length > 0, go: () => Pages.search.open('明日10時に') },
    { id: 'money', group: 'budget', icon: '💰', text: '今日の支出を1件記録する', hint: '「ランチ」などのボタン1つでも記録できます',
      done: () => Pages.budget.all().length > 0, go: () => { location.hash = '#budget'; focusLater('#bd-form [name="amount"]'); } },
    { id: 'habit', group: 'habits', icon: '🔥', text: '続けたい習慣を1つ作る', hint: '「水を飲む」「ストレッチ」など',
      done: () => Pages.habits.all().length > 0, go: () => { location.hash = '#habits'; focusLater('#hb-form input'); } },
  ];

  let hiddenMem = false; // 保存できない環境でも、閉じたらこの画面の間は出さない
  const isHidden = () => hiddenMem || !!(readStore(UI_KEY, {}) || {}).startHidden;
  // 使う機能の手順だけ（ToDo は常に使う）
  const steps = () => STEPS.filter((s) => Pages.features.enabled(s.group)).map((s) => ({ ...s, ok: s.done() }));

  const grid = document.querySelector('.home-grid');
  grid?.insertAdjacentHTML('afterbegin', `<section class="panel start-card" id="start-card" hidden aria-labelledby="start-title">
      <div class="list-head"><h2 id="start-title">👋 はじめかた</h2><button type="button" class="ghost mini" id="start-close">閉じる</button></div>
      <p class="note" id="start-progress"></p>
      <ol class="start-steps" id="start-steps"></ol>
    </section>`);

  function render() {
    const card = document.querySelector('#start-card');
    if (!card) return;
    const list = steps();
    const left = list.filter((s) => !s.ok).length;
    card.hidden = isHidden() || !left;
    if (card.hidden) return;
    const done = list.length - left;
    $('#start-progress').innerHTML = `<span class="meter"><span style="width:${(done / list.length) * 100}%"></span></span>${done} / ${list.length} 完了${done ? `・あと${left}つ` : ''}`;
    $('#start-steps').innerHTML = list.map((s) => `<li class="${s.ok ? 'ok' : ''}">
        <button type="button" data-step="${s.id}" ${s.ok ? 'disabled' : ''}>
          <span class="st-check" aria-hidden="true">${s.ok ? '✓' : s.icon}</span>
          <span class="st-text"><b>${s.text}</b><small>${s.ok ? '済み' : s.hint}</small></span>
          ${s.ok ? '' : '<span class="st-go" aria-hidden="true">→</span>'}
        </button></li>`).join('');
  }

  document.querySelector('#start-card')?.addEventListener('click', (e) => {
    if (e.target.closest('#start-close')) {
      hiddenMem = true;
      writeStore(UI_KEY, { ...(readStore(UI_KEY, {}) || {}), startHidden: true });
      render();
      toast('「はじめかた」を閉じました');
      return;
    }
    const b = e.target.closest('[data-step]');
    if (b) STEPS.find((s) => s.id === b.dataset.step)?.go();
  });

  document.querySelector('#start-reopen')?.addEventListener('click', () => {
    Pages.start.show();
    $('#dlg-settings').close();
    location.hash = '#home';
    toast(document.querySelector('#start-card').hidden ? '「はじめかた」の手順はすべて済んでいます' : '「はじめかた」をホームに出しました');
  });

  Pages.start = { render, steps, show: () => { hiddenMem = false; writeStore(UI_KEY, { ...(readStore(UI_KEY, {}) || {}), startHidden: false }); render(); } };
})();
