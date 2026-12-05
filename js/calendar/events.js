'use strict';

// ===================== 予定（カレンダー） =====================
(() => {
  const KEY = 'kurashi-events-v1';
  const REPEAT_LABEL = { daily: '毎日', weekly: '毎週', biweekly: '隔週', monthly: '毎月', yearly: '毎年' };

  // event = { id, title, date: 'YYYY-MM-DD'（初回）, time, end, place, memo,
  //           repeat: ''|'daily'|'weekly'|'biweekly'|'monthly'|'yearly', until: 'YYYY-MM-DD'|'', skip: ['YYYY-MM-DD'],
  //           kind: ''|'anniv'（記念日）, noYear: 記念日で年が不明 }
  let events = readStore(KEY, []);
  if (!Array.isArray(events)) events = [];
  const save = () => writeStore(KEY, events);

  const t0 = today();
  let cursor = { y: t0.getFullYear(), m: t0.getMonth() };
  let selected = toISO(t0);
  let editingId = null;
  let editingIso = null; // 繰り返し予定のうち、どの日から編集を始めたか
  const form = $('#ev-form');

  const lastDay = (y, m) => new Date(y, m + 1, 0).getDate();
  // その日に予定があるか（繰り返し・除外日・終了日を考える）
  function occursOn(e, iso) {
    if (e.skip && e.skip.includes(iso)) return false;
    if (!e.repeat) return e.date === iso;
    if (iso < e.date || (e.until && iso > e.until)) return false;
    const s = parseDate(e.date), d = parseDate(iso);
    switch (e.repeat) {
      case 'daily': return true;
      case 'weekly': return daysBetween(s, d) % 7 === 0;
      case 'biweekly': return daysBetween(s, d) % 14 === 0;
      case 'monthly': return d.getDate() === Math.min(s.getDate(), lastDay(d.getFullYear(), d.getMonth()));
      case 'yearly': return d.getMonth() === s.getMonth() && d.getDate() === Math.min(s.getDate(), lastDay(d.getFullYear(), d.getMonth()));
      default: return false;
    }
  }
  // 今日以降で次に来る日（なければ null）。最大2年先まで探す
  function nextOccurrence(e, fromIso = toISO(today())) {
    if (!e.repeat) return e.date >= fromIso ? e.date : null;
    if (e.repeat === 'yearly') {
      const s = parseDate(e.date), f = parseDate(fromIso);
      for (let y = Math.max(f.getFullYear(), s.getFullYear()); y <= f.getFullYear() + 2; y++) {
        const iso = toISO(new Date(y, s.getMonth(), Math.min(s.getDate(), lastDay(y, s.getMonth()))));
        if (iso >= fromIso && occursOn(e, iso)) return iso;
      }
      return null;
    }
    for (let d = parseDate(fromIso > e.date ? fromIso : e.date), i = 0; i < 800; i++, d = addDays(d, 1)) {
      const iso = toISO(d);
      if (e.until && iso > e.until) return null;
      if (occursOn(e, iso)) return iso;
    }
    return null;
  }

  const byTime = (a, b) => (a.time || '99:99').localeCompare(b.time || '99:99') || a.title.localeCompare(b.title, 'ja');
  const on = (iso) => events.filter((e) => occursOn(e, iso)).sort(byTime);
  const timeText = (e) => (e.kind === 'anniv' ? '記念日' : e.time ? `${e.time}${e.end ? `〜${e.end}` : ''}` : '終日');
  // 記念日の「◯歳」「◯周年」
  function annivLabel(e, iso) {
    if (e.kind !== 'anniv' || e.noYear) return '';
    const n = parseDate(iso).getFullYear() - parseDate(e.date).getFullYear();
    if (n <= 0) return '';
    return /誕生日|生まれ/.test(e.title) ? `${n}歳` : `${n}周年`;
  }
  const titleOf = (e, iso) => `${e.kind === 'anniv' ? '🎂 ' : ''}${e.title}${annivLabel(e, iso) ? `（${annivLabel(e, iso)}）` : ''}`;

  // その日の支払い（支払いタブ）
  const paysOn = (iso) => {
    const d = parseDate(iso);
    return subs.filter((s) => s.active).filter((s) => datesInMonth(s, d.getFullYear(), d.getMonth()).some((x) => toISO(x) === iso));
  };

  function itemHTML(e, iso, { showDate = false } = {}) {
    return `<li data-id="${e.id}" data-iso="${iso}" class="${e.id === editingId ? 'editing' : ''}">
      <span class="ev-time">${showDate ? `${fmtDate(parseDate(iso))} ` : ''}${timeText(e)}</span>
      <span class="ev-title">${esc(titleOf(e, iso))}${e.repeat && e.kind !== 'anniv' ? ` <span class="note">🔁${REPEAT_LABEL[e.repeat]}</span>` : ''}${e.place ? ` <span class="note">📍${esc(e.place)}</span>` : ''}${e.memo ? `<span class="note ev-memo">${esc(e.memo)}</span>` : ''}</span>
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
      const list = on(iso);
      const n = list.filter((e) => e.kind !== 'anniv').length;
      const anniv = list.length - n;
      const todos = Pages.todo.dueOn(iso).length;
      const pays = paysOn(iso).length;
      const exp = Pages.expiry ? Pages.expiry.on(iso).length : 0;
      return `<button class="cal-day ${d.getMonth() !== m ? 'other' : ''} ${iso === todayIso ? 'is-today' : ''} ${iso === selected ? 'sel' : ''} ${d.getDay() === 0 ? 'sun' : d.getDay() === 6 ? 'sat' : ''}"
        data-iso="${iso}" aria-label="${d.getMonth() + 1}月${d.getDate()}日 予定${list.length}件">
        <span class="num">${d.getDate()}</span>
        <span class="marks">${n ? `<i class="m-ev">${n > 1 ? n : '●'}</i>` : ''}${anniv ? '<i>🎂</i>' : ''}${todos ? '<i class="m-td">✓</i>' : ''}${pays ? '<i class="m-pay">¥</i>' : ''}${exp ? '<i>⏳</i>' : ''}</span>
      </button>`;
    }).join('');
  }

  function renderDay() {
    const d = parseDate(selected);
    $('#ev-day-title').textContent = `${d.getMonth() + 1}月${d.getDate()}日(${WEEKDAY[d.getDay()]})`;
    const list = on(selected);
    const todos = Pages.todo.dueOn(selected);
    const pays = paysOn(selected);
    const exps = Pages.expiry ? Pages.expiry.on(selected) : [];
    $('#ev-day-list').innerHTML =
      list.map((e) => itemHTML(e, selected)).join('')
      + todos.map((x) => `<li class="ro"><span class="ev-time">ToDo</span><span class="ev-title">${esc(x.title)}</span></li>`).join('')
      + pays.map((s) => `<li class="ro"><span class="ev-time">支払い</span><span class="ev-title">${esc(s.name)} <span class="note">${amt(s)}</span></span></li>`).join('')
      + exps.map((x) => `<li class="ro"><span class="ev-time">期限</span><span class="ev-title">⏳ ${esc(x.name)}</span></li>`).join('')
      || '<li class="empty">予定はありません</li>';
    if (!editingId) form.elements.date.value = selected;
  }

  // 今日から90日先までの予定（繰り返しは日ごとに展開）
  function upcoming(days = 90, limit = 15) {
    const out = [];
    for (let i = 0; i < days && out.length < limit; i++) {
      const iso = toISO(addDays(today(), i));
      on(iso).forEach((e) => out.push({ e, iso }));
    }
    return out.slice(0, limit);
  }
  function renderUpcoming() {
    const list = upcoming();
    $('#ev-upcoming').innerHTML = list.length
      ? list.map(({ e, iso }) => itemHTML(e, iso, { showDate: true })).join('')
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
    editingIso = null;
    form.elements.date.value = selected;
    $('#ev-submit').textContent = '追加';
    $('#ev-cancel').hidden = true;
    $('#ev-delete').hidden = true;
    $('#ev-skip').hidden = true;
    $('#ev-until-wrap').hidden = true;
  }

  function startEdit(id, iso) {
    const e = events.find((x) => x.id === id);
    if (!e) return;
    // 記念日は記念日のページで編集
    if (e.kind === 'anniv') { location.hash = '#anniv'; Pages.anniv?.edit(id); return; }
    editingId = id;
    editingIso = iso || e.date;
    for (const k of ['title', 'date', 'time', 'end', 'place', 'memo', 'repeat', 'until']) form.elements[k].value = e[k] || '';
    $('#ev-submit').textContent = e.repeat ? '更新（すべての回）' : '更新';
    $('#ev-cancel').hidden = false;
    $('#ev-delete').hidden = false;
    $('#ev-skip').hidden = !e.repeat;
    $('#ev-skip').textContent = `${fmtDate(parseDate(editingIso))} だけ削除`;
    $('#ev-until-wrap').hidden = !e.repeat;
    render();
    form.elements.title.focus();
  }

  form.elements.repeat.addEventListener('change', (e) => { $('#ev-until-wrap').hidden = !e.target.value; });

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = form.elements;
    const prev = events.find((x) => x.id === editingId);
    const data = {
      ...(prev || {}),
      id: editingId || uid(),
      title: f.title.value.trim(),
      date: f.date.value,
      time: f.time.value,
      end: f.time.value ? f.end.value : '',
      place: f.place.value.trim(),
      memo: f.memo.value.trim(),
      repeat: f.repeat.value,
      until: f.repeat.value ? f.until.value : '',
    };
    if (!data.repeat) delete data.skip;
    if (!data.title || !data.date) return;
    const i = events.findIndex((x) => x.id === data.id);
    if (i >= 0) events[i] = data; else events.push(data);
    save();
    selected = data.date;
    const d = parseDate(data.date);
    cursor = { y: d.getFullYear(), m: d.getMonth() };
    toast(i >= 0 ? '予定を更新しました' : `${fmtDate(d)} に「${data.title}」を追加しました${data.repeat ? `（${REPEAT_LABEL[data.repeat]}）` : ''}`);
    resetForm();
    render();
  });
  $('#ev-cancel').addEventListener('click', () => { resetForm(); render(); });
  $('#ev-delete').addEventListener('click', async () => {
    const e = events.find((x) => x.id === editingId);
    if (!e || !await ask(`「${e.title}」を${e.repeat ? 'すべての回' : ''}削除しますか？`)) return;
    events = events.filter((x) => x.id !== e.id);
    save();
    resetForm();
    render();
  });
  // 繰り返し予定のうち、1回だけ休む
  $('#ev-skip').addEventListener('click', () => {
    const e = events.find((x) => x.id === editingId);
    if (!e || !editingIso) return;
    e.skip = [...new Set([...(e.skip || []), editingIso])];
    save();
    toast(`${fmtDate(parseDate(editingIso))} の「${e.title}」を削除しました`);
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
    if (li) startEdit(li.dataset.id, li.dataset.iso);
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
    const list = on(iso).filter((e) => e.kind !== 'anniv');
    if (!list.length) return;
    notifyOnce(`ev|${iso}`, `📅 今日の予定 ${list.length}件`, list.map((e) => `${timeText(e)} ${e.title}`).join('\n'));
  }

  resetForm();
  Pages.events = {
    render,
    add: (fields) => {
      const e = { id: uid(), title: '', date: toISO(today()), time: '', end: '', place: '', memo: '', repeat: '', until: '', ...fields };
      events.push(e);
      save();
      return e;
    },
    update: (id, fields) => { const e = events.find((x) => x.id === id); if (e) { Object.assign(e, fields); save(); } return e; },
    remove: (id) => { events = events.filter((x) => x.id !== id); save(); },
    all: () => events,
    edit: (id) => { const e = events.find((x) => x.id === id); if (!e) return; Pages.events.open(nextOccurrence(e) || e.date); startEdit(id); },
    notify,
    on,
    occursOn,
    nextOccurrence,
    upcoming,
    timeText,
    titleOf,
    annivLabel,
    REPEAT_LABEL,
    // 期間内の予定の回数（繰り返しは回数分。記念日は除く）
    inRange: (fromIso, toIso) => {
      let n = 0;
      for (let d = parseDate(fromIso); toISO(d) <= toIso; d = addDays(d, 1)) n += on(toISO(d)).filter((e) => e.kind !== 'anniv').length;
      return n;
    },
    open: (iso) => { selected = iso; const d = parseDate(iso); cursor = { y: d.getFullYear(), m: d.getMonth() }; },
  };
})();
