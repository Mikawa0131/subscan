'use strict';

// ===================== お金（その2）：定期収入・資産・ポイ活・お小遣い帳・医療費控除・両替メモ =====================
// どれも共通部品 crudPage（crud.js）でつくる。
(() => {
  const ym = (d = today()) => toISO(d).slice(0, 7);
  const yenOrDash = (v) => (v == null || v === '' ? '—' : yen(Number(v)));
  const sum = (xs, f) => xs.reduce((a, x) => a + (Number(f(x)) || 0), 0);
  const stats = (cells) => `<div class="stats-row">${cells.map(([l, v, sub]) => `<div><small>${l}</small><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`).join('')}</div>`;

  // ---------------- 💴 定期収入 ----------------
  // { name, amount, day, months: ['1'..'12']（空なら毎月）, lastIn: 'YYYY-MM' }
  const incomeOn = (x, d) => !(x.months || []).length || x.months.includes(String(d.getMonth() + 1));
  const nextIncome = (x) => {
    const t = today();
    for (let i = 0; i < 13; i++) {
      const base = new Date(t.getFullYear(), t.getMonth() + i, 1);
      const last = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
      const d = new Date(base.getFullYear(), base.getMonth(), Math.min(x.day || 1, last));
      if (!incomeOn(x, d)) continue;
      if (i === 0 && x.lastIn === ym()) continue; // 今月分は記録済み
      return d;
    }
    return null;
  };
  const income = crudPage({
    key: 'kurashi-income-v1',
    page: 'income',
    title: '💴 定期収入',
    intro: '給料・年金・児童手当・家賃収入など、決まって入るお金。入金日になったら「入金を記録」で家計簿に入ります。',
    fields: [
      { name: 'name', label: '名前', required: true, placeholder: '例：給料・児童手当' },
      { name: 'amount', label: '金額（手取り・円）', type: 'number', min: 0, step: 1, required: true },
      { name: 'day', label: '入金日（毎月◯日）', type: 'number', min: 1, step: 1, value: 25 },
      { name: 'category', label: '家計簿のカテゴリ', type: 'select', options: ['給料', 'ボーナス', '副業', '臨時収入', 'その他'] },
      { name: 'months', label: '入る月（選ばなければ毎月）', type: 'checks', options: [...Array(12)].map((_, i) => [String(i + 1), `${i + 1}月`]), wide: true },
    ],
    sort: (a, b) => (nextIncome(a)?.getTime() ?? Infinity) - (nextIncome(b)?.getTime() ?? Infinity),
    row: (x) => {
      const d = nextIncome(x);
      const n = d ? daysBetween(today(), d) : null;
      return {
        main: `<b>${esc(x.name)}</b> ${yen(x.amount || 0)}`,
        sub: `${(x.months || []).length ? `${x.months.join('・')}月` : '毎月'} ${x.day || 1}日${x.lastIn === ym() ? '・今月分は記録済み ✔' : ''}`,
        right: d ? `<small>${n <= 0 ? '<b class="up">入金日です</b>' : `${fmtDate(d)}（あと${n}日）`}</small>` : '',
        cls: n != null && n <= 0 ? 'soon' : '',
      };
    },
    actions: [{
      id: 'in', label: '✔ 入金を記録',
      show: (x) => x.lastIn !== ym() && incomeOn(x, today()) && today().getDate() >= Math.min(x.day || 1, 28) - 3,
      run: (x) => {
        Pages.budget.addTx({ type: 'income', amount: x.amount, category: x.category || '給料', memo: x.name, date: toISO(today()) });
        x.lastIn = ym();
        toast(`💴 ${x.name} ${yen(x.amount)} を家計簿に記録しました`);
      },
    }],
    summary: (items) => {
      if (!items.length) return '';
      const monthly = sum(items.filter((x) => !(x.months || []).length), (x) => x.amount);
      const yearly = sum(items, (x) => (x.amount || 0) * ((x.months || []).length || 12));
      const thisMonth = items.filter((x) => incomeOn(x, today()));
      return stats([['毎月の定期収入', yen(monthly)], ['今月の入金予定', yen(sum(thisMonth, (x) => x.amount)), `${thisMonth.length}件`], ['1年の合計（目安）', yen(yearly)]]);
    },
    listTitle: '入金予定',
    emptyText: 'まだありません。',
  });
  Object.assign(Pages.income, { next: nextIncome, onMonth: incomeOn });

  // ---------------- 📈 資産の記録 ----------------
  // { name, kind, amount, history: [{ date, amount }] }
  const KINDS = ['銀行', '証券・投資', '現金', '電子マネー', 'ポイント', '保険・年金', 'その他'];
  const lastOfMonth = (x, key) => { const h = (x.history || []).filter((s) => s.date.slice(0, 7) <= key); return h.length ? h[h.length - 1].amount : null; };
  const totalAt = (items, key) => sum(items, (x) => lastOfMonth(x, key));
  const assets = crudPage({
    key: 'kurashi-assets-v1',
    page: 'assets',
    title: '📈 資産の記録',
    intro: '口座や証券などの残高を、月に1回くらい更新するだけで、合計と推移が分かります（残高をそのまま入れるだけ。口座とはつながりません）。',
    fields: [
      { name: 'name', label: '名前', required: true, placeholder: '例：〇〇銀行・つみたてNISA' },
      { name: 'kind', label: '種類', type: 'select', options: KINDS },
      { name: 'amount', label: 'いまの残高（円）', type: 'number', step: 1, required: true },
    ],
    sort: (a, b) => (b.amount || 0) - (a.amount || 0),
    row: (x) => {
      const prev = lastOfMonth(x, ym(addMonths(today(), -1)));
      const diff = prev == null ? null : (x.amount || 0) - prev;
      const upd = (x.history || []).at(-1)?.date;
      return {
        main: `<b>${esc(x.name)}</b>`,
        sub: `${esc(x.kind || '')}${upd ? `・${fmtDate(parseDate(upd))} 更新` : ''}`,
        right: `<b>${yen(x.amount || 0)}</b>${diff ? `<small class="${diff > 0 ? 'down' : 'up'}">先月比 ${diff > 0 ? '+' : ''}${diff.toLocaleString()}円</small>` : ''}`,
      };
    },
    onSave: (x, api) => {
      // 保存のたびに、その日の残高を履歴に残す（同じ日は上書き）
      if (!x) return;
      const d = toISO(today());
      x.history = (x.history || []).filter((s) => s.date !== d);
      x.history.push({ date: d, amount: x.amount });
      x.history.sort((a, b) => a.date.localeCompare(b.date));
      api.save();
    },
    summary: (items) => {
      if (!items.length) return '';
      const total = sum(items, (x) => x.amount);
      const prev = totalAt(items, ym(addMonths(today(), -1)));
      const byKind = KINDS.map((k) => [k, sum(items.filter((x) => x.kind === k), (x) => x.amount)]).filter(([, v]) => v);
      const months = [...Array(12)].map((_, i) => ym(addMonths(new Date(today().getFullYear(), today().getMonth(), 1), i - 11)));
      const series = months.map((m) => totalAt(items, m));
      const max = Math.max(1, ...series);
      return stats([['資産の合計', yen(total)], ['先月末から', prev ? `${total - prev >= 0 ? '+' : ''}${(total - prev).toLocaleString()}円` : '—']])
        + `<div class="kind-bars">${byKind.map(([k, v]) => `<div><span>${esc(k)}</span><span class="meter thin"><span style="width:${Math.max(2, Math.round((v / Math.max(1, total)) * 100))}%"></span></span><b>${Math.round((v / Math.max(1, total)) * 100)}%</b></div>`).join('')}</div>`
        + (series.filter(Boolean).length >= 2 ? `<div class="mini-bars" role="img" aria-label="この1年の資産の推移">${series.map((v, i) => `<span title="${months[i]}：${yen(v)}" style="height:${Math.round((v / max) * 100)}%"></span>`).join('')}</div><p class="note">この1年の推移（月末の合計）</p>` : '');
    },
    addLabel: '保存',
    listTitle: '口座・資産',
    emptyText: 'まだありません。',
    defaults: () => ({ kind: '銀行' }),
  });
  Object.assign(Pages.assets, {
    total: () => sum(assets.all(), (x) => x.amount),
    totalAt: (key) => totalAt(assets.all(), key),
    // 残高の更新（履歴も残す）
    setAmount: (id, amount, date = toISO(today())) => {
      const x = assets.find(id);
      if (!x) return;
      x.amount = amount;
      x.history = (x.history || []).filter((s) => s.date !== date);
      x.history.push({ date, amount });
      x.history.sort((a, b) => a.date.localeCompare(b.date));
      x.amount = x.history.at(-1).amount;
      assets.save();
    },
  });

  // ---------------- 🪙 ポイ活（キャンペーンの管理） ----------------
  const STAGES = ['エントリー前', 'エントリー済み', '条件達成', 'もらった'];
  const poiLeft = (x) => (x.deadline ? daysBetween(today(), parseDate(x.deadline)) : null);
  const poi = crudPage({
    key: 'kurashi-poikatsu-v1',
    page: 'poikatsu',
    title: '🪙 ポイ活・キャンペーン',
    intro: 'エントリーや条件達成を忘れがちなキャンペーンを管理。期限が近いものはホームにも出ます。',
    fields: [
      { name: 'name', label: 'キャンペーン', required: true, placeholder: '例：〇〇Payで20%還元' },
      { name: 'service', label: 'サービス・お店', placeholder: '例：〇〇Pay' },
      { name: 'reward', label: 'もらえる見込み（pt・円）', type: 'number', min: 0, step: 1 },
      { name: 'deadline', label: '期限（エントリー・利用）', type: 'date' },
      { name: 'stage', label: '状態', type: 'select', options: STAGES },
      { name: 'payday', label: '付与予定日（任意）', type: 'date' },
      { name: 'memo', label: '条件メモ', placeholder: '例：5,000円以上・1回のみ', wide: true },
    ],
    sort: (a, b) => (a.stage === 'もらった') - (b.stage === 'もらった') || (poiLeft(a) ?? 9999) - (poiLeft(b) ?? 9999),
    row: (x) => {
      const n = poiLeft(x);
      const doneP = x.stage === 'もらった';
      return {
        main: `<b>${esc(x.name)}</b>${x.reward ? ` <span class="note">${Number(x.reward).toLocaleString()}pt</span>` : ''}`,
        sub: `${esc(x.stage || '')}${x.service ? `・${esc(x.service)}` : ''}${x.memo ? `・${esc(x.memo)}` : ''}${x.payday && !doneP ? `・付与予定 ${fmtDate(parseDate(x.payday))}` : ''}`,
        right: doneP ? '<small>✔ 受け取り済み</small>' : n == null ? '' : `<small>${n < 0 ? `<b class="up">${-n}日過ぎ</b>` : n <= 3 ? `<b class="up">あと${n}日</b>` : `あと${n}日`}</small>`,
        cls: doneP ? 'done' : n != null && n < 0 ? 'over' : n != null && n <= 3 ? 'soon' : '',
      };
    },
    actions: [{ id: 'next', label: '次の状態へ →', show: (x) => x.stage !== 'もらった', run: (x) => { x.stage = STAGES[Math.min(STAGES.length - 1, STAGES.indexOf(x.stage) + 1)]; toast(`「${x.name}」を「${x.stage}」にしました`); } }],
    summary: (items) => {
      if (!items.length) return '';
      const live = items.filter((x) => x.stage !== 'もらった');
      const got = items.filter((x) => x.stage === 'もらった' && (x.payday || '').slice(0, 4) === String(today().getFullYear()));
      return stats([['進行中', `${live.length}件`], ['もらえる見込み', `${sum(live, (x) => x.reward).toLocaleString()}pt`], ['今年もらった', `${sum(got, (x) => x.reward).toLocaleString()}pt`]]);
    },
    onSave: (x, api) => { if (x && x.stage === 'もらった' && !x.payday) { x.payday = toISO(today()); api.save(); } },
    listTitle: 'キャンペーン',
    emptyText: 'まだありません。',
    defaults: () => ({ stage: 'エントリー前' }),
  });
  const poiSoon = (within = 3) => poi.all().filter((x) => x.stage !== 'もらった' && x.stage !== '条件達成').map((x) => ({ x, days: poiLeft(x) })).filter(({ days }) => days != null && days <= within && days >= -1);
  Object.assign(Pages.poikatsu, { soon: poiSoon, STAGES });

  // ---------------- 👛 お小遣い帳 ----------------
  let allowanceLastWho = '';
  const allowance = crudPage({
    key: 'kurashi-allowance-v1',
    page: 'allowance',
    title: '👛 お小遣い帳',
    intro: '子どものお小遣いや、自分のお小遣いを、人ごとに記録して残高を出します。',
    fields: [
      { name: 'who', label: 'だれの', required: true, placeholder: '例：たろう' },
      { name: 'kind', label: '種類', type: 'select', options: [['in', 'もらった'], ['out', 'つかった']] },
      { name: 'amount', label: '金額（円）', type: 'number', min: 0, step: 1, required: true },
      { name: 'date', label: '日付', type: 'date', value: () => toISO(today()) },
      { name: 'memo', label: 'なにに', placeholder: '例：おかし・まんが' },
    ],
    sort: (a, b) => (b.date || '').localeCompare(a.date || '') || b.created - a.created,
    row: (x) => ({
      main: `<b>${esc(x.memo || (x.kind === 'in' ? 'お小遣い' : 'つかった'))}</b>`,
      sub: `${esc(x.who)}・${x.date ? fmtDate(parseDate(x.date)) : ''}`,
      right: `<b class="${x.kind === 'in' ? 'down' : ''}">${x.kind === 'in' ? '+' : '−'}${yen(x.amount || 0)}</b>`,
    }),
    summary: (items) => {
      if (!items.length) return '';
      const people = [...new Set(items.map((x) => x.who))];
      const m = ym();
      return stats(people.map((p) => {
        const mine = items.filter((x) => x.who === p);
        const bal = sum(mine, (x) => (x.kind === 'in' ? 1 : -1) * x.amount);
        const used = sum(mine.filter((x) => x.kind === 'out' && (x.date || '').startsWith(m)), (x) => x.amount);
        return [`${esc(p)}の残り`, yen(bal), `今月つかった ${yen(used)}`];
      }));
    },
    onSave: (x) => { allowanceLastWho = x.who; },
    addLabel: '記録',
    listTitle: '記録',
    emptyText: 'まだありません。',
    defaults: () => ({ who: allowanceLastWho, kind: 'out', date: toISO(today()) }),
  });
  allowanceLastWho = (allowance.all().at(-1) || {}).who || '';
  Object.assign(Pages.allowance, {
    balance: (who) => sum(allowance.all().filter((x) => x.who === who), (x) => (x.kind === 'in' ? 1 : -1) * x.amount),
  });

  // ---------------- 🏥 医療費控除 ----------------
  const MED_KINDS = ['診療・治療', '薬（処方・市販）', '通院の交通費', '歯科', '出産', 'その他'];
  let medYear = today().getFullYear();
  const inYear = (x, y = medYear) => (x.date || '').startsWith(String(y));
  const medicalTotal = (items, y = medYear) => {
    const xs = items.filter((x) => inYear(x, y));
    const paid = sum(xs, (x) => x.amount);
    const back = sum(xs, (x) => x.covered);
    return { paid, back, net: Math.max(0, paid - back), deduction: Math.max(0, paid - back - 100000) };
  };
  const medical = crudPage({
    key: 'kurashi-medical-v1',
    page: 'medical',
    title: '🏥 医療費控除の記録',
    intro: '家族の医療費をまとめておくと、確定申告のときに「医療費控除の明細書」へ写すだけになります。',
    fields: [
      { name: 'date', label: '支払った日', type: 'date', value: () => toISO(today()), required: true },
      { name: 'person', label: '受けた人', placeholder: '例：本人・妻・長男' },
      { name: 'place', label: '病院・薬局の名前', required: true, placeholder: '例：〇〇クリニック' },
      { name: 'kind', label: '区分', type: 'select', options: MED_KINDS },
      { name: 'amount', label: '支払った金額（円）', type: 'number', min: 0, step: 1, required: true },
      { name: 'covered', label: '保険などで補てんされた金額（円）', type: 'number', min: 0, step: 1 },
    ],
    sort: (a, b) => (b.date || '').localeCompare(a.date || ''),
    row: (x) => ({
      main: `<b>${esc(x.place)}</b>`,
      sub: `${x.date ? fmtDate(parseDate(x.date)) : ''}・${esc(x.person || '')}・${esc(x.kind || '')}${x.covered ? `・補てん ${yen(x.covered)}` : ''}`,
      right: `<b>${yen(x.amount || 0)}</b>`,
      cls: inYear(x) ? '' : 'done',
    }),
    summary: (items) => {
      const years = [...new Set([today().getFullYear(), ...items.map((x) => Number((x.date || '').slice(0, 4))).filter(Boolean)])].sort((a, b) => b - a);
      const r = medicalTotal(items);
      return `<div class="inline-add"><select id="med-year" aria-label="集計する年">${years.map((y) => `<option value="${y}" ${y === medYear ? 'selected' : ''}>${y}年</option>`).join('')}</select>
          <button type="button" class="ghost" id="med-csv">明細をCSVで保存</button></div>`
        + stats([[`${medYear}年に払った`, yen(r.paid)], ['補てん後', yen(r.net)], ['控除の目安', yen(r.deduction), '10万円を超えた分']])
        + `<p class="note">※ 総所得が200万円未満の人は「所得の5%」を超えた分が対象です。控除は最大200万円。実際の金額は税務署・国税庁の案内で確認してください。${r.net > 0 && r.net <= 100000 ? '<br>市販薬が多い場合は「セルフメディケーション税制（1万2千円を超えた分）」の方が有利なこともあります。' : ''}</p>`;
    },
    addLabel: '記録',
    listTitle: '明細',
    emptyText: 'まだありません。領収書をもらったら、ここに記録しましょう。',
    defaults: () => ({ kind: '診療・治療', date: toISO(today()) }),
  });
  const medRoot = document.querySelector('.page[data-page="medical"]');
  medRoot.addEventListener('change', (e) => { if (e.target.id === 'med-year') { medYear = Number(e.target.value); medical.render(); } });
  medRoot.addEventListener('click', (e) => {
    if (e.target.id !== 'med-csv') return;
    const xs = medical.all().filter((x) => inYear(x)).sort((a, b) => a.date.localeCompare(b.date));
    downloadCSV(`医療費_${medYear}.csv`, [['日付', '受けた人', '病院・薬局', '区分', '支払った金額', '補てんされた金額'], ...xs.map((x) => [x.date, x.person, x.place, x.kind, x.amount, x.covered || 0])]);
  });
  Object.assign(Pages.medical, { total: (y) => medicalTotal(medical.all(), y) });

  // ---------------- 💱 両替メモ ----------------
  // { code, rate（1単位あたり円）, date, place, memo }
  const latestRate = (items, code) => items.filter((x) => x.code === code).sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.created - a.created)[0];
  const ex = crudPage({
    key: 'kurashi-exchange-v1',
    page: 'exchange',
    title: '💱 両替・レートのメモ',
    intro: '旅行や買い物のときの両替レートをメモしておくと、下の換算にすぐ使えます（レートは自動では取りに行きません）。',
    fields: [
      { name: 'code', label: '通貨', required: true, placeholder: '例：USD・ドル', maxlength: 12 },
      { name: 'rate', label: '1単位 ＝ 何円', type: 'number', min: 0, step: 'any', required: true },
      { name: 'date', label: '日付', type: 'date', value: () => toISO(today()) },
      { name: 'amount', label: '両替した額（任意・外貨）', type: 'number', min: 0, step: 'any' },
      { name: 'place', label: '場所・手数料など', placeholder: '例：空港・手数料込み', wide: true },
    ],
    sort: (a, b) => (b.date || '').localeCompare(a.date || '') || b.created - a.created,
    row: (x) => ({
      main: `<b>${esc(x.code)}</b> 1 = ${Number(x.rate).toLocaleString('ja-JP', { maximumFractionDigits: 4 })}円`,
      sub: `${x.date ? fmtDate(parseDate(x.date)) : ''}${x.amount ? `・${Number(x.amount).toLocaleString()} ${esc(x.code)} → ${yen(Math.round(x.amount * x.rate))}` : ''}${x.place ? `・${esc(x.place)}` : ''}`,
    }),
    summary: (items) => {
      const codes = [...new Set(items.map((x) => x.code))];
      if (!codes.length) return '';
      return `<div class="inline-add ex-calc">
          <input type="number" id="ex-val" step="any" value="${exState.val}" aria-label="換算する金額" inputmode="decimal" />
          <select id="ex-code" aria-label="通貨">${codes.map((c) => `<option ${c === exState.code ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
          <select id="ex-dir" aria-label="換算の向き"><option value="to" ${exState.dir === 'to' ? 'selected' : ''}>→ 円</option><option value="from" ${exState.dir === 'from' ? 'selected' : ''}>円 → 外貨</option></select>
        </div><p class="tool-big" id="ex-out"></p>`;
    },
    afterRender: () => calcEx(),
    addLabel: '記録',
    listTitle: 'レートの記録',
    emptyText: 'まだありません。',
  });
  const exState = { val: 100, code: '', dir: 'to' };
  function convertEx(val, code, dir) {
    const r = latestRate(ex.all(), code);
    if (!r) return null;
    return dir === 'to' ? val * r.rate : val / r.rate;
  }
  function calcEx() {
    const out = document.querySelector('#ex-out');
    if (!out) return;
    exState.val = Number(document.querySelector('#ex-val').value) || 0;
    exState.code = document.querySelector('#ex-code').value;
    exState.dir = document.querySelector('#ex-dir').value;
    const v = convertEx(exState.val, exState.code, exState.dir);
    out.textContent = v == null ? '' : exState.dir === 'to' ? `${exState.val.toLocaleString()} ${exState.code} ≒ ${yen(Math.round(v))}` : `${yen(exState.val)} ≒ ${v.toLocaleString('ja-JP', { maximumFractionDigits: 2 })} ${exState.code}`;
  }
  document.querySelector('.page[data-page="exchange"]').addEventListener('input', (e) => { if (['ex-val', 'ex-code', 'ex-dir'].includes(e.target.id)) calcEx(); });
  Object.assign(Pages.exchange, { convert: convertEx });
})();
