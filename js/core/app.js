'use strict';

const STORAGE_KEY = 'subscan-v1';
const CYCLE_LABEL = {
  monthly: '毎月', bimonthly: '2か月ごと', quarterly: '3か月ごと', semiannual: '半年ごと', yearly: '毎年', weekly: '毎週',
};
// 月単位の周期は何か月ごとか（weekly 以外）
const MONTH_STEP = { monthly: 1, bimonthly: 2, quarterly: 3, semiannual: 6, yearly: 12 };
const KIND_LABEL = { sub: 'サブスク', fixed: '固定費' };
const kindOf = (s) => (s.kind === 'fixed' ? 'fixed' : 'sub'); // 古いデータは kind なし＝サブスク
const UPCOMING_DAYS = 30;
const SOON_DAYS = 3;
const REVIEW_DAYS = 30;     // この日数使っていなければ見直し候補
const TRIAL_WARN_DAYS = 3;  // 無料体験終了の何日前から警告するか

const $ = (sel) => document.querySelector(sel);
const yen = (n) => '¥' + Math.round(n).toLocaleString('ja-JP');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- 保存 ----------
function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const data = raw ? JSON.parse(raw) : [];
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(subs)); } catch (e) { window.reportSaveError?.(e); } // lib.js にある
}

let subs = load();

