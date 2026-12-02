'use strict';

// ===================== 振り返りレポート（ホーム） =====================
(() => {
  const KEY = 'kurashi-report-v1';
  let period = 'week';
  try { period = localStorage.getItem(KEY) === 'month' ? 'month' : 'week'; } catch { /* 無視 */ }

  // 今週（月曜〜今日）/今月（1日〜今日）と、その直前の同じ長さの期間
  function ranges() {
    const t = today();
    const start = period === 'week' ? addDays(t, -((t.getDay() + 6) % 7)) : new Date(t.getFullYear(), t.getMonth(), 1);
    const len = daysBetween(start, t) + 1;
    let prevStart, prevEnd;
    if (period === 'week') {
      prevStart = addDays(start, -7);
      prevEnd = addDays(prevStart, len - 1);
    } else {
      prevStart = new Date(t.getFullYear(), t.getMonth() - 1, 1);
      const lastDay = new Date(t.getFullYear(), t.getMonth(), 0).getDate();
      prevEnd = new Date(prevStart.getFullYear(), prevStart.getMonth(), Math.min(len, lastDay));
    }
    return { from: toISO(start), to: toISO(t), pFrom: toISO(prevStart), pTo: toISO(prevEnd), len };
  }

  const sumLog = (log, f, t) => Object.entries(log).filter(([k]) => k >= f && k <= t).reduce((a, [, v]) => a + v, 0);

  function compare(cur, prev, { money = false, lowerIsBetter = false, unit = '' } = {}) {
    const d = cur - prev;
    if (!prev && !cur) return '<span class="cmp">—</span>';
    if (Math.abs(d) < (money ? 1 : 0.5)) return '<span class="cmp">前と同じ</span>';
    const good = lowerIsBetter ? d < 0 : d > 0;
    const v = money ? yen(Math.abs(d)) : `${Math.round(Math.abs(d))}${unit}`;
    return `<span class="cmp ${good ? 'down' : 'up'}">${d > 0 ? '▲' : '▼'} ${v}</span>`;
  }

  function render() {
    document.querySelectorAll('#rp-tabs [data-p]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.p === period)));
    const r = ranges();
    const label = period === 'week' ? '先週' : '先月';
    const f = (iso) => { const d = parseDate(iso); return `${d.getMonth() + 1}/${d.getDate()}`; };
    $('#rp-range').textContent = `${f(r.from)}〜${f(r.to)}（${r.len}日間）／比較：${label}の同じ期間 ${f(r.pFrom)}〜${f(r.pTo)}`;

    const log = Pages.todo.log();
    const todo = sumLog(log, r.from, r.to), todoP = sumLog(log, r.pFrom, r.pTo);
    const hb = Pages.habits.rangeStats(r.from, r.to), hbP = Pages.habits.rangeStats(r.pFrom, r.pTo);
    const rate = hb.possible ? (hb.done / hb.possible) * 100 : 0;
    const rateP = hbP.possible ? (hbP.done / hbP.possible) * 100 : 0;
    const spend = Pages.budget.expenseBetween(r.from, r.to), spendP = Pages.budget.expenseBetween(r.pFrom, r.pTo);
    const top = Pages.budget.topCategoryBetween(r.from, r.to);
    const nt = Pages.notes.countBetween(r.from, r.to), ntP = Pages.notes.countBetween(r.pFrom, r.pTo);
    const ev = Pages.events.inRange(r.from, r.to), evP = Pages.events.inRange(r.pFrom, r.pTo);
    const fc = Pages.focus.minutesBetween(r.from, r.to), fcP = Pages.focus.minutesBetween(r.pFrom, r.pTo);
    const bestHabit = hb.per.filter((h) => h.possible).sort((a, b) => b.done / b.possible - a.done / a.possible)[0];

    const tile = (title, value, cmp, sub = '') => `
      <div class="rp-tile"><div class="label">${title}</div><div class="rp-val">${value}</div>${cmp}${sub ? `<div class="rp-sub">${sub}</div>` : ''}</div>`;

    $('#report').innerHTML = [
      tile('✅ ToDo 完了', `${todo}件`, compare(todo, todoP, { unit: '件' })),
      tile('🔥 習慣の達成率', hb.possible ? `${Math.round(rate)}%` : '—', hb.possible ? compare(rate, rateP, { unit: 'pt' }) : '',
        bestHabit && bestHabit.done ? `いちばん続いた：${esc(bestHabit.emoji || '')} ${esc(bestHabit.name)}（${bestHabit.done}/${bestHabit.possible}日）` : ''),
      tile('📒 支出（記録分）', yen(spend), compare(spend, spendP, { money: true, lowerIsBetter: true }),
        top ? `いちばん多い：${esc(top[0])} ${yen(top[1])}` : ''),
      tile('📝 メモ・日記', `${nt.notes + nt.diary}件`, compare(nt.notes + nt.diary, ntP.notes + ntP.diary, { unit: '件' }),
        nt.diary ? `日記 ${nt.diary}日分` : ''),
      tile('📅 予定', `${ev}件`, compare(ev, evP, { unit: '件' })),
      tile('⏱ 集中', `${fc}分`, compare(fc, fcP, { unit: '分' })),
    ].join('');
  }

  $('#rp-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-p]');
    if (!b) return;
    period = b.dataset.p;
    try { localStorage.setItem(KEY, period); } catch { /* 無視 */ }
    render();
  });

  Pages.report = { render };
})();
