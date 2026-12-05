'use strict';

// ===================== 家計簿 =====================
(() => {
  const KEY = 'kurashi-budget-v1';
  const CATS = {
    expense: ['食費', '外食', '日用品', '交通', '趣味・娯楽', '交際費', '衣服・美容', '医療・健康', '教育・学び', '住まい', '特別な出費', 'その他'],
    income: ['給料', 'ボーナス', '副業', '臨時収入', 'その他'],
  };

  // state = { tx: [{ id, type: 'expense'|'income', date, amount, category, memo }], budget }
  let state = readStore(KEY, null);
  if (!state || !Array.isArray(state.tx)) state = { tx: [], budget: 0 };
  // かんたん記録のボタン（最初はよくある例を入れておく）
  if (!Array.isArray(state.quick)) {
    state.quick = [
      { emoji: '🍱', memo: 'ランチ', amount: 1000, category: '外食' },
      { emoji: '☕', memo: 'コーヒー', amount: 500, category: '外食' },
      { emoji: '🏪', memo: 'コンビニ', amount: 600, category: '食費' },
      { emoji: '🛒', memo: 'スーパー', amount: 3000, category: '食費' },
      { emoji: '🚃', memo: '電車', amount: 400, category: '交通' },
    ];
  }
  let quickEdit = false;
  const save = () => writeStore(KEY, state);

  const t0 = today();
  let cursor = { y: t0.getFullYear(), m: t0.getMonth() };
  let editingId = null;

  const form = $('#bd-form');
  const ymPrefix = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;
  const total = (list) => list.reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
  const monthTx = (y, m) => state.tx.filter((t) => t.date.startsWith(ymPrefix(y, m)));
  // 「支払い」タブのサブスク・固定費のうち、その月に発生する分
  const fixedInMonth = (y, m) => subs.filter((s) => s.active).reduce((acc, s) => acc + paidInMonth(s, y, m), 0);

  // 予算の期間：給料日を決めていれば「給料日〜次の給料日の前日」、なければ今月
  function period(t = today()) {
    const pd = Number(state.payday) || 1;
    if (pd <= 1) return { from: toISO(new Date(t.getFullYear(), t.getMonth(), 1)), to: toISO(new Date(t.getFullYear(), t.getMonth() + 1, 0)), payday: 1 };
    const at = (y, m) => new Date(y, m, Math.min(pd, new Date(y, m + 1, 0).getDate()));
    let start = at(t.getFullYear(), t.getMonth());
    if (t < start) start = at(t.getFullYear(), t.getMonth() - 1);
    const next = at(start.getFullYear(), start.getMonth() + 1);
    return { from: toISO(start), to: toISO(addDays(next, -1)), payday: pd };
  }
  const expenseIn = (p, cat) => total(state.tx.filter((t) => t.type === 'expense' && t.date >= p.from && t.date <= p.to && (!cat || t.category === cat)));

  function summary(y = today().getFullYear(), m = today().getMonth()) {
    const list = monthTx(y, m);
    const income = total(list.filter((t) => t.type === 'income'));
    const expense = total(list.filter((t) => t.type === 'expense'));
    const fixed = fixedInMonth(y, m);
    const budget = Number(state.budget) || 0;
    // 予算は「いまの期間」（今月、または給料日から）で見る
    const p = period();
    const spent = expenseIn(p);
    const daysLeft = daysBetween(today(), parseDate(p.to)) + 1;
    const budgetLeft = budget ? budget - spent : null;
    return {
      income, expense, fixed, budget, budgetLeft, daysLeft, spent, period: p,
      left: income - expense - fixed,
      perDay: budget && daysLeft ? Math.max(0, budgetLeft) / daysLeft : null,
    };
  }

  // カテゴリ別の予算（いまの期間）
  function catBudgetRows() {
    const p = period();
    return Object.entries(state.catBudgets || {}).filter(([, v]) => v > 0)
      .map(([cat, budget]) => ({ cat, budget, spent: expenseIn(p, cat) }))
      .sort((a, b) => b.spent / b.budget - a.spent / a.budget);
  }

  function fillCategories(type, selected) {
    const sel = form.elements.category;
    sel.innerHTML = CATS[type].map((c) => `<option ${c === selected ? 'selected' : ''}>${esc(c)}</option>`).join('');
  }

  function budgetBar(s) {
    if (!s.budget) return '<p class="note">予算を入れると、残りと「1日あたり使える金額」を表示します。</p>';
    const pct = Math.min(100, (s.spent / s.budget) * 100);
    const over = s.budgetLeft < 0;
    return `
      <div class="meter ${over ? 'over' : pct >= 80 ? 'near' : ''}"><span style="width:${pct}%"></span></div>
      <div class="meter-legend">
        <span>${s.period.payday > 1 ? `<span class="note">${fmtDate(parseDate(s.period.from))}〜${fmtDate(parseDate(s.period.to))}</span> ` : ''}使った金額 <b>${yen(s.spent)}</b> / 予算 ${yen(s.budget)}</span>
        <span>${over ? `<b class="up">${yen(-s.budgetLeft)} オーバー</b>` : `残り <b>${yen(s.budgetLeft)}</b>`}
          ${s.perDay !== null && !over ? `・1日あたり <b>${yen(s.perDay)}</b>（あと${s.daysLeft}日）` : ''}</span>
      </div>`;
  }

  // ---------- カテゴリ別の予算 ----------
  let catEditing = false;
  function renderCatBudgets() {
    $('#bd-cat-edit').textContent = catEditing ? '完了' : '設定する';
    if (catEditing) {
      const cb = state.catBudgets || {};
      $('#bd-cat-budgets').innerHTML = `<div class="cat-edit">${CATS.expense.map((c) => `
        <label class="inline-field">${esc(c)} ¥<input type="number" min="0" step="1" data-cat="${esc(c)}" value="${cb[c] || ''}" placeholder="なし" /></label>`).join('')}</div>
        <p class="note">空欄のカテゴリは予算なしになります。</p>`;
      return;
    }
    const rows = catBudgetRows();
    $('#bd-cat-budgets').innerHTML = rows.length
      ? rows.map((r) => {
          const pct = Math.min(100, (r.spent / r.budget) * 100);
          const over = r.spent > r.budget;
          return `<div class="cat-row"><span class="name">${esc(r.cat)}</span>
            <div class="meter ${over ? 'over' : pct >= 80 ? 'near' : ''}"><span style="width:${pct}%"></span></div>
            <span class="amt">${yen(r.spent)} / ${yen(r.budget)}${over ? ` <b class="up">+${yen(r.spent - r.budget)}</b>` : ''}</span></div>`;
        }).join('')
      : '<p class="note">「食費 4万円」のようにカテゴリごとの上限を決めると、使いすぎに気づきやすくなります。</p>';
  }
  $('#bd-cat-edit').addEventListener('click', () => { catEditing = !catEditing; renderCatBudgets(); });
  $('#bd-cat-budgets').addEventListener('change', (e) => {
    const inp = e.target.closest('[data-cat]');
    if (!inp) return;
    state.catBudgets = { ...(state.catBudgets || {}), [inp.dataset.cat]: Math.max(0, Math.round(Number(inp.value)) || 0) };
    save();
  });
  $('#bd-payday').addEventListener('change', (e) => { state.payday = Number(e.target.value); save(); render(); });

  // ---------- かんたん記録 ----------
  const quickHTML = (editing = false) => state.quick.length
    ? state.quick.map((q, i) => `<button type="button" class="chip quick ${editing ? 'editing' : ''}" data-quick="${i}"
        title="${esc(q.category)}・${yen(q.amount)}">${esc(q.emoji || '')} ${esc(q.memo || q.category)} <small>${yen(q.amount)}</small>${editing ? ' <b aria-label="削除">×</b>' : ''}</button>`).join('')
    : '<span class="note">ボタンはまだありません</span>';

  // 今日の支出としてすぐ記録（5秒間は取り消せる）
  function quickRecord(i) {
    const q = state.quick[i];
    if (!q) return;
    const tx = { id: uid(), type: 'expense', date: toISO(today()), amount: q.amount, category: q.category, memo: q.memo || '' };
    state.tx.push(tx);
    save();
    toast(`${q.emoji || ''} ${q.memo || q.category} ${yen(q.amount)} を記録しました`, {
      label: '取り消し',
      run: () => { state.tx = state.tx.filter((x) => x.id !== tx.id); save(); Pages.refresh?.(); },
    });
  }

  function addTx(fields) {
    const tx = { id: uid(), type: 'expense', date: toISO(today()), memo: '', ...fields };
    state.tx.push(tx);
    save();
    return tx;
  }

  // ---------- 推移と比較 ----------
  const monthExpense = (y, m, uptoDay = 31) => monthTx(y, m)
    .filter((t) => t.type === 'expense' && Number(t.date.slice(8)) <= uptoDay);

  // 支出の推移（6か月の縦棒）。数字は選んでいる月だけ棒の上に出し、ほかの月は触れたときに出す。
  // 平均（と月の予算）を細い線で引いて、多い・少ないを比べやすくする。
  function renderTrend() {
    const t = today();
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(cursor.y, cursor.m - 5 + i, 1);
      const y = d.getFullYear(), m = d.getMonth();
      const partial = y === t.getFullYear() && m === t.getMonth(); // 今月はまだ途中
      return { y, m, total: total(monthExpense(y, m)), partial };
    });
    // 平均は、記録がある「終わった月」だけで出す（途中の今月を入れると低く出るので）
    const done = months.filter((x) => x.total && !x.partial);
    const avg = done.length ? done.reduce((a, x) => a + x.total, 0) / done.length : 0;
    const budget = Number(state.budget) || 0;
    const max = Math.max(...months.map((x) => x.total), avg, budget, 1) * 1.08;
    const p = (v) => Math.min(1, v / max).toFixed(4);
    const partialNow = months.find((x) => x.partial);
    // 線の名前はグラフの中に書かず（値が近いと重なるので）、見出しの横に線の見本つきで出す
    $('#bd-trend-note').innerHTML = [avg ? `<span class="ref-key avg"></span>平均 ${yen(avg)}` : '', budget ? `<span class="ref-key budget"></span>予算 ${yen(budget)}` : ''].filter(Boolean).join('　');
    const ref = (v, cls) => (v ? `<div class="trend-ref ${cls}" style="--p:${p(v)}" aria-hidden="true"></div>` : '');
    $('#bd-trend').innerHTML = ref(budget, 'budget') + ref(avg, 'avg')
      + months.map((x, i) => {
        const sel = i === 5;
        const name = `${x.y}年${x.m + 1}月${x.partial ? `（${t.getDate()}日まで）` : ''}`;
        return `<button class="trend-col ${sel ? 'selected' : ''} ${x.partial ? 'partial' : ''}" data-ym="${x.y}-${x.m}" role="listitem"
          aria-label="${name} 支出 ${yen(x.total)}" title="${name} 支出 ${yen(x.total)}">
          <span class="bar-v" style="--p:${p(x.total)}"><span class="val">${yen(x.total)}</span></span>
          <span class="lbl">${x.m + 1}月${x.partial ? '<small>途中</small>' : ''}</span>
        </button>`;
      }).join('');
    $('#bd-trend-table').innerHTML = `<tr><th>月</th><th>支出</th></tr>${months.map((x) => `<tr><td>${x.y}年${x.m + 1}月${x.partial ? '（途中）' : ''}</td><td>${yen(x.total)}</td></tr>`).join('')}`;
    $('#bd-trend-foot').textContent = partialNow ? `${partialNow.m + 1}月は${t.getDate()}日までの合計です。平均は記録のある終わった月から出しています。` : '';
  }

  function renderCompare() {
    const { y, m } = cursor;
    const prev = new Date(y, m - 1, 1);
    const py = prev.getFullYear(), pm = prev.getMonth();
    const t = today();
    const isThisMonth = y === t.getFullYear() && m === t.getMonth();
    // 今月は途中なので、先月も同じ日までで比べる
    const upto = isThisMonth ? t.getDate() : 31;
    const cur = monthExpense(y, m, upto);
    const old = monthExpense(py, pm, upto);
    $('#bd-compare-note').textContent = isThisMonth
      ? `今月1〜${upto}日と、先月の同じ期間（${pm + 1}/1〜${pm + 1}/${upto}）を比べています。`
      : `${m + 1}月と${pm + 1}月の比較です。`;
    const cats = [...new Set([...cur, ...old].map((x) => x.category))];
    const rows = cats.map((c) => {
      const a = total(cur.filter((x) => x.category === c));
      const b = total(old.filter((x) => x.category === c));
      return { c, a, b, d: a - b };
    }).sort((p, q) => Math.abs(q.d) - Math.abs(p.d));
    const dAll = total(cur) - total(old);
    $('#bd-compare').innerHTML = rows.length
      ? `<li class="total"><span>支出の合計</span><span>${yen(total(old))} → <b>${yen(total(cur))}</b></span>${diffBadge(dAll)}</li>`
        + rows.slice(0, 8).map((r) => `<li><span>${esc(r.c)}</span><span>${yen(r.b)} → <b>${yen(r.a)}</b></span>${diffBadge(r.d)}</li>`).join('')
      : '<li class="empty">比べる記録がまだありません</li>';
  }
  const diffBadge = (d) => (Math.abs(d) < 1
    ? '<span class="diff">±0</span>'
    : `<span class="diff ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲ +' : '▼ −'}${yen(Math.abs(d))}</span>`);

  function render() {
    const { y, m } = cursor;
    $('#bd-month').textContent = `${y}年${m + 1}月`;
    $('#bd-quick').innerHTML = quickHTML(quickEdit);
    $('#bd-quick-edit').textContent = quickEdit ? '編集を終わる' : 'ボタンを編集';
    $('#bd-quick-note').textContent = quickEdit
      ? '× を押すとボタンを削除します。'
      : '押すと、今日の支出としてすぐ記録します。よく使う内容は、下のフォームに入れて「ボタンに登録」で追加できます。';
    renderTrend();
    renderCompare();
    const s = summary(y, m);
    $('#bd-income').textContent = yen(s.income);
    $('#bd-expense').textContent = yen(s.expense);
    $('#bd-fixed').textContent = yen(s.fixed);
    const left = $('#bd-left');
    left.textContent = (s.left < 0 ? '−' : '') + yen(Math.abs(s.left));
    left.classList.toggle('up', s.left < 0);
    if (document.activeElement !== $('#bd-budget-input')) $('#bd-budget-input').value = s.budget || '';
    $('#bd-payday').value = String(state.payday || 1);
    $('#bd-budget-title').textContent = s.period.payday > 1 ? `今の予算（給料日 ${s.period.payday}日から）` : '今月の予算（記録する支出の上限）';
    $('#bd-budget-view').innerHTML = budgetBar(s);
    renderCatBudgets();

    // カテゴリ別の支出
    const list = monthTx(y, m);
    const byCat = {};
    list.filter((t) => t.type === 'expense').forEach((t) => { byCat[t.category] = (byCat[t.category] || 0) + Number(t.amount); });
    const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const max = cats.length ? cats[0][1] : 1;
    $('#bd-cats').innerHTML = cats.length
      ? cats.map(([c, v]) => `<div class="bar-row">
          <span class="name" title="${esc(c)}">${esc(c)}</span>
          <div class="bar"><span style="width:${(v / max) * 100}%"></span></div>
          <span class="amt">${yen(v)}</span></div>`).join('')
      : '<p class="empty">この月の支出はまだありません</p>';

    // 明細（日付ごと）
    const byDay = {};
    list.forEach((t) => { (byDay[t.date] ||= []).push(t); });
    const days = Object.keys(byDay).sort().reverse();
    $('#bd-list').innerHTML = days.length
      ? days.map((d) => {
          const items = byDay[d];
          const net = total(items.filter((t) => t.type === 'income')) - total(items.filter((t) => t.type === 'expense'));
          return `<div class="tx-day">
            <div class="tx-day-head"><span>${fmtDate(parseDate(d))}</span><span class="${net >= 0 ? 'down' : ''}">${net >= 0 ? '+' : '−'}${yen(Math.abs(net))}</span></div>
            ${items.map((t) => `
              <div class="tx ${t.id === editingId ? 'editing' : ''}" data-id="${t.id}" title="クリックで編集">
                <span class="tag ${t.type === 'income' ? 'trial' : ''}">${esc(t.category)}</span>
                <span class="tx-memo">${esc(t.memo || '')}</span>
                <b class="${t.type === 'income' ? 'down' : ''}">${t.type === 'income' ? '+' : '−'}${yen(t.amount)}</b>
                <button class="mini danger" data-del="${t.id}" aria-label="削除">×</button>
              </div>`).join('')}
          </div>`;
        }).join('')
      : '<p class="empty">この月の記録はまだありません。上のフォームから追加しましょう。</p>';
  }

  function resetForm(keepTypeAndDate = true) {
    const type = form.elements.type.value;
    const date = form.elements.date.value;
    form.reset();
    editingId = null;
    if (keepTypeAndDate) {
      form.elements.type.value = type;
      form.elements.date.value = date || toISO(today());
    } else {
      form.elements.date.value = toISO(today());
    }
    fillCategories(form.elements.type.value);
    $('#bd-form-title').textContent = '記録する';
    $('#bd-submit').textContent = '追加';
    $('#bd-cancel').hidden = true;
  }

  form.querySelectorAll('input[name="type"]').forEach((r) =>
    r.addEventListener('change', () => fillCategories(form.elements.type.value)));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements;
    const data = {
      id: editingId || uid(),
      type: f.type.value === 'income' ? 'income' : 'expense',
      date: f.date.value,
      amount: Math.round(Number(f.amount.value)) || 0,
      category: f.category.value,
      memo: f.memo.value.trim(),
    };
    if (!data.date || data.amount <= 0) return;
    const i = state.tx.findIndex((t) => t.id === data.id);
    if (i >= 0) state.tx[i] = data; else state.tx.push(data);
    save();
    toast(i >= 0 ? '更新しました' : `${data.category} ${yen(data.amount)} を記録しました`);
    // 記録した月を表示する
    const d = parseDate(data.date);
    cursor = { y: d.getFullYear(), m: d.getMonth() };
    resetForm();
    render();
    f.amount.focus();
  });

  $('#bd-cancel').addEventListener('click', () => { resetForm(false); render(); });

  $('#bd-list').addEventListener('click', async (e) => {
    const del = e.target.closest('[data-del]');
    if (del) {
      const t = state.tx.find((x) => x.id === del.dataset.del);
      if (t && await ask(`${fmtDate(parseDate(t.date))} ${t.category} ${yen(t.amount)} を削除しますか？`)) {
        state.tx = state.tx.filter((x) => x.id !== t.id);
        if (editingId === t.id) resetForm(false);
        save();
        render();
      }
      return;
    }
    const row = e.target.closest('.tx[data-id]');
    if (!row) return;
    const t = state.tx.find((x) => x.id === row.dataset.id);
    if (!t) return;
    editingId = t.id;
    const f = form.elements;
    f.type.value = t.type;
    fillCategories(t.type, t.category);
    f.date.value = t.date;
    f.amount.value = t.amount;
    f.memo.value = t.memo || '';
    $('#bd-form-title').textContent = '記録を編集';
    $('#bd-submit').textContent = '更新';
    $('#bd-cancel').hidden = false;
    render();
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  $('#bd-budget-input').addEventListener('change', (e) => {
    state.budget = Math.max(0, Math.round(Number(e.target.value)) || 0);
    save();
    render();
  });

  const move = (n) => {
    const d = new Date(cursor.y, cursor.m + n, 1);
    cursor = { y: d.getFullYear(), m: d.getMonth() };
    render();
  };
  $('#bd-prev').addEventListener('click', () => move(-1));
  $('#bd-next').addEventListener('click', () => move(1));
  $('#bd-today').addEventListener('click', () => { const t = today(); cursor = { y: t.getFullYear(), m: t.getMonth() }; render(); });

  $('#bd-quick').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-quick]');
    if (!b) return;
    const i = Number(b.dataset.quick);
    if (quickEdit) {
      if (await ask(`ボタン「${state.quick[i].memo || state.quick[i].category}」を削除しますか？`)) {
        state.quick.splice(i, 1);
        save();
      }
    } else {
      quickRecord(i);
    }
    render();
  });
  $('#bd-quick-edit').addEventListener('click', () => { quickEdit = !quickEdit; render(); });
  $('#bd-to-quick').addEventListener('click', async () => {
    const f = form.elements;
    const amount = Math.round(Number(f.amount.value)) || 0;
    if (f.type.value !== 'expense' || amount <= 0) {
      toast('「支出」で金額を入れてから押してください');
      return;
    }
    const memo = f.memo.value.trim();
    const emoji = (await askText('ボタンに付ける絵文字（なしでもOK）', '💴') || '').trim().slice(0, 4);
    state.quick.push({ emoji, memo: memo || f.category.value, amount, category: f.category.value });
    save();
    toast(`「${memo || f.category.value} ${yen(amount)}」をボタンに登録しました`);
    render();
  });
  $('#bd-trend').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ym]');
    if (!b) return;
    const [y, m] = b.dataset.ym.split('-').map(Number);
    cursor = { y, m };
    render();
  });

  resetForm(false);
  const between = (type, fromIso, toIso) => total(state.tx.filter((t) => t.type === type && t.date >= fromIso && t.date <= toIso));

  // ---------- CSV ----------
  const csvRows = (list) => [['日付', '収支', 'カテゴリ', '金額', 'メモ'],
    ...[...list].sort((a, b) => a.date.localeCompare(b.date)).map((t) => [t.date, t.type === 'income' ? '収入' : '支出', t.category, t.amount, t.memo || ''])];
  $('#bd-csv').addEventListener('click', () => {
    const list = monthTx(cursor.y, cursor.m);
    if (!list.length) { toast('この月の記録はありません'); return; }
    downloadCSV(`家計簿_${ymPrefix(cursor.y, cursor.m)}.csv`, csvRows(list));
  });

  Pages.budget = {
    render, summary, quickHTML, quickRecord, addTx, monthExpense, total,
    csvAll: () => {
      if (!state.tx.length) { toast('家計簿の記録はまだありません'); return; }
      downloadCSV(`家計簿_すべて_${toISO(today())}.csv`, csvRows(state.tx));
    },
    all: () => state.tx,
    period,
    catBudgetRows,
    setCatBudget: (cat, v) => { state.catBudgets = { ...(state.catBudgets || {}), [cat]: v }; save(); },
    setPayday: (d) => { state.payday = d; save(); },
    setBudget: (v) => { state.budget = v; save(); },
    removeBefore: (iso, dry = false) => {
      const n = state.tx.filter((t) => t.date < iso).length;
      if (!dry && n) { state.tx = state.tx.filter((t) => t.date >= iso); save(); }
      return n;
    },
    goto: (iso) => { const d = parseDate(iso); cursor = { y: d.getFullYear(), m: d.getMonth() }; },
    expenseBetween: (f, t) => between('expense', f, t),
    incomeBetween: (f, t) => between('income', f, t),
    topCategoryBetween: (f, t) => {
      const by = {};
      state.tx.filter((x) => x.type === 'expense' && x.date >= f && x.date <= t)
        .forEach((x) => { by[x.category] = (by[x.category] || 0) + Number(x.amount); });
      return Object.entries(by).sort((a, b) => b[1] - a[1])[0] || null;
    },
  };
})();