// ---------- 日付 ----------
function parseDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function toISO(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function today() {
  const t = new Date();
  return new Date(t.getFullYear(), t.getMonth(), t.getDate());
}
// 基準日から n か月後（月末は丸める：1/31 → 2/28）
function addMonths(base, n) {
  const y = base.getFullYear();
  const m = base.getMonth() + n;
  const last = new Date(y, m + 1, 0).getDate();
  return new Date(y, m, Math.min(base.getDate(), last));
}
function daysBetween(a, b) {
  return Math.round((b - a) / 86400000);
}
// 基準日と周期から、今日以降の次回支払日を求める
function nextDate(sub, from = today()) {
  const start = parseDate(sub.start);
  if (start >= from) return start;
  if (sub.cycle === 'weekly') {
    const k = Math.ceil(daysBetween(start, from) / 7);
    const d = new Date(start); d.setDate(d.getDate() + k * 7);
    return d;
  }
  const step = MONTH_STEP[sub.cycle] || 1;
  const monthsDiff = (from.getFullYear() - start.getFullYear()) * 12 + (from.getMonth() - start.getMonth());
  let k = Math.max(0, Math.floor(monthsDiff / step));
  let d = addMonths(start, k * step);
  while (d < from) { k++; d = addMonths(start, k * step); }
  return d;
}
function monthlyOf(amount, cycle) {
  const a = Number(amount) || 0;
  if (cycle === 'weekly') return a * 52 / 12;
  return a / (MONTH_STEP[cycle] || 1);
}
function monthly(sub) {
  return monthlyOf(sub.amount, sub.cycle);
}
// 金額の表示（毎回変わるものは「約」をつける）
const amt = (s) => (s.variable ? '約' : '') + yen(s.amount);

// ---------- 価格の履歴 ----------
// 履歴1件 = { date, from, fromCycle, to, toCycle }
const changeDiff = (h) => monthlyOf(h.to, h.toCycle) - monthlyOf(h.from, h.fromCycle); // 月あたりの増減
const priceText = (amount, cycle) => `${yen(amount)}/${CYCLE_LABEL[cycle] || ''}`;
function diffText(h) {
  const d = changeDiff(h);
  const base = monthlyOf(h.from, h.fromCycle);
  const pct = base > 0 ? `（${d > 0 ? '+' : ''}${Math.round((d / base) * 100)}%）` : '';
  if (Math.abs(d) < 0.5) return '<span>月あたり変化なし</span>';
  return `<span class="${d > 0 ? 'up' : 'down'}">月${d > 0 ? '+' : '−'}${yen(Math.abs(d))}${pct}</span>`;
}
// この1年以内の改定（新しい順）
function recentChanges(s, t = today()) {
  return (s.history || [])
    .filter((h) => h.date && daysBetween(parseDate(h.date), t) <= 365)
    .sort((a, b) => b.date.localeCompare(a.date));
}
function whenLabel(days) {
  if (days === 0) return '今日';
  if (days === 1) return '明日';
  return `${days}日後`;
}
function fmtDate(d) {
  const w = '日月火水木金土'[d.getDay()];
  return `${d.getMonth() + 1}/${d.getDate()}(${w})`;
}

// 見直し候補の理由（空なら候補ではない）
function reviewReasons(s, t = today()) {
  if (!s.active || kindOf(s) !== 'sub') return [];
  const reasons = [];
  const sat = Number(s.satisfaction);
  if (sat && sat <= 2) reasons.push(`満足度 ${'★'.repeat(sat)}`);
  if (s.lastUsed) {
    const d = daysBetween(parseDate(s.lastUsed), t);
    if (d >= REVIEW_DAYS) reasons.push(`${d}日使っていない`);
  }
  return reasons;
}
// 無料体験中なら残り日数（終了日当日は0）、それ以外は null
function trialDaysLeft(s, t = today()) {
  if (!s.active || !s.trialEnd || kindOf(s) !== 'sub') return null;
  const d = daysBetween(t, parseDate(s.trialEnd));
  return d >= 0 ? d : null;
}
function trialLabel(d) {
  return d === 0 ? '今日まで' : d === 1 ? '明日まで' : `あと${d}日`;
}

const NO_PAY = '__none__';
const payKey = (s) => s.payment?.trim() || NO_PAY;
const payName = (k) => (k === NO_PAY ? '未設定' : k);

// 指定した月（y年 m月, m は0始まり）に実際に発生する支払いの合計
function paidInMonth(s, y, m) {
  return datesInMonth(s, y, m).length * (Number(s.amount) || 0);
}
// 指定した月に発生する支払日の一覧
function datesInMonth(s, y, m) {
  const monthEnd = new Date(y, m + 1, 1);
  const dates = [];
  let d = nextDate(s, new Date(y, m, 1));
  while (d < monthEnd) {
    dates.push(d);
    const after = new Date(d); after.setDate(after.getDate() + 1);
    d = nextDate(s, after);
  }
  return dates;
}

// ---------- 表示する種類（すべて / サブスク / 固定費） ----------
const VIEW_KEY = 'subscan-view-v1';
let viewKind = '';
try { viewKind = localStorage.getItem(VIEW_KEY) || ''; } catch { /* 無視 */ }
const viewSubs = () => subs.filter((s) => !viewKind || kindOf(s) === viewKind);

// ---------- 描画 ----------
function render() {
  const t = today();
  const pool = viewSubs();
  const active = pool.filter((s) => s.active);
  const withNext = active.map((s) => ({ s, next: nextDate(s, t) })).sort((a, b) => a.next - b.next);

  document.querySelectorAll('.view-tabs [data-kind]').forEach((b) => {
    b.setAttribute('aria-selected', String(b.dataset.kind === viewKind));
  });

  // サマリー
  const m = active.reduce((acc, s) => acc + monthly(s), 0);
  $('#sum-month').textContent = yen(m);
  $('#sum-year').textContent = yen(m * 12);
  const byKind = (k) => active.filter((s) => kindOf(s) === k);
  if (!viewKind && byKind('fixed').length && byKind('sub').length) {
    const mk = (k) => byKind(k).reduce((acc, s) => acc + monthly(s), 0);
    $('#sum-split').textContent = `サブスク ${yen(mk('sub'))} ／ 固定費 ${yen(mk('fixed'))}`;
    $('#count-active').textContent = `${active.length}件`;
    $('#count-active').title = `サブスク ${byKind('sub').length}件・固定費 ${byKind('fixed').length}件`;
  } else {
    $('#sum-split').textContent = '';
    $('#count-active').textContent = `${active.length}件`;
    $('#count-active').title = '';
  }
  if (withNext.length) {
    const { s, next } = withNext[0];
    $('#next-pay').textContent = `${fmtDate(next)} ${s.name}（${amt(s)}）`;
  } else {
    $('#next-pay').textContent = '—';
  }

  // これからの支払い
  const up = withNext.filter(({ next }) => daysBetween(t, next) <= UPCOMING_DAYS);
  $('#upcoming').innerHTML = up.length
    ? up.map(({ s, next }) => {
        const days = daysBetween(t, next);
        return `<li class="${days <= SOON_DAYS ? 'soon' : ''}">
          <span>${esc(s.name)} <span class="when">${fmtDate(next)}・${whenLabel(days)}</span></span>
          <b>${amt(s)}</b></li>`;
      }).join('')
    : '<li class="empty">30日以内の支払いはありません</li>';

  // カテゴリ別
  const byCat = {};
  active.forEach((s) => {
    const c = s.category?.trim() || '未分類';
    byCat[c] = (byCat[c] || 0) + monthly(s);
  });
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const max = cats.length ? cats[0][1] : 1;
  $('#breakdown').innerHTML = cats.length
    ? cats.map(([c, v]) => `<div class="bar-row">
        <span class="name" title="${esc(c)}">${esc(c)}</span>
        <div class="bar"><span style="width:${(v / max) * 100}%"></span></div>
        <span class="amt">${yen(v)}</span></div>`).join('')
    : '<p class="empty">データがありません</p>';

  // カテゴリ候補
  const allCats = [...new Set(subs.map((s) => s.category?.trim()).filter(Boolean))].sort();
  const sel = $('#filter-cat');
  const cur = sel.value;
  sel.innerHTML = '<option value="">すべてのカテゴリ</option>' +
    allCats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  sel.value = allCats.includes(cur) ? cur : '';
  $('#cat-list').innerHTML = allCats.map((c) => `<option value="${esc(c)}">`).join('');

  // 支払い方法の候補
  const allPays = [...new Set(subs.map((s) => s.payment?.trim()).filter(Boolean))].sort();
  const paySel = $('#filter-pay');
  const curPay = paySel.value;
  const hasNoPay = subs.some((s) => payKey(s) === NO_PAY);
  paySel.innerHTML = '<option value="">すべての支払い方法</option>' +
    allPays.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join('') +
    (hasNoPay ? `<option value="${NO_PAY}">未設定</option>` : '');
  paySel.value = [...paySel.options].some((o) => o.value === curPay) ? curPay : '';
  $('#pay-list').innerHTML = allPays.map((p) => `<option value="${esc(p)}">`).join('');

  renderPayments(t);

  // 一覧
  const showPaused = $('#show-paused').checked;
  const cat = sel.value;
  const pay = paySel.value;
  const sort = $('#sort').value;
  let rows = pool
    .filter((s) => showPaused || s.active)
    .filter((s) => !cat || s.category?.trim() === cat)
    .filter((s) => !pay || payKey(s) === pay)
    .map((s) => ({ s, next: nextDate(s, t) }));
  if (sort === 'next') rows.sort((a, b) => (b.s.active - a.s.active) || (a.next - b.next));
  if (sort === 'amount') rows.sort((a, b) => monthly(b.s) - monthly(a.s));
  if (sort === 'name') rows.sort((a, b) => a.s.name.localeCompare(b.s.name, 'ja'));

  $('#list').innerHTML = rows.length
    ? rows.map(({ s, next }) => {
      const trial = trialDaysLeft(s, t);
      const review = reviewReasons(s, t);
      const usedAgo = s.lastUsed ? daysBetween(parseDate(s.lastUsed), t) : null;
      const lastChg = recentChanges(s, t)[0];
      const chgD = lastChg ? changeDiff(lastChg) : 0;
      return `
      <div class="item ${s.active ? '' : 'paused'}" data-id="${s.id}">
        <div class="title">${esc(s.name)}
          ${!viewKind && kindOf(s) === 'fixed' ? '<span class="tag gray">固定費</span>' : ''}
          ${s.category ? `<span class="tag">${esc(s.category)}</span>` : ''}
          ${trial !== null ? `<span class="tag trial">無料体験 ${trialLabel(trial)}</span>` : ''}
          ${review.length ? '<span class="tag warn">見直し候補</span>' : ''}
          ${chgD >= 0.5 ? `<span class="tag warn" title="${lastChg.date} に値上げ">▲ 値上げ 月+${yen(chgD)}</span>` : ''}
          ${chgD <= -0.5 ? `<span class="tag trial" title="${lastChg.date} に値下げ">▼ 値下げ 月−${yen(-chgD)}</span>` : ''}
          ${s.active ? '' : '<span class="tag gray">停止中</span>'}
        </div>
        <div class="price"><b>${amt(s)}</b><small>${CYCLE_LABEL[s.cycle]}${s.cycle !== 'monthly' ? `・月${yen(monthly(s))}` : ''}${s.variable ? '・変動' : ''}</small></div>
        <div class="meta">
          ${s.active ? `次回 ${fmtDate(next)}（${whenLabel(daysBetween(t, next))}）` : ''}
          ${s.satisfaction ? `・${'★'.repeat(Number(s.satisfaction))}` : ''}
          ${usedAgo !== null ? `・最終利用 ${usedAgo <= 0 ? '今日' : `${usedAgo}日前`}` : ''}
          ${s.payment ? `・${esc(s.payment)}` : ''}
          ${s.memo ? `・${esc(s.memo)}` : ''}
          ${s.active && kindOf(s) === 'sub' ? `<button class="mini" data-used="${s.id}" title="最後に使った日を今日にする">今日使った</button>` : ''}
        </div>
      </div>`;
    }).join('')
    : `<p class="empty">${viewKind ? `${KIND_LABEL[viewKind]}の登録はまだありません。` : 'まだ登録がありません。'}「＋ 追加」から登録しましょう。</p>`;

  renderYear(t);
  renderHikes(t);
  renderReview(t);
  renderReminders();
}

function renderPayments(t) {
  const y = t.getFullYear(), m = t.getMonth();
  const ny = m === 11 ? y + 1 : y, nm = (m + 1) % 12;
  $('#th-this').textContent = `今月(${m + 1}月)`;
  $('#th-next').textContent = `来月(${nm + 1}月)`;

  const groups = {};
  viewSubs().filter((s) => s.active).forEach((s) => {
    const g = (groups[payKey(s)] ||= { count: 0, thisM: 0, nextM: 0, avg: 0 });
    g.count++;
    g.thisM += paidInMonth(s, y, m);
    g.nextM += paidInMonth(s, ny, nm);
    g.avg += monthly(s);
  });
  const entries = Object.entries(groups).sort((a, b) => b[1].avg - a[1].avg);
  if (!entries.length) {
    $('#pay-body').innerHTML = '<tr><td colspan="5" class="empty">データがありません</td></tr>';
    $('#pay-foot').innerHTML = '';
    return;
  }
  $('#pay-body').innerHTML = entries.map(([k, g]) => `
    <tr data-pay="${esc(k)}" title="クリックで一覧をこの支払い方法に絞り込み">
      <td>${esc(payName(k))}</td><td>${g.count}件</td>
      <td>${yen(g.thisM)}</td><td>${yen(g.nextM)}</td><td>${yen(g.avg)}</td>
    </tr>`).join('');
  const sum = (f) => entries.reduce((acc, [, g]) => acc + g[f], 0);
  $('#pay-foot').innerHTML = entries.length > 1
    ? `<tr><td>合計</td><td>${sum('count')}件</td><td>${yen(sum('thisM'))}</td><td>${yen(sum('nextM'))}</td><td>${yen(sum('avg'))}</td></tr>`
    : '';
}

// ---------- 年間カレンダー ----------
const HEAVY_RATIO = 1.2; // 平均の1.2倍以上を「多い月」とする
let selectedMonth = 0;    // 今月から何か月後を選んでいるか

function renderYear(t) {
  const active = viewSubs().filter((s) => s.active);
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(t.getFullYear(), t.getMonth() + i, 1);
    const y = d.getFullYear(), m = d.getMonth();
    const pays = active
      .flatMap((s) => datesInMonth(s, y, m).map((date) => ({ s, date })))
      .sort((a, b) => a.date - b.date);
    return { y, m, pays, total: pays.reduce((acc, p) => acc + (Number(p.s.amount) || 0), 0) };
  });
  const yearTotal = months.reduce((acc, x) => acc + x.total, 0);
  const avg = yearTotal / 12;
  const max = Math.max(...months.map((x) => x.total), 1);
  const heavy = (x) => avg > 0 && x.total >= avg * HEAVY_RATIO;

  $('#year-summary').textContent = yearTotal
    ? `12か月合計 ${yen(yearTotal)}・月平均 ${yen(avg)}`
    : '';

  const chart = $('#year-chart');
  chart.innerHTML = months.map((x, i) => {
    const showVal = heavy(x) || i === selectedMonth;
    const pct = (x.total / max) * 100;
    const label = `${x.y}年${x.m + 1}月 ${yen(x.total)}（${x.pays.length}件）${heavy(x) ? '・支払いが多い月' : ''}`;
    return `<button class="month-col ${heavy(x) ? 'heavy' : ''} ${i === selectedMonth ? 'selected' : ''}"
        data-i="${i}" role="listitem" title="${label}" aria-label="${label}">
        <span class="val" style="bottom:calc(${pct}% + 2px)" ${showVal ? '' : 'hidden'}>${yen(x.total)}</span>
        <span class="bar-v" style="height:${pct}%"></span>
      </button>`;
  }).join('') + (avg > 0
    ? `<div class="avg-line" style="bottom:calc((100% - 22px) * ${avg / max})"><span>平均</span></div>`
    : '');

  // 月ラベル（年が変わる月は年も表示）
  let labels = chart.nextElementSibling;
  if (!labels || !labels.classList.contains('month-labels')) {
    labels = document.createElement('div');
    labels.className = 'month-labels';
    chart.after(labels);
  }
  labels.innerHTML = months.map((x, i) =>
    `<span class="${i === selectedMonth ? 'sel' : ''}">${x.m === 0 || i === 0 ? `${String(x.y).slice(2)}/` : ''}${x.m + 1}月</span>`).join('');

  // 選択した月の内訳
  const sel = months[selectedMonth];
  $('#month-detail').innerHTML = `
    <h3><span>${sel.y}年${sel.m + 1}月の支払い ${heavy(sel) ? '<span class="tag warn">多い月</span>' : ''}</span><span>${yen(sel.total)}</span></h3>
    ${sel.pays.length
      ? `<ul>${sel.pays.map(({ s, date }) => `
          <li><span><span class="d">${fmtDate(date)}</span>${esc(s.name)}${MONTH_STEP[s.cycle] > 1 ? ` <span class="tag">${s.cycle === 'yearly' ? '年払い' : CYCLE_LABEL[s.cycle]}</span>` : ''}</span>
          <b>${amt(s)}</b></li>`).join('')}</ul>`
      : '<p class="empty">この月の支払いはありません</p>'}`;
}

