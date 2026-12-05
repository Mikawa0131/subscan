'use strict';

// ===================== 今日のまとめ（1日の流れを1画面で） =====================
(() => {
  const nowHM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

  function render() {
    const t = today();
    const iso = toISO(t);
    $('#td-date').textContent = `${t.getMonth() + 1}月${t.getDate()}日(${WEEKDAY[t.getDay()]}) のまとめ`;
    const w = Pages.weather.brief();
    $('#td-weather').innerHTML = w
      ? `${w.icon} ${esc(w.place)} ${w.text}・${w.hi}° / ${w.lo}°・降水 ${w.rain ?? '—'}%${w.hints.length ? `　${w.hints.map(esc).join('　')}` : ''}`
      : '天気は、ホームの天気カードで場所を選ぶと表示されます。';

    // ---- 時間の決まっていること（予定・お薬）を時刻順に ----
    const now = nowHM();
    const events = Pages.events.on(iso).filter((e) => e.kind !== 'anniv');
    const timed = [
      ...events.filter((e) => e.time).map((e) => ({ time: e.time, end: e.end, html: `📅 ${esc(e.title)}${e.place ? ` <span class="note">📍${esc(e.place)}</span>` : ''}`, done: (e.end || e.time) < now })),
      ...Pages.meds.todayList().map(({ m, time, done }) => ({
        time, html: `<label class="check"><input type="checkbox" class="tick" data-med="${m.id}" data-time="${time}" ${done ? 'checked' : ''} /> 💊 ${esc(m.name)}${m.dose > 1 ? ` ×${m.dose}` : ''}</label>`, done, late: !done && time < now,
      })),
    ].sort((a, b) => a.time.localeCompare(b.time));
    const allDay = events.filter((e) => !e.time);
    const nowIndex = timed.findIndex((x) => x.time > now);
    $('#td-timeline').innerHTML = timed.length || allDay.length
      ? allDay.map((e) => `<li class="tl-item"><span class="tl-time">終日</span><span class="tl-body">📅 ${esc(e.title)}</span></li>`).join('')
        + timed.map((x, i) => `${i === nowIndex ? `<li class="tl-now"><span class="tl-time">${now}</span><span class="tl-body">いま</span></li>` : ''}
          <li class="tl-item ${x.done ? 'past' : ''} ${x.late ? 'late' : ''}"><span class="tl-time">${x.time}${x.end ? `〜${x.end}` : ''}</span><span class="tl-body">${x.html}</span></li>`).join('')
      : '<li class="empty">時間の決まった予定はありません</li>';

    // ---- 今日やること（ToDo・家事） ----
    const todos = Pages.todo.todayItems();
    const chores = Pages.chores.due();
    $('#td-tasks').innerHTML = todos.map((x) => `
        <li data-todo="${x.id}"><input type="checkbox" class="tick" aria-label="完了" />
          <span class="td-title">${x.high ? '<b class="up">!</b> ' : ''}${esc(x.title)}</span>
          <span class="td-meta">${x.due && x.due < iso ? '<span class="due overdue">期限切れ</span>' : ''}${x.repeat ? '<span class="due">🔁</span>' : ''}</span><span></span></li>`).join('')
      + chores.map((x) => `
        <li data-chore="${x.id}"><input type="checkbox" class="tick" aria-label="やった" />
          <span class="td-title">🧹 ${esc(x.name)}</span>
          <span class="td-meta">${Pages.chores.left(x) < 0 ? `<span class="due overdue">${-Pages.chores.left(x)}日遅れ</span>` : ''}</span><span></span></li>`).join('')
      || `<li class="empty">${Pages.todo.doneToday() ? '今日やることは全部終わりました 🎉' : '今日やることはありません'}</li>`;
    const habits = Pages.habits.list();
    $('#td-habits').innerHTML = habits.length
      ? habits.map((h) => `<button class="chip ${h.doneToday ? 'on' : ''}" data-habit="${h.id}" aria-pressed="${h.doneToday}">${esc(h.emoji || '✨')} ${esc(h.name)}</button>`).join('')
      : '';

    // ---- 今日のお知らせ（支払い・記念日・期限・単語帳・買い物） ----
    const info = [];
    subs.filter((s) => s.active && toISO(nextDate(s, t)) === iso).forEach((s) => info.push(`<li><span class="dl-main">💳 ${esc(s.name)} の支払い</span><span class="dl-when">${amt(s)}</span></li>`));
    Pages.anniv.soon(0).forEach(({ e, next }) => info.push(`<li class="soon"><span class="dl-main">🎂 ${esc(Pages.events.titleOf(e, next).replace(/^🎂 /, ''))}</span><span class="dl-when">今日</span></li>`));
    Pages.expiry.attention().filter((x) => x.days <= 7).forEach(({ x, days }) => info.push(`<li class="${days < 0 ? 'over' : 'soon'}"><span class="dl-main">⏳ ${esc(x.name)}</span><span class="dl-when">${days < 0 ? `${-days}日過ぎ` : days === 0 ? '今日まで' : `あと${days}日`}</span></li>`));
    const cards = Pages.cards.dueTotal();
    if (cards) info.push(`<li data-go="#cards"><span class="dl-main">🃏 単語帳の復習</span><span class="dl-when">${cards}枚</span></li>`);
    const shop = Pages.shopping.count();
    if (shop) info.push(`<li data-go="#shop"><span class="dl-main">🛒 買い物リスト</span><span class="dl-when">${shop}品</span></li>`);
    Pages.recipes.todayMeals().forEach(([label, r]) => info.push(`<li><span class="dl-main">🍳 ${label}ごはん：${esc(r.name)}</span><span class="dl-when"></span></li>`));
    $('#td-info').innerHTML = info.join('') || '<li class="empty">特にありません</li>';

    // ---- 進み具合 ----
    const medsAll = Pages.meds.todayList();
    const total = todos.length + chores.length + Pages.todo.doneToday() + medsAll.length + habits.length;
    const done = Pages.todo.doneToday() + medsAll.filter((x) => x.done).length + habits.filter((h) => h.doneToday).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    $('#td-progress').innerHTML = total
      ? `<div class="focus-ring small" style="--p:${done / total}" role="img" aria-label="今日の達成 ${pct}%"><div class="focus-time">${pct}%</div></div><div class="note">${done} / ${total}</div>`
      : '';
  }

  $('[data-page="today"]').addEventListener('change', (e) => {
    const el = e.target;
    if (!el.classList.contains('tick')) return;
    if (el.dataset.med) Pages.meds.toggle(el.dataset.med, el.dataset.time);
    const todo = el.closest('[data-todo]');
    if (todo) Pages.todo.toggle(todo.dataset.todo);
    const chore = el.closest('[data-chore]');
    if (chore) Pages.chores.done(chore.dataset.chore);
    setTimeout(render, todo || chore ? 250 : 0);
  });
  $('[data-page="today"]').addEventListener('click', (e) => {
    const h = e.target.closest('[data-habit]');
    if (h) { Pages.habits.toggle(h.dataset.habit); render(); return; }
    const go = e.target.closest('[data-go]');
    if (go) location.hash = go.dataset.go;
  });

  Pages.today = { render };
})();
