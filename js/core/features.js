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
  // 目的別のおすすめセット（押すとチェックがまとめて切り替わる。あとから1つずつ変えてもよい）
  const PRESETS = [
    ['all', '✨', 'ぜんぶ使う', ['events', 'habits', 'budget', 'shop', 'notes']],
    ['money', '💰', '家計をしっかり', ['events', 'budget', 'shop']],
    ['home', '🏠', '家事・暮らし', ['events', 'shop', 'notes']],
    ['health', '💪', '健康づくり', ['events', 'habits']],
    ['learn', '📚', '学び・趣味', ['habits', 'notes']],
  ];
  // ホームのカード → どの機能に属するか（無いものは常に表示）
  const CARD_GROUP = { events: 'events', soon: 'events', habits: 'habits', health: 'habits', budget: 'budget', pay: 'budget', savings: 'budget', notes: 'notes', goals: 'notes' };

  const getUI = () => readStore(UI_KEY, {}) || {};
  // 保存できない環境（プライベートモードなど）でも、この画面の間は設定が効くように覚えておく
  let mem = null;
  const enabledMap = () => ({ events: true, habits: true, budget: true, shop: true, notes: true, ...(mem || getUI().features || {}) });
  const enabled = (group) => (group === 'home' || group === 'todo' ? true : enabledMap()[group] !== false);

  // 今のチェックと同じ中身のセットを「選択中」にする
  const presetOf = (on) => PRESETS.find(([, , , gs]) => FEATURES.every(([id]) => gs.includes(id) === !!on[id]))?.[0];
  const presetRow = (current) => `<div class="preset-row" role="group" aria-label="目的別のおすすめ">${PRESETS.map(([id, icon, name]) =>
    `<button type="button" class="preset-btn" data-preset="${id}" aria-pressed="${id === current}">${icon} ${name}</button>`).join('')}</div>`;
  function pickHTML() {
    const map = enabledMap();
    return presetRow(presetOf(Object.fromEntries(FEATURES.map(([id]) => [id, map[id] !== false])))) + FEATURES.map(([id, icon, name, desc]) => `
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

  // おすすめセットを押したら、チェックをまとめて切り替える（設定画面ではそのまま保存される）
  function applyPreset(container, id) {
    const groups = PRESETS.find(([p]) => p === id)[3];
    container.querySelectorAll('input[type=checkbox]').forEach((c) => { c.checked = groups.includes(c.value); });
    container.querySelectorAll('[data-preset]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.preset === id)));
  }
  const syncPresetButtons = (container) => {
    const on = Object.fromEntries([...container.querySelectorAll('input[type=checkbox]')].map((c) => [c.value, c.checked]));
    const cur = presetOf(on);
    container.querySelectorAll('[data-preset]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.preset === cur)));
  };
  for (const sel of ['#welcome-features', '#settings-features']) {
    const box = $(sel);
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-preset]');
      if (!b) return;
      applyPreset(box, b.dataset.preset);
      if (sel === '#settings-features') { save(box); Pages.refresh?.(); }
    });
    box.addEventListener('change', () => syncPresetButtons(box));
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
    PRESETS,
    enabled,
    apply,
    maybeWelcome,
    renderSettings: () => { $('#settings-features').innerHTML = pickHTML(); },
  };
})();
