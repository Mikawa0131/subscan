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
//   fields: [{ name, label, type: 'text'|'number'|'date'|'select'|'checks'|'textarea'|'checkbox', options, required, placeholder, value, step, min, wide }],
//   row: (x, api) => ({ main, sub, right, cls }),   // 一覧の1行（HTML）
//   sort: (a, b) => …,           // 並べ方（任意）
//   summary: (items, api) => HTML, // 一覧の上のまとめ（任意）
//   actions: [{ id, label, run: (x, api) => {...}, show: (x) => bool }], // 行ごとのボタン（任意）
//   addLabel: '追加', listTitle: '一覧',
//   emptyText: '…',              // 空のときの案内（任意。省くと「上の入力欄に書いて…」）。どちらでも、入力欄へ移るボタンを出す
//   defaults: () => ({…}),       // 新しく作るときの初期値（任意）
//   afterRender: (api) => {},    // 描画のあとに追加でしたいこと（任意）
//   onSave: (item, api) => {},   // 追加・更新したあと（任意）
// }
function crudPage(cfg) {
  let items = readStore(cfg.key, []);
  if (!Array.isArray(items)) items = [];
  const save = () => writeStore(cfg.key, items);
  const root = document.querySelector(`.page[data-page="${cfg.page}"]`);
  const id = (s) => `${cfg.page}-${s}`;
  let editingId = null;

  const fieldHTML = (f) => {
    const common = `name="${f.name}" ${f.required ? 'required' : ''} ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''}`;
    if (f.type === 'select') {
      return `<label${f.wide ? ' class="wide-field"' : ''}>${esc(f.label)}<select ${common}>${f.options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}">${esc(l)}</option>`; }).join('')}</select></label>`;
    }
    if (f.type === 'checks') {
      return `<fieldset class="checks-field${f.wide ? ' wide-field' : ''}"><legend>${esc(f.label)}</legend>${f.options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<label class="check"><input type="checkbox" name="${f.name}" value="${esc(v)}" /> ${esc(l)}</label>`; }).join('')}</fieldset>`;
    }
    if (f.type === 'checkbox') return `<label class="check"><input type="checkbox" name="${f.name}" /> ${esc(f.label)}</label>`;
    if (f.type === 'textarea') return `<label class="wide-field">${esc(f.label)}<textarea ${common} rows="${f.rows || 3}"></textarea></label>`;
    return `<label${f.wide ? ' class="wide-field"' : ''}>${esc(f.label)}<input type="${f.type || 'text'}" ${common} ${f.step ? `step="${f.step}"` : ''} ${f.min != null ? `min="${f.min}"` : ''} ${f.maxlength ? `maxlength="${f.maxlength}"` : 'maxlength="80"'} ${f.type === 'number' ? 'inputmode="decimal"' : ''} autocomplete="off" /></label>`;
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
      <ul id="${id('list')}" class="date-list"></ul>
    </section>`;
  const form = root.querySelector('form');

  const readForm = () => {
    const out = {};
    for (const f of cfg.fields) {
      if (f.type === 'checks') out[f.name] = [...form.querySelectorAll(`input[name="${f.name}"]:checked`)].map((c) => c.value);
      else if (f.type === 'checkbox') out[f.name] = form.elements[f.name].checked;
      else if (f.type === 'number') out[f.name] = form.elements[f.name].value === '' ? null : Number(form.elements[f.name].value);
      else out[f.name] = form.elements[f.name].value.trim();
    }
    return out;
  };
  const fillForm = (x) => {
    for (const f of cfg.fields) {
      const v = x[f.name];
      if (f.type === 'checks') form.querySelectorAll(`input[name="${f.name}"]`).forEach((c) => { c.checked = (v || []).map(String).includes(c.value); });
      else if (f.type === 'checkbox') form.elements[f.name].checked = !!v;
      else form.elements[f.name].value = v ?? '';
    }
  };
  function resetForm() {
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
    remove: (xid) => { items = items.filter((x) => x.id !== xid); save(); },
    save,
    render,
  };

  function render() {
    const list = cfg.sort ? [...items].sort(cfg.sort) : [...items].reverse();
    root.querySelector(`#${id('count')}`).textContent = items.length ? `${items.length}件` : '';
    root.querySelector(`#${id('summary')}`).innerHTML = cfg.summary ? cfg.summary(items, api) || '' : '';
    root.querySelector(`#${id('list')}`).innerHTML = list.length
      ? list.map((x) => {
          const r = cfg.row(x, api);
          const acts = (cfg.actions || []).filter((a) => !a.show || a.show(x));
          return `<li data-id="${x.id}" class="${r.cls || ''} ${x.id === editingId ? 'editing' : ''}">
            <span class="dl-main">${r.main}${r.sub ? `<span class="note dl-memo">${r.sub}</span>` : ''}</span>
            <span class="dl-when">${r.right || ''}${acts.length ? `<span class="actions">${acts.map((a) => `<button class="mini" data-act="${a.id}">${a.label}</button>`).join('')}</span>` : ''}</span>
          </li>`;
        }).join('')
      : `<li class="empty empty-guide">${cfg.emptyText ? `<span>${cfg.emptyText}</span>`
          : `<span>まだありません。上の入力欄に書いて「${esc(cfg.addLabel || '追加')}」を押すと、ここに並びます。</span>`}
          <button type="button" class="ghost mini" data-crud-first>${lineIcon('pencil')}最初の1件を入れる</button></li>`;
    cfg.afterRender?.(api);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = readForm();
    if (cfg.fields.some((f) => f.required && (data[f.name] === '' || data[f.name] == null))) return;
    const saved = editingId ? api.update(editingId, data) : api.add(data);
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
    if (e.target.closest('a')) return;
    editingId = x.id;
    fillForm(x);
    form.querySelector('[data-crud="submit"]').textContent = '更新';
    form.querySelector('[data-crud="delete"]').hidden = false;
    form.querySelector('[data-crud="cancel"]').hidden = false;
    render();
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  resetForm();
  Pages[cfg.page] = { ...api, render };
  return api;
}
