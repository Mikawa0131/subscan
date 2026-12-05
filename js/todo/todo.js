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
      <span class="td-title" title="クリックで編集">${t.high ? '<b class="up">!</b> ' : ''}${esc(t.title)}${t.project && !projectFilter ? ` <span class="tag gray">${esc(t.project)}</span>` : ''}</span>
      <span class="td-meta">${dueLabel(t)}${t.repeat ? `<span class="due">🔁 ${REPEAT_LABEL[t.repeat]}</span>` : ''}
        <button class="mini sub-toggle" data-expand aria-expanded="${expanded.has(t.id)}" aria-label="小さなタスク">${t.subs?.length ? `☑ ${t.subs.filter((s) => s.done).length}/${t.subs.length}` : '＋小タスク'}</button></span>
      <button class="mini danger" data-del aria-label="削除">×</button>
      ${expanded.has(t.id) ? `<ul class="subs">${(t.subs || []).map((s) => `
        <li class="${s.done ? 'done' : ''}" data-sub="${s.id}"><input type="checkbox" class="sub-tick" ${s.done ? 'checked' : ''} aria-label="完了" />
          <span class="td-title">${esc(s.text)}</span><button class="mini danger" data-sub-del aria-label="削除">×</button></li>`).join('')}
        <li class="sub-add"><form class="inline-add" data-sub-form style="margin:0"><input name="text" aria-label="小さなタスクを追加" placeholder="小さなタスクを追加" maxlength="60" required /><button class="ghost mini">追加</button></form></li>
      </ul>` : ''}
    </li>`;
  }
  const expanded = new Set();
  let projectFilter = '';
  const projects = () => [...new Set(todos.filter((t) => t.project && !t.done).map((t) => t.project))].sort((a, b) => a.localeCompare(b, 'ja'));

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
    // プロジェクトの絞り込みと進み具合
    const ps = projects();
    const sel = $('#td-project-filter');
    sel.innerHTML = '<option value="">すべてのプロジェクト</option>' + ps.map((p) => {
      const all = todos.filter((t) => t.project === p);
      return `<option value="${esc(p)}">${esc(p)}（${all.filter((t) => t.done).length}/${all.length}）</option>`;
    }).join('');
    if (projectFilter && !ps.includes(projectFilter)) projectFilter = '';
    sel.value = projectFilter;
    sel.hidden = !ps.length;
    $('#td-projects').innerHTML = ps.map((p) => `<option value="${esc(p)}">`).join('');
    const list = sorted(todos.filter(pick).filter((t) => !projectFilter || t.project === projectFilter));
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
    const project = f.project.value.trim();
    if (t) {
      Object.assign(t, { title, due: f.due.value, repeat: f.repeat.value, high: f.high.checked, project });
      if (t.repeat && !t.due) t.due = todayISO();
    } else {
      todos.push({
        id: uid(), title, due: f.repeat.value && !f.due.value ? todayISO() : f.due.value,
        repeat: f.repeat.value, high: f.high.checked, project, done: false, created: Date.now(),
      });
    }
    save();
    resetForm();
    render();
    f.title.focus();
  });
  $('#td-cancel').addEventListener('click', () => { resetForm(); render(); });

  $('#td-list').addEventListener('click', async (e) => {
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    const id = li.dataset.id;
    const t0 = todos.find((x) => x.id === id);
    if (e.target.closest('[data-expand]')) { if (expanded.has(id)) expanded.delete(id); else expanded.add(id); render(); return; }
    const sub = e.target.closest('[data-sub]');
    if (sub) {
      const s = t0.subs.find((x) => x.id === sub.dataset.sub);
      if (e.target.closest('[data-sub-del]')) t0.subs = t0.subs.filter((x) => x !== s);
      else if (e.target.classList.contains('sub-tick') || e.target.closest('.td-title')) s.done = !s.done;
      else return;
      save();
      render();
      return;
    }
    if (e.target.closest('.subs')) return;
    if (e.target.classList.contains('tick')) { toggle(id); render(); return; }
    if (e.target.closest('[data-del]')) {
      const t = todos.find((x) => x.id === id);
      if (t && await ask(`「${t.title}」を削除しますか？`)) {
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
      f.project.value = t.project || '';
      $('#td-submit').textContent = '更新';
      $('#td-cancel').hidden = false;
      render();
      f.title.focus();
    }
  });

  // 小さなタスクの追加
  $('#td-list').addEventListener('submit', (e) => {
    const f = e.target.closest('[data-sub-form]');
    if (!f) return;
    e.preventDefault();
    const t = todos.find((x) => x.id === f.closest('li[data-id]').dataset.id);
    const text = f.elements.text.value.trim();
    if (!t || !text) return;
    addSub(t, text);
    render();
    $(`#td-list li[data-id="${t.id}"] [data-sub-form] input`)?.focus();
  });
  function addSub(t, text) {
    t.subs = [...(t.subs || []), { id: uid(), text, done: false }];
    save();
  }
  $('#td-project-filter').addEventListener('change', (e) => { projectFilter = e.target.value; render(); });

  // ライフイベントのひな形から、プロジェクトとしてまとめて作る（offset は基準日からの日数）
  function createFromTemplate(project, baseIso, items) {
    const base = parseDate(baseIso);
    const made = items.map(([offset, title, subs]) => {
      // 作った時点で過ぎている期限は「今日」にする（いきなり期限切れにしない）
      const due = offset == null ? '' : toISO(addDays(base, offset));
      const t = { id: uid(), title, due: due && due < todayISO() ? todayISO() : due, repeat: '', high: false, project, done: false, created: Date.now(),
        subs: (subs || []).map((s) => ({ id: uid(), text: s, done: false })) };
      todos.push(t);
      return t;
    });
    save();
    projectFilter = project;
    filter = 'all';
    return made;
  }

  $('#td-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-f]');
    if (!b) return;
    filter = b.dataset.f;
    render();
  });
  $('#td-clear').addEventListener('click', async () => {
    const n = todos.filter((t) => t.done).length;
    if (!await ask(`完了した${n}件を削除しますか？`)) return;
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
    log: () => log, // 完了した日ごとの件数
    addSub: (id, text) => { const t = todos.find((x) => x.id === id); if (t) addSub(t, text); },
    createFromTemplate,
    projects,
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
