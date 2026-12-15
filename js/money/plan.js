'use strict';

// ===================== お金の計画：ローン返済の試算・将来のお金の見通し・貯金チャレンジ =====================
// どれも「目安」の計算。実際の返済額や運用の結果は、金融機関の条件や相場で変わる（画面にもそう書く）。
(() => {
  const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  const man = (n) => { // 大きな金額を「1,234万円」の形で
    const a = Math.abs(n);
    if (a >= 1e8) return `${n < 0 ? '-' : ''}${(a / 1e8).toFixed(2).replace(/\.?0+$/, '')}億円`;
    if (a >= 1e4) return `${n < 0 ? '-' : ''}${Math.round(a / 1e4).toLocaleString('ja-JP')}万円`;
    return yen(n);
  };
  const field = (id, label, value, extra = '') => `<label>${label}<input id="${id}" type="number" inputmode="decimal" value="${esc(value ?? '')}" ${extra} /></label>`;

  // ---------------- ローン返済の試算 ----------------
  // 毎月の返済を1か月ずつ計算する。繰上げ返済は「期間短縮型」（毎月の額はそのまま、早く終わる）
  function schedule({ principal, rate, years, method = 'equal', extra = 0, extraAt = 0 }) {
    const P = num(principal), n = Math.round(num(years) * 12), r = num(rate) / 100 / 12;
    if (!(P > 0) || !(n > 0)) return null;
    const m = r ? (P * r) / (1 - (1 + r) ** -n) : P / n; // 元利均等の毎月の額
    const part = P / n; // 元金均等の毎月の元金
    let bal = P, interest = 0, months = 0, first = 0, last = 0;
    const years_ = [];
    while (bal > 0.005 && months < n) {
      months++;
      const i = bal * r;
      const princ = Math.min(bal, method === 'equal' ? m - i : part);
      const pay = princ + i;
      if (months === 1) first = pay;
      last = pay;
      interest += i;
      bal -= princ;
      if (extra > 0 && months === Math.round(num(extraAt) * 12) && bal > 0) bal = Math.max(0, bal - extra);
      if (months % 12 === 0 || bal <= 0.005) years_.push({ year: Math.ceil(months / 12), balance: Math.max(0, bal), interest });
    }
    return { first, last, months, interest, total: P + interest, years: years_ };
  }

  const LS_KEY = 'kurashi-loansim-v1';
  let ls = { principal: 3000, rate: 0.8, years: 35, method: 'equal', extra: 0, extraAt: 10, ...readStore(LS_KEY, {}) };
  const lsRoot = document.querySelector('.page[data-page="loansim"]');
  lsRoot.innerHTML = `<section class="panel"><h2>ローン返済の試算</h2>
      <p class="note">借りる額・金利・年数から、毎月の返済額と利息の合計を出します。金利は固定のまま続く場合の目安で、実際の額は金融機関の計算と少し違うことがあります。</p>
      <form class="stack-form crud-form" id="ls-form">
        ${field('ls-principal', '借りる額（万円）', ls.principal, 'min="0" step="1"')}
        ${field('ls-rate', '金利（年％）', ls.rate, 'min="0" step="0.01"')}
        ${field('ls-years', '返済の年数', ls.years, 'min="1" step="1"')}
        <label>返し方<select id="ls-method"><option value="equal">元利均等（毎月同じ額）</option><option value="principal">元金均等（はじめが多く、だんだん減る）</option></select></label>
        ${field('ls-extra', '繰上げ返済する額（万円・任意）', ls.extra || '', 'min="0" step="1"')}
        ${field('ls-extraAt', '何年目に繰上げ返済する？', ls.extraAt, 'min="1" step="1"')}
      </form>
    </section>
    <section class="panel" id="ls-out" aria-live="polite"></section>`;
  $('#ls-method').value = ls.method;

  function lsRead() {
    ls = { principal: num($('#ls-principal').value), rate: num($('#ls-rate').value), years: num($('#ls-years').value), method: $('#ls-method').value, extra: num($('#ls-extra').value), extraAt: num($('#ls-extraAt').value, 1) };
    writeStore(LS_KEY, ls);
  }
  function lsRender() {
    const base = { principal: ls.principal * 1e4, rate: ls.rate, years: ls.years, method: ls.method };
    const s = schedule(base);
    const out = $('#ls-out');
    if (!s) { out.innerHTML = '<p class="empty">借りる額と年数を入れてください</p>'; return; }
    const other = schedule({ ...base, method: ls.method === 'equal' ? 'principal' : 'equal' });
    const pre = ls.extra > 0 ? schedule({ ...base, extra: ls.extra * 1e4, extraAt: ls.extraAt }) : null;
    const step = Math.max(1, Math.ceil(s.years.length / 8));
    out.innerHTML = `<h2>結果</h2>
      <div class="stats-row">
        <div><small>毎月の返済${ls.method === 'equal' ? '' : '（はじめ）'}</small><b>${yen(s.first)}</b>${ls.method === 'equal' ? '' : `<small>最後は ${yen(s.last)}</small>`}</div>
        <div><small>利息の合計</small><b>${man(s.interest)}</b></div>
        <div><small>返す額の合計</small><b>${man(s.total)}</b></div>
      </div>
      <p class="note">もう一方の返し方（${ls.method === 'equal' ? '元金均等' : '元利均等'}）だと、利息の合計は <b>${man(other.interest)}</b>（${other.interest < s.interest ? `${man(s.interest - other.interest)}少ない` : `${man(other.interest - s.interest)}多い`}）です。</p>
      ${pre ? `<p class="ls-pre">${ls.extraAt}年目に${ls.extra.toLocaleString()}万円を繰上げ返済すると、<b>${pre.months < s.months ? `${Math.floor((s.months - pre.months) / 12)}年${(s.months - pre.months) % 12}か月早く終わり` : ''}、利息が${man(s.interest - pre.interest)}減ります</b>。</p>` : ''}
      <h3 class="dc-h">残りの額の移り変わり</h3>
      <div class="ls-bars">${s.years.filter((y, i) => i % step === step - 1 || i === s.years.length - 1).map((y) => `<div class="bar-row"><span class="name">${y.year}年目</span><span class="bar"><span style="width:${(y.balance / (ls.principal * 1e4)) * 100}%"></span></span><span class="amt">${man(y.balance)}</span></div>`).join('')}</div>
      <p><button type="button" class="ghost mini" id="ls-reg">「ローン・分割払い」に登録する</button></p>`;
  }
  lsRoot.addEventListener('submit', (e) => e.preventDefault());
  lsRoot.addEventListener('input', () => { lsRead(); lsRender(); });
  lsRoot.addEventListener('change', () => { lsRead(); lsRender(); });
  lsRoot.addEventListener('click', async (e) => {
    if (!e.target.closest('#ls-reg')) return;
    const s = schedule({ principal: ls.principal * 1e4, rate: ls.rate, years: ls.years, method: 'equal' });
    if (!s) return;
    const name = await askText('ローンの名前', '住宅ローン');
    if (!name) return;
    Pages.loans.add({ name, monthly: Math.round(s.first), count: s.months, paid: 0 });
    toast(`「${name}」を毎月${yen(s.first)}×${s.months}回で登録しました（元利均等の額）`);
  });

  // ---------------- 将来のお金の見通し ----------------
  const FU_KEY = 'kurashi-future-v1';
  let fu = { now: 300, age: 35, income: 30, expense: 25, bonus: 60, ret: 1, years: 40, stopAge: 65, pension: 15, events: [], ...readStore(FU_KEY, {}) };
  if (!Array.isArray(fu.events)) fu.events = [];
  // 1年ごとの残高。運用は年1回、年の終わりに利回りをかける簡単な計算
  function project(p) {
    let bal = num(p.now) * 1e4;
    const rows = [];
    for (let y = 1; y <= num(p.years); y++) {
      const age = p.age ? num(p.age) + y : null;
      const working = !p.stopAge || !age || age <= num(p.stopAge);
      const inc = working ? num(p.income) * 12 + num(p.bonus) : num(p.pension) * 12;
      const ev = (p.events || []).filter((e) => num(e.year) === y).reduce((a, e) => a + num(e.amount), 0);
      bal = bal * (bal > 0 ? 1 + num(p.ret) / 100 : 1) + (inc - num(p.expense) * 12) * 1e4 + ev * 1e4;
      rows.push({ y, age, balance: bal, events: (p.events || []).filter((e) => num(e.year) === y) });
    }
    return { rows, shortAt: rows.find((r) => r.balance < 0) || null };
  }
  const fuRoot = document.querySelector('.page[data-page="future"]');
  fuRoot.innerHTML = `<section class="panel"><h2>将来のお金の見通し</h2>
      <p class="note">今のお金と毎月の収入・支出から、何年後にいくらあるかをざっくり計算します。物価や給料の変化は入れていない目安です。</p>
      <form class="stack-form crud-form" id="fu-form">
        ${field('fu-now', '今の貯金・資産（万円）', fu.now, 'step="1"')}
        ${field('fu-age', '今の年齢（任意）', fu.age, 'min="0" step="1"')}
        ${field('fu-income', '毎月の手取り（万円）', fu.income, 'min="0" step="0.1"')}
        ${field('fu-expense', '毎月の支出（万円）', fu.expense, 'min="0" step="0.1"')}
        ${field('fu-bonus', 'ボーナスなど年に入る額（万円）', fu.bonus, 'min="0" step="1"')}
        ${field('fu-ret', '運用の利回り（年％）', fu.ret, 'step="0.1"')}
        ${field('fu-stopAge', '働く収入が止まる年齢', fu.stopAge, 'min="0" step="1"')}
        ${field('fu-pension', 'その後の年金など（月・万円）', fu.pension, 'min="0" step="0.1"')}
        ${field('fu-years', '何年先まで見る？', fu.years, 'min="1" max="80" step="1"')}
      </form>
      <p class="chips"><button type="button" class="ghost mini" id="fu-assets">「資産」の合計を入れる</button><button type="button" class="ghost mini" id="fu-budget">家計簿の3か月平均の支出を入れる</button></p>
    </section>
    <section class="panel"><h2>大きな出費・収入の予定</h2>
      <p class="note">車の買い替え・教育費・退職金など。出ていくお金はマイナスで入れます。</p>
      <div class="inline-add fu-ev-add"><input id="fu-ev-name" placeholder="例：車の買い替え" aria-label="内容" maxlength="40" /><input id="fu-ev-year" type="number" min="1" step="1" placeholder="何年後" aria-label="何年後" /><input id="fu-ev-amount" type="number" step="1" placeholder="万円（例：-200）" aria-label="金額（万円）" /><button type="button" class="ghost" id="fu-ev-add">足す</button></div>
      <ul class="date-list compact" id="fu-evs"></ul>
    </section>
    <section class="panel" id="fu-out" aria-live="polite"></section>`;
  const FU_FIELDS = ['now', 'age', 'income', 'expense', 'bonus', 'ret', 'stopAge', 'pension', 'years'];
  function fuRead() { FU_FIELDS.forEach((k) => { fu[k] = $(`#fu-${k}`).value === '' ? '' : num($(`#fu-${k}`).value); }); fu.years = Math.min(80, Math.max(1, num(fu.years, 30))); writeStore(FU_KEY, fu); }
  function fuRender() {
    $('#fu-evs').innerHTML = [...fu.events].sort((a, b) => a.year - b.year).map((e) => `<li><span class="dl-main"><b>${esc(e.name)}</b><span class="note">${e.year}年後${fu.age ? `（${num(fu.age) + num(e.year)}歳）` : ''}</span></span><span class="dl-when ${e.amount < 0 ? 'up' : 'good-text'}">${e.amount > 0 ? '+' : ''}${num(e.amount).toLocaleString()}万円</span><button type="button" class="ghost mini" data-fu-del="${e.id}" aria-label="「${esc(e.name)}」を消す">×</button></li>`).join('') || '<li class="empty">まだありません</li>';
    const { rows, shortAt } = project(fu);
    const max = Math.max(1, ...rows.map((r) => Math.abs(r.balance)));
    const step = Math.max(1, Math.ceil(rows.length / 12));
    const pick = rows.filter((r, i) => i % step === step - 1 || r.events.length || r === shortAt || i === rows.length - 1);
    const at = (n) => rows[Math.min(rows.length, n) - 1];
    $('#fu-out').innerHTML = `<h2>見通し</h2>
      <div class="stats-row">${[10, 20, fu.years].filter((n, i, a) => n <= fu.years && a.indexOf(n) === i).map((n) => `<div><small>${n}年後${fu.age ? `（${num(fu.age) + n}歳）` : ''}</small><b class="${at(n).balance < 0 ? 'up' : ''}">${man(at(n).balance)}</b></div>`).join('')}</div>
      ${shortAt ? `<p class="ls-pre warn-text">⚠️ ${shortAt.y}年後${shortAt.age ? `（${shortAt.age}歳）` : ''}にお金が足りなくなる見通しです。支出を見直すか、収入・運用を増やす計画を考えましょう。</p>` : `<p class="ls-pre">${fu.years}年後まで、お金は足りる見通しです。</p>`}
      <div class="fu-bars">${pick.map((r) => `<div class="bar-row"><span class="name">${r.y}年後${r.age ? `<small>${r.age}歳</small>` : ''}</span><span class="bar ${r.balance < 0 ? 'neg' : ''}"><span style="width:${(Math.abs(r.balance) / max) * 100}%"></span></span><span class="amt">${man(r.balance)}${r.events.length ? `<small>${r.events.map((e) => esc(e.name)).join('・')}</small>` : ''}</span></div>`).join('')}</div>`;
  }
  fuRoot.addEventListener('submit', (e) => e.preventDefault());
  fuRoot.addEventListener('input', (e) => { if (e.target.closest('#fu-form')) { fuRead(); fuRender(); } });
  fuRoot.addEventListener('click', (e) => {
    if (e.target.closest('#fu-assets')) {
      const t = Pages.assets?.total?.() || 0;
      if (!t) { toast('「資産」にまだ記録がありません'); return; }
      $('#fu-now').value = Math.round(t / 1e4); fuRead(); fuRender(); toast(`資産の合計 ${man(t)} を入れました`);
    } else if (e.target.closest('#fu-budget')) {
      const t = today(), sums = [1, 2, 3].map((k) => {
        const d = new Date(t.getFullYear(), t.getMonth() - k, 1);
        const p = toISO(d).slice(0, 7);
        return Pages.budget.all().filter((x) => x.type === 'expense' && x.date.startsWith(p)).reduce((a, x) => a + num(x.amount), 0);
      }).filter((s) => s > 0);
      if (!sums.length) { toast('先月までの3か月に家計簿の支出がありません'); return; }
      const avgMan = Math.round(sums.reduce((a, b) => a + b, 0) / sums.length / 1000) / 10;
      $('#fu-expense').value = avgMan; fuRead(); fuRender(); toast(`${sums.length}か月の平均 ${avgMan}万円 を入れました`);
    } else if (e.target.closest('#fu-ev-add')) {
      const name = $('#fu-ev-name').value.trim(), year = num($('#fu-ev-year').value), amount = num($('#fu-ev-amount').value);
      if (!name || !(year > 0) || !amount) { toast('内容・何年後・金額を入れてください'); return; }
      fu.events.push({ id: uid(), name, year, amount });
      writeStore(FU_KEY, fu);
      ['#fu-ev-name', '#fu-ev-year', '#fu-ev-amount'].forEach((s) => { $(s).value = ''; });
      fuRender();
      $('#fu-ev-name').focus();
    } else {
      const b = e.target.closest('[data-fu-del]');
      if (b) { fu.events = fu.events.filter((x) => x.id !== b.dataset.fuDel); writeStore(FU_KEY, fu); fuRender(); }
    }
  });

  // ---------------- 貯金チャレンジ ----------------
  // w52：1週目は100円、2週目は200円…と増える／d365：1〜365円の好きなマスを毎日1つ／fixed：決まった額をN回／coin：500円玉の枚数
  const KINDS = {
    w52: { label: '52週チャレンジ（毎週100円ずつ増やす）', cells: () => 52, amount: (c, i) => c.base * (i + 1), unit: '週目', baseLabel: '1週目の額（円）', baseValue: 100 },
    d365: { label: '365日チャレンジ（1〜365円の好きなマスを毎日1つ）', cells: () => 365, amount: (c, i) => c.base * (i + 1), unit: '', baseLabel: '1マスの単位（円）', baseValue: 1 },
    fixed: { label: '決まった額を決まった回数', cells: (c) => Math.min(400, Math.max(1, num(c.count, 30))), amount: (c) => c.base, unit: '回目', baseLabel: '1回の額（円）', baseValue: 1000 },
    coin: { label: '500円玉貯金', cells: () => 0, amount: () => 500, unit: '', baseLabel: '', baseValue: 500 },
  };
  const CH_KEY = 'kurashi-challenge-v1';
  let chs = readStore(CH_KEY, []);
  if (!Array.isArray(chs)) chs = [];
  const chSave = () => writeStore(CH_KEY, chs);
  const saved = (c) => (c.kind === 'coin' ? num(c.coins) * 500 : (c.done || []).reduce((a, i) => a + KINDS[c.kind].amount(c, i), 0));
  const goal = (c) => (c.kind === 'coin' ? num(c.target) : Array.from({ length: KINDS[c.kind].cells(c) }, (_, i) => KINDS[c.kind].amount(c, i)).reduce((a, b) => a + b, 0));
  // 52週：始めた日からの週番号（0始まり）
  const weekIndex = (c) => Math.floor(Math.max(0, daysBetween(parseDate(c.start), today())) / 7);

  const chRoot = document.querySelector('.page[data-page="challenge"]');
  chRoot.innerHTML = `<section class="panel"><h2>貯金チャレンジ</h2>
      <p class="note">マスを埋めながら楽しく貯めます。お金を入れたらマスを押してください（もう一度押すと戻せます）。</p>
      <form class="stack-form crud-form" id="sc-form">
        <label>種類<select id="sc-kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}</select></label>
        <label>名前<input id="sc-name" maxlength="40" placeholder="例：旅行のための52週" /></label>
        <label id="sc-base-l"><span id="sc-base-t"></span><input id="sc-base" type="number" min="1" step="1" inputmode="numeric" /></label>
        <label id="sc-count-l" hidden>回数<input id="sc-count" type="number" min="1" max="400" step="1" value="30" /></label>
        <label id="sc-target-l" hidden>目標の額（円・任意）<input id="sc-target" type="number" min="0" step="500" placeholder="例：100000" /></label>
        <div class="form-actions"><button type="submit" class="primary">はじめる</button></div>
      </form>
    </section>
    <div id="sc-list"></div>`;
  function kindForm() {
    const k = $('#sc-kind').value, v = KINDS[k];
    $('#sc-base-l').hidden = k === 'coin';
    $('#sc-base-t').textContent = v.baseLabel;
    $('#sc-base').value = v.baseValue;
    $('#sc-count-l').hidden = k !== 'fixed';
    $('#sc-target-l').hidden = k !== 'coin';
  }
  kindForm();
  function create({ kind, name, base, count, target }) {
    const c = { id: uid(), kind, name: name || KINDS[kind].label.replace(/（.*$/, ''), base: num(base, KINDS[kind].baseValue), count: num(count, 30), target: num(target), coins: 0, done: [], start: toISO(today()), created: Date.now() };
    chs.push(c); chSave();
    return c;
  }
  function chRender() {
    $('#sc-list').innerHTML = chs.map((c) => {
      const k = KINDS[c.kind], s = saved(c), g = goal(c);
      const pct = g ? Math.min(100, Math.round((s / g) * 100)) : 0;
      let hint = '';
      if (c.kind === 'w52') { const w = weekIndex(c); hint = w < 52 ? (c.done.includes(w) ? `今週（${w + 1}週目）の分は入れました` : `今週は <b>${w + 1}週目：${yen(k.amount(c, w))}</b>`) : ''; }
      if (c.kind === 'd365' && c.done.length < 365) { const free = [...Array(365).keys()].filter((i) => !c.done.includes(i)); hint = `今日はどれにする？ 小さいのは${yen(k.amount(c, free[0]))}、大きいのは${yen(k.amount(c, free.at(-1)))}`; }
      const cells = k.cells(c);
      return `<section class="panel ch-card" data-ch="${c.id}">
        <div class="list-head"><h2>${esc(c.name)}</h2><button type="button" class="ghost mini" data-ch-del="${c.id}">削除</button></div>
        <div class="stats-row"><div><small>貯まった額</small><b>${yen(s)}</b></div><div><small>${c.kind === 'coin' ? '目標' : 'ぜんぶ埋めると'}</small><b>${g ? yen(g) : '—'}</b>${g ? `<small>${pct}%</small>` : ''}</div>${c.kind === 'coin' ? `<div><small>500円玉</small><b>${num(c.coins)}枚</b></div>` : `<div><small>埋めたマス</small><b>${c.done.length}/${cells}</b></div>`}</div>
        ${g ? `<div class="meter" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="display:block;height:100%;width:${pct}%"></span></div>` : ''}
        ${hint ? `<p class="note">${hint}</p>` : ''}
        ${c.kind === 'coin' ? `<p class="chips"><button type="button" class="primary" data-ch-coin="${c.id}|1">＋1枚入れた</button><button type="button" class="ghost mini" data-ch-coin="${c.id}|-1">−1</button></p>`
          : `<div class="ch-grid ${cells > 60 ? 'small' : ''}">${Array.from({ length: cells }, (_, i) => `<button type="button" class="ch-cell ${c.done.includes(i) ? 'on' : ''} ${c.kind === 'w52' && i === weekIndex(c) ? 'now' : ''}" data-ch-cell="${c.id}|${i}" aria-pressed="${c.done.includes(i)}" aria-label="${c.kind === 'd365' ? '' : `${i + 1}${k.unit} `}${yen(k.amount(c, i))}">${c.kind === 'd365' ? i + 1 : c.kind === 'w52' ? (k.amount(c, i) >= 1000 ? `${(k.amount(c, i) / 1000).toFixed(1).replace(/\.0$/, '')}千` : k.amount(c, i)) : i + 1}</button>`).join('')}</div>`}
        ${g && s >= g ? '<p class="good-text">🎉 達成！ おめでとうございます</p>' : ''}
      </section>`;
    }).join('') || '<section class="panel"><p class="empty">上からチャレンジを始めましょう</p></section>';
  }
  function toggle(c, i) {
    const was = c.done.includes(i);
    c.done = was ? c.done.filter((x) => x !== i) : [...c.done, i];
    chSave();
    if (!was && goal(c) && saved(c) >= goal(c)) toast(`🎉 「${c.name}」達成！ ${yen(saved(c))}貯まりました`);
  }
  chRoot.addEventListener('change', (e) => { if (e.target.id === 'sc-kind') kindForm(); });
  chRoot.addEventListener('submit', (e) => {
    e.preventDefault();
    create({ kind: $('#sc-kind').value, name: $('#sc-name').value.trim(), base: $('#sc-base').value, count: $('#sc-count').value, target: $('#sc-target').value });
    $('#sc-name').value = '';
    chRender();
    toast('チャレンジを始めました');
  });
  chRoot.addEventListener('click', async (e) => {
    const cell = e.target.closest('[data-ch-cell]'), coin = e.target.closest('[data-ch-coin]'), del = e.target.closest('[data-ch-del]');
    if (cell) {
      const [id, i] = cell.dataset.chCell.split('|');
      const c = chs.find((x) => x.id === id);
      if (!c) return;
      toggle(c, Number(i)); chRender();
      $(`[data-ch-cell="${id}|${i}"]`)?.focus({ preventScroll: true });
    } else if (coin) {
      const [id, d] = coin.dataset.chCoin.split('|');
      const c = chs.find((x) => x.id === id);
      if (!c) return;
      c.coins = Math.max(0, num(c.coins) + Number(d)); chSave(); chRender();
      $(`[data-ch-coin="${id}|${d}"]`)?.focus({ preventScroll: true });
    } else if (del) {
      const c = chs.find((x) => x.id === del.dataset.chDel);
      if (c && (await ask(`「${c.name}」を削除しますか？（貯まった${yen(saved(c))}の記録も消えます）`))) { chs = chs.filter((x) => x !== c); chSave(); chRender(); }
    }
  });

  Pages.loansim = { render: lsRender, schedule };
  Pages.future = { render: fuRender, project };
  Pages.challenge = {
    render: chRender, create, toggle, saved, goal, weekIndex, all: () => chs,
    remove: (id) => { chs = chs.filter((x) => x.id !== id); chSave(); },
    // 52週チャレンジで、今週の分がまだのもの（ホームのおすすめ用）
    dueThisWeek: () => chs.filter((c) => c.kind === 'w52' && weekIndex(c) < 52 && !c.done.includes(weekIndex(c))),
  };
})();
