'use strict';

// ===================== カード・銀行明細（CSV）の取り込み =====================
// ファイルは端末の中だけで読み込む（どこにも送らない）。
(() => {
  const dlg = $('#dlg-import');
  const form = $('#im-form');
  let rows = [];      // CSV の行（見出しを除く）
  let header = [];    // 見出し

  // ---- CSV の読み取り（引用符・改行入りのセルにも対応） ----
  function parseCSV(text) {
    const out = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',' || c === '\t') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.some((x) => x.trim() !== '')) out.push(row);
        row = [];
      } else cell += c;
    }
    row.push(cell);
    if (row.some((x) => x.trim() !== '')) out.push(row);
    return out.map((r) => r.map((x) => x.trim()));
  }

  // 日本の銀行・カード会社の CSV は Shift_JIS のことが多いので、文字化けしたら読み直す
  async function readText(file) {
    const buf = await file.arrayBuffer();
    const utf8 = new TextDecoder('utf-8').decode(buf);
    if (!utf8.includes('�')) return utf8.replace(/^﻿/, '');
    try { return new TextDecoder('shift_jis').decode(buf); } catch { return utf8; }
  }

  const Z2H = (s) => String(s).replace(/[０-９．，－]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  function parseDate(s) {
    const m = Z2H(s).match(/(\d{4})[/\-年.](\d{1,2})[/\-月.](\d{1,2})/) || Z2H(s).match(/^(\d{4})(\d{2})(\d{2})$/);
    if (!m) return '';
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return Number.isNaN(d.getTime()) ? '' : toISO(d);
  }
  function parseAmount(s) {
    const t = Z2H(s).replace(/[¥￥円,\s]/g, '').replace(/^\((.*)\)$/, '-$1').replace(/^▲/, '-').replace(/^△/, '-');
    if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
    return Math.round(Number(t));
  }

  // 見出しの言葉から、どの列が何かを推測
  function guessColumns() {
    const find = (re) => header.findIndex((h) => re.test(h));
    const sample = rows.slice(0, 20);
    const byContent = (test) => header.findIndex((_, i) => sample.filter((r) => test(r[i] || '')).length >= Math.max(1, sample.length * 0.6));
    let date = find(/利用日|取引日|日付|年月日|date/i);
    if (date < 0) date = byContent((v) => !!parseDate(v));
    let amount = find(/利用金額|支払金額|お引出|引出|出金|お支払|金額|amount/i);
    if (amount < 0) amount = byContent((v) => parseAmount(v) != null);
    const income = find(/入金|預入|お預かり/);
    let desc = find(/利用店|ご利用先|内容|摘要|お取引内容|店名|明細|description/i);
    if (desc < 0) desc = header.findIndex((_, i) => i !== date && i !== amount && i !== income);
    return { date, amount, income, desc };
  }

  // 過去の記録から「このお店はこのカテゴリ」を覚えておく
  function learnedCategory(desc) {
    const key = desc.slice(0, 12);
    const hit = [...Pages.budget.all()].reverse().find((t) => t.memo && t.memo.slice(0, 12) === key);
    return hit ? hit.category : NLP.guessCategory(desc);
  }

  function readRows() {
    const f = form.elements;
    const col = (name) => Number(f[name].value);
    const existing = new Set(Pages.budget.all().map((t) => `${t.date}|${t.amount}|${t.memo}`));
    return rows.map((r) => {
      const date = parseDate(r[col('date')] || '');
      const desc = (r[col('desc')] || '').slice(0, 60);
      let amount = parseAmount(r[col('amount')] || '');
      let type = 'expense';
      if (col('income') >= 0 && parseAmount(r[col('income')] || '')) { amount = parseAmount(r[col('income')]); type = 'income'; }
      else if (f.sign.value === 'minus-expense' && amount != null) { type = amount < 0 ? 'expense' : 'income'; amount = Math.abs(amount); }
      else if (amount != null) amount = Math.abs(amount);
      if (!date || !amount) return null;
      const category = type === 'income' ? 'その他' : learnedCategory(desc);
      const dup = existing.has(`${date}|${amount}|${desc}`);
      return { date, desc, amount, type, category, dup };
    }).filter(Boolean);
  }

  function preview() {
    const list = readRows();
    const fresh = list.filter((x) => !x.dup);
    $('#im-table').innerHTML = `<thead><tr><th>日付</th><th>内容</th><th>カテゴリ</th><th>金額</th></tr></thead><tbody>${
      list.slice(0, 12).map((x) => `<tr class="${x.dup ? 'dup' : ''}"><td>${x.date}</td><td>${esc(x.desc)}</td><td>${x.type === 'income' ? '収入' : esc(x.category)}</td><td class="${x.type === 'income' ? 'down' : ''}">${x.type === 'income' ? '+' : '−'}${yen(x.amount)}</td></tr>`).join('')
    }</tbody>`;
    $('#im-count').textContent = list.length
      ? `${list.length}件を読み取りました。うち${list.length - fresh.length}件はすでに記録済みのため取り込みません（灰色）。${list.length > 12 ? '先頭12件を表示しています。' : ''}`
      : '日付と金額が読み取れる行がありません。列の選び方を確認してください。';
    $('#im-ok').textContent = `${fresh.length}件を取り込む`;
    $('#im-ok').disabled = !fresh.length;
  }

  async function open(file) {
    const table = parseCSV(await readText(file));
    if (table.length < 2) { await notice('明細が読み取れませんでした（CSV形式のファイルを選んでください）'); return; }
    // 見出しの行：日付らしい値がない最初の行
    const hi = table.findIndex((r) => !r.some((c) => parseDate(c)));
    const hIndex = hi >= 0 && hi < 5 ? hi : -1;
    header = hIndex >= 0 ? table[hIndex] : table[0].map((_, i) => `列${i + 1}`);
    rows = table.slice(hIndex + 1).filter((r) => r.length >= 2);
    const g = guessColumns();
    const opts = (sel, none) => (none ? '<option value="-1">（なし）</option>' : '') + header.map((h, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(h || `列${i + 1}`)}（例：${esc((rows[0]?.[i] || '').slice(0, 12))}）</option>`).join('');
    const f = form.elements;
    f.date.innerHTML = opts(g.date);
    f.desc.innerHTML = opts(g.desc);
    f.amount.innerHTML = opts(g.amount);
    f.income.innerHTML = opts(g.income, true);
    f.income.value = String(g.income);
    // マイナスの値がある＝銀行明細と推測
    f.sign.value = rows.some((r) => (parseAmount(r[g.amount] || '') ?? 0) < 0) ? 'minus-expense' : 'expense';
    $('#im-info').textContent = `「${file.name}」から ${rows.length}行。列の割り当てが合っているか確認してください。カテゴリは、過去の記録とお店の名前から推測します。`;
    preview();
    dlg.showModal();
  }

  form.addEventListener('change', preview);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fresh = readRows().filter((x) => !x.dup);
    fresh.forEach((x) => Pages.budget.addTx({ type: x.type, date: x.date, amount: x.amount, category: x.category, memo: x.desc }));
    dlg.close();
    toast(`📥 ${fresh.length}件を家計簿に取り込みました`);
    Pages.refresh();
  });
  $('#im-cancel').addEventListener('click', () => dlg.close());
  $('#im-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) open(file).catch(() => notice('ファイルを読み込めませんでした'));
  });

  Pages.importCSV = { parseCSV, parseDate, parseAmount, open };
})();