function renderHikes(t) {
  const items = viewSubs()
    .filter((s) => s.active)
    .flatMap((s) => recentChanges(s, t).map((h) => ({ s, h })))
    .sort((a, b) => b.h.date.localeCompare(a.h.date));
  $('#hike-panel').hidden = !items.length;
  if (!items.length) return;
  const total = items.reduce((acc, { h }) => acc + changeDiff(h), 0);
  $('#hike-summary').innerHTML = Math.abs(total) < 0.5
    ? '価格改定による増減はありません。'
    : `この1年の価格改定で、月あたり <b class="${total > 0 ? 'up' : 'down'}">${total > 0 ? '+' : '−'}${yen(Math.abs(total))}</b>（年 ${yen(Math.abs(total) * 12)}）${total > 0 ? '増えました' : '減りました'}。`;
  $('#hike-list').innerHTML = items.map(({ s, h }) => `
    <li>
      <span><span class="d">${fmtDate(parseDate(h.date))}</span> ${esc(s.name)}
        <span class="note">${priceText(h.from, h.fromCycle)} → ${priceText(h.to, h.toCycle)}</span></span>
      <span class="acts">${diffText(h)}</span>
    </li>`).join('');
}

function renderReview(t) {
  const cands = viewSubs()
    .map((s) => ({ s, reasons: reviewReasons(s, t) }))
    .filter((x) => x.reasons.length)
    .sort((a, b) => monthly(b.s) - monthly(a.s));
  $('#review-panel').hidden = !cands.length;
  if (!cands.length) return;
  const saving = cands.reduce((acc, { s }) => acc + monthly(s), 0);
  $('#review-summary').textContent =
    `全部やめると 月${yen(saving)}・年${yen(saving * 12)} の節約になります。` +
    `（満足度★2以下、または${REVIEW_DAYS}日以上使っていないもの）`;
  $('#review-list').innerHTML = cands.map(({ s, reasons }) => `
    <li>
      <span>${esc(s.name)} <span class="why">${reasons.join('・')}</span></span>
      <span class="acts"><b>月${yen(monthly(s))}</b>
        <button class="mini" data-used="${s.id}">今日使った</button>
        <button class="mini" data-pause="${s.id}">解約した</button>
      </span>
    </li>`).join('');
}

