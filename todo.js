'use strict';

// ===================== ToDo =====================
(() => {
  const KEY = 'kurashi-todos-v1';
  const REPEAT_LABEL = { daily: '毎日', weekly: '毎週', monthly: '毎月' };

  // todo = { id, title, due: 'YYYY-MM-DD'|'', repeat: ''|'daily'|'weekly'|'monthly', high, done, doneAt, created }
  let todos = readStore(KEY, []);
  if (!Array.isArray(todos)) todos = [];
  const save = () => writeStore(KEY, todos);

  // 完了した日の記録（振り返り用）{ 'YYYY-MM-DD': 件数 }
  const LOG_KEY = 'kurashi-todo-log-v1';
  let log = readStore(LOG_KEY, {});
  if (!log || typeof log !== 'object' || Array.isArray(log)) log = {};
  const bump = (n) => {
    const k = toISO(today());
    log[k] = Math.max(0, (log[k] || 0) + n);
    if (!log[k]) delete log[k];
    writeStore(LOG_KEY, log);
  };

  let filter = 'today';
  let editingId = null;
  const form = $('#td-form');

  const todayISO = () => toISO(today());
  const isOpenToday = (t) => !t.done && (!t.due || t.due <= todayISO());

  // 繰り返しの次の期限（今日より後になるまで進める）
  function nextDue(t) {
    const step = (d) => (t.repeat === 'daily' ? addDays(d, 1) : t.repeat === 'weekly' ? addDays(d, 7) : addMonths(d, 1));
    let d = step(t.due ? parseDate(t.due) : today());
    while (d <= today()) d = step(d);
    return toISO(d);
  }

  function dueLabel(t) {
    if (!t.due) return '';
    const days = daysBetween(today(), parseDate(t.due));
    if (t.done) return `<span class="due">${fmtDate(parseDate(t.due))}</span>`;
    if (days < 0) return `<span class="due overdue">期限切れ ${fmtDate(parseDate(t.due))}</span>`;
    if (days === 0) return '<span class="due today">今日</span>';
    if (days === 1) return '<span class="due">明日</span>';
    return `<span class="due">${fmtDate(parseDate(t.due))}</span>`;
  }

  function sorted(list) {
    return [...list].sort((a, b) =>
      (a.done - b.done)
      || (b.high ? 1 : 0) - (a.high ? 1 : 0)
      || (a.due || '9999').localeCompare(b.due || '9999')
      || (a.created || 0) - (b.created || 0));
  }

  function itemHTML(t) {
    return `<li class="${t.done ? 'done' : ''} ${t.id === editingId ? 'editing' : ''}" data-id="${t.id}">
      <input type="checkbox" class="tick" ${t.done ? 'checked' : ''} aria-label="完了" />
      <span class="td-title" title="クリックで編集">${t.high ? '<b class="up">!</b> ' : ''}${esc(t.title)}</span>
      <span class="td-meta">${dueLabel(t)}${t.repeat ? `<span class="due">🔁 ${REPEAT_LABEL[t.repeat]}</span>` : ''}</span>
      <button class="mini danger" data-del aria-label="削除">×</button>
    </li>`;
  }

  function render() {
    const counts = {
      today: todos.filter(isOpenToday).length,
      later: todos.filter((t) => !t.done && t.due > todayISO()).length,
      all: todos.filter((t) => !t.done).length,
      done: todos.filter((t) => t.done).length,
    };
    const labels = { today: '今日まで', later: '予定', all: 'すべて', done: '完了' };
    document.querySelectorAll('#td-tabs [data-f]').forEach((b) => {
      b.setAttribute('aria-selected', String(b.dataset.f === filter));
      b.textContent = `${labels[b.dataset.f]}${counts[b.dataset.f] ? ` ${counts[b.dataset.f]}` : ''}`;
    });
    $('#td-clear').hidden = filter !== 'done' || !counts.done;

    const pick = {
      today: isOpenToday,
      later: (t) => !t.done && t.due > todayISO(),
      all: (t) => !t.done,
      done: (t) => t.done,
    }[filter];
    const list = sorted(todos.filter(pick));
    const empty = {
      today: '今日やることはありません 🎉', later: '先の予定はありません', all: 'やることはありません', done: '完了したものはまだありません',
    }[filter];
    $('#td-list').innerHTML = list.length ? list.map(itemHTML).join('') : `<li class="empty">${empty}</li>`;
  }

  function add(title, due = '') {
    todos.push({ id: uid(), title, due, repeat: '', high: false, done: false, created: Date.now() });
    save();
  }

  // 完了/未完了の切り替え。繰り返しなら期限を次に進めて未完了のまま残す
  function toggle(id) {
    const t = todos.find((x) => x.id === id);
    if (!t) return;
    if (!t.done && t.repeat) {
      t.due = nextDue(t);
      t.lastDone = todayISO();
      bump(1);
      toast(`「${t.title}」完了！ 次は ${fmtDate(parseDate(t.due))}`);
    } else {
      t.done = !t.done;
      // 今日完了したものを戻したときだけ記録を減らす
      if (!t.done && t.doneAt && toISO(new Date(t.doneAt)) === todayISO()) bump(-1);
      if (t.done) bump(1);
      t.doneAt = t.done ? Date.now() : null;
    }
    save();
  }

  // 期限が今日まで（期限切れ含む）のものを1日1回通知
  function notify() {
    const due = todos.filter((t) => !t.done && t.due && t.due <= todayISO());
    if (!due.length) return;
    const overdue = due.filter((t) => t.due < todayISO()).length;
    notifyOnce(`todo|${todayISO()}`, `✅ 今日のToDo ${due.length}件${overdue ? `（期限切れ ${overdue}件）` : ''}`,
      due.slice(0, 5).map((t) => `・${t.title}`).join('\n'));
  }

  function resetForm() {
    form.reset();
    editingId = null;
    $('#td-submit').textContent = '追加';
    $('#td-cancel').hidden = true;
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements;
    const title = f.title.value.trim();
    if (!title) return;
    const t = editingId && todos.find((x) => x.id === editingId);
    if (t) {
      Object.assign(t, { title, due: f.due.value, repeat: f.repeat.value, high: f.high.checked });
      if (t.repeat && !t.due) t.due = todayISO();
    } else {
      todos.push({
        id: uid(), title, due: f.repeat.value && !f.due.value ? todayISO() : f.due.value,
        repeat: f.repeat.value, high: f.high.checked, done: false, created: Date.now(),
      });
    }
    save();
    resetForm();
    render();
    f.title.focus();
  });
  $('#td-cancel').addEventListener('click', () => { resetForm(); render(); });

  $('#td-list').addEventListener('click', (e) => {
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    const id = li.dataset.id;
    if (e.target.classList.contains('tick')) { toggle(id); render(); return; }
    if (e.target.closest('[data-del]')) {
      const t = todos.find((x) => x.id === id);
      if (t && confirm(`「${t.title}」を削除しますか？`)) {
        todos = todos.filter((x) => x.id !== id);
        if (editingId === id) resetForm();
        save();
        render();
      }
      return;
    }
    if (e.target.closest('.td-title')) {
      const t = todos.find((x) => x.id === id);
      editingId = id;
      const f = form.elements;
      f.title.value = t.title;
      f.due.value = t.due || '';
      f.repeat.value = t.repeat || '';
      f.high.checked = !!t.high;
      $('#td-submit').textContent = '更新';
      $('#td-cancel').hidden = false;
      render();
      f.title.focus();
    }
  });

  $('#td-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-f]');
    if (!b) return;
    filter = b.dataset.f;
    render();
  });
  $('#td-clear').addEventListener('click', () => {
    const n = todos.filter((t) => t.done).length;
    if (!confirm(`完了した${n}件を削除しますか？`)) return;
    todos = todos.filter((t) => !t.done);
    save();
    render();
  });

  Pages.todo = {
    render,
    todayItems: () => sorted(todos.filter(isOpenToday)),
    doneToday: () => todos.filter((t) => (t.done && t.doneAt && toISO(new Date(t.doneAt)) === todayISO()) || t.lastDone === todayISO()).length,
    add,
    toggle,
    notify,
    all: () => todos,
    // 指定日より前に完了したものを消す（dry なら数えるだけ）
    removeDoneBefore: (iso, dry = false) => {
      const old = todos.filter((t) => t.done && t.doneAt && toISO(new Date(t.doneAt)) < iso);
      if (!dry && old.length) { todos = todos.filter((t) => !old.includes(t)); save(); }
      return old.length;
    },
    addFull: (fields) => {
      const t = { id: uid(), title: '', due: '', repeat: '', high: false, done: false, created: Date.now(), ...fields };
      todos.push(t);
      save();
      return t;
    },
    showAll: () => { filter = 'all'; },
    dueOn: (iso) => todos.filter((t) => !t.done && t.due === iso),
    log: () => log,
  };
})();
