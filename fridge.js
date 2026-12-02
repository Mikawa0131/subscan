'use strict';

// ===================== 冷蔵庫の中身と賞味期限（＋使い切りレシピの提案） =====================
(() => {
  const left = (x) => (x.date ? daysBetween(today(), parseDate(x.date)) : null);
  const leftText = (n) => (n == null ? '<span class="note">期限なし</span>' : n < 0 ? `<b class="up">${-n}日過ぎ</b>` : n === 0 ? '<b class="up">今日まで</b>' : n <= 2 ? `<b class="up">あと${n}日</b>` : `あと${n}日`);
  const norm = (s) => String(s || '').replace(/\s|（.*?）|\(.*?\)|[0-9０-９]+.*$/g, '').toLowerCase();
  // そろそろ使いたいもの（期限まで2日以内）
  const attention = (within = 2) => api.all().map((x) => ({ x, days: left(x) })).filter(({ days }) => days != null && days <= within).sort((a, b) => a.days - b.days);
  // 期限が近い食材を使うレシピ
  function suggest() {
    const names = attention(3).map(({ x }) => norm(x.name)).filter(Boolean);
    if (!names.length || !Pages.recipes) return [];
    return Pages.recipes.all()
      .map((r) => ({ r, hits: names.filter((n) => r.ingredients.some((l) => { const i = norm(l); return i && (i.includes(n) || n.includes(i)); })) }))
      .filter((s) => s.hits.length)
      .sort((a, b) => b.hits.length - a.hits.length)
      .slice(0, 5);
  }

  const api = crudPage({
    key: 'kurashi-fridge-v1',
    page: 'fridge',
    title: '🧊 冷蔵庫の中身',
    intro: '賞味・消費期限を入れておくと、近いものから並び、期限が近い食材を使うレシピを提案します。',
    fields: [
      { name: 'name', label: '食材', required: true, placeholder: '例：豚こま肉' },
      { name: 'place', label: '場所', type: 'select', options: ['冷蔵', '冷凍', '野菜室', '常温'] },
      { name: 'date', label: '賞味・消費期限', type: 'date' },
      { name: 'qty', label: '量（任意）', placeholder: '例：300g・半分' },
    ],
    sort: (a, b) => (left(a) ?? 9999) - (left(b) ?? 9999),
    row: (x) => {
      const n = left(x);
      return { main: `<b>${esc(x.name)}</b>`, sub: `${esc(x.place || '')}${x.qty ? `・${esc(x.qty)}` : ''}`, right: `<small>${leftText(n)}</small>`, cls: n == null ? '' : n < 0 ? 'over' : n <= 2 ? 'soon' : '' };
    },
    actions: [
      { id: 'used', label: '✔ 使い切った', run: (x, a) => { a.remove(x.id); toast(`「${x.name}」を使い切りました`); } },
      { id: 'buy', label: '🛒 買う', run: (x) => { if (Pages.shopping.add(x.name, { from: '冷蔵庫', quiet: true })) toast(`🛒 「${x.name}」を買い物リストに追加しました`); } },
    ],
    summary: (items) => {
      if (!items.length) return '';
      const att = attention();
      const sug = suggest();
      return `${att.length ? `<p><b class="up">早めに使いたいもの ${att.length}品</b>：${att.map(({ x }) => esc(x.name)).join('、')}</p>` : '<p>✨ 期限が近いものはありません</p>'}
        ${sug.length ? `<p class="chips"><span class="quick-title">🍳 使い切りレシピ：</span>${sug.map(({ r, hits }) => `<button type="button" class="chip mini-chip" data-fr-recipe="${r.id}" title="${esc(hits.join('、'))}を使います">${esc(r.name)}</button>`).join('')}</p>` : ''}`;
    },
    addLabel: '入れる',
    listTitle: '中身（期限が近い順）',
    emptyText: 'まだありません。買ってきたものを入れておきましょう。',
    defaults: () => ({ place: '冷蔵' }),
  });

  document.querySelector('.page[data-page="fridge"]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-fr-recipe]');
    if (b) Pages.recipes.open(b.dataset.frRecipe);
  });

  function notify() {
    const list = attention(1);
    if (list.length) notifyOnce(`fridge|${toISO(today())}`, `🧊 期限が近い食材 ${list.length}品`, list.slice(0, 5).map(({ x, days }) => `・${x.name}（${days < 0 ? '期限切れ' : days === 0 ? '今日まで' : '明日まで'}）`).join('\n'));
  }

  Object.assign(Pages.fridge, { attention, suggest, left, notify });
})();