// ---------- 編集ダイアログ ----------
const dlg = $('#dlg');
const form = $('#form');

function openEditor(sub) {
  form.reset();
  $('#dlg-title').textContent = sub ? '支払いを編集' : '支払いを追加';
  $('#btn-delete').hidden = !sub;
  const v = sub ? { ...sub, kind: kindOf(sub) } : {
    id: '', kind: viewKind || 'sub', name: '', amount: '', cycle: 'monthly', start: toISO(today()), category: '',
    payment: '', memo: '', variable: false, trialEnd: '', lastUsed: '', satisfaction: '', active: true,
  };
  for (const [k, val] of Object.entries(v)) {
    const el = form.elements[k];
    if (!el) continue;
    if (el.type === 'checkbox') el.checked = !!val; else el.value = val ?? '';
  }
  $('#preset-hint').hidden = true;
  syncKindFields();
  editingHistory = (sub?.history || []).map((h) => ({ ...h }));
  renderHistory();
  dlg.showModal();
  form.elements.name.focus();
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = form.elements;
  const kind = f.kind.value === 'fixed' ? 'fixed' : 'sub';
  const data = {
    id: f.id.value || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()),
    kind,
    name: f.name.value.trim(),
    amount: Number(f.amount.value) || 0,
    cycle: f.cycle.value,
    start: f.start.value,
    category: f.category.value.trim(),
    payment: f.payment.value.trim(),
    memo: f.memo.value.trim(),
    variable: f.variable.checked,
    // サブスク専用の項目（固定費では空にする）
    trialEnd: kind === 'sub' ? f.trialEnd.value : '',
    lastUsed: kind === 'sub' ? f.lastUsed.value : '',
    satisfaction: kind === 'sub' ? f.satisfaction.value : '',
    active: f.active.checked,
  };
  if (!data.name || !data.start) return;
  const i = subs.findIndex((s) => s.id === data.id);
  // 金額か周期が変わったら履歴に記録（毎回金額が変わるものは記録しない）
  const prev = subs[i];
  if (prev && !data.variable && !prev.variable
      && (Number(prev.amount) !== data.amount || prev.cycle !== data.cycle)) {
    editingHistory.push({
      date: toISO(today()), from: Number(prev.amount) || 0, fromCycle: prev.cycle, to: data.amount, toCycle: data.cycle,
    });
  }
  data.history = editingHistory.filter((h) => h.date);
  if (i >= 0) subs[i] = data; else subs.push(data);
  save();
  dlg.close();
  render();
});

