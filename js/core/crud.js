'use strict';

// ===================== 共通部品：「記録して一覧にする」画面をつくる =====================
// 似た作りの機能（植物・作り置き・運動ログ など）を、同じ品質・同じ操作感でつくるための部品。
// 使い方：index.html に <section class="page" data-page="名前" hidden></section> を置き、crudPage({...}) を呼ぶ。
//
// cfg = {
//   key: 'kurashi-xxx-v1',      // 保存のキー（DATA_KEYS にも足す）
//   page: 'xxx',                 // ページ名
//   title: '植物の水やり',          // 見出し（文字だけ。絵文字は付けない）
//   intro: '説明（任意）',
//   fields: [{ name, label, type: 'text'|'number'|'date'|'month'|'select'|'checks'|'textarea'|'checkbox'|'photos', options, required, placeholder, value, step, min, wide,
//             suggest: (items) => [候補] }],   // suggest を書くと、前に入れた言葉が入力候補に出る。photos は写真の番号の配列（写真そのものは端末の IndexedDB）
//   row: (x, api) => ({ main, sub, right, cls }),   // 一覧の1行（HTML）
//   sort: (a, b) => …,           // 並べ方（任意）
//   summary: (items, api) => HTML, // 一覧の上のまとめ（任意）
//   actions: [{ id, label, run: (x, api) => {...}, show: (x) => bool }], // 行ごとのボタン（任意）
//   addLabel: '追加', listTitle: '一覧',
//   emptyText: '…',              // 空のときの案内（任意。省くと「上の入力欄に書いて…」）。どちらでも、入力欄へ移るボタンを出す
//   defaults: () => ({…}),       // 新しく作るときの初期値（任意）
//   afterRender: (api) => {},    // 描画のあとに追加でしたいこと（任意）
//   onSave: (item, api) => {},   // 追加・更新したあと（任意）
//   visible: (x) => bool,        // 一覧に出すものを絞る（任意。年ごとに切り替えるときなど）
//   find: { icon, label, text: (x) => '探す対象の文字', title: (x) => '', sub: (x) => '' }, // 書くと、一覧の絞り込みと全体検索（Ctrl+K）で探せる（任意）
// }
crudPage.searchables = []; // 全体検索が見る一覧
crudPage.photoIds = [];    // 写真の番号を返す関数の一覧（使われていない写真を調べるときに使う）
// 全角・半角、ひらがな・カタカナ、大文字・小文字の違いを気にせず探すための形
const foldText = (s) => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
function crudPage(cfg) {
  let items = readStore(cfg.key, []);
  if (!Array.isArray(items)) items = [];
  const save = () => writeStore(cfg.key, items);
  const root = document.querySelector(`.page[data-page="${cfg.page}"]`);
  const id = (s) => `${cfg.page}-${s}`;
  let editingId = null;
  let filter = '';
  // 写真の欄：フォームに出ている番号と、まだ保存していない写真（やめたときに片付ける）
  const photoFields = cfg.fields.filter((f) => f.type === 'photos').map((f) => f.name);
  const photosOf = (x) => photoFields.flatMap((n) => x?.[n] || []);
  let formPhotos = {};
  let fresh = [];
  let formTurn = 0;

  const fieldHTML = (f) => {
    const common = `name="${f.name}" ${f.required ? 'required' : ''} ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''}`;
    if (f.type === 'select') {
      return `<label${f.wide ? ' class="wide-field"' : ''}>${esc(f.label)}<select ${common}>${f.options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}">${esc(l)}</option>`; }).join('')}</select></label>`;
    }
    if (f.type === 'checks') {
      return `<fieldset class="checks-field${f.wide ? ' wide-field' : ''}"><legend>${esc(f.label)}</legend>${f.options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<label class="check"><input type="checkbox" name="${f.name}" value="${esc(v)}" /> ${esc(l)}</label>`; }).join('')}</fieldset>`;
    }
    if (f.type === 'photos') {
      return `<div class="wide-field photo-field"><div class="nt-photo-bar"><label class="ghost btn-like mini">${lineIcon('camera')}${esc(f.label)}<input type="file" accept="image/*" multiple hidden data-photo-input="${f.name}" /></label><span class="note">写真はこの端末だけに保存されます</span></div><div class="nt-photos" data-photo-list="${f.name}"></div></div>`;
    }
    if (f.type === 'checkbox') return `<label class="check"><input type="checkbox" name="${f.name}" /> ${esc(f.label)}</label>`;
    if (f.type === 'textarea') return `<label class="wide-field">${esc(f.label)}<textarea ${common} rows="${f.rows || 3}"></textarea></label>`;
    return `<label${f.wide ? ' class="wide-field"' : ''}>${esc(f.label)}<input type="${f.type || 'text'}" ${common} ${f.step ? `step="${f.step}"` : ''} ${f.min != null ? `min="${f.min}"` : ''} ${f.maxlength ? `maxlength="${f.maxlength}"` : 'maxlength="80"'} ${f.type === 'number' ? 'inputmode="decimal"' : ''} ${f.suggest ? `list="${id(`${f.name}-opts`)}"` : ''} ${f.type === 'month' ? 'pattern="[0-9]{4}-[0-9]{2}" title="2026-04 の形で入れてください"' : ''} autocomplete="off" /></label>${f.suggest ? `<datalist id="${id(`${f.name}-opts`)}"></datalist>` : ''}`;
  };

  root.innerHTML = `
    <section class="panel">
      <h2 id="${id('form-title')}">${cfg.title}</h2>
      ${cfg.intro ? `<p class="note">${cfg.intro}</p>` : ''}
      <form id="${id('form')}" class="stack-form crud-form">
        <div class="crud-fields">${cfg.fields.map(fieldHTML).join('')}</div>
        <div class="dlg-actions">
          <button type="button" class="danger" data-crud="delete" hidden>削除</button>
          <button type="button" class="ghost" data-crud="cancel" hidden>編集をやめる</button>
          <span class="spacer"></span>
          <button class="primary" data-crud="submit">${cfg.addLabel || '追加'}</button>
        </div>
      </form>
    </section>
    <section class="panel">
      <div class="list-head"><h2 id="${id('list-title')}">${cfg.listTitle || '一覧'}</h2><span class="note" id="${id('count')}"></span></div>
      <div id="${id('summary')}" class="crud-summary"></div>
      ${cfg.find ? `<input type="search" id="${id('filter')}" class="crud-filter" placeholder="一覧をしぼり込む" aria-label="一覧をしぼり込む" autocomplete="off" hidden />` : ''}
      <ul id="${id('list')}" class="date-list"></ul>
    </section>`;
  const form = root.querySelector('form');

  const readForm = () => {
    const out = {};
    for (const f of cfg.fields) {
      if (f.type === 'photos') out[f.name] = [...(formPhotos[f.name] || [])];
      else if (f.type === 'checks') out[f.name] = [...form.querySelectorAll(`input[name="${f.name}"]:checked`)].map((c) => c.value);
      else if (f.type === 'checkbox') out[f.name] = form.elements[f.name].checked;
      else if (f.type === 'number') out[f.name] = form.elements[f.name].value === '' ? null : Number(form.elements[f.name].value);
      else out[f.name] = form.elements[f.name].value.trim();
    }
    return out;
  };
  const fillForm = (x) => {
    for (const f of cfg.fields) {
      const v = x[f.name];
      if (f.type === 'photos') { formPhotos[f.name] = [...(v || [])]; drawFormPhotos(f.name); }
      else if (f.type === 'checks') form.querySelectorAll(`input[name="${f.name}"]`).forEach((c) => { c.checked = (v || []).map(String).includes(c.value); });
      else if (f.type === 'checkbox') form.elements[f.name].checked = !!v;
      else form.elements[f.name].value = v ?? '';
    }
  };
  function drawFormPhotos(name) {
    const box = form.querySelector(`[data-photo-list="${name}"]`);
    box.innerHTML = (formPhotos[name] || []).map((p) => `<span class="pf-item"><button type="button" class="nt-photo" data-photo="${p}" aria-label="写真を大きく見る"></button><button type="button" class="pf-del" data-photo-del="${p}" data-field="${name}" aria-label="この写真を外す">×</button></span>`).join('');
    Pages.photos?.fill(box);
  }
  // 保存しなかった写真を片付けてから、入力欄を空にする
  function dropFresh(keep = []) {
    const gone = fresh.filter((p) => !keep.includes(p));
    if (gone.length) Pages.photos.removeAll(gone);
    fresh = [];
    formTurn++;
  }
  function resetForm() {
    dropFresh(photosOf(api.find(editingId)));
    form.reset();
    editingId = null;
    const d = cfg.defaults ? cfg.defaults() : {};
    for (const f of cfg.fields) if (f.value != null && d[f.name] == null) d[f.name] = typeof f.value === 'function' ? f.value() : f.value;
    fillForm(d);
    form.querySelector('[data-crud="submit"]').textContent = cfg.addLabel || '追加';
    form.querySelector('[data-crud="delete"]').hidden = true;
    form.querySelector('[data-crud="cancel"]').hidden = true;
  }

  const api = {
    all: () => items,
    find: (xid) => items.find((x) => x.id === xid),
    add: (fields) => { const x = { id: uid(), created: Date.now(), ...fields }; items.push(x); save(); return x; },
    update: (xid, fields) => { const x = items.find((i) => i.id === xid); if (x) { Object.assign(x, fields); save(); } return x; },
    remove: (xid) => { const gone = photosOf(api.find(xid)); items = items.filter((x) => x.id !== xid); save(); if (gone.length) Pages.photos.removeAll(gone); },
    save,
    render,
    edit,
  };

  function render() {
    const words = foldText(filter).split(/\s+/).filter(Boolean);
    const shown = cfg.visible ? items.filter(cfg.visible) : items;
    const sorted = cfg.sort ? [...shown].sort(cfg.sort) : [...shown].reverse();
    const list = words.length ? sorted.filter((x) => { const s = foldText(cfg.find.text(x)); return words.every((w) => s.includes(w)); }) : sorted;
    if (cfg.find) root.querySelector(`#${id('filter')}`).hidden = shown.length < 5 && !filter;
    for (const f of cfg.fields) {
      if (f.suggest) root.querySelector(`#${id(`${f.name}-opts`)}`).innerHTML = [...new Set(f.suggest(items).filter(Boolean))].slice(0, 100).map((v) => `<option value="${esc(v)}"></option>`).join('');
    }
    root.querySelector(`#${id('count')}`).textContent = words.length ? `${list.length} / ${shown.length}件` : shown.length ? `${shown.length}件` : '';
    root.querySelector(`#${id('summary')}`).innerHTML = cfg.summary ? cfg.summary(items, api) || '' : '';
    root.querySelector(`#${id('list')}`).innerHTML = list.length
      ? list.map((x) => {
          const r = cfg.row(x, api);
          const acts = (cfg.actions || []).filter((a) => !a.show || a.show(x));
          return `<li data-id="${x.id}" class="${r.cls || ''} ${x.id === editingId ? 'editing' : ''}">
            ${photosOf(x).length ? `<button type="button" class="nt-photo crud-thumb" data-photo="${photosOf(x)[0]}" aria-label="写真を大きく見る"></button>` : ''}
            <span class="dl-main">${r.main}${r.sub ? `<span class="note dl-memo">${r.sub}</span>` : ''}</span>
            <span class="dl-when">${r.right || ''}${acts.length ? `<span class="actions">${acts.map((a) => `<button class="mini" data-act="${a.id}">${a.label}</button>`).join('')}</span>` : ''}</span>
          </li>`;
        }).join('')
      : words.length ? '<li class="empty">当てはまるものはありません</li>'
      : `<li class="empty empty-guide">${cfg.emptyText ? `<span>${cfg.emptyText}</span>`
          : `<span>まだありません。上の入力欄に書いて「${esc(cfg.addLabel || '追加')}」を押すと、ここに並びます。</span>`}
          <button type="button" class="ghost mini" data-crud-first>${lineIcon('pencil')}最初の1件を入れる</button></li>`;
    if (photoFields.length) Pages.photos?.fill(root.querySelector(`#${id('list')}`));
    cfg.afterRender?.(api);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = readForm();
    if (cfg.fields.some((f) => f.required && (data[f.name] === '' || data[f.name] == null))) return;
    // 編集で外した写真と、足したあとに外した写真を片付ける
    const before = photosOf(api.find(editingId));
    const saved = editingId ? api.update(editingId, data) : api.add(data);
    const dropped = before.filter((p) => !photosOf(saved).includes(p));
    if (dropped.length) Pages.photos.removeAll(dropped);
    dropFresh(photosOf(saved));
    cfg.onSave?.(saved, api);
    toast(editingId ? '更新しました' : '追加しました');
    resetForm();
    render();
  });
  form.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-crud]');
    if (!b) return;
    if (b.dataset.crud === 'cancel') { resetForm(); render(); }
    if (b.dataset.crud === 'delete') {
      const x = api.find(editingId);
      if (x && await ask('削除しますか？')) { api.remove(x.id); resetForm(); render(); }
    }
  });
  // 写真を足す・外す・大きく見る
  form.addEventListener('change', async (e) => {
    const name = e.target.dataset?.photoInput;
    if (!name) return;
    const files = [...e.target.files];
    e.target.value = '';
    const turn = formTurn;
    const ids = await Pages.photos.store(files);
    if (turn !== formTurn) { Pages.photos.removeAll(ids); return; } // 読み込み中に、別のものを開いた
    fresh.push(...ids);
    formPhotos[name] = [...(formPhotos[name] || []), ...ids];
    drawFormPhotos(name);
    if (ids.length) toast(`写真を${ids.length}枚足しました。「${form.querySelector('[data-crud="submit"]').textContent}」を押すと保存されます`);
  });
  root.addEventListener('click', (e) => {
    const del = e.target.closest('[data-photo-del]');
    if (del) { formPhotos[del.dataset.field] = formPhotos[del.dataset.field].filter((p) => p !== del.dataset.photoDel); drawFormPhotos(del.dataset.field); return; }
    const ph = e.target.closest('[data-photo]');
    if (ph) Pages.photos.view(ph.dataset.photo);
  });
  if (cfg.find) {
    root.querySelector(`#${id('filter')}`).addEventListener('input', (e) => { filter = e.target.value.trim(); render(); });
    crudPage.searchables.push({ page: cfg.page, ...cfg.find, all: () => items, edit: (xid) => edit(xid) });
  }
  if (photoFields.length) crudPage.photoIds.push(() => items.flatMap(photosOf));

  function edit(xid) {
    const x = api.find(xid);
    if (!x) return;
    dropFresh(photosOf(api.find(editingId)));
    editingId = x.id;
    fillForm(x);
    form.querySelector('[data-crud="submit"]').textContent = '更新';
    form.querySelector('[data-crud="delete"]').hidden = false;
    form.querySelector('[data-crud="cancel"]').hidden = false;
    render();
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  root.querySelector(`#${id('list')}`).addEventListener('click', (e) => {
    // 空のときの「最初の1件を入れる」：入力欄へ移る
    if (e.target.closest('[data-crud-first]')) {
      const first = form.querySelector('input:not([type=checkbox]):not([type=hidden]), select, textarea');
      form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      first?.focus({ preventScroll: true });
      return;
    }
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    const x = api.find(li.dataset.id);
    if (!x) return;
    const act = e.target.closest('[data-act]');
    if (act) { cfg.actions.find((a) => a.id === act.dataset.act).run(x, api); save(); render(); return; }
    if (e.target.closest('a, [data-photo]')) return;
    edit(x.id);
  });

  resetForm();
  Pages[cfg.page] = { ...api, render };
  return api;
}
