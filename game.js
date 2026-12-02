'use strict';

// ===================== レベル・バッジ（続けたくなる仕掛け） =====================
// 経験値（XP）はデータから毎回計算するので、二重に数えたり、同期でずれたりしない。
(() => {
  const XP_RULES = [
    ['✅ ToDo完了', 10, () => Object.values(Pages.todo.log()).reduce((a, v) => a + v, 0)],
    ['🔥 習慣の達成', 5, () => Pages.habits.totalDone()],
    ['⏱ 集中タイマー', 10, () => Pages.focus.sessions().length],
    ['📔 日記', 5, () => Pages.notes.all().filter((n) => n.diary && n.body.trim()).length],
    ['📝 メモ', 1, () => Pages.notes.all().filter((n) => !n.diary && (n.title.trim() || n.body.trim())).length],
    ['📒 家計簿の記録', 2, () => Pages.budget.all().length],
    ['📅 予定', 1, () => Pages.events.all().length],
    ['🍳 レシピ', 3, () => Pages.recipes.all().length],
    ['🩺 体調の記録', 2, () => Pages.health.count()],
    ['💊 お薬', 1, () => Pages.meds.takenCount()],
    ['📚 読んだ・観た', 3, () => Pages.media.doneCount()],
    ['🃏 単語帳の復習', 1, () => Pages.cards.reviewed()],
    ['🏁 目標の達成', 50, () => Pages.goals.all().filter((g) => g.done).length],
    ['🧹 家事', 3, () => Pages.chores.doneCount()],
  ];

  // レベル n になるのに必要な累計XP：0, 50, 150, 300, 500, …
  const need = (n) => 25 * n * (n - 1);
  const levelOf = (xp) => { let n = 1; while (xp >= need(n + 1)) n++; return n; };
  const titleOf = (n) => (n >= 30 ? 'くらしの達人' : n >= 20 ? 'くらしマスター' : n >= 12 ? 'くらし名人' : n >= 7 ? '習慣の人' : n >= 4 ? 'がんばり屋' : n >= 2 ? '駆け出し' : 'はじめの一歩');

  const BADGES = [
    ['first-todo', '✅', 'はじめの一歩', 'ToDoを1件完了', (s) => s.todo >= 1],
    ['todo-50', '🏃', 'こなす人', 'ToDoを50件完了', (s) => s.todo >= 50],
    ['todo-200', '🚀', 'タスクの鬼', 'ToDoを200件完了', (s) => s.todo >= 200],
    ['streak-3', '🌱', '三日坊主卒業', '習慣を3日続ける', (s) => s.streak >= 3],
    ['streak-7', '🔥', '1週間継続', '習慣を7日続ける', (s) => s.streak >= 7],
    ['streak-30', '🏔️', '1か月継続', '習慣を30日続ける', (s) => s.streak >= 30],
    ['streak-100', '👑', '100日継続', '習慣を100日続ける', (s) => s.streak >= 100],
    ['diary-7', '📔', '日記の人', '日記を7日分書く', (s) => s.diary >= 7],
    ['diary-30', '📚', '記録魔', '日記を30日分書く', (s) => s.diary >= 30],
    ['budget-30', '📒', '家計簿の人', '家計簿を30件記録', (s) => s.tx >= 30],
    ['budget-200', '💹', 'お金の見張り番', '家計簿を200件記録', (s) => s.tx >= 200],
    ['focus-1', '⏱', '集中デビュー', '集中タイマーを1回完了', (s) => s.focus >= 1],
    ['focus-25', '🧠', 'ディープワーク', '集中タイマーを25回完了', (s) => s.focus >= 25],
    ['recipe-5', '🍳', '料理家', 'レシピを5品登録', (s) => s.recipes >= 5],
    ['stock-10', '📦', '備えあれば', '在庫を10品登録', (s) => s.stock >= 10],
    ['subs-review', '✂️', '見直し上手', 'サブスクを1つ停止中にする', (s) => s.paused >= 1],
    ['savings-goal', '💰', '目標達成', '貯金目標を1つ達成', (s) => s.goalsReached >= 1],
    ['media-10', '📚', '本の虫', '読書・映画を10件記録', (s) => s.media >= 10],
    ['cards-100', '🃏', 'こつこつ暗記', '単語帳を100枚復習', (s) => s.cards >= 100],
    ['goal-1', '🏁', '有言実行', '目標を1つ達成', (s) => s.goals >= 1],
    ['chores-30', '🧹', 'きれい好き', '家事・お手入れを30回', (s) => s.chores >= 30],
    ['health-7', '🩺', 'からだ日記', '体調を7日分記録', (s) => s.health >= 7],
    ['health-30', '🧘', 'ととのう人', '体調を30日分記録', (s) => s.health >= 30],
    ['anniv-3', '🎂', '大切な日', '記念日・誕生日を3つ登録', (s) => s.anniv >= 3],
    ['expiry-5', '🛡️', 'うっかり防止', '期限を5つ登録', (s) => s.expiry >= 5],
    ['level-5', '⭐', 'レベル5', 'レベル5に到達', (s) => s.level >= 5],
    ['level-10', '🌟', 'レベル10', 'レベル10に到達', (s) => s.level >= 10],
    ['level-20', '💫', 'レベル20', 'レベル20に到達', (s) => s.level >= 20],
  ].map(([id, icon, name, desc, test]) => ({ id, icon, name, desc, test }));

  function stats() {
    const parts = XP_RULES.map(([label, per, count]) => { const n = count(); return { label, per, n, xp: n * per }; });
    const xp = parts.reduce((a, p) => a + p.xp, 0);
    const level = levelOf(xp);
    const s = {
      xp, level, parts,
      todo: parts[0].n,
      streak: Pages.habits.bestStreak(),
      diary: parts[3].n,
      tx: parts[5].n,
      focus: parts[2].n,
      recipes: parts[7].n,
      stock: Pages.stock.all().length,
      paused: subs.filter((x) => !x.active).length,
      goalsReached: Pages.savings.all().filter((g) => g.saved >= g.target).length,
      anniv: Pages.events.all().filter((e) => e.kind === 'anniv').length,
      expiry: Pages.expiry.all().length,
      health: Pages.health.count(),
      media: Pages.media.doneCount(),
      cards: Pages.cards.reviewed(),
      goals: Pages.goals.all().filter((g) => g.done).length,
      chores: Pages.chores.doneCount(),
    };
    s.badges = BADGES.filter((b) => b.test(s)).map((b) => b.id);
    return s;
  }

  function render() {
    const s = stats();
    const cur = need(s.level), next = need(s.level + 1);
    const pct = ((s.xp - cur) / (next - cur)) * 100;
    $('#lv-title').textContent = `称号：${titleOf(s.level)}`;
    $('#lv-body').innerHTML = `
      <div class="lv-row"><span class="lv-num">Lv.<b>${s.level}</b></span>
        <span class="lv-xp">${s.xp.toLocaleString()} XP<small>　次のレベルまで ${(next - s.xp).toLocaleString()} XP</small></span></div>
      <div class="meter lv-meter"><span style="width:${pct}%"></span></div>
      <p class="note lv-how">${s.parts.filter((p) => p.n).map((p) => `${p.label} ${p.n}×${p.per}`).join('　') || 'ToDoを完了したり、習慣をチェックしたりすると経験値がたまります。'}</p>`;
    $('#lv-badges-sum').textContent = `バッジ ${s.badges.length}/${BADGES.length}`;
    $('#lv-badges').innerHTML = BADGES.map((b) => {
      const on = s.badges.includes(b.id);
      return `<div class="badge ${on ? 'on' : ''}" title="${esc(b.desc)}"><span class="b-icon">${on ? b.icon : '🔒'}</span><span class="b-name">${esc(b.name)}</span><span class="b-desc">${esc(b.desc)}</span></div>`;
    }).join('');
  }

  // レベルアップ・新しいバッジをお知らせ（この端末で前回見た状態と比べる）
  function check() {
    const s = stats();
    const ui = readStore(UI_KEY, {}) || {};
    const seen = ui.game || null;
    if (!seen) {
      // 初回は今の状態を「見た」ことにする（いきなり大量のお知らせを出さない）
      ui.game = { level: s.level, badges: s.badges };
      writeStore(UI_KEY, ui);
      return;
    }
    const newBadges = s.badges.filter((id) => !seen.badges.includes(id));
    if (s.level > seen.level) toast(`🎉 レベルアップ！ Lv.${s.level}「${titleOf(s.level)}」になりました`);
    else if (newBadges.length) {
      const b = BADGES.find((x) => x.id === newBadges[0]);
      toast(`🏅 バッジ獲得：${b.icon} ${b.name}${newBadges.length > 1 ? ` ほか${newBadges.length - 1}個` : ''}`);
    }
    if (s.level !== seen.level || newBadges.length) {
      ui.game = { level: Math.max(s.level, seen.level), badges: [...new Set([...seen.badges, ...s.badges])] };
      writeStore(UI_KEY, ui);
      if (!$('#level-panel').closest('.page').hidden) render();
    }
  }

  Pages.game = { render, check, stats };
})();