// 種類に応じて、サブスク専用の欄を出し分ける
function syncKindFields() {
  $('#sub-only').hidden = form.elements.kind.value === 'fixed';
}
form.querySelectorAll('input[name="kind"]').forEach((r) => r.addEventListener('change', syncKindFields));

// ---------- 名前の入力候補 ----------
const presets = typeof PRESETS !== 'undefined' ? PRESETS : [];
const presetKind = (p) => (p.kind === 'fixed' ? 'fixed' : 'sub');
$('#svc-list').innerHTML = presets.map((p) => {
  const label = [KIND_LABEL[presetKind(p)], p.category, p.amount ? `目安 ${priceText(p.amount, p.cycle)}` : CYCLE_LABEL[p.cycle]]
    .filter(Boolean).join('・');
  return `<option value="${esc(p.name)}" label="${esc(label)}"></option>`;
}).join('');

// 候補と完全に一致したら、空いている欄だけ目安で埋める（入力済みの値は上書きしない）
form.elements.name.addEventListener('input', () => {
  const f = form.elements;
  const p = presets.find((x) => x.name === f.name.value.trim());
  const hint = $('#preset-hint');
  if (!p) { hint.hidden = true; return; }
  f.kind.value = presetKind(p);
  syncKindFields();
  const filled = [];
  if (!f.category.value.trim()) { f.category.value = p.category; filled.push('カテゴリ'); }
  if (!f.amount.value) {
    if (p.amount) { f.amount.value = p.amount; filled.push('金額'); }
    f.cycle.value = p.cycle;
    filled.push('周期');
  }
  if (p.variable && !f.variable.checked) { f.variable.checked = true; filled.push('「毎回金額が変わる」'); }
  hint.hidden = !filled.length;
  hint.textContent = `${filled.join('・')}を入れました。` + (p.amount
    ? `金額は目安（${priceText(p.amount, p.cycle)}）なので、実際の請求額を確認してください。`
    : '金額は人によって違うので、実際の金額を入れてください。');
});

