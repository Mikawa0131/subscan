'use strict';

// ===================== 使う機能の選択・はじめての案内 =====================
(() => {
  // 下のタブ（グループ）ごとの説明。ホームとToDoは常に使う
  const FEATURES = [
    ['events', '📅', '予定', 'カレンダー・記念日・保証や書類の期限'],
    ['habits', '🔥', '習慣・からだ', '習慣・体調と気分・お薬'],
    ['budget', '💰', 'お金', '家計簿・サブスク・貯金・欲しいもの・割り勘'],
    ['shop', '🛒', '買い物', '買い物リスト・在庫・レシピと献立'],
    ['notes', '📝', 'メモ・学び', 'メモと日記・読書映画・単語帳・目標'],
  ];
  // ホームのカード → どの機能に属するか（無いものは常に表示）
  const CARD_GROUP = { events: 'events', soon: 'events', habits: 'habits', health: 'habits', budget: 'budget', pay: 'budget', savings: 'budget', notes: 'notes', goals: 'notes' };

  const getUI = () => readStore(UI_KEY, {}) || {};
  // 保存できない環境（プライベートモードなど）でも、この画面の間は設定が効くように覚えておく
  let mem = null;
  const enabledMap = () => ({ events: true, habits: true, budget: true, shop: true, notes: true, ...(mem || getUI().features || {}) });
  const enabled = (group) => (group === 'home' || group === 'todo' ? true : enabledMap()[group] !== false);

  function pickHTML() {
    const map = enabledMap();
    return FEATURES.map(([id, icon, name, desc]) => `
      <label class="feature-pick"><input type="checkbox" value="${id}" ${map[id] !== false ? 'checked' : ''} />
        <span class="fp-icon">${icon}</span><span><b>${name}</b><small>${desc}</small></span></label>`).join('');
  }
  function save(container) {
    const features = {};
    container.querySelectorAll('input[type=checkbox]').forEach((c) => { features[c.value] = c.checked; });
    mem = features;
    writeStore(UI_KEY, { ...getUI(), features });
    apply();
  }

  // タブとホームのカードに反映
  function apply() {
    document.querySelectorAll('#tabbar [data-page]').forEach((a) => { a.hidden = !enabled(a.dataset.page); });
    document.querySelectorAll('.home-grid > [data-card]').forEach((c) => {
      const g = CARD_GROUP[c.dataset.card];
      c.classList.toggle('feature-off', !!g && !enabled(g));
    });
  }

  $('#settings-features').addEventListener('change', (e) => { if (e.target.matches('input')) { save($('#settings-features')); Pages.refresh?.(); } });
  $('#form-welcome').addEventListener('submit', (e) => {
    e.preventDefault();
    save($('#welcome-features'));
    writeStore(UI_KEY, { ...getUI(), onboarded: true });
    $('#dlg-welcome').close();
    toast('ようこそ！まずは 🔍 で「明日の予定」を書いてみましょう');
    Pages.refresh?.();
  });
  $('#dlg-welcome').addEventListener('cancel', (e) => e.preventDefault()); // Esc で閉じないように

  // はじめて開いたとき（データが何もないとき）だけ案内を出す
  function maybeWelcome() {
    const ui = getUI();
    if (ui.onboarded) return;
    const hasData = subs.length || DATA_KEYS.some((k) => { try { return localStorage.getItem(k) !== null; } catch { return false; } });
    if (hasData) { writeStore(UI_KEY, { ...ui, onboarded: true }); return; }
    if (window.KURASHI_TEST != null) return;
    $('#welcome-features').innerHTML = pickHTML();
    $('#dlg-welcome').showModal();
  }

  apply();
  Pages.features = {
    enabled,
    apply,
    maybeWelcome,
    renderSettings: () => { $('#settings-features').innerHTML = pickHTML(); },
  };
})();
