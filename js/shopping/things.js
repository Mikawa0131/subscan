'use strict';

// ===================== もの：底値メモ・届く荷物・持ち物台帳 =====================
(() => {
  const isoNow = () => toISO(today());
  const dateText = (iso) => { const d = parseDate(iso); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };
  const left = (iso) => daysBetween(today(), parseDate(iso));

  // ---------------- 底値メモ ----------------
  // 単位 → [基準の単位にするための倍率, 基準の単位, いくつあたりで比べるか]
  const UNITS = { g: [1, 'g', 100], kg: [1000, 'g', 100], ml: [1, 'ml', 100], L: [1000, 'ml', 100], 個: [1, '個', 1], 枚: [1, '枚', 1], 本: [1, '本', 1], 袋: [1, '袋', 1], ロール: [1, 'ロール', 1], 回分: [1, '回分', 1] };
  const unitOf = (unit) => UNITS[unit] || UNITS.個;
  const unitPrice = (x) => { const [k, , per] = unitOf(x.unit); return x.qty > 0 && x.price != null ? (x.price * per) / (x.qty * k) : null; };
  const perLabel = (unit) => `${unitOf(unit)[2]}${unitOf(unit)[1]}`;
  const unitYen = (n) => `¥${(n < 100 ? Math.round(n * 10) / 10 : Math.round(n)).toLocaleString()}`;
  const groupKey = (x) => `${foldText(x.name).trim()}|${unitOf(x.unit)[1]}`; // 同じ品物で、単位の種類が同じものだけを比べる
  const sameGroup = (x) => Pages.prices.all().filter((y) => groupKey(y) === groupKey(x) && unitPrice(y) != null);
  const bestOf = (name, unit) => sameGroup({ name, unit }).sort((a, b) => unitPrice(a) - unitPrice(b))[0];

  crudPage({
    key: 'kurashi-prices-v1',
    page: 'prices',
    title: '底値メモ',
    intro: '値段と量を入れると、100gあたりなどの単価で比べて、いちばん安いお店が分かります。税込か税抜かは、どちらかにそろえてください。',
    fields: [
      { name: 'name', label: '品物', required: true, placeholder: '例：しょうゆ', suggest: (xs) => xs.map((x) => x.name) },
      { name: 'price', label: '値段（円）', type: 'number', min: 0, step: 'any', required: true },
      { name: 'qty', label: '量', type: 'number', min: 0, step: 'any', required: true, placeholder: '例：500' },
      { name: 'unit', label: '単位', type: 'select', options: Object.keys(UNITS), value: 'g' },
      { name: 'shop', label: 'お店', placeholder: '例：〇〇スーパー', suggest: (xs) => xs.map((x) => x.shop) },
      { name: 'date', label: '日付', type: 'date' },
      { name: 'memo', label: 'メモ（任意）', placeholder: '例：火曜が安い' },
      { name: 'sale', label: '特売の値段', type: 'checkbox' },
    ],
    defaults: () => ({ date: isoNow() }),
    find: { icon: '🏷️', label: '底値', text: (x) => `${x.name} ${x.shop || ''} ${x.memo || ''}`, title: (x) => x.name, sub: (x) => `${yen(x.price)}${x.shop ? `・${x.shop}` : ''}` },
    sort: (a, b) => groupKey(a).localeCompare(groupKey(b), 'ja') || (unitPrice(a) ?? Infinity) - (unitPrice(b) ?? Infinity),
    row: (x) => {
      const u = unitPrice(x);
      const best = sameGroup(x).length > 1 && bestOf(x.name, x.unit).id === x.id;
      return {
        main: `<b>${esc(x.name)}</b>`,
        sub: [esc(x.shop || ''), `${yen(x.price)} / ${x.qty}${esc(x.unit)}`, x.sale ? '特売' : '', x.date ? dateText(x.date) : '', esc(x.memo || '')].filter(Boolean).join('・'),
        right: u == null ? '' : `<b>${unitYen(u)}</b><small>${perLabel(x.unit)}あたり${best ? '<br><b class="good-text">いちばん安い</b>' : ''}</small>`,
      };
    },
    actions: [{ id: 'buy', label: '買い物リストへ', run: (x) => { if (Pages.shopping.add(x.name, { from: '底値メモ', quiet: true })) toast(`「${x.name}」を買い物リストに追加しました`); } }],
    listTitle: '値段の記録',
  });

  // お店で「これは安い？」を確かめる
  document.querySelector('.page[data-page="prices"] section').insertAdjacentHTML('afterend', `<section class="panel">
      <h2>これは安い？</h2>
      <p class="note">お店で見た値段を入れると、記録した底値と比べます。ここに入れた値段は保存されません。</p>
      <div class="stack-form crud-form"><div class="crud-fields" id="pc-form">
        <label>品物<input id="pc-name" list="prices-name-opts" autocomplete="off" maxlength="80" /></label>
        <label>値段（円）<input id="pc-price" type="number" min="0" step="any" inputmode="decimal" /></label>
        <label>量<input id="pc-qty" type="number" min="0" step="any" inputmode="decimal" /></label>
        <label>単位<select id="pc-unit">${Object.keys(UNITS).map((u) => `<option>${u}</option>`).join('')}</select></label>
      </div></div>
      <p id="pc-result" role="status"></p>
    </section>`);
  function judge(name, price, qty, unit) {
    const now = unitPrice({ price, qty, unit });
    if (!name || now == null) return null;
    const best = bestOf(name, unit);
    return { now, best, diff: best ? now - unitPrice(best) : null };
  }
  function renderJudge() {
    const num = (s) => ($(s).value === '' ? null : Number($(s).value));
    const unit = $('#pc-unit').value;
    const j = judge($('#pc-name').value.trim(), num('#pc-price'), num('#pc-qty'), unit);
    const el = $('#pc-result');
    if (!j) { el.textContent = ''; return; }
    const per = `${perLabel(unit)}あたり ${unitYen(j.now)}`;
    if (!j.best) { el.textContent = `${per}。この品物の記録はまだありません。`; return; }
    const same = Math.abs(j.diff) < 0.05;
    const verdict = same ? '<b class="good-text">底値と同じ</b>' : j.diff < 0 ? '<b class="good-text">底値より安い！</b>' : `<b class="up">底値より ${unitYen(j.diff)} 高い</b>`;
    el.innerHTML = `${per}。${verdict}（記録の底値は ${unitYen(unitPrice(j.best))}${j.best.shop ? `・${esc(j.best.shop)}` : ''}）`;
  }
  $('#pc-form').addEventListener('input', renderJudge);
  // 品物を選んだら、前に記録したときの単位に合わせる
  $('#pc-name').addEventListener('change', (e) => {
    const x = [...Pages.prices.all()].reverse().find((y) => foldText(y.name).trim() === foldText(e.target.value).trim());
    if (x) { $('#pc-unit').value = x.unit; renderJudge(); }
  });

  // ---------------- 届く荷物 ----------------
  // 追跡ページ（押したときだけ開く。番号は、選んだ運送会社のサイトにだけ渡る）
  const CARRIERS = {
    ヤマト運輸: (n) => `https://jizen.kuronekoyamato.co.jp/jizen/servlet/crjz.b.NQ0010?id=${n}`,
    佐川急便: (n) => `https://k2k.sagawa-exp.co.jp/p/web/okurijosearch.do?okurijoNo=${n}`,
    日本郵便: (n) => `https://trackings.post.japanpost.jp/services/srv/search/direct?reqCodeNo1=${n}&searchKind=S002&locale=ja`,
    その他: null,
  };
  const trackURL = (x) => {
    const n = String(x.no || '').normalize('NFKC').replace(/[^0-9A-Za-z]/g, '');
    const make = CARRIERS[x.carrier];
    return n && make ? make(n) : '';
  };
  const parcels = crudPage({
    key: 'kurashi-parcels-v1',
    page: 'parcels',
    title: '届く荷物',
    intro: '注文したものと届く日を書いておくと、ホームに出て、受け取り忘れを防げます。',
    fields: [
      { name: 'name', label: '届くもの', required: true, placeholder: '例：掃除機' },
      { name: 'shop', label: '注文したお店（任意）', suggest: (xs) => xs.map((x) => x.shop) },
      { name: 'date', label: '到着予定日（任意）', type: 'date' },
      { name: 'price', label: '値段（円・任意）', type: 'number', min: 0, step: 1 },
      { name: 'carrier', label: '運送会社', type: 'select', options: [['', '分からない'], ...Object.keys(CARRIERS)] },
      { name: 'no', label: '追跡番号（任意）' },
      { name: 'memo', label: 'メモ（任意）', placeholder: '例：午前指定・置き配' },
    ],
    find: { icon: '🚚', label: '届く荷物', text: (x) => `${x.name} ${x.shop || ''} ${x.no || ''} ${x.memo || ''}`, title: (x) => x.name, sub: (x) => (x.done ? '受け取り済み' : x.date ? `${dateText(x.date)} 到着予定` : '到着日は未定') },
    sort: (a, b) => !!a.done - !!b.done || (a.done ? (b.received || '').localeCompare(a.received || '') : (a.date || '9999').localeCompare(b.date || '9999')),
    row: (x) => {
      const d = x.date && !x.done ? left(x.date) : null;
      const url = x.done ? '' : trackURL(x);
      return {
        main: `<b>${esc(x.name)}</b>`,
        sub: [esc(x.shop || ''), x.price ? yen(x.price) : '', esc(x.carrier || ''), esc(x.memo || ''), url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">荷物を追跡</a>` : esc(x.no || '')].filter(Boolean).join('・'),
        right: x.done ? `<small>${x.received ? `${dateText(x.received)} ` : ''}受け取り済み</small>`
          : d == null ? '<small>到着日は未定</small>'
            : `${fmtDate(parseDate(x.date))}<small>${d < 0 ? `${-d}日過ぎ` : d === 0 ? '<b>今日届く</b>' : `あと${d}日`}</small>`,
        cls: x.done ? 'done' : d == null ? '' : d < 0 ? 'over' : d <= 1 ? 'soon' : '',
      };
    },
    actions: [
      { id: 'got', label: `${lineIcon('check')}受け取った`, show: (x) => !x.done, run: (x) => { x.done = true; x.received = isoNow(); toast(`「${x.name}」を受け取り済みにしました`); } },
      { id: 'back', label: '未着に戻す', show: (x) => x.done, run: (x) => { x.done = false; delete x.received; } },
      { id: 'own', label: '台帳へ', show: (x) => x.done && !x.owned, run: (x) => {
        Pages.belongings.add({ name: x.name, cat: 'その他', model: '', serial: '', bought: x.received || isoNow(), price: x.price ?? null, shop: x.shop || '', until: '', place: '', memo: '', photos: [], gone: false });
        x.owned = true;
        toast(`「${x.name}」を持ち物台帳に追加しました`, { label: '開く', run: () => { location.hash = '#belongings'; } });
      } },
    ],
    summary: (items) => {
      const n = items.filter((x) => !x.done).length;
      return items.length ? `<p>${n ? `待っている荷物 <b>${n}件</b>` : '待っている荷物はありません'}</p>` : '';
    },
    listTitle: '荷物',
  });

  // ---------------- 持ち物台帳 ----------------
  const CATS = ['家電', 'パソコン・スマホ', '家具', 'カメラ・趣味', '服・かばん', '時計・貴金属', '自転車', '工具', 'その他'];
  const usedDays = (x) => (x.bought ? Math.max(1, daysBetween(parseDate(x.bought), today()) + 1) : null);
  const belongings = crudPage({
    key: 'kurashi-belongings-v1',
    page: 'belongings',
    title: '持ち物台帳',
    intro: '型番や保証書の写真を残しておくと、故障の問い合わせや、保険の申請のときに役立ちます。',
    fields: [
      { name: 'name', label: '名前', required: true, placeholder: '例：冷蔵庫' },
      { name: 'cat', label: '種類', type: 'select', options: CATS, value: '家電' },
      { name: 'model', label: 'メーカー・型番（任意）', placeholder: '例：ABC-1234' },
      { name: 'serial', label: '製造番号（任意）' },
      { name: 'bought', label: '買った日（任意）', type: 'date' },
      { name: 'price', label: '値段（円・任意）', type: 'number', min: 0, step: 1 },
      { name: 'shop', label: '買ったお店（任意）', suggest: (xs) => xs.map((x) => x.shop) },
      { name: 'until', label: '保証の期限（任意）', type: 'date' },
      { name: 'place', label: '置いてある場所（任意）', suggest: (xs) => xs.map((x) => x.place) },
      { name: 'memo', label: 'メモ（任意）' },
      { name: 'photos', label: '写真を追加（本体・保証書など）', type: 'photos' },
      { name: 'gone', label: 'もう手放した', type: 'checkbox' },
    ],
    find: { icon: '📺', label: '持ち物台帳', text: (x) => `${x.name} ${x.cat} ${x.model || ''} ${x.serial || ''} ${x.shop || ''} ${x.place || ''} ${x.memo || ''}`, title: (x) => x.name, sub: (x) => [x.model, x.place].filter(Boolean).join('・') },
    sort: (a, b) => !!a.gone - !!b.gone || (b.bought || '').localeCompare(a.bought || '') || b.created - a.created,
    row: (x) => {
      const n = usedDays(x);
      const warranty = x.until && !x.gone ? left(x.until) : null;
      return {
        main: `<b>${esc(x.name)}</b>`,
        sub: [esc(x.cat), esc(x.model || ''), esc(x.place || ''), warranty == null ? '' : warranty < 0 ? '保証切れ' : `保証 ${dateText(x.until)}まで`, esc(x.memo || '')].filter(Boolean).join('・'),
        right: `${x.price ? yen(x.price) : ''}<small>${x.gone ? '手放した' : [x.bought ? dateText(x.bought) : '', x.price && n ? `1日あたり${yen(Math.round(x.price / n))}` : ''].filter(Boolean).join('<br>')}</small>`,
        cls: x.gone ? 'done' : warranty != null && warranty >= 0 && warranty <= 30 ? 'soon' : '',
      };
    },
    summary: (items) => {
      const own = items.filter((x) => !x.gone);
      return items.length ? `<div class="stats-row"><div><small>持っているもの</small><b>${own.length}点</b></div><div><small>買った値段の合計</small><b>${yen(own.reduce((s, x) => s + (x.price || 0), 0))}</b></div></div>
        <p><button type="button" class="ghost mini" id="bl-csv">一覧をCSVで保存</button></p>` : '';
    },
    listTitle: '台帳',
  });
  document.querySelector('.page[data-page="belongings"]').addEventListener('click', (e) => {
    if (!e.target.closest('#bl-csv')) return;
    downloadCSV('持ち物台帳.csv', [['名前', '種類', 'メーカー・型番', '製造番号', '買った日', '値段', 'お店', '保証の期限', '場所', 'メモ', '手放した'],
      ...belongings.all().map((x) => [x.name, x.cat, x.model, x.serial, x.bought, x.price, x.shop, x.until, x.place, x.memo, x.gone ? 'はい' : ''])]);
  });

  Object.assign(Pages.prices, { unitPrice, bestOf, judge });
  Object.assign(Pages.parcels, {
    trackURL,
    soon: (within = 1) => parcels.all().filter((x) => !x.done && x.date && left(x.date) <= within).map((x) => ({ id: x.id, icon: '🚚', name: x.name, text: `${x.name} が届く`, date: x.date, days: left(x.date), go: '#parcels' })),
  });
  Object.assign(Pages.belongings, {
    soon: (within = 30) => belongings.all().filter((x) => !x.gone && x.until && left(x.until) >= 0 && left(x.until) <= within).map((x) => ({ id: x.id, icon: '📺', name: x.name, text: `${x.name}の保証が切れる`, date: x.until, days: left(x.until), go: '#belongings' })),
  });

  // ---------------- ホームの「もうすぐ」と通知にまとめて出すもの（家のこと・もの） ----------------
  const soon = () => ['parcels', 'car', 'repairs', 'belongings', 'lend', 'study', 'clinic'].filter((p) => Pages.features.enabled(Pages.groupOf(p))).flatMap((p) => Pages[p].soon()).sort((a, b) => a.days - b.days);
  Pages.things = {
    soon,
    notify: () => soon().forEach((s) => notifyOnce(`${s.go}|${s.id}|${s.date}`, `${s.icon} ${s.text}`, `${fmtDate(parseDate(s.date))}（${s.days < 0 ? `${-s.days}日過ぎ` : s.days === 0 ? '今日' : `あと${s.days}日`}）`)),
  };
})();
