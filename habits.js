'use strict';

// ===================== 習慣トラッカー =====================
(() => {
  const KEY = 'kurashi-habits-v1';
  const HISTORY_DAYS = 28; // 下の記録マスに出す日数（4週間）

  // habit = { id, name, emoji, done: { 'YYYY-MM-DD': true }, created }
  let habits = readStore(KEY, []);
  if (!Array.isArray(habits)) habits = [];
  const save = () => writeStore(KEY, habits);

  const isDone = (h, d) => !!h.done[toISO(d)];

  // 連続日数（今日まだなら昨日から数える＝1日の途中で途切れ表示にならない）
  function streak(h) {
    let d = today();
    if (!isDone(h, d)) d = addDays(d, -1);
    let n = 0;
    while (isDone(h, d)) { n++; d = addDays(d, -1); }
    return n;
  }
  function best(h) {
    const days = Object.keys(h.done).filter((k) => h.done[k]).sort();
    let bestN = 0, cur = 0, prev = null;
    for (const k of days) {
      const d = parseDate(k);
      cur = prev && daysBetween(prev, d) === 1 ? cur + 1 : 1;
      bestN = Math.max(bestN, cur);
      prev = d;
    }
    return bestN;
  }
  function monthCount(h) {
    const t = today();
    const prefix = toISO(t).slice(0, 7);
    return Object.keys(h.done).filter((k) => h.done[k] && k.startsWith(prefix)).length;
  }

  function toggle(id, iso = toISO(today())) {
    const h = habits.find((x) => x.id === id);
    if (!h) return;
    if (h.done[iso]) delete h.done[iso]; else h.done[iso] = true;
    save();
    if (h.done[iso] && iso === toISO(today())) {
      const s = streak(h);
      toast(s >= 2 ? `${h.emoji || '✨'} ${h.name}：${s}日連続！` : `${h.emoji || '✨'} ${h.name}：達成！`);
    }
  }

  function render() {
    const t = today();
    const week = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));
    const hist = Array.from({ length: HISTORY_DAYS }, (_, i) => addDays(t, i - (HISTORY_DAYS - 1)));
    $('#hb-list').innerHTML = habits.length
      ? habits.map((h) => {
          const s = streak(h);
          return `<section class="panel habit" data-id="${h.id}">
            <div class="habit-head">
              <span class="habit-name">${esc(h.emoji || '✨')} ${esc(h.name)}</span>
              <span class="habit-stats">
                <span class="${s ? 'streak' : ''}">🔥 ${s}日連続</span>
                <span>最高 ${best(h)}日</span>
                <span>今月 ${monthCount(h)}日</span>
              </span>
              <button class="mini danger" data-del aria-label="この習慣を削除">×</button>
            </div>
            <div class="week">
              ${week.map((d) => `
                <button class="day ${isDone(h, d) ? 'on' : ''} ${toISO(d) === toISO(t) ? 'is-today' : ''}"
                  data-iso="${toISO(d)}" aria-pressed="${isDone(h, d)}" aria-label="${d.getMonth() + 1}月${d.getDate()}日">
                  <small>${WEEKDAY[d.getDay()]}</small><span>${d.getDate()}</span>
                </button>`).join('')}
            </div>
            <div class="history" aria-label="直近${HISTORY_DAYS}日の記録">
              ${hist.map((d) => `<span class="dot ${isDone(h, d) ? 'on' : ''}" title="${d.getMonth() + 1}/${d.getDate()}"></span>`).join('')}
            </div>
          </section>`;
        }).join('')
      : '<section class="panel"><p class="empty">まだ習慣がありません。上から追加してみましょう（例：🚶 散歩、📖 読書10分、💧 水を2L）。</p></section>';
  }

  $('#hb-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const name = f.name.value.trim();
    if (!name) return;
    habits.push({ id: uid(), name, emoji: f.emoji.value.trim() || '✨', done: {}, created: Date.now() });
    save();
    e.target.reset();
    render();
  });

  $('#hb-list').addEventListener('click', (e) => {
    const card = e.target.closest('.habit[data-id]');
    if (!card) return;
    const id = card.dataset.id;
    const day = e.target.closest('.day[data-iso]');
    if (day) { toggle(id, day.dataset.iso); render(); return; }
    if (e.target.closest('[data-del]')) {
      const h = habits.find((x) => x.id === id);
      if (h && confirm(`習慣「${h.name}」と記録を削除しますか？`)) {
        habits = habits.filter((x) => x.id !== id);
        save();
        render();
      }
    }
  });

  // 期間内の達成数と「達成できた最大数」（習慣を作った日より前は数えない）
  function rangeStats(fromIso, toIso) {
    let done = 0, possible = 0;
    const per = habits.map((h) => {
      const created = h.created ? toISO(new Date(h.created)) : fromIso;
      let d = 0, p = 0;
      for (let x = parseDate(fromIso); toISO(x) <= toIso; x = addDays(x, 1)) {
        const iso = toISO(x);
        if (iso >= created || h.done[iso]) { p++; if (h.done[iso]) d++; }
      }
      done += d; possible += p;
      return { name: h.name, emoji: h.emoji, done: d, possible: p };
    });
    return { done, possible, per };
  }

  Pages.habits = {
    render,
    rangeStats,
    all: () => habits,
    bestStreak: () => Math.max(0, ...habits.map(best)),
    totalDone: () => habits.reduce((a, h) => a + Object.values(h.done).filter(Boolean).length, 0),
    list: () => habits.map((h) => ({ id: h.id, name: h.name, emoji: h.emoji, doneToday: isDone(h, today()), streak: streak(h) })),
    toggle,
  };
})();
