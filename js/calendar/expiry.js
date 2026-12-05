'use strict';

// ===================== 期限管理（保証・パスポート・免許・車検など） =====================
(() => {
  const KEY = 'kurashi-expiry-v1';

  // item = { id, name, cat, date, remind（何日前から）, memo, done }
  let items = readStore(KEY, []);
  if (!Array.isArray(items)) items = [];
  const save = () => writeStore(KEY, items);

  const form = $('#ex-form');
  let editingId = null;

  const daysLeft = (x) => daysBetween(today(), parseDate(x.date));
  // 状態：done（済み）/ over（期限切れ）/ soon（知らせる期間）/ ok
  const status = (x) => (x.done ? 'done' : daysLeft(x) < 0 ? 'over' : daysLeft(x) <= x.remind ? 'soon' : 'ok');
  const label = (x) => {
    const d = daysLeft(x);
    if (x.done) return '済み';
    if (d < 0) return `<b class="up">${-d}日過ぎています</b>`;
    if (d === 0) return '<b class="up">今日まで</b>';
    if (d < 60) return `あと${d}日`;
    if (d < 730) return `あと約${Math.round(d / 30)}か月`;
    return `あと約${(d / 365).toFixed(1)}年`;
  };

  function render() {
    const showDone = $('#ex-show-done').checked;
    const list = items.filter((x) => showDone || !x.done).sort((a, b) => (a.done - b.done) || a.date.localeCompare(b.date));
    const need = items.filter((x) => ['over', 'soon'].includes(status(x))).length;
    $('#ex-title').textContent = `期限 ${items.filter((x) => !x.done).length}件${need ? `（対応が必要 ${need}）` : ''}`;
    $('#ex-list').innerHTML = list.length
      ? list.map((x) => `
        <li data-id="${x.id}" class="${status(x)} ${x.id === editingId ? 'editing' : ''}">
          <span class="dl-main"><b>⏳ ${esc(x.name)}</b> <span class="tag gray">${esc(x.cat)}</span>
            ${x.memo ? `<span class="note dl-memo">${esc(x.memo)}</span>` : ''}</span>
          <span class="dl-when">${fmtDate(parseDate(x.date))}<small>${label(x)}</small>
            ${x.done ? '' : '<button class="mini" data-renew>更新・済み</button>'}</span>
        </li>`).join('')
      : '<li class="empty">まだありません。パスポート・運転免許・家電の保証・車検など、うっかり切らすと困る期限を登録しましょう。</li>';
  }

  function resetForm() {
    form.reset();
    editingId = null;
    $('#ex-form-title').textContent = '期限を追加';
    $('#ex-submit').textContent = '追加';
    $('#ex-cancel').hidden = true;
    $('#ex-delete').hidden = true;
  }
  function edit(id) {
    const x = items.find((i) => i.id === id);
    if (!x) return;
    editingId = id;
    const f = form.elements;
    f.name.value = x.name;
    f.cat.value = x.cat;
    f.date.value = x.date;
    f.remind.value = String(x.remind);
    f.memo.value = x.memo || '';
    $('#ex-form-title').textContent = '期限を編集';
    $('#ex-submit').textContent = '更新';
    $('#ex-cancel').hidden = false;
    $('#ex-delete').hidden = false;
    render();
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = form.elements;
    const prev = items.find((i) => i.id === editingId);
    const data = {
      id: editingId || uid(), name: f.name.value.trim(), cat: f.cat.value, date: f.date.value,
      remind: Number(f.remind.value), memo: f.memo.value.trim(), done: prev ? prev.done && prev.date === f.date.value : false,
    };
    if (!data.name || !data.date) return;
    const i = items.findIndex((x) => x.id === data.id);
    if (i >= 0) items[i] = data; else items.push(data);
    save();
    toast(i >= 0 ? '更新しました' : `⏳「${data.name}」を追加しました`);
    resetForm();
    render();
  });
  $('#ex-cancel').addEventListener('click', () => { resetForm(); render(); });
  $('#ex-delete').addEventListener('click', async () => {
    const x = items.find((i) => i.id === editingId);
    if (!x || !await ask(`「${x.name}」を削除しますか？`)) return;
    items = items.filter((i) => i.id !== x.id);
    save();
    resetForm();
    render();
  });
  $('#ex-list').addEventListener('click', async (e) => {
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    const x = items.find((i) => i.id === li.dataset.id);
    if (!x) return;
    if (e.target.closest('[data-renew]')) {
      // 更新したら新しい期限を入れる。空欄なら「済み」にする
      const v = await askText(`「${x.name}」を更新した場合は、新しい期限日を入れてください（例：2031-12-01）。\n空欄のままOKで「済み」にします。`, '');
      if (v === null) return;
      if (v.trim()) {
        const m = v.trim().replace(/\//g, '-').match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
        if (!m) { await notice('日付は 2031-12-01 のように入れてください'); return; }
        x.date = toISO(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
        x.done = false;
        toast(`「${x.name}」の期限を ${fmtDate(parseDate(x.date))} にしました`);
      } else {
        x.done = true;
      }
      save();
      render();
      return;
    }
    edit(x.id);
  });
  $('#ex-show-done').addEventListener('change', render);

  // 知らせる期間に入ったとき・7日前・当日にお知らせ
  function notify() {
    for (const x of items) {
      const st = status(x), d = daysLeft(x);
      if (st !== 'soon') continue;
      const phase = d === 0 ? 0 : d <= 7 ? 7 : x.remind;
      notifyOnce(`ex|${x.id}|${phase}|${x.date}`, `⏳ 「${x.name}」の期限が近づいています`, `${fmtDate(parseDate(x.date))}まで（${d === 0 ? '今日' : `あと${d}日`}）${x.memo ? `・${x.memo}` : ''}`);
    }
  }

  resetForm();
  Pages.expiry = {
    render,
    notify,
    all: () => items,
    edit,
    on: (iso) => items.filter((x) => !x.done && x.date === iso),
    attention: () => items.filter((x) => ['over', 'soon'].includes(status(x))).map((x) => ({ x, days: daysLeft(x) })).sort((a, b) => a.days - b.days),
  };
})();
