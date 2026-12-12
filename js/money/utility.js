'use strict';

// ===================== 光熱費（電気・ガス・水道の使用量と料金の推移） =====================
(() => {
  const UNIT = { 電気: 'kWh', ガス: 'm³', 水道: 'm³', 灯油: 'L' };
  const KINDS = Object.keys(UNIT);
  const monthAdd = (ym, n) => { const [y, m] = ym.split('-').map(Number); return toISO(new Date(y, m - 1 + n, 1)).slice(0, 7); };
  const label = (ym) => `${Number(ym.slice(0, 4))}年${Number(ym.slice(5))}月`;
  const of = (ym, kind) => Pages.utility.all().filter((x) => x.month === ym && (!kind || x.kind === kind));
  const sum = (xs) => xs.reduce((s, x) => s + (x.amount || 0), 0);
  // 去年の同じ月との差。「すべて」では、両方の年に記録がある種類だけを比べる（片方だけの種類があると差が大きく見えるため）
  function yoy(ym, kind) {
    const kinds = (kind ? [kind] : KINDS).filter((k) => of(ym, k).length && of(monthAdd(ym, -12), k).length);
    return kinds.length ? kinds.reduce((s, k) => s + sum(of(ym, k)) - sum(of(monthAdd(ym, -12), k)), 0) : null;
  }
  const diffHTML = (n) => (n == null ? '' : n === 0 ? '去年と同じ' : `去年より <span class="${n > 0 ? 'up' : 'good-text'}">${n > 0 ? '+' : '−'}${yen(Math.abs(n))}</span>`);
  let view = ''; // グラフに出す種類（'' はすべて）

  crudPage({
    key: 'kurashi-utility-v1',
    page: 'utility',
    title: '光熱費',
    intro: '検針票や請求の金額を月ごとに入れると、推移と、去年の同じ月との差が分かります。',
    fields: [
      { name: 'kind', label: '種類', type: 'select', options: KINDS, value: '電気' },
      { name: 'month', label: '何月分', type: 'month', required: true, placeholder: '例：2026-04' },
      { name: 'amount', label: '料金（円）', type: 'number', min: 0, step: 1, required: true },
      { name: 'usage', label: '使用量（任意）', type: 'number', min: 0, step: 'any', placeholder: 'kWh・m³' },
      { name: 'memo', label: 'メモ（任意）', placeholder: '例：2か月分' },
      { name: 'toBudget', label: '家計簿にも記録する（「支払い」に登録済みなら不要）', type: 'checkbox' },
    ],
    defaults: () => ({ month: toISO(today()).slice(0, 7) }),
    find: { icon: '⚡', label: '光熱費', text: (x) => `${x.kind} ${x.month} ${label(x.month)} ${x.memo || ''}`, title: (x) => `${x.kind} ${label(x.month)}分`, sub: (x) => yen(x.amount) },
    sort: (a, b) => b.month.localeCompare(a.month) || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind),
    row: (x) => ({
      main: `<b>${esc(x.kind)}</b>`,
      sub: [`${label(x.month)}分`, x.usage ? `${x.usage}${UNIT[x.kind]}（1${UNIT[x.kind]}あたり${yen(Math.round(x.amount / x.usage))}）` : '', esc(x.memo || '')].filter(Boolean).join('・'),
      right: `${yen(x.amount)}<small>${diffHTML(yoy(x.month, x.kind))}</small>`,
    }),
    summary: (items) => {
      if (!items.length) return '';
      const chips = `<p class="chips" role="group" aria-label="グラフに出す種類">${['', ...KINDS].map((k) => `<button type="button" class="chip mini-chip ${k === view ? 'on' : ''}" data-ut-view="${k}" aria-pressed="${k === view}">${k || 'すべて'}</button>`).join('')}</p>`;
      const shown = items.filter((x) => !view || x.kind === view);
      if (!shown.length) return `${chips}<p class="note">${view}の記録はまだありません。</p>`;
      const last = shown.map((x) => x.month).sort().at(-1);
      const rows = Array.from({ length: 12 }, (_, i) => monthAdd(last, -i)).filter((m) => of(m, view).length).map((m) => [m, sum(of(m, view))]);
      const max = Math.max(1, ...rows.map(([, n]) => n));
      const total = rows.reduce((s, [, n]) => s + n, 0);
      return `${chips}<div class="stats-row">
          <div><small>${label(last)}分</small><b>${yen(rows[0][1])}</b><small>${diffHTML(yoy(last, view))}</small></div>
          <div><small>この1年の合計</small><b>${yen(total)}</b></div>
          <div><small>記録がある月の平均</small><b>${yen(Math.round(total / rows.length))}</b></div>
        </div>
        <div class="breakdown">${rows.map(([m, n]) => `<div class="bar-row"><span class="name">${label(m)}</span><div class="bar"><span style="width:${(n / max) * 100}%"></span></div><span class="amt">${yen(n)}</span></div>`).join('')}</div>`;
    },
    onSave: (x, api) => {
      // 1件につき1回だけ（あとで編集しても二重に記録しない）
      if (!x.toBudget || x.booked || !x.amount) return;
      Pages.budget.addTx({ amount: x.amount, category: '住まい', memo: `${x.kind}（${label(x.month)}分）`, date: toISO(today()) });
      x.booked = true;
      api.save();
    },
    listTitle: '記録',
    addLabel: '記録する',
  });
  document.querySelector('.page[data-page="utility"]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ut-view]');
    if (!b) return;
    view = b.dataset.utView;
    Pages.utility.render();
    document.querySelector(`[data-ut-view="${view}"]`)?.focus({ preventScroll: true });
  });
  Object.assign(Pages.utility, { yoy });
})();