// 編集中の履歴（保存するまで本体には反映しない）
let editingHistory = [];
function renderHistory() {
  $('#hist-box').hidden = !editingHistory.length;
  const order = editingHistory.map((h, i) => ({ h, i })).sort((a, b) => b.h.date.localeCompare(a.h.date));
  $('#hist-list').innerHTML = order.map(({ h, i }) => `
    <li>
      <input type="date" value="${esc(h.date)}" data-hist-date="${i}" aria-label="改定日" />
      <span class="chg">${priceText(h.from, h.fromCycle)} → ${priceText(h.to, h.toCycle)} ${diffText(h)}</span>
      <button type="button" class="mini danger" data-hist-del="${i}" title="この履歴を削除">削除</button>
    </li>`).join('');
}
$('#hist-list').addEventListener('change', (e) => {
  const i = e.target.dataset.histDate;
  if (i !== undefined && e.target.value) { editingHistory[i].date = e.target.value; renderHistory(); }
});
$('#hist-list').addEventListener('click', (e) => {
  const i = e.target.dataset.histDel;
  if (i === undefined) return;
  editingHistory.splice(Number(i), 1);
  renderHistory();
});

$('#btn-cancel').addEventListener('click', () => dlg.close());
$('#btn-delete').addEventListener('click', async () => {
  const id = form.elements.id.value;
  const s = subs.find((x) => x.id === id);
  if (!s || !await ask(`「${s.name}」を削除しますか？`)) return;
  subs = subs.filter((x) => x.id !== id);
  save();
  dlg.close();
  render();
});

$('#btn-add').addEventListener('click', () => openEditor(null));
// 「今日使った」「解約した」のクイック操作。処理したら true（停止の確認は、返事が来てから反映する）
function quickAction(e) {
  const used = e.target.closest('[data-used]');
  const pause = e.target.closest('[data-pause]');
  const id = used?.dataset.used || pause?.dataset.pause;
  if (!id) return false;
  const s = subs.find((x) => x.id === id);
  if (!s) return true;
  if (pause) {
    ask(`「${s.name}」を停止中にしますか？（合計から外れます。データは残ります）`).then((yes) => {
      if (!yes) return;
      s.active = false;
      save();
      render();
    });
    return true;
  }
  if (used) s.lastUsed = toISO(today());
  save();
  render();
  return true;
}
$('#list').addEventListener('click', (e) => {
  if (quickAction(e)) return;
  const item = e.target.closest('.item');
  if (item) openEditor(subs.find((s) => s.id === item.dataset.id));
});
$('#review-list').addEventListener('click', quickAction);
$('#year-chart').addEventListener('click', (e) => {
  const col = e.target.closest('.month-col');
  if (!col) return;
  selectedMonth = Number(col.dataset.i);
  render();
});
$('#pay-body').addEventListener('click', (e) => {
  const tr = e.target.closest('tr[data-pay]');
  if (!tr) return;
  $('#filter-pay').value = tr.dataset.pay;
  render();
  $('#list').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
document.querySelector('.view-tabs [data-kind]').parentElement.addEventListener('click', (e) => {
  const b = e.target.closest('[data-kind]');
  if (!b) return;
  viewKind = b.dataset.kind;
  try { localStorage.setItem(VIEW_KEY, viewKind); } catch { /* 無視 */ }
  render();
});
['#filter-cat', '#filter-pay', '#sort', '#show-paused'].forEach((sel) => $(sel).addEventListener('change', render));

// （バックアップ・復元は全機能まとめて shell.js で扱う）

// ---------- リマインダー ----------
const SETTINGS_KEY = 'subscan-settings-v1';
const NOTIFIED_KEY = 'subscan-notified-v1';

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : { ...fallback };
  } catch {
    return { ...fallback };
  }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { window.reportSaveError?.(e); } // lib.js にある
}

let settings = loadJSON(SETTINGS_KEY, { daysBefore: 1, notify: false });
const notifyAvailable = 'Notification' in window;

