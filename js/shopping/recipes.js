'use strict';

// ===================== レシピ・献立 =====================
(() => {
  const KEY = 'kurashi-recipes-v1';
  const MEALS = [['lunch', '昼'], ['dinner', '夜']];

  // state = { recipes: [{ id, name, time, ingredients: [], steps, tags: [], url, fav, created }], plan: { 'YYYY-MM-DD': { lunch, dinner } } }
  let state = readStore(KEY, null);
  if (!state || !Array.isArray(state.recipes)) state = { recipes: [], plan: {} };
  const save = () => writeStore(KEY, state);

  const dlg = $('#dlg-recipe');
  const form = $('#rc-form');
  let editingId = null;

  const byId = (id) => state.recipes.find((r) => r.id === id);
  const ingName = (line) => line.trim().split(/\s+/)[0]; // 「玉ねぎ 1個」→「玉ねぎ」
  const week = () => Array.from({ length: 7 }, (_, i) => addDays(today(), i));

  function renderPlan() {
    const opts = (sel) => `<option value="">—</option>` + [...state.recipes]
      .sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || a.name.localeCompare(b.name, 'ja'))
      .map((r) => `<option value="${r.id}" ${r.id === sel ? 'selected' : ''}>${r.fav ? '⭐ ' : ''}${esc(r.name)}</option>`).join('');
    $('#rc-plan').innerHTML = week().map((d) => {
      const iso = toISO(d);
      const p = state.plan[iso] || {};
      return `<div class="plan-day ${iso === toISO(today()) ? 'is-today' : ''}">
        <div class="plan-date">${fmtDate(d)}</div>
        ${MEALS.map(([k, label]) => `<label class="plan-meal"><span>${label}</span>
          <select data-iso="${iso}" data-meal="${k}" ${state.recipes.length ? '' : 'disabled'}>${opts(p[k])}</select></label>`).join('')}
      </div>`;
    }).join('');
  }

  function renderList() {
    const q = $('#rc-search').value.trim().toLowerCase();
    const list = state.recipes
      .filter((r) => !q || [r.name, r.ingredients.join(' '), r.tags.join(' '), r.steps].join(' ').toLowerCase().includes(q))
      .sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || b.created - a.created);
    $('#rc-title').textContent = `レシピ ${state.recipes.length}品`;
    $('#rc-list').innerHTML = list.length
      ? list.map((r) => {
          const lack = r.ingredients.filter((l) => !Pages.stock.enough(ingName(l)));
          return `<article class="rc-card" data-id="${r.id}" tabindex="0">
            <div class="rc-name">${r.fav ? '⭐ ' : ''}${esc(r.name)}</div>
            <div class="rc-meta">${r.time ? `⏱ ${r.time}分・` : ''}材料 ${r.ingredients.length}品${lack.length < r.ingredients.length ? `（在庫にあるもの ${r.ingredients.length - lack.length}）` : ''}</div>
            ${r.tags.length ? `<div class="nt-li-tags">${r.tags.map((t) => `<span class="tag gray">#${esc(t)}</span>`).join('')}</div>` : ''}
          </article>`;
        }).join('')
      : `<p class="empty">${q ? '見つかりませんでした' : 'レシピはまだありません。「＋ レシピ」から、よく作る料理を登録しましょう。'}</p>`;
  }

  function render() {
    renderPlan();
    renderList();
  }

  function openEditor(r) {
    form.reset();
    editingId = r ? r.id : null;
    $('#rc-dlg-title').textContent = r ? 'レシピを編集' : 'レシピを追加';
    $('#rc-delete').hidden = !r;
    if (r) {
      const f = form.elements;
      f.name.value = r.name;
      f.time.value = r.time || '';
      f.ingredients.value = r.ingredients.join('\n');
      f.steps.value = r.steps || '';
      f.tags.value = r.tags.join(' ');
      f.url.value = r.url || '';
      f.fav.checked = !!r.fav;
    }
    dlg.showModal();
    form.elements.name.focus();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements;
    const data = {
      id: editingId || uid(),
      name: f.name.value.trim(),
      time: Math.max(0, Math.round(Number(f.time.value)) || 0),
      ingredients: f.ingredients.value.split('\n').map((s) => s.trim()).filter(Boolean),
      steps: f.steps.value.trim(),
      tags: [...new Set(f.tags.value.split(/[\s,、]+/).map((t) => t.replace(/^#/, '')).filter(Boolean))],
      url: f.url.value.trim(),
      fav: f.fav.checked,
      created: byId(editingId)?.created || Date.now(),
    };
    if (!data.name) return;
    const i = state.recipes.findIndex((r) => r.id === data.id);
    if (i >= 0) state.recipes[i] = data; else state.recipes.push(data);
    save();
    dlg.close();
    render();
  });
  $('#rc-cancel').addEventListener('click', () => dlg.close());
  $('#rc-delete').addEventListener('click', async () => {
    const r = byId(editingId);
    if (!r || !await ask(`レシピ「${r.name}」を削除しますか？`)) return;
    state.recipes = state.recipes.filter((x) => x.id !== r.id);
    for (const day of Object.values(state.plan)) for (const k of Object.keys(day)) if (day[k] === r.id) delete day[k];
    save();
    dlg.close();
    render();
  });
  $('#rc-add').addEventListener('click', () => openEditor(null));
  $('#rc-list').addEventListener('click', (e) => {
    const card = e.target.closest('.rc-card[data-id]');
    if (card) openEditor(byId(card.dataset.id));
  });
  $('#rc-list').addEventListener('keydown', (e) => {
    const card = e.target.closest('.rc-card[data-id]');
    if (card && e.key === 'Enter') openEditor(byId(card.dataset.id));
  });
  $('#rc-search').addEventListener('input', renderList);

  $('#rc-plan').addEventListener('change', (e) => {
    const sel = e.target.closest('select[data-iso]');
    if (!sel) return;
    const day = (state.plan[sel.dataset.iso] ||= {});
    if (sel.value) day[sel.dataset.meal] = sel.value; else delete day[sel.dataset.meal];
    // 過ぎた日の献立は掃除
    const t = toISO(addDays(today(), -30));
    for (const k of Object.keys(state.plan)) if (k < t) delete state.plan[k];
    save();
  });

  // 空いている夕食をランダムに埋める（最近使ったレシピはなるべく避ける）
  $('#rc-random').addEventListener('click', () => {
    if (!state.recipes.length) { toast('先にレシピを登録してください'); return; }
    let n = 0;
    const used = new Set(Object.values(state.plan).flatMap((d) => Object.values(d)));
    for (const d of week()) {
      const day = (state.plan[toISO(d)] ||= {});
      if (day.dinner) continue;
      const pool = state.recipes.filter((r) => !used.has(r.id));
      const pick = (pool.length ? pool : state.recipes)[Math.floor(Math.random() * (pool.length || state.recipes.length))];
      day.dinner = pick.id;
      used.add(pick.id);
      n++;
    }
    save();
    renderPlan();
    toast(n ? `🎲 夕食を${n}日分決めました` : '夕食はもう全部決まっています');
  });

  // 7日分の材料を買い物リストへ
  $('#rc-to-shop').addEventListener('click', () => {
    const names = new Set();
    for (const d of week()) {
      const p = state.plan[toISO(d)] || {};
      for (const [k] of MEALS) {
        const r = byId(p[k]);
        if (r) r.ingredients.forEach((l) => names.add(ingName(l)));
      }
    }
    if (!names.size) { toast('献立が決まっていません'); return; }
    const skipped = [...names].filter((n) => Pages.stock.enough(n));
    const added = [...names].filter((n) => !Pages.stock.enough(n)).filter((n) => Pages.shopping.add(n, { from: '献立', quiet: true }));
    toast(`🛒 ${added.length}品を買い物リストに追加しました${skipped.length ? `（在庫にある ${skipped.length}品は除外）` : ''}`);
  });

  Pages.recipes = {
    render,
    all: () => state.recipes,
    open: (id) => openEditor(byId(id)),
    todayMeals: () => { const p = state.plan[toISO(today())] || {}; return MEALS.map(([k, l]) => [l, byId(p[k])]).filter(([, r]) => r); },
  };
})();
