'use strict';

// ===================== 家事・お手入れ（最後にやった日から数える） =====================
(() => {
  const KEY = 'kurashi-chores-v1';
  const PRESETS = [
    ['❄️', 'エアコンのフィルター掃除', 90], ['🛏️', 'シーツを洗う', 7], ['☀️', '布団を干す', 14],
    ['🍳', '換気扇の掃除', 90], ['🧊', '冷蔵庫の整理', 30], ['🚿', '排水口の掃除', 14],
    ['🪥', '歯ブラシを替える', 30], ['🧺', '洗濯機の槽洗浄', 60], ['🪟', '窓ふき', 90], ['🔋', '火災報知器の点検', 180],
  ];

  // item = { id, name, every(日), last('YYYY-MM-DD'|''), log: ['YYYY-MM-DD'] }
  let items = readStore(KEY, []);
  if (!Array.isArray(items)) items = [];
  const save = () => writeStore(KEY, items);

  const form = $('#ch-form');
  let editingId = null;

  // 次にやる日まで（マイナスは遅れ）。一度もやっていなければ「今日」
  const left = (x) => (x.last ? x.every - daysBetween(parseDate(x.last), today()) : 0);
  const label = (x) => {
    const d = left(x);
    if (!x.last) return '<b class="up">まだ一度も記録なし</b>';
    if (d < 0) return `<b class="up">${-d}日遅れ</b>`;
    if (d === 0) return '<b class="up">今日</b>';
    return `あと${d}日`;
  };
  const due = () => items.filter((x) => left(x) <= 0).sort((a, b) => left(a) - left(b));

  function render() {
    const list = [...items].sort((a, b) => left(a) - left(b));
    const n = due().length;
    $('#ch-title').textContent = `家事・お手入れ ${items.length}件`;
    $('#ch-summary').innerHTML = n ? `<b class="up">いまやると良いもの ${n}件</b>` : items.length ? '✨ ぜんぶ片づいています' : '';
    $('#ch-list').innerHTML = list.length
      ? list.map((x) => {
          const d = left(x);
          const pct = x.last ? Math.min(100, Math.max(0, ((x.every - d) / x.every) * 100)) : 100;
          return `<li data-id="${x.id}" class="${d < 0 ? 'over' : d <= 0 ? 'soon' : ''} ${x.id === editingId ? 'editing' : ''}">
            <span class="dl-main"><b>${esc(x.name)}</b>
              <span class="note dl-memo">${x.every}日ごと${x.last ? `・前回 ${fmtDate(parseDate(x.last))}` : ''}</span>
              <span class="meter thin ${d < 0 ? 'over' : ''}"><span style="width:${pct}%"></span></span></span>
            <span class="dl-when"><small>${label(x)}</small><button class="mini ${d <= 0 ? 'primary' : ''}" data-done>${lineIcon('check')}やった</button></span>
          </li>`;
        }).join('')
      : '<li class="empty">まだありません。下の「よくある家事」から追加してみましょう。</li>';
    const have = new Set(items.map((x) => x.name));
    $('#ch-presets').innerHTML = PRESETS.filter(([, n]) => !have.has(n))
      .map(([icon, n, every]) => `<button type="button" class="chip mini-chip" data-preset="${esc(n)}" data-every="${every}">${icon} ${esc(n)}（${every}日）</button>`).join('')
      || '<span class="note">よくある家事はすべて追加済みです</span>';
  }

  function done(x) {
    const t = toISO(today());
    x.last = t;
    x.log = [...new Set([...(x.log || []), t])].slice(-50);
    save();
    toast(`✨ 「${x.name}」おつかれさま！ 次は ${fmtDate(addDays(today(), x.every))}ごろ`);
  }

  function resetForm() {
    form.reset();
    editingId = null;
    $('#ch-form-title').textContent = '追加する';
    $('#ch-submit').textContent = '追加';
    $('#ch-cancel').hidden = true;
    $('#ch-delete').hidden = true;
  }

  function add(fields) {
    const x = { id: uid(), name: '', every: 30, last: '', log: [], ...fields };
    items.push(x);
    save();
    return x;
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements;
    const data = { name: f.name.value.trim(), every: Math.max(1, Math.round(Number(f.every.value)) || 1), last: f.last.value };
    if (!data.name) return;
    if (editingId) Object.assign(items.find((x) => x.id === editingId), data); else add(data);
    save();
    resetForm();
    render();
  });
  $('#ch-cancel').addEventListener('click', () => { resetForm(); render(); });
  $('#ch-delete').addEventListener('click', async () => {
    const x = items.find((i) => i.id === editingId);
    if (!x || !await ask(`「${x.name}」を削除しますか？`)) return;
    items = items.filter((i) => i.id !== x.id);
    save();
    resetForm();
    render();
  });
  $('#ch-list').addEventListener('click', (e) => {
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    const x = items.find((i) => i.id === li.dataset.id);
    if (!x) return;
    if (e.target.closest('[data-done]')) { done(x); render(); return; }
    editingId = x.id;
    const f = form.elements;
    f.name.value = x.name; f.every.value = x.every; f.last.value = x.last || '';
    $('#ch-form-title').textContent = '編集する';
    $('#ch-submit').textContent = '更新';
    $('#ch-cancel').hidden = false;
    $('#ch-delete').hidden = false;
    render();
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  $('#ch-presets').addEventListener('click', (e) => {
    const b = e.target.closest('[data-preset]');
    if (!b) return;
    add({ name: b.dataset.preset, every: Number(b.dataset.every) });
    toast(`「${b.dataset.preset}」を追加しました。前回やった日が分かれば、押して直してください`);
    render();
  });

  // 遅れているものを1日1回お知らせ
  function notify() {
    const list = due();
    if (list.length) notifyOnce(`chores|${toISO(today())}`, `🧹 家事・お手入れ ${list.length}件`, list.slice(0, 5).map((x) => `・${x.name}`).join('\n'));
  }

  Pages.chores = {
    render,
    notify,
    due,
    add,
    all: () => items,
    done: (id) => { const x = items.find((i) => i.id === id); if (x) done(x); },
    left,
    doneCount: () => items.reduce((a, x) => a + (x.log || []).length, 0),
  };
})();
