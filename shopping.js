'use strict';

// ===================== 買い物リスト（ToDoタブの中） =====================
(() => {
  const KEY = 'kurashi-shopping-v1';
  const MODE_KEY = 'kurashi-todo-mode-v1';

  // state = { items: [{ id, name, done, added }], history: { 名前: 回数 } }
  let state = readStore(KEY, null);
  if (!state || !Array.isArray(state.items)) state = { items: [], history: {} };
  const save = () => writeStore(KEY, state);

  let mode = 'todo';
  try { mode = localStorage.getItem(MODE_KEY) === 'shop' ? 'shop' : 'todo'; } catch { /* 無視 */ }

  const form = $('#sh-form');

  function render() {
    // ToDo ⇔ 買い物 の切り替え
    document.querySelectorAll('#td-mode [data-mode]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === mode)));
    $('#todo-view').hidden = mode !== 'todo';
    $('#shop-view').hidden = mode !== 'shop';
    if (mode !== 'shop') return;

    const open = state.items.filter((x) => !x.done);
    const done = state.items.filter((x) => x.done);
    $('#sh-title').textContent = `買うもの ${open.length}件`;
    $('#sh-list').innerHTML = state.items.length
      ? [...open, ...done].map((x) => `
        <li class="${x.done ? 'done' : ''}" data-id="${x.id}">
          <input type="checkbox" class="tick" ${x.done ? 'checked' : ''} aria-label="買った" />
          <span class="td-title">${esc(x.name)}</span>
          <span></span>
          <button class="mini danger" data-del aria-label="削除">×</button>
        </li>`).join('')
      : '<li class="empty">買うものはありません</li>';
    $('#sh-clear').hidden = !done.length;
    $('#sh-record').hidden = !done.length;

    // よく買うもの（リストに無いもの）をワンタップで追加
    const inList = new Set(state.items.map((x) => x.name));
    const freq = Object.entries(state.history).filter(([n]) => !inList.has(n)).sort((a, b) => b[1] - a[1]);
    $('#sh-history').innerHTML = freq.map(([n]) => `<option value="${esc(n)}">`).join('');
    $('#sh-suggest').innerHTML = freq.length
      ? `よく買うもの：${freq.slice(0, 8).map(([n]) => `<button type="button" class="chip mini-chip" data-add="${esc(n)}">＋ ${esc(n)}</button>`).join(' ')}`
      : '';
  }

  function add(name) {
    name = name.trim();
    if (!name) return;
    if (state.items.some((x) => x.name === name && !x.done)) { toast(`「${name}」はもうリストにあります`); return; }
    state.items = state.items.filter((x) => !(x.name === name && x.done));
    state.items.push({ id: uid(), name, done: false, added: Date.now() });
    state.history[name] = (state.history[name] || 0) + 1;
    save();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    // 「牛乳、卵、パン」のようにまとめて入れてもOK
    form.elements.name.value.split(/[、,，]/).forEach(add);
    form.reset();
    render();
    form.elements.name.focus();
  });
  $('#sh-suggest').addEventListener('click', (e) => {
    const b = e.target.closest('[data-add]');
    if (b) { add(b.dataset.add); render(); }
  });
  $('#sh-list').addEventListener('click', (e) => {
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    const x = state.items.find((i) => i.id === li.dataset.id);
    if (!x) return;
    if (e.target.closest('[data-del]')) {
      state.items = state.items.filter((i) => i.id !== x.id);
    } else if (e.target.classList.contains('tick') || e.target.closest('.td-title')) {
      x.done = !x.done;
    } else {
      return;
    }
    save();
    render();
  });
  $('#sh-clear').addEventListener('click', () => {
    state.items = state.items.filter((x) => !x.done);
    save();
    render();
  });
  // 買ったものをまとめて家計簿に記録
  $('#sh-record').addEventListener('click', () => {
    const done = state.items.filter((x) => x.done);
    const names = done.map((x) => x.name).join('、');
    const v = prompt(`「${names}」の合計金額を入れてください（食費として今日の支出に記録します）`, '');
    const amount = Math.round(Number(v));
    if (!v || !(amount > 0)) return;
    Pages.budget.addTx({ amount, category: '食費', memo: `買い物：${names}`.slice(0, 80) });
    state.items = state.items.filter((x) => !x.done);
    save();
    toast(`${yen(amount)} を家計簿に記録しました`);
    render();
  });

  $('#td-mode').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (!b) return;
    mode = b.dataset.mode;
    try { localStorage.setItem(MODE_KEY, mode); } catch { /* 無視 */ }
    render();
  });

  Pages.shopping = {
    render,
    add,
    items: () => state.items,
    count: () => state.items.filter((x) => !x.done).length,
    showList: () => { mode = 'shop'; try { localStorage.setItem(MODE_KEY, mode); } catch { /* 無視 */ } },
  };
})();
