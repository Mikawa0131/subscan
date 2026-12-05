'use strict';

// ===================== 読書・映画ログ =====================
(() => {
  const KEY = 'kurashi-media-v1';
  const TYPES = { book: ['📚', '本', '冊'], movie: ['🎬', '映画', '本'], drama: ['📺', 'ドラマ', '作品'], anime: ['🎞️', 'アニメ', '作品'], game: ['🎮', 'ゲーム', '本'], other: ['🎵', 'そのほか', '件'] };
  const STATUS = { want: '気になる', doing: '途中', done: '見た・読んだ' };

  // item = { id, type, title, creator, status, rating, date, review, where, prio, created }
  let items = readStore(KEY, []);
  if (!Array.isArray(items)) items = [];
  const save = () => writeStore(KEY, items);

  const form = $('#mi-form');
  let editingId = null;
  const stars = (n) => (n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '');

  function render() {
    const ft = $('#mi-filter-type').value, fs = $('#mi-filter-status').value;
    const list = items.filter((x) => (!ft || x.type === ft) && (!fs || x.status === fs))
      .sort((a, b) => (a.status === 'doing' ? -1 : 0) - (b.status === 'doing' ? -1 : 0) || (b.date || '').localeCompare(a.date || '') || b.created - a.created);
    $('#mi-title').textContent = `記録 ${items.length}件`;
    // 今年の記録
    const y = String(today().getFullYear());
    const doneThisYear = items.filter((x) => x.status === 'done' && (x.date || '').startsWith(y));
    const byType = Object.keys(TYPES).map((t) => [t, doneThisYear.filter((x) => x.type === t).length]).filter(([, n]) => n);
    const rated = items.filter((x) => x.rating);
    const best = [...doneThisYear].filter((x) => x.rating === 5).slice(0, 3);
    $('#mi-stats').innerHTML = doneThisYear.length
      ? `<b>${y}年</b>：${byType.map(([t, n]) => `${TYPES[t][0]} ${TYPES[t][1]} ${n}${TYPES[t][2]}`).join('・')}
        ${rated.length ? `<span class="note">（平均評価 ${(rated.reduce((a, x) => a + x.rating, 0) / rated.length).toFixed(1)}）</span>` : ''}
        ${best.length ? `<div class="note">今年の★5：${best.map((x) => esc(x.title)).join('、')}</div>` : ''}`
      : '';
    renderQueue(ft);
    $('#mi-list').innerHTML = list.length
      ? list.map((x) => `<article class="rc-card mi-card ${x.status}" data-id="${x.id}" tabindex="0">
          <div class="rc-name">${TYPES[x.type][0]} ${esc(x.title)}</div>
          <div class="rc-meta">${x.creator ? `${esc(x.creator)}・` : ''}${STATUS[x.status]}${x.date ? `・${fmtDate(parseDate(x.date))}` : ''}${x.where ? `・📍${esc(x.where)}` : ''}</div>
          ${x.rating ? `<div class="mi-stars" aria-label="評価${x.rating}">${stars(x.rating)}</div>` : ''}
          ${x.review ? `<div class="note mi-review">${esc(x.review)}</div>` : ''}
        </article>`).join('')
      : '<p class="empty">まだ記録がありません。最近読んだ本や観た映画を残しておきましょう。</p>';
  }

  // ---------- 観たい・読みたいキュー ----------
  const queue = (type = '') => items.filter((x) => x.status === 'want' && (!type || x.type === type))
    .sort((a, b) => (b.prio || 0) - (a.prio || 0) || a.created - b.created);
  function renderQueue(type) {
    const q = queue(type);
    $('#mi-queue').innerHTML = q.length ? `<div class="list-head"><h3>観たい・読みたい ${q.length}件</h3><button type="button" class="ghost" data-q="pick">${lineIcon('dice')}今日なに観る？</button></div>
      <p class="tool-big" id="mi-pick" aria-live="polite"></p>
      <ol class="date-list compact">${q.slice(0, 8).map((x, i) => `<li data-qid="${x.id}"><span class="dl-main">${TYPES[x.type][0]} ${esc(x.title)}${x.where ? ` <span class="note">📍${esc(x.where)}</span>` : ''}</span>
        <span class="dl-when"><span class="actions">${i ? '<button class="mini" data-q="top">↑ いちばん上へ</button>' : ''}<button class="mini" data-q="start">▶ はじめる</button></span></span></li>`).join('')}</ol>
      ${q.length > 8 ? `<p class="note">ほか ${q.length - 8}件</p>` : ''}` : '';
  }
  function toTop(id) {
    const x = items.find((i) => i.id === id);
    if (!x) return;
    x.prio = Math.max(0, ...items.map((i) => i.prio || 0)) + 1;
    save();
  }
  function startItem(id) {
    const x = items.find((i) => i.id === id);
    if (!x) return;
    x.status = 'doing';
    save();
    toast(`${TYPES[x.type][0]} 「${x.title}」を「途中」にしました`);
  }
  // 上にあるものほど選ばれやすい
  function pick(type = '') {
    const q = queue(type);
    if (!q.length) return null;
    const w = q.map((_, i) => q.length - i);
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < q.length; i++) { r -= w[i]; if (r < 0) return q[i]; }
    return q[0];
  }
  $('#mi-queue').addEventListener('click', (e) => {
    const b = e.target.closest('[data-q]');
    if (!b) return;
    const ft = $('#mi-filter-type').value;
    if (b.dataset.q === 'pick') {
      const x = pick(ft);
      if (x) $('#mi-pick').innerHTML = `${TYPES[x.type][0]} ${esc(x.title)} <button type="button" class="mini primary" data-q="start" data-id2="${x.id}">▶ これにする</button>`;
      return;
    }
    const id = b.dataset.id2 || b.closest('[data-qid]')?.dataset.qid;
    if (b.dataset.q === 'top') toTop(id);
    if (b.dataset.q === 'start') startItem(id);
    render();
  });

  function resetForm() {
    form.reset();
    editingId = null;
    form.elements.date.value = toISO(today());
    $('#mi-form-title').textContent = '記録を追加';
    $('#mi-submit').textContent = '追加';
    $('#mi-cancel').hidden = true;
    $('#mi-delete').hidden = true;
  }
  function edit(id) {
    const x = items.find((i) => i.id === id);
    if (!x) return;
    editingId = id;
    const f = form.elements;
    for (const k of ['type', 'status', 'title', 'creator', 'date', 'review', 'where']) f[k].value = x[k] || '';
    f.rating.value = x.rating ? String(x.rating) : '';
    $('#mi-form-title').textContent = '記録を編集';
    $('#mi-submit').textContent = '更新';
    $('#mi-cancel').hidden = false;
    $('#mi-delete').hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements;
    const prev = items.find((i) => i.id === editingId);
    const data = {
      id: editingId || uid(), type: f.type.value, status: f.status.value, title: f.title.value.trim(), creator: f.creator.value.trim(),
      rating: Number(f.rating.value) || 0, date: f.status.value === 'done' ? f.date.value : '', review: f.review.value.trim(),
      where: f.where.value.trim(), prio: prev?.prio || 0, created: prev?.created || Date.now(),
    };
    if (!data.title) return;
    const i = items.findIndex((x) => x.id === data.id);
    if (i >= 0) items[i] = data; else items.push(data);
    save();
    toast(i >= 0 ? '更新しました' : `${TYPES[data.type][0]} 「${data.title}」を記録しました`);
    resetForm();
    render();
  });
  $('#mi-cancel').addEventListener('click', () => { resetForm(); render(); });
  $('#mi-delete').addEventListener('click', async () => {
    const x = items.find((i) => i.id === editingId);
    if (!x || !await ask(`「${x.title}」を削除しますか？`)) return;
    items = items.filter((i) => i.id !== x.id);
    save();
    resetForm();
    render();
  });
  $('#mi-list').addEventListener('click', (e) => { const c = e.target.closest('[data-id]'); if (c) edit(c.dataset.id); });
  $('#mi-list').addEventListener('keydown', (e) => { const c = e.target.closest('[data-id]'); if (c && e.key === 'Enter') edit(c.dataset.id); });
  ['#mi-filter-type', '#mi-filter-status'].forEach((s) => $(s).addEventListener('change', render));

  resetForm();
  Pages.media = { render, all: () => items, edit, TYPES, queue, pick, toTop, startItem,
    add: (fields) => { const x = { id: uid(), type: 'movie', status: 'want', title: '', creator: '', rating: 0, date: '', review: '', where: '', prio: 0, created: Date.now(), ...fields }; items.push(x); save(); return x; },
    remove: (id) => { items = items.filter((i) => i.id !== id); save(); }, doneCount: () => items.filter((x) => x.status === 'done').length };
})();
