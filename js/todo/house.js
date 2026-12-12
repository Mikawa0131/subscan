'use strict';

// ===================== 家のこと：あれどこ？・車とバイク・修理と工事 =====================
(() => {
  const isoNow = () => toISO(today());
  const dateText = (iso) => { const d = parseDate(iso); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };
  const left = (iso) => daysBetween(today(), parseDate(iso));
  // 「家計簿にも記録する」：1件につき1回だけ（あとで編集しても二重に記録しない）
  const toBudget = (x, api, category, memo) => {
    if (!x.toBudget || x.booked || !x.amount) return;
    Pages.budget.addTx({ amount: x.amount, category, memo, date: x.date || isoNow() });
    x.booked = true;
    api.save();
  };

  // ---------------- あれどこ？ ----------------
  crudPage({
    key: 'kurashi-where-v1',
    page: 'where',
    title: 'あれどこ？',
    intro: 'めったに使わないものの、しまった場所をメモしておきます。上の「検索・追加」からも探せます。',
    fields: [
      { name: 'name', label: 'もの', required: true, placeholder: '例：パスポート、予備の鍵' },
      { name: 'place', label: 'しまった場所', required: true, placeholder: '例：寝室のクローゼット 上の段', suggest: (xs) => xs.map((x) => x.place) },
      { name: 'memo', label: 'メモ（任意）', placeholder: '例：青い箱の中', wide: true },
      { name: 'photos', label: '写真を追加', type: 'photos' },
    ],
    find: { icon: '🔎', label: 'あれどこ？', text: (x) => `${x.name} ${x.place} ${x.memo || ''}`, title: (x) => x.name, sub: (x) => x.place },
    sort: (a, b) => a.name.localeCompare(b.name, 'ja'),
    row: (x) => ({
      main: `<b>${esc(x.name)}</b>`,
      sub: `${esc(x.place)}${x.memo ? `<br>${esc(x.memo)}` : ''}`,
      right: x.checked ? `<small>${dateText(x.checked)}<br>時点</small>` : '',
    }),
    onSave: (x, api) => { x.checked = isoNow(); api.save(); },
    listTitle: 'しまった場所',
    addLabel: '覚えておく',
  });

  // ---------------- 車・バイク ----------------
  const CAR_KINDS = ['給油', 'オイル交換', 'タイヤ', '点検', '車検', '洗車', '修理', '保険・税金', 'その他'];
  const ODO_AHEAD = 500; // 次の走行距離まで、あと何kmから知らせるか
  let carEconomy = {};   // 車の名前 → 燃費。一覧を描く直前に summary が計算する
  const vehicles = () => [...new Set(Pages.car.all().map((x) => x.vehicle))];
  const logsOf = (v) => Pages.car.all().filter((x) => x.vehicle === v).sort((a, b) => a.date.localeCompare(b.date) || (a.odo || 0) - (b.odo || 0) || a.created - b.created);
  const odoOf = (v) => Math.max(0, ...logsOf(v).map((x) => x.odo || 0));
  // 燃費（満タン法）：満タンから次の満タンまでに走った距離 ÷ その間に入れた量。
  // 距離か量の抜けた給油があると、そこで区切り直す（間違った燃費を出さないため）
  function economy(v) {
    const byId = {};
    let prev = null, liters = 0, dist = 0, used = 0;
    for (const x of logsOf(v).filter((l) => l.kind === '給油')) {
      if (!x.odo || !x.liters) { prev = null; liters = 0; continue; }
      liters += x.liters;
      if (!x.full) continue;
      if (prev && x.odo > prev.odo) {
        byId[x.id] = (x.odo - prev.odo) / liters;
        dist += x.odo - prev.odo;
        used += liters;
      }
      prev = x;
      liters = 0;
    }
    return { byId, avg: used ? dist / used : null };
  }
  // 次の予定：同じ車・同じ種類の、いちばん新しい記録に書いたものだけが有効
  function carNext() {
    return vehicles().flatMap((v) => {
      const latest = {};
      logsOf(v).forEach((x) => { latest[x.kind] = x; });
      const odo = odoOf(v);
      return Object.values(latest).filter((x) => x.next || x.nextOdo).map((x) => ({ x, days: x.next ? left(x.next) : null, km: x.nextOdo ? x.nextOdo - odo : null }));
    });
  }
  const nextText = ({ x, days, km }) => [
    days != null ? `<span class="${days <= 30 ? 'up' : ''}">${dateText(x.next)}（${days < 0 ? `${-days}日過ぎ` : `あと${days}日`}）</span>` : '',
    km != null ? `<span class="${km <= ODO_AHEAD ? 'up' : ''}">${km < 0 ? `${(-km).toLocaleString()}km過ぎ` : `あと${km.toLocaleString()}km`}</span>` : '',
  ].filter(Boolean).join('・');
  crudPage({
    key: 'kurashi-car-v1',
    page: 'car',
    title: '車・バイク',
    intro: '給油を記録すると燃費が分かります（満タンの給油が2回たまると計算できます）。車検やオイル交換は「次の予定」を書くと、近づいたら知らせます。',
    fields: [
      { name: 'vehicle', label: '車・バイクの名前', required: true, placeholder: '例：マイカー', suggest: (xs) => xs.map((x) => x.vehicle) },
      { name: 'kind', label: '種類', type: 'select', options: CAR_KINDS },
      { name: 'date', label: '日付', type: 'date', required: true },
      { name: 'odo', label: '走行距離（メーターの km）', type: 'number', min: 0, step: 'any' },
      { name: 'liters', label: '給油量（L）', type: 'number', min: 0, step: 'any' },
      { name: 'amount', label: '金額（円）', type: 'number', min: 0, step: 1 },
      { name: 'full', label: '満タンにした', type: 'checkbox' },
      { name: 'next', label: '次の予定日（任意）', type: 'date' },
      { name: 'nextOdo', label: '次の走行距離（任意）', type: 'number', min: 0, step: 'any', placeholder: '例：35000' },
      { name: 'memo', label: 'メモ（任意）', placeholder: '例：お店の名前' },
      { name: 'toBudget', label: '家計簿にも記録する', type: 'checkbox' },
    ],
    // 画面を組み立てている最中（Pages.car がまだ無いとき）にも呼ばれるので、そのときは保存データから読む
    defaults: () => ({ vehicle: (Pages.car ? Pages.car.all() : readStore('kurashi-car-v1', [])).at(-1)?.vehicle || '', kind: '給油', date: isoNow(), full: true }),
    find: { icon: '🚗', label: '車・バイク', text: (x) => `${x.vehicle} ${x.kind} ${x.memo || ''}`, title: (x) => `${x.kind}（${x.vehicle}）`, sub: (x) => dateText(x.date) },
    sort: (a, b) => b.date.localeCompare(a.date) || (b.odo || 0) - (a.odo || 0) || b.created - a.created,
    row: (x) => {
      const e = carEconomy[x.vehicle]?.byId[x.id];
      return {
        main: `<b>${esc(x.kind)}</b>`,
        sub: [esc(x.vehicle), x.odo ? `${x.odo.toLocaleString()}km` : '', x.kind === '給油' && x.liters ? `${x.liters}L${x.full ? '（満タン）' : ''}` : '', x.next ? `次は${dateText(x.next)}` : '', x.nextOdo ? `次は${x.nextOdo.toLocaleString()}km` : '', esc(x.memo || '')].filter(Boolean).join('・'),
        right: `${dateText(x.date)}<small>${[x.amount ? yen(x.amount) : '', e ? `<b>${e.toFixed(1)}km/L</b>` : ''].filter(Boolean).join('<br>')}</small>`,
      };
    },
    summary: () => {
      carEconomy = Object.fromEntries(vehicles().map((v) => [v, economy(v)]));
      const year = isoNow().slice(0, 4);
      const next = carNext();
      return vehicles().map((v) => `<h3>${esc(v)}</h3><div class="stats-row">
          <div><small>走行距離</small><b>${odoOf(v) ? `${odoOf(v).toLocaleString()}km` : '—'}</b></div>
          <div><small>平均の燃費</small><b>${carEconomy[v].avg ? `${carEconomy[v].avg.toFixed(1)}km/L` : '—'}</b></div>
          <div><small>今年かかったお金</small><b>${yen(logsOf(v).filter((x) => x.date.startsWith(year)).reduce((s, x) => s + (x.amount || 0), 0))}</b></div>
        </div>${next.filter(({ x }) => x.vehicle === v).map((n) => `<p>次の${esc(n.x.kind)}：${nextText(n)}</p>`).join('')}`).join('');
    },
    afterRender: () => syncCarForm(),
    onSave: (x, api) => toBudget(x, api, '交通', `${x.kind}（${x.vehicle}）`),
    listTitle: '記録',
    addLabel: '記録する',
  });
  // 種類が「給油」でないときは、給油量と満タンの欄を隠す
  function syncCarForm() {
    const el = $('#car-form').elements;
    ['liters', 'full'].forEach((n) => { el[n].closest('label').hidden = el.kind.value !== '給油'; });
  }
  $('#car-form').addEventListener('change', syncCarForm);

  // ---------------- 修理・工事 ----------------
  const repairs = crudPage({
    key: 'kurashi-repairs-v1',
    page: 'repairs',
    title: '修理・工事の履歴',
    intro: '家や家電の修理・工事を残しておくと、次に頼むときに業者や費用がすぐ分かります。',
    fields: [
      { name: 'name', label: '直したもの・内容', required: true, placeholder: '例：給湯器の交換', suggest: (xs) => xs.map((x) => x.name) },
      { name: 'date', label: '日付', type: 'date', required: true },
      { name: 'vendor', label: '業者（任意）', placeholder: '例：〇〇設備', suggest: (xs) => xs.map((x) => x.vendor) },
      { name: 'tel', label: '電話番号（任意）', type: 'tel' },
      { name: 'amount', label: '費用（円）', type: 'number', min: 0, step: 1 },
      { name: 'until', label: '保証の期限（任意）', type: 'date' },
      { name: 'next', label: '次の点検・交換の目安（任意）', type: 'date' },
      { name: 'memo', label: 'メモ（任意）', type: 'textarea', rows: 2, placeholder: '例：担当の人、部品の型番' },
      { name: 'photos', label: '写真を追加', type: 'photos' },
      { name: 'toBudget', label: '家計簿にも記録する', type: 'checkbox' },
    ],
    defaults: () => ({ date: isoNow() }),
    find: { icon: '🔧', label: '修理・工事', text: (x) => `${x.name} ${x.vendor || ''} ${x.tel || ''} ${x.memo || ''}`, title: (x) => x.name, sub: (x) => [dateText(x.date), x.vendor].filter(Boolean).join('・') },
    sort: (a, b) => b.date.localeCompare(a.date) || b.created - a.created,
    row: (x) => ({
      main: `<b>${esc(x.name)}</b>`,
      sub: [esc(x.vendor || ''), x.tel ? `<a href="tel:${esc(x.tel.normalize('NFKC').replace(/[^0-9+]/g, ''))}">${esc(x.tel)}</a>` : '', x.until ? (left(x.until) < 0 ? '保証切れ' : `保証 ${dateText(x.until)}まで`) : '', x.next ? `次の目安 ${dateText(x.next)}` : ''].filter(Boolean).join('・') + (x.memo ? `<br>${esc(x.memo)}` : ''),
      right: `${dateText(x.date)}<small>${x.amount ? yen(x.amount) : ''}</small>`,
    }),
    summary: (items) => {
      const year = isoNow().slice(0, 4);
      const sum = (xs) => yen(xs.reduce((s, x) => s + (x.amount || 0), 0));
      return items.length ? `<div class="stats-row"><div><small>今年の費用</small><b>${sum(items.filter((x) => x.date.startsWith(year)))}</b></div><div><small>これまでの合計</small><b>${sum(items)}</b></div></div>` : '';
    },
    onSave: (x, api) => toBudget(x, api, '住まい', x.name),
    listTitle: '履歴',
    addLabel: '記録する',
  });
  // 次の目安：同じ名前の新しい記録があれば、古いほうの目安は出さない
  const repairsNext = () => repairs.all().filter((x) => x.next && !repairs.all().some((y) => y.name === x.name && y.date > x.date));

  // ---------------- ホームの「もうすぐ」と通知に出すもの ----------------
  Object.assign(Pages.car, {
    economy,
    soon: (within = 30) => carNext().flatMap(({ x, days, km }) => {
      const byDate = days != null && days <= within;
      const byKm = km != null && km <= ODO_AHEAD;
      if (!byDate && !byKm) return [];
      const kmText = byKm ? `・${km < 0 ? '走行距離を過ぎています' : `あと${km.toLocaleString()}km`}` : '';
      return [{ id: x.id, icon: '🚗', name: x.kind, text: `${x.kind}（${x.vehicle}）${kmText}`, date: byDate ? x.next : isoNow(), days: byDate ? days : 0, go: '#car' }];
    }),
  });
  Object.assign(Pages.repairs, {
    soon: (within = 30) => repairsNext().map((x) => ({ id: x.id, icon: '🔧', name: x.name, text: `${x.name}の点検・交換の目安`, date: x.next, days: left(x.next), go: '#repairs' })).filter((s) => s.days <= within),
  });
})();
