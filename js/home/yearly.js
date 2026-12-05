'use strict';

// ===================== 1年のまとめ（印刷・PDF保存できる） =====================
(() => {
  let year = today().getFullYear();

  function stats(y) {
    const from = `${y}-01-01`, to = `${y}-12-31`;
    const tx = Pages.budget.all().filter((t) => t.date >= from && t.date <= to);
    const expense = tx.filter((t) => t.type === 'expense');
    const sum = (l) => l.reduce((a, t) => a + Number(t.amount), 0);
    const byMonth = Array.from({ length: 12 }, (_, m) => sum(expense.filter((t) => Number(t.date.slice(5, 7)) === m + 1)));
    const byCat = {};
    expense.forEach((t) => { byCat[t.category] = (byCat[t.category] || 0) + Number(t.amount); });
    const log = Pages.todo.log();
    const hb = Pages.habits.rangeStats(from, to);
    const notes = Pages.notes.countBetween(from, to);
    const media = Pages.media.all().filter((x) => x.status === 'done' && (x.date || '').startsWith(String(y)));
    const trips = Pages.trips.all().filter((x) => x.start.startsWith(String(y)));
    const wishSkipped = Pages.wish.all().filter((x) => x.status === 'skipped' && new Date(x.decidedAt).getFullYear() === y);
    const goals = Pages.savings.all().filter((g) => g.reachedAt && new Date(g.reachedAt).getFullYear() === y);
    return {
      income: sum(tx.filter((t) => t.type === 'income')), expense: sum(expense), byMonth,
      topCats: Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 5),
      todo: Object.entries(log).filter(([d]) => d >= from && d <= to).reduce((a, [, v]) => a + v, 0),
      habitDone: hb.done, habitRate: hb.possible ? Math.round((hb.done / hb.possible) * 100) : null,
      bestHabit: hb.per.filter((h) => h.done).sort((a, b) => b.done - a.done)[0] || null,
      diary: notes.diary, notes: notes.notes,
      events: Pages.events.inRange(from, to),
      focus: Pages.focus.minutesBetween(from, to),
      sleep: Pages.health.avgBetween('sleep', from, to), mood: Pages.health.avgBetween('mood', from, to),
      media, trips, wishSkipped: wishSkipped.reduce((a, x) => a + (Number(x.price) || 0), 0), goals,
    };
  }

  function render() {
    $('#yr-title').textContent = `${year}年のまとめ`;
    $('#yr-next').disabled = year >= today().getFullYear();
    const s = stats(year);
    const max = Math.max(...s.byMonth, 1);
    const tile = (label, value, sub = '') => `<div class="rp-tile"><div class="label">${label}</div><div class="rp-val">${value}</div>${sub ? `<div class="rp-sub">${sub}</div>` : ''}</div>`;
    const hasAny = s.expense || s.income || s.todo || s.habitDone || s.diary || s.media.length || s.trips.length || s.events;
    $('#yr-body').innerHTML = !hasAny ? `<section class="panel"><p class="empty">${year}年の記録はまだありません。</p></section>` : `
      <section class="panel">
        <h2>✨ ${year}年のあなた</h2>
        <div class="report">
          ${tile('✅ 終わらせたToDo', `${s.todo}件`)}
          ${tile('🔥 習慣をこなした回数', `${s.habitDone}回`, s.habitRate != null ? `達成率 ${s.habitRate}%${s.bestHabit ? `・いちばん：${esc(s.bestHabit.emoji || '')}${esc(s.bestHabit.name)}` : ''}` : '')}
          ${tile('📔 日記を書いた日', `${s.diary}日`, s.notes ? `メモ ${s.notes}件` : '')}
          ${tile('📅 予定', `${s.events}件`)}
          ${tile('⏱ 集中した時間', `${Math.floor(s.focus / 60)}時間${s.focus % 60}分`)}
          ${s.sleep != null ? tile('😴 平均の睡眠', `${s.sleep.toFixed(1)}時間`, s.mood != null ? `気分の平均 ${Pages.health.MOOD[Math.round(s.mood)]} ${s.mood.toFixed(1)}` : '') : ''}
        </div>
      </section>
      <section class="panel">
        <h2>💰 お金</h2>
        <div class="report">
          ${tile('収入', yen(s.income))}
          ${tile('支出（記録分）', yen(s.expense), `月平均 ${yen(s.expense / 12)}`)}
          ${s.wishSkipped ? tile('🛍️ 我慢できた金額', yen(s.wishSkipped)) : ''}
          ${s.goals.length ? tile('🎯 達成した貯金目標', `${s.goals.length}件`, s.goals.map((g) => esc(g.name)).join('、')) : ''}
        </div>
        <div class="yr-chart" role="list" aria-label="月ごとの支出">
          ${s.byMonth.map((v, m) => `<div class="yr-col" role="listitem" title="${m + 1}月 ${yen(v)}"><span class="val">${v ? `${Math.round(v / 1000)}k` : ''}</span><span class="bar-v" style="height:${(v / max) * 100}%"></span><span class="lbl">${m + 1}</span></div>`).join('')}
        </div>
        ${s.topCats.length ? `<div class="breakdown" style="margin-top:12px">${s.topCats.map(([c, v]) => `<div class="bar-row"><span class="name">${esc(c)}</span><div class="bar"><span style="width:${(v / s.topCats[0][1]) * 100}%"></span></div><span class="amt">${yen(v)}</span></div>`).join('')}</div>` : ''}
      </section>
      ${s.media.length ? `<section class="panel"><h2>📚 読んだ・観たもの（${s.media.length}）</h2><ul class="yr-list">${s.media.map((x) => `<li>${Pages.media.TYPES[x.type][0]} ${esc(x.title)}${x.rating ? ` <span class="mi-stars">${'★'.repeat(x.rating)}</span>` : ''}</li>`).join('')}</ul></section>` : ''}
      ${s.trips.length ? `<section class="panel"><h2>🧳 出かけたところ（${s.trips.length}）</h2><ul class="yr-list">${s.trips.map((x) => `<li>${esc(x.title)}${x.place ? `（${esc(x.place)}）` : ''} <span class="note">${fmtDate(parseDate(x.start))}</span></li>`).join('')}</ul></section>` : ''}`;
  }

  $('#yr-prev').addEventListener('click', () => { year--; render(); });
  $('#yr-next').addEventListener('click', () => { if (year < today().getFullYear()) { year++; render(); } });
  $('#yr-print').addEventListener('click', () => window.print());

  Pages.yearly = { render, stats };
})();
