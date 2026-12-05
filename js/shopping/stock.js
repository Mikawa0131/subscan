'use strict';

// ===================== 在庫（日用品・食品のストック） =====================
(() => {
  const KEY = 'kurashi-stock-v1';

  // item = { id, name, place, qty, unit, min, auto }
  let items = readStore(KEY, []);
  if (!Array.isArray(items)) items = [];
  const save = () => writeStore(KEY, items);

  let editingId = null;
  const form = $('#st-form');
  const low = (x) => x.qty <= x.min;
  const norm = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();
  // 材料名や買い物の名前と在庫を照らし合わせる（「玉ねぎ 1個」→「玉ねぎ」）
  const find = (name) => {
    const n = norm(String(name).split(/\s/)[0]);
    return items.find((x) => norm(x.name) === n) || null;
  };

  // 少なくなったら買い物リストへ（設定がオンのものだけ）
  function checkLow(x) {
    if (x.auto && low(x) && Pages.shopping.add(x.name, { from: '在庫', quiet: true })) {
      toast(`📦 ${x.name} が残り${x.qty}${x.unit || ''}。買い物リストに入れました`);
    }
  }

  function render() {
    const places = [...new Set(items.map((x) => x.place || 'そのほか'))].sort((a, b) => a.localeCompare(b, 'ja'));
    $('#st-places').innerHTML = [...new Set(items.map((x) => x.place).filter(Boolean))].map((p) => `<option value="${esc(p)}">`).join('');
    const lows = items.filter(low);
    $('#st-title').textContent = `在庫 ${items.length}品${lows.length ? `（少ない ${lows.length}）` : ''}`;
    $('#st-to-shop').hidden = !lows.filter((x) => !Pages.shopping.has(x.name)).length;
    $('#st-list').innerHTML = items.length
      ? places.map((p) => `
        <div class="st-group">
          <div class="st-place">${esc(p)}</div>
          ${items.filter((x) => (x.place || 'そのほか') === p).sort((a, b) => low(b) - low(a) || a.name.localeCompare(b.name, 'ja')).map((x) => `
            <div class="st-item ${x.qty === 0 ? 'out' : low(x) ? 'low' : ''} ${x.id === editingId ? 'editing' : ''}" data-id="${x.id}">
              <span class="st-name" title="クリックで編集">${esc(x.name)}
                ${x.qty === 0 ? '<span class="tag warn">在庫切れ</span>' : low(x) ? '<span class="tag warn">残りわずか</span>' : ''}
                ${Pages.shopping.has(x.name) ? '<span class="tag">買い物リストにあり</span>' : ''}</span>
              <span class="st-qty">
                <button class="mini" data-d="-1" aria-label="1つ減らす">−</button>
                <b>${x.qty}</b><small>${esc(x.unit || '')}</small>
                <button class="mini" data-d="1" aria-label="1つ増やす">＋</button>
              </span>
            </div>`).join('')}
        </div>`).join('')
      : '<p class="empty">まだ登録がありません。トイレットペーパーや洗剤など、切らすと困るものを登録しましょう。</p>';
  }

  function resetForm() {
    form.reset();
    editingId = null;
    $('#st-submit').textContent = '追加';
    $('#st-cancel').hidden = true;
    $('#st-delete').hidden = true;
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements;
    const data = {
      id: editingId || uid(),
      name: f.name.value.trim(),
      place: f.place.value.trim(),
      qty: Math.max(0, Math.round(Number(f.qty.value)) || 0),
      unit: f.unit.value.trim(),
      min: Math.max(0, Math.round(Number(f.min.value)) || 0),
      auto: f.auto.checked,
    };
    if (!data.name) return;
    if (!editingId && find(data.name)) { toast(`「${data.name}」はもう在庫にあります`); return; }
    const i = items.findIndex((x) => x.id === data.id);
    if (i >= 0) items[i] = data; else items.push(data);
    save();
    checkLow(data);
    resetForm();
    render();
  });
  $('#st-cancel').addEventListener('click', () => { resetForm(); render(); });
  $('#st-delete').addEventListener('click', async () => {
    const x = items.find((i) => i.id === editingId);
    if (!x || !await ask(`「${x.name}」を在庫から削除しますか？`)) return;
    items = items.filter((i) => i.id !== x.id);
    save();
    resetForm();
    render();
  });

  $('#st-list').addEventListener('click', (e) => {
    const row = e.target.closest('.st-item[data-id]');
    if (!row) return;
    const x = items.find((i) => i.id === row.dataset.id);
    if (!x) return;
    const btn = e.target.closest('[data-d]');
    if (btn) {
      x.qty = Math.max(0, x.qty + Number(btn.dataset.d));
      save();
      if (Number(btn.dataset.d) < 0) checkLow(x);
      render();
      return;
    }
    if (e.target.closest('.st-name')) {
      editingId = x.id;
      const f = form.elements;
      f.name.value = x.name;
      f.place.value = x.place || '';
      f.qty.value = x.qty;
      f.unit.value = x.unit || '';
      f.min.value = x.min;
      f.auto.checked = !!x.auto;
      $('#st-submit').textContent = '更新';
      $('#st-cancel').hidden = false;
      $('#st-delete').hidden = false;
      render();
      form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
  $('#st-to-shop').addEventListener('click', () => {
    const added = items.filter(low).filter((x) => Pages.shopping.add(x.name, { from: '在庫', quiet: true }));
    toast(added.length ? `${added.length}品を買い物リストに入れました` : '追加するものはありません');
    render();
  });

  Pages.stock = {
    render,
    find,
    add: (fields) => {
      const x = { id: uid(), name: '', place: '', qty: 0, unit: '', min: 1, auto: true, ...fields };
      if (!x.name || find(x.name)) return null;
      items.push(x);
      save();
      checkLow(x);
      return x;
    },
    all: () => items,
    // 買い物リストでチェックしたとき：在庫にあれば数を増やす（チェックを外したら戻す）
    bought: (name, d) => {
      const x = find(name);
      if (!x) return;
      x.qty = Math.max(0, x.qty + d);
      save();
      if (d > 0) toast(`📦 在庫の「${x.name}」を ${x.qty}${x.unit || ''} にしました`);
    },
    // 材料が在庫に十分あるか
    enough: (name) => { const x = find(name); return !!x && !low(x); },
  };
})();
