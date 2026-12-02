'use strict';

// ===================== 読書・映画ログ =====================
(() => {
  const KEY = 'kurashi-media-v1';
  const TYPES = { book: ['📚', '本', '冊'], movie: ['🎬', '映画', '本'], drama: ['📺', 'ドラマ', '作品'], anime: ['🎞️', 'アニメ', '作品'], game: ['🎮', 'ゲーム', '本'], other: ['🎵', 'そのほか', '件'] };
  const STATUS = { want: '気になる', doing: '途中', done: '見た・読んだ' };

  // item = { id, type, title, creator, status, rating, date, review, created }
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
    $('#mi-list').innerHTML = list.length
      ? list.map((x) => `<article class="rc-card mi-card ${x.status}" data-id="${x.id}" tabindex="0">
          <div class="rc-name">${TYPES[x.type][0]} ${esc(x.title)}</div>
          <div class="rc-meta">${x.creator ? `${esc(x.creator)}・` : ''}${STATUS[x.status]}${x.date ? `・${fmtDate(parseDate(x.date))}` : ''}</div>
          ${x.rating ? `<div class="mi-stars" aria-label="評価${x.rating}">${stars(x.rating)}</div>` : ''}
          ${x.review ? `<div class="note mi-review">${esc(x.review)}</div>` : ''}
        </article>`).join('')
      : '<p class="empty">まだ記録がありません。最近読んだ本や観た映画を残しておきましょう。</p>';
  }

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
    for (const k of ['type', 'status', 'title', 'creator', 'date', 'review']) f[k].value = x[k] || '';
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
      created: prev?.created || Date.now(),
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
  $('#mi-delete').addEventListener('click', () => {
    const x = items.find((i) => i.id === editingId);
    if (!x || !confirm(`「${x.title}」を削除しますか？`)) return;
    items = items.filter((i) => i.id !== x.id);
    save();
    resetForm();
    render();
  });
  $('#mi-list').addEventListener('click', (e) => { const c = e.target.closest('[data-id]'); if (c) edit(c.dataset.id); });
  $('#mi-list').addEventListener('keydown', (e) => { const c = e.target.closest('[data-id]'); if (c && e.key === 'Enter') edit(c.dataset.id); });
  ['#mi-filter-type', '#mi-filter-status'].forEach((s) => $(s).addEventListener('change', render));

  resetForm();
  Pages.media = { render, all: () => items, edit, TYPES, doneCount: () => items.filter((x) => x.status === 'done').length };
})();