// リマインド対象：契約中で、次回支払日まで daysBefore 日以内のもの
function dueSoon() {
  const t = today();
  return subs
    .filter((s) => s.active)
    .map((s) => ({ s, next: nextDate(s, t) }))
    .map((x) => ({ ...x, days: daysBetween(t, x.next) }))
    .filter((x) => x.days <= settings.daysBefore)
    .sort((a, b) => a.next - b.next);
}

// 無料体験の終了が近いもの
function trialsEnding() {
  const t = today();
  return subs
    .map((s) => ({ s, days: trialDaysLeft(s, t) }))
    .filter((x) => x.days !== null && x.days <= TRIAL_WARN_DAYS)
    .sort((a, b) => a.days - b.days);
}

function renderReminders() {
  const items = dueSoon();
  const trials = trialsEnding();
  const box = $('#alert');
  box.hidden = !items.length && !trials.length;
  let html = '';
  if (trials.length) {
    html += `<b>⚠️ 無料体験がもうすぐ終わります（続けないなら今のうちに解約）</b>
      <ul>${trials.map(({ s, days }) =>
        `<li>${esc(s.name)}：${fmtDate(parseDate(s.trialEnd))}まで（${trialLabel(days)}）→ その後 ${yen(s.amount)}/${CYCLE_LABEL[s.cycle]}</li>`).join('')}</ul>`;
  }
  if (items.length) {
    html += `<b>🔔 もうすぐ支払い</b>
      <ul>${items.map(({ s, next, days }) =>
        `<li>${esc(s.name)}：${fmtDate(next)}（${whenLabel(days)}）${amt(s)}</li>`).join('')}</ul>`;
  }
  box.innerHTML = html;
  sendNotifications(items, trials);
}

// 同じ支払い（サブスク×支払日）については1回だけ通知する
function sendNotifications(items, trials = []) {
  if (!settings.notify || !notifyAvailable || Notification.permission !== 'granted') return;
  const sent = loadJSON(NOTIFIED_KEY, {});
  const todayISO = toISO(today());
  for (const key of Object.keys(sent)) {
    if (key.split('|').pop() < todayISO) delete sent[key]; // 過ぎた分は掃除
  }
  for (const { s, days } of trials) {
    const key = `${s.id}|trial|${s.trialEnd}`;
    if (sent[key]) continue;
    try {
      new Notification(`⚠️ ${s.name} の無料体験が${trialLabel(days)}です`, {
        body: `続けないなら今のうちに解約を。その後 ${yen(s.amount)}/${CYCLE_LABEL[s.cycle]} かかります`,
        tag: key,
      });
      sent[key] = true;
    } catch { /* 通知できない環境 */ }
  }
  for (const { s, next, days } of items) {
    const key = `${s.id}|${toISO(next)}`;
    if (sent[key]) continue;
    try {
      new Notification(`${s.name} の支払いが${whenLabel(days)}です`, {
        body: `${fmtDate(next)} に ${amt(s)}（${CYCLE_LABEL[s.cycle]}）`,
        tag: key,
      });
      sent[key] = true;
    } catch { /* 通知できない環境 */ }
  }
  saveJSON(NOTIFIED_KEY, sent);
}

function notifyStatusText() {
  if (!notifyAvailable) return 'このブラウザは通知に対応していません。';
  if (Notification.permission === 'denied') return '通知がブロックされています。ブラウザのサイト設定から許可してください。';
  if (Notification.permission === 'granted') return '通知は許可されています。';
  return '保存時にブラウザから通知の許可を求められます。';
}

const dlgRemind = $('#dlg-remind');
const formRemind = $('#form-remind');

$('#btn-remind').addEventListener('click', () => {
  formRemind.elements.daysBefore.value = String(settings.daysBefore);
  formRemind.elements.notify.checked = settings.notify;
  formRemind.elements.notify.disabled = !notifyAvailable;
  $('#notify-status').textContent = notifyStatusText();
  dlgRemind.showModal();
});
$('#btn-remind-cancel').addEventListener('click', () => dlgRemind.close());

formRemind.addEventListener('submit', async (e) => {
  e.preventDefault();
  settings = {
    daysBefore: Number(formRemind.elements.daysBefore.value),
    notify: formRemind.elements.notify.checked,
  };
  if (settings.notify && notifyAvailable && Notification.permission === 'default') {
    try { await Notification.requestPermission(); } catch { /* 無視 */ }
  }
  saveJSON(SETTINGS_KEY, settings);
  dlgRemind.close();
  render();
});

