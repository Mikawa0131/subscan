'use strict';

// ===================== 予定（カレンダー） =====================
(() => {
  const KEY = 'kurashi-events-v1';

  // event = { id, title, date: 'YYYY-MM-DD', time: 'HH:MM'|'', end: 'HH:MM'|'', place, memo }
  let events = readStore(KEY, []);
  if (!Array.isArray(events)) events = [];
  const save = () => writeStore(KEY, events);

  const t0 = today();
  let cursor = { y: t0.getFullYear(), m: t0.getMonth() };
  let selected = toISO(t0);
  let editingId = null;
  const form = $('#ev-form');

  const byTime = (a, b) => (a.time || '99:99').localeCompare(b.time || '99:99') || a.title.localeCompare(b.title, 'ja');
  const on = (iso) => events.filter((e) => e.date === iso).sort(byTime);
  const timeText = (e) => (e.time ? `${e.time}${e.end ? `〜${e.end}` : ''}` : '終日');
  // その日の支払い（支払いタブ）
  const paysOn = (iso) => {
    const d = parseDate(iso);
    return subs.filter((s) => s.active).filter((s) => datesInMonth(s, d.getFullYear(), d.getMonth()).some((x) => toISO(x) === iso));
  };

  function itemHTML(e, { showDate = false } = {}) {
    return `<li data-id="${e.id}" class="${e.id === editingId ? 'editing' : ''}">
      <span class="ev-time">${showDate ? `${fmtDate(parseDate(e.date))} ` : ''}${timeText(e)}</span>
      <span class="ev-title">${esc(e.title)}${e.place ? ` <span class="note">📍${esc(e.place)}</span>` : ''}${e.memo ? `<span class="note ev-memo">${esc(e.memo)}</span>` : ''}</span>
    </li>`;
  }

  function renderCalendar() {
    const { y, m } = cursor;
    $('#ev-month').textContent = `${y}年${m + 1}月`;
    const first = new Date(y, m, 1);
    const start = addDays(first, -first.getDay());
    const todayIso = toISO(today());
    const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
    // 最終週がまるごと翌月なら省く
    const weeks = cells[35].getMonth() !== m ? 5 : 6;
    $('#ev-cal').innerHTML = cells.slice(0, weeks * 7).map((d) => {
      const iso = toISO(d);
      const n = on(iso).length;
      const todos = Pages.todo.dueOn(iso).length;
      const pays = paysOn(iso).length;
      return `<button class="cal-day ${d.getMonth() !== m ? 'other' : ''} ${iso === todayIso ? 'is-today' : ''} ${iso === selected ? 'sel' : ''} ${d.getDay() === 0 ? 'sun' : d.getDay() === 6 ? 'sat' : ''}"
        data-iso="${iso}" aria-label="${d.getMonth() + 1}月${d.getDate()}日 予定${n}件">
        <span class="num">${d.getDate()}</span>
        <span class="marks">${n ? `<i class="m-ev">${n > 1 ? n : '●'}</i>` : ''}${todos ? '<i class="m-td">✓</i>' : ''}${pays ? '<i class="m-pay">¥</i>' : ''}</span>
      </button>`;
    }).join('');
  }

  function renderDay() {
    const d = parseDate(selected);
    $('#ev-day-title').textContent = `${d.getMonth() + 1}月${d.getDate()}日(${WEEKDAY[d.getDay()]})`;
    const list = on(selected);
    const todos = Pages.todo.dueOn(selected);
    const pays = paysOn(selected);
    $('#ev-day-list').innerHTML =
      list.map((e) => itemHTML(e)).join('')
      + todos.map((x) => `<li class="ro"><span class="ev-time">ToDo</span><span class="ev-title">${esc(x.title)}</span></li>`).join('')
      + pays.map((s) => `<li class="ro"><span class="ev-time">支払い</span><span class="ev-title">${esc(s.name)} <span class="note">${amt(s)}</span></span></li>`).join('')
      || '<li class="empty">予定はありません</li>';
    if (!editingId) form.elements.date.value = selected;
  }

  function renderUpcoming() {
    const todayIso = toISO(today());
    const list = events.filter((e) => e.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date) || byTime(a, b)).slice(0, 15);
    $('#ev-upcoming').innerHTML = list.length
      ? list.map((e) => itemHTML(e, { showDate: true })).join('')
      : '<li class="empty">これからの予定はありません</li>';
  }

  function render() {
    renderCalendar();
    renderDay();
    renderUpcoming();
  }

  function resetForm() {
    form.reset();
    editingId = null;
    form.elements.date.value = selected;
    $('#ev-submit').textContent = '追加';
    $('#ev-cancel').hidden = true;
    $('#ev-delete').hidden = true;
  }

  function startEdit(id) {
    const e = events.find((x) => x.id === id);
    if (!e) return;
    editingId = id;
    for (const k of ['title', 'date', 'time', 'end', 'place', 'memo']) form.elements[k].value = e[k] || '';
    $('#ev-submit').textContent = '更新';
    $('#ev-cancel').hidden = false;
    $('#ev-delete').hidden = false;
    render();
    form.elements.title.focus();
  }

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = form.elements;
    const data = {
      id: editingId || uid(),
      title: f.title.value.trim(),
      date: f.date.value,
      time: f.time.value,
      end: f.time.value ? f.end.value : '',
      place: f.place.value.trim(),
      memo: f.memo.value.trim(),
    };
    if (!data.title || !data.date) return;
    const i = events.findIndex((x) => x.id === data.id);
    if (i >= 0) events[i] = data; else events.push(data);
    save();
    selected = data.date;
    const d = parseDate(data.date);
    cursor = { y: d.getFullYear(), m: d.getMonth() };
    toast(i >= 0 ? '予定を更新しました' : `${fmtDate(d)} に「${data.title}」を追加しました`);
    resetForm();
    render();
  });
  $('#ev-cancel').addEventListener('click', () => { resetForm(); render(); });
  $('#ev-delete').addEventListener('click', () => {
    const e = events.find((x) => x.id === editingId);
    if (!e || !confirm(`「${e.title}」を削除しますか？`)) return;
    events = events.filter((x) => x.id !== e.id);
    save();
    resetForm();
    render();
  });

  $('#ev-cal').addEventListener('click', (e) => {
    const b = e.target.closest('.cal-day[data-iso]');
    if (!b) return;
    selected = b.dataset.iso;
    const d = parseDate(selected);
    if (d.getMonth() !== cursor.m) cursor = { y: d.getFullYear(), m: d.getMonth() };
    if (editingId) resetForm();
    render();
  });
  const editFromList = (e) => {
    const li = e.target.closest('li[data-id]');
    if (li) startEdit(li.dataset.id);
  };
  $('#ev-day-list').addEventListener('click', editFromList);
  $('#ev-upcoming').addEventListener('click', editFromList);

  const move = (n) => {
    const d = new Date(cursor.y, cursor.m + n, 1);
    cursor = { y: d.getFullYear(), m: d.getMonth() };
    render();
  };
  $('#ev-prev').addEventListener('click', () => move(-1));
  $('#ev-next').addEventListener('click', () => move(1));
  $('#ev-today').addEventListener('click', () => {
    const t = today();
    cursor = { y: t.getFullYear(), m: t.getMonth() };
    selected = toISO(t);
    resetForm();
    render();
  });

  // 今日の予定を1日1回通知
  function notify() {
    const iso = toISO(today());
    const list = on(iso);
    if (!list.length) return;
    notifyOnce(`ev|${iso}`, `📅 今日の予定 ${list.length}件`, list.map((e) => `${timeText(e)} ${e.title}`).join('\n'));
  }

  resetForm();
  Pages.events = {
    render,
    add: (fields) => {
      const e = { id: uid(), title: '', date: toISO(today()), time: '', end: '', place: '', memo: '', ...fields };
      events.push(e);
      save();
      return e;
    },
    all: () => events,
    edit: (id) => { const e = events.find((x) => x.id === id); if (!e) return; Pages.events.open(e.date); startEdit(id); },
    notify,
    on,
    timeText,
    inRange: (fromIso, toIso) => events.filter((e) => e.date >= fromIso && e.date <= toIso).length,
    open: (iso) => { selected = iso; const d = parseDate(iso); cursor = { y: d.getFullYear(), m: d.getMonth() }; },
  };
})();
