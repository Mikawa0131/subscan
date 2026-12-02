'use strict';

// ===================== ローン・分割払いの残り =====================
(() => {
  const ym = (d = today()) => toISO(d).slice(0, 7);
  const remain = (x) => Math.max(0, (x.count || 0) - (x.paid || 0));
  const remainYen = (x) => remain(x) * (x.monthly || 0);
  const finished = (x) => !!x.count && remain(x) === 0;
  const paidThisMonth = (x) => x.lastPaid === ym();
  // 最後の支払い月（今月分がまだなら今月から数える）
  const endMonth = (x) => {
    const r = remain(x);
    if (!r) return null;
    const d = new Date(today().getFullYear(), today().getMonth(), 1);
    return addMonths(d, paidThisMonth(x) ? r : r - 1);
  };
  const endText = (x) => { const d = endMonth(x); return d ? `${d.getFullYear()}年${d.getMonth() + 1}月に完済` : ''; };

  function pay(x) {
    if (finished(x)) return;
    x.paid = (x.paid || 0) + 1;
    x.lastPaid = ym();
    if (x.toBudget && Pages.budget) {
      Pages.budget.addTx({ amount: x.monthly, category: /住宅|家|マンション/.test(x.name) ? '住まい' : 'その他', memo: `${x.name}（${x.paid}/${x.count}回目）`, date: toISO(today()) });
    }
    toast(finished(x) ? `🎉 「${x.name}」完済です！ おつかれさまでした` : `「${x.name}」${x.paid}回目を記録しました（残り${remain(x)}回）`);
  }

  const api = crudPage({
    key: 'kurashi-loans-v1',
    page: 'loans',
    title: '🏦 ローン・分割払い',
    intro: '毎月の支払額と回数を入れると、残りの回数・金額・完済の時期が分かります。毎月「今月分を払った」を押すだけ。',
    fields: [
      { name: 'name', label: '名前', required: true, placeholder: '例：スマホ本体・車のローン' },
      { name: 'monthly', label: '毎月の支払額（円）', type: 'number', min: 0, step: 1, required: true },
      { name: 'count', label: '支払回数（全部で）', type: 'number', min: 1, step: 1, required: true, value: 24 },
      { name: 'paid', label: 'もう払った回数', type: 'number', min: 0, step: 1, value: 0 },
      { name: 'day', label: '毎月の支払日（任意）', type: 'number', min: 1, step: 1, placeholder: '例：27' },
      { name: 'toBudget', label: '「払った」を家計簿にも記録する', type: 'checkbox' },
    ],
    sort: (a, b) => finished(a) - finished(b) || remainYen(b) - remainYen(a),
    row: (x) => {
      const pct = x.count ? Math.round(((x.paid || 0) / x.count) * 100) : 0;
      return {
        main: `<b>${esc(x.name)}</b>`,
        sub: `毎月 ${yen(x.monthly || 0)}${x.day ? `・${x.day}日払い` : ''}・${x.paid || 0}/${x.count}回${paidThisMonth(x) && !finished(x) ? '・今月分は済み ✔' : ''}<span class="meter thin"><span style="width:${pct}%"></span></span>`,
        right: finished(x) ? '<small>🎉 完済</small>' : `<small>残り${remain(x)}回<br><b>${yen(remainYen(x))}</b><br>${endText(x)}</small>`,
        cls: finished(x) ? 'done' : '',
      };
    },
    actions: [{ id: 'pay', label: '✔ 今月分を払った', show: (x) => !finished(x) && !paidThisMonth(x), run: (x) => pay(x) }],
    summary: (items) => {
      const live = items.filter((x) => !finished(x));
      if (!live.length) return items.length ? '<p>🎉 すべて完済しています</p>' : '';
      const last = live.map(endMonth).filter(Boolean).sort((a, b) => b - a)[0];
      return `<div class="stats-row">
        <div><small>毎月の支払い</small><b>${yen(live.reduce((s, x) => s + (x.monthly || 0), 0))}</b></div>
        <div><small>残りの合計</small><b>${yen(live.reduce((s, x) => s + remainYen(x), 0))}</b></div>
        <div><small>すべて完済</small><b>${last ? `${last.getFullYear()}年${last.getMonth() + 1}月` : '—'}</b></div>
      </div><p class="note">※ 利息の変動やボーナス払いは含みません。目安としてご利用ください。</p>`;
    },
    addLabel: '追加',
    listTitle: '支払い中',
    emptyText: 'まだありません。',
  });

  // 支払日を過ぎても「払った」になっていないもの
  const unpaid = () => api.all().filter((x) => !finished(x) && !paidThisMonth(x) && x.day && today().getDate() >= x.day);

  Object.assign(Pages.loans, { pay: (id) => { const x = api.find(id); if (x) { pay(x); api.save(); } }, remain, remainYen, endMonth, unpaid });
})();