// ページを開きっぱなしでも日付が変わったら再チェック
setInterval(renderReminders, 30 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

// ---------- カレンダー(.ics)書き出し ----------
function icsEscape(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}
function icsDate(d) {
  return toISO(d).replace(/-/g, '');
}
// 月末をまたぐ日付（29〜31日）は「その月に存在する最大の日」で繰り返す
function rrule(sub) {
  const start = parseDate(sub.start);
  const day = start.getDate();
  if (sub.cycle === 'weekly') return 'FREQ=WEEKLY';
  const tail = day > 28
    ? `;BYMONTHDAY=${Array.from({ length: day - 27 }, (_, i) => 28 + i).join(',')};BYSETPOS=-1`
    : '';
  if (sub.cycle === 'yearly') return `FREQ=YEARLY;BYMONTH=${start.getMonth() + 1}${tail}`;
  const step = MONTH_STEP[sub.cycle] || 1;
  return `FREQ=MONTHLY${step > 1 ? `;INTERVAL=${step}` : ''}${tail}`;
}
// 終日予定の開始(0時)を基準に、N日前の朝9時に通知
function alarmTrigger(daysBefore) {
  const h = daysBefore * 24 - 9;
  return h > 0 ? `-PT${h}H` : `PT${-h}H`;
}

$('#btn-ics').addEventListener('click', async () => {
  const active = subs.filter((s) => s.active);
  if (!active.length) { await notice('契約中の支払いがありません。'); return; }
  const daysBefore = Number(formRemind.elements.daysBefore.value);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//subscan//JA', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:サブスク支払い'];
  for (const s of active) {
    const start = parseDate(s.start);
    const end = new Date(start); end.setDate(end.getDate() + 1);
    const desc = [`${amt(s)}（${CYCLE_LABEL[s.cycle]}）`, s.payment && `支払い方法: ${s.payment}`, s.memo]
      .filter(Boolean).join('\n');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${s.id}@subscan`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(start)}`,
      `DTEND;VALUE=DATE:${icsDate(end)}`,
      `RRULE:${rrule(s)}`,
      `SUMMARY:${icsEscape(`💳 ${s.name} ${amt(s)}`)}`,
      `DESCRIPTION:${icsEscape(desc)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${icsEscape(`${s.name} の支払い`)}`,
      `TRIGGER:${alarmTrigger(daysBefore)}`,
      'END:VALARM',
      'END:VEVENT',
    );
    // 無料体験の終了日（まだ先のものだけ）。3日前と前日の朝9時にお知らせ
    if (trialDaysLeft(s) !== null) {
      const te = parseDate(s.trialEnd);
      const teEnd = new Date(te); teEnd.setDate(teEnd.getDate() + 1);
      lines.push(
        'BEGIN:VEVENT',
        `UID:${s.id}-trial@subscan`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${icsDate(te)}`,
        `DTEND;VALUE=DATE:${icsDate(teEnd)}`,
        `SUMMARY:${icsEscape(`⚠️ ${s.name} 無料体験 終了日`)}`,
        `DESCRIPTION:${icsEscape(`続けないならこの日までに解約。その後 ${yen(s.amount)}（${CYCLE_LABEL[s.cycle]}）`)}`,
        ...[TRIAL_WARN_DAYS, 1].flatMap((d) => [
          'BEGIN:VALARM', 'ACTION:DISPLAY',
          `DESCRIPTION:${icsEscape(`${s.name} の無料体験がもうすぐ終わります`)}`,
          `TRIGGER:${alarmTrigger(d)}`, 'END:VALARM',
        ]),
        'END:VEVENT',
      );
    }
  }
  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'subscriptions.ics';
  a.click();
  URL.revokeObjectURL(a.href);
});

// ---------- PWA（ホーム画面に追加・オフライン対応） ----------
try {
  // テスト用の隔離環境（保存できない環境）では使えないので、失敗しても気にしない
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && window.KURASHI_TEST == null) {
    // 前から入っていた版が新しい版に入れ替わったら（初めて入ったときは除く）、読み込み直しを勧める
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) showUpdateBar(); });
    navigator.serviceWorker.register('sw.js').then((reg) => {
      // 開きっぱなしの人にも届くよう、アプリに戻ってきたときと1時間ごとに新しい版を確かめる
      const check = () => reg.update().catch(() => { /* オフラインなど：次の機会に */ });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      setInterval(check, 60 * 60 * 1000);
    }).catch(() => { /* 登録できなくても通常どおり使える */ });
  }
} catch { /* 無視 */ }

// 「新しい版があります」の帯。お知らせ（トースト）と違い、ほかのお知らせで消えず、閉じるまで残る
function showUpdateBar() {
  if ($('#update-bar')) return;
  const bar = document.createElement('div');
  bar.id = 'update-bar';
  bar.setAttribute('role', 'status');
  bar.innerHTML = '<span>✨ 新しい版が届きました</span><button type="button" class="primary mini" id="update-reload">読み込み直す</button><button type="button" class="ghost mini" id="update-later" aria-label="あとで">あとで</button>';
  document.body.append(bar);
  $('#update-reload').addEventListener('click', () => location.reload());
  $('#update-later').addEventListener('click', () => bar.remove());
}
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  $('#btn-install').hidden = false;
});
$('#btn-install').addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice.catch(() => null);
  installPrompt = null;
  $('#btn-install').hidden = true;
});
window.addEventListener('appinstalled', () => { $('#btn-install').hidden = true; });

render();
