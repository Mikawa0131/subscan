'use strict';

// ===================== メモ・日記 =====================
(() => {
  const KEY = 'kurashi-notes-v1';

  // note = { id, title, body, tags: [], pinned, diary: 'YYYY-MM-DD'|null, created, updated }
  let notes = readStore(KEY, []);
  if (!Array.isArray(notes)) notes = [];
  let currentId = null;
  let saveTimer = null;

  const saveNow = () => { writeStore(KEY, notes); $('#nt-status').textContent = '保存しました'; };
  const saveSoon = () => {
    $('#nt-status').textContent = '保存中…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 400);
  };
  const current = () => notes.find((n) => n.id === currentId);

  const titleOf = (n) => n.title.trim() || (n.body.trim().split('\n')[0] || '').slice(0, 40) || '無題';
  const snippet = (n) => {
    const lines = n.body.trim().split('\n').filter(Boolean);
    return (n.title.trim() ? lines[0] : lines[1]) || '';
  };
  function when(ms) {
    const d = new Date(ms);
    const days = daysBetween(new Date(d.getFullYear(), d.getMonth(), d.getDate()), today());
    if (days === 0) return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (days === 1) return '昨日';
    return `${d.getMonth() + 1}/${d.getDate()}`;
  }
  const parseTags = (s) => [...new Set(s.split(/[\s,、]+/).map((x) => x.replace(/^#/, '').trim()).filter(Boolean))];

  function matches(n, q) {
    if (!q) return true;
    return q.split(/\s+/).filter(Boolean).every((w) => {
      if (w.startsWith('#')) return n.tags.some((t) => t === w.slice(1));
      const lw = w.toLowerCase();
      return n.title.toLowerCase().includes(lw) || n.body.toLowerCase().includes(lw)
        || n.tags.some((t) => t.toLowerCase().includes(lw));
    });
  }

  const ordered = () => [...notes].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updated - a.updated);

  function renderList() {
    const q = $('#nt-search').value.trim();
    const list = ordered().filter((n) => matches(n, q));
    $('#nt-list').innerHTML = list.length
      ? list.map((n) => `
        <li class="${n.id === currentId ? 'active' : ''}" data-id="${n.id}">
          <div class="nt-li-title">${n.pinned ? '📌 ' : ''}${n.diary ? '📔 ' : ''}${esc(titleOf(n))}${n.photos?.length ? ` <span class="note">📷${n.photos.length}</span>` : ''}</div>
          <div class="nt-li-sub"><span>${when(n.updated)}</span> ${esc(snippet(n)).slice(0, 60)}</div>
          ${n.tags.length ? `<div class="nt-li-tags">${n.tags.map((t) => `<span class="tag gray">#${esc(t)}</span>`).join('')}</div>` : ''}
        </li>`).join('')
      : `<li class="empty">${q ? '見つかりませんでした' : 'メモはまだありません'}</li>`;
  }

  function renderEditor() {
    const n = current();
    $('#nt-empty').hidden = !!n;
    $('#nt-form').hidden = !n;
    if (!n) return;
    // 入力中の欄は書き換えない（カーソルが飛ばないように）
    if (document.activeElement !== $('#nt-title')) $('#nt-title').value = n.title;
    if (document.activeElement !== $('#nt-tags')) $('#nt-tags').value = n.tags.join(' ');
    if (document.activeElement !== $('#nt-body')) $('#nt-body').value = n.body;
    $('#nt-pin').checked = !!n.pinned;
    Pages.photos?.show(n);
  }

  // 「◯年前の今日」の日記（中身があるものだけ。新しい順）
  function onThisDay(iso = toISO(today())) {
    const md = iso.slice(5);
    const y = Number(iso.slice(0, 4));
    return notes
      .filter((n) => n.diary && n.diary.slice(5) === md && Number(n.diary.slice(0, 4)) < y && (n.body.trim() || n.photos?.length))
      .sort((a, b) => b.diary.localeCompare(a.diary))
      .map((n) => ({ id: n.id, years: y - Number(n.diary.slice(0, 4)), snippet: n.body.trim().replace(/\s+/g, ' ').slice(0, 60), photos: n.photos?.length || 0 }));
  }
  const memoriesHTML = () => onThisDay().map((m) => `
    <button type="button" class="memory" data-note="${m.id}">
      <span class="mem-head">📅 ${m.years}年前の今日${m.photos ? ` 📷${m.photos}` : ''}</span>
      <span class="mem-body">${esc(m.snippet) || '（写真のみ）'}</span>
    </button>`).join('');

  function render() {
    renderList();
    renderEditor();
    $('#nt-memories').innerHTML = memoriesHTML();
  }
  $('#nt-memories').addEventListener('click', (e) => {
    const b = e.target.closest('[data-note]');
    if (b) open(b.dataset.note);
  });

  function open(id) {
    // 編集欄にフォーカスがあると中身が入れ替わらないので外す
    if ($('#nt-form').contains(document.activeElement)) document.activeElement.blur();
    currentId = id;
    $('#nt-status').textContent = '';
    render();
  }

  function create(fields = {}) {
    const n = { id: uid(), title: '', body: '', tags: [], pinned: false, diary: null, created: Date.now(), updated: Date.now(), ...fields };
    notes.push(n);
    saveNow();
    $('#nt-status').textContent = '';
    $('#nt-search').value = '';
    open(n.id);
    return n;
  }

  function openDiary() {
    const iso = toISO(today());
    const found = notes.find((n) => n.diary === iso);
    if (found) { open(found.id); } else {
      const d = today();
      create({ title: `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}(${WEEKDAY[d.getDay()]}) の日記`, diary: iso, tags: ['日記'] });
    }
    $('#nt-body').focus();
  }

  // 入力のたびに自動保存
  const bind = (sel, apply) => $(sel).addEventListener('input', (e) => {
    const n = current();
    if (!n) return;
    apply(n, e.target);
    n.updated = Date.now();
    saveSoon();
    renderList();
  });
  bind('#nt-title', (n, el) => { n.title = el.value; });
  bind('#nt-body', (n, el) => { n.body = el.value; });
  bind('#nt-tags', (n, el) => { n.tags = parseTags(el.value); });
  $('#nt-pin').addEventListener('change', (e) => {
    const n = current();
    if (!n) return;
    n.pinned = e.target.checked;
    saveNow();
    renderList();
  });

  $('#nt-list').addEventListener('click', (e) => {
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    open(li.dataset.id);
    if (window.matchMedia('(max-width: 760px)').matches) $('#nt-editor').scrollIntoView({ behavior: 'smooth' });
  });
  $('#nt-search').addEventListener('input', renderList);
  $('#nt-new').addEventListener('click', () => { create(); $('#nt-title').focus(); });
  $('#nt-diary').addEventListener('click', openDiary);
  $('#nt-delete').addEventListener('click', async () => {
    const n = current();
    if (!n || !await ask(`「${titleOf(n)}」を削除しますか？`)) return;
    Pages.photos?.removeAll(n.photos || []);
    notes = notes.filter((x) => x.id !== n.id);
    currentId = null;
    saveNow();
    render();
  });
  // 閉じる直前に未保存分を書き込む
  window.addEventListener('pagehide', () => { if (saveTimer) { clearTimeout(saveTimer); writeStore(KEY, notes); } });

  Pages.notes = {
    render,
    open,
    create,
    all: () => notes,
    current,
    onThisDay,
    memoriesHTML,
    // 今開いているメモの写真の並びを書き換える
    setPhotos: (ids) => {
      const n = current();
      if (!n) return;
      n.photos = ids;
      n.updated = Date.now();
      saveNow();
      renderList();
    },
    openDiary,
    // 期間内に書いた（作った）メモと日記の数
    countBetween: (fromIso, toIso) => {
      const inR = (n) => { const iso = toISO(new Date(n.created)); return iso >= fromIso && iso <= toIso; };
      return { notes: notes.filter((n) => !n.diary && inR(n)).length, diary: notes.filter((n) => n.diary && n.diary >= fromIso && n.diary <= toIso && n.body.trim()).length };
    },
    recent: (n = 3) => ordered().slice(0, n).map((x) => ({ id: x.id, title: titleOf(x), when: when(x.updated), diary: !!x.diary })),
  };
})();
