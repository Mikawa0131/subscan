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

  function summary(y = today().getFullYear(), m = today().getMonth()) {
    const list = monthTx(y, m);
    const income = total(list.filter((t) => t.type === 'income'));
    const expense = total(list.filter((t) => t.type === 'expense'));
    const fixed = fixedInMonth(y, m);
    const budget = Number(state.budget) || 0;
    const t = today();
    const isThisMonth = y === t.getFullYear() && m === t.getMonth();
    const daysLeft = isThisMonth ? new Date(y, m + 1, 0).getDate() - t.getDate() + 1 : 0;
    const budgetLeft = budget ? budget - expense : null;
    return {
      income, expense, fixed, budget, budgetLeft, daysLeft,
      left: income - expense - fixed,
      perDay: budget && daysLeft ? Math.max(0, budgetLeft) / daysLeft : null,
    };
  }

  function fillCategories(type, selected) {
    const sel = form.elements.category;
    sel.innerHTML = CATS[type].map((c) => `<option ${c === selected ? 'selected' : ''}>${esc(c)}</option>`).join('');
  }

  function budgetBar(s) {
    if (!s.budget) return '<p class="note">予算を入れると、残りと「1日あたり使える金額」を表示します。</p>';
    const pct = Math.min(100, (s.expense / s.budget) * 100);
    const over = s.budgetLeft < 0;
    return `
      <div class="meter ${over ? 'over' : pct >= 80 ? 'near' : ''}"><span style="width:${pct}%"></span></div>
      <div class="meter-legend">
        <span>使った金額 <b>${yen(s.expense)}</b> / 予算 ${yen(s.budget)}</span>
        <span>${over ? `<b class="up">${yen(-s.budgetLeft)} オーバー</b>` : `残り <b>${yen(s.budgetLeft)}</b>`}
          ${s.perDay !== null && !over ? `・1日あたり <b>${yen(s.perDay)}</b>（あと${s.daysLeft}日）` : ''}</span>
      </div>`;
  }

  function render() {
    const { y, m } = cursor;
    $('#bd-month').textContent = `${y}年${m + 1}月`;
    const s = summary(y, m);
    $('#bd-income').textContent = yen(s.income);
    $('#bd-expense').textContent = yen(s.expense);
    $('#bd-fixed').textContent = yen(s.fixed);
    const left = $('#bd-left');
    left.textContent = (s.left < 0 ? '−' : '') + yen(Math.abs(s.left));
    left.classList.toggle('up', s.left < 0);
    if (document.activeElement !== $('#bd-budget-input')) $('#bd-budget-input').value = s.budget || '';
    $('#bd-budget-view').innerHTML = budgetBar(s);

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

  $('#bd-list').addEventListener('click', (e) => {
    const del = e.target.closest('[data-del]');
    if (del) {
      const t = state.tx.find((x) => x.id === del.dataset.del);
      if (t && confirm(`${fmtDate(parseDate(t.date))} ${t.category} ${yen(t.amount)} を削除しますか？`)) {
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

  resetForm(false);
  Pages.budget = { render, summary };
})();
