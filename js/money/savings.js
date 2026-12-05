'use strict';

// ===================== 貯金目標 =====================
(() => {
  const KEY = 'kurashi-savings-v1';

  // goal = { id, name, emoji, target, saved, deadline, log: [{ date, amount }], created, reachedAt }
  let goals = readStore(KEY, []);
  if (!Array.isArray(goals)) goals = [];
  const save = () => writeStore(KEY, goals);

  const form = $('#sv-form');
  let editingId = null;

  // 期限までに毎月いくら必要か・ペースは順調か
  function plan(g) {
    const left = Math.max(0, g.target - g.saved);
    if (!g.deadline || left === 0) return { left };
    const t = today(), dl = parseDate(g.deadline);
    const months = Math.max(1, (dl.getFullYear() - t.getFullYear()) * 12 + (dl.getMonth() - t.getMonth()) + (dl.getDate() >= t.getDate() ? 0 : -1) + 1);
    const overdue = dl < t;
    // 作った日から期限まで一定のペースで貯めた場合に、今日までに貯まっているはずの額
    const start = new Date(g.created || Date.now());
    const total = Math.max(1, daysBetween(new Date(start.getFullYear(), start.getMonth(), start.getDate()), dl));
    const passed = Math.min(total, Math.max(0, daysBetween(new Date(start.getFullYear(), start.getMonth(), start.getDate()), t)));
    const base = g.startSaved || 0;
    const expected = base + (g.target - base) * (passed / total);
    return { left, months, perMonth: Math.ceil(left / months / 100) * 100, overdue, onTrack: g.saved >= expected - 1 };
  }

  function cardHTML(g) {
    const pct = Math.min(100, (g.saved / g.target) * 100);
    const p = plan(g);
    const reached = g.saved >= g.target;
    return `<article class="sv-card ${reached ? 'reached' : ''} ${g.id === editingId ? 'editing' : ''}" data-id="${g.id}">
      <div class="sv-head"><span class="sv-name">${esc(g.emoji || '🎯')} ${esc(g.name)}</span>
        ${reached ? '<span class="tag trial">🎉 達成！</span>' : g.deadline ? `<span class="tag ${p.overdue ? 'warn' : p.onTrack ? 'trial' : 'warn'}">${p.overdue ? '期限を過ぎました' : p.onTrack ? '順調' : 'ペース遅れ'}</span>` : ''}</div>
      <div class="sv-amount"><b>${yen(g.saved)}</b> / ${yen(g.target)} <small>（${Math.floor(pct)}%）</small></div>
      <div class="meter"><span style="width:${pct}%"></span></div>
      <div class="note">${reached ? `目標を達成しました${g.reachedAt ? `（${fmtDate(new Date(g.reachedAt))}）` : ''}`
        : `あと ${yen(p.left)}${g.deadline ? `・${fmtDate(parseDate(g.deadline))}まで${p.overdue ? '' : `：毎月 約${yen(p.perMonth)}（${p.months}か月）`}` : ''}`}</div>
      <div class="actions sv-actions">
        <button class="mini primary" data-act="in">＋ 入金</button>
        <button class="mini" data-act="out">− 出金</button>
        <button class="mini ghost" data-act="edit">編集</button>
      </div>
    </article>`;
  }

  function render() {
    const total = goals.reduce((a, g) => a + g.saved, 0);
    $('#sv-title').textContent = `目標 ${goals.length}件`;
    $('#sv-total').textContent = goals.length ? `合計 ${yen(total)} 貯まっています` : '';
    $('#sv-list').innerHTML = goals.length
      ? [...goals].sort((a, b) => (a.saved >= a.target) - (b.saved >= b.target) || (a.deadline || '9999').localeCompare(b.deadline || '9999')).map(cardHTML).join('')
      : '<p class="empty">まだ目標がありません。旅行や欲しいもの、もしもの備えなど、目標を決めて少しずつ貯めましょう。</p>';
  }

  function resetForm() {
    form.reset();
    editingId = null;
    $('#sv-form-title').textContent = '貯金目標を追加';
    $('#sv-submit').textContent = '追加';
    $('#sv-cancel').hidden = true;
    $('#sv-delete').hidden = true;
  }

  function move(g, amount) {
    const before = g.saved >= g.target;
    g.saved = Math.max(0, g.saved + amount);
    g.log = [...(g.log || []), { date: toISO(today()), amount }].slice(-200);
    if (!before && g.saved >= g.target) { g.reachedAt = Date.now(); toast(`🎉 「${g.name}」の目標を達成しました！`); }
    else toast(`${g.emoji || '🎯'} ${g.name}：${amount > 0 ? '+' : '−'}${yen(Math.abs(amount))}（合計 ${yen(g.saved)}）`);
    save();
  }

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = form.elements;
    const prev = goals.find((g) => g.id === editingId);
    const saved = Math.max(0, Math.round(Number(f.saved.value)) || 0);
    const data = {
      ...(prev || { log: [], created: Date.now(), startSaved: saved }),
      id: editingId || uid(), name: f.name.value.trim(), emoji: f.emoji.value.trim(),
      target: Math.max(1, Math.round(Number(f.target.value)) || 0), saved, deadline: f.deadline.value,
    };
    if (!data.name) return;
    if (data.saved < data.target) delete data.reachedAt;
    const i = goals.findIndex((g) => g.id === data.id);
    if (i >= 0) goals[i] = data; else goals.push(data);
    save();
    resetForm();
    render();
  });
  $('#sv-cancel').addEventListener('click', () => { resetForm(); render(); });
  $('#sv-delete').addEventListener('click', async () => {
    const g = goals.find((x) => x.id === editingId);
    if (!g || !await ask(`目標「${g.name}」を削除しますか？`)) return;
    goals = goals.filter((x) => x.id !== g.id);
    save();
    resetForm();
    render();
  });
  $('#sv-list').addEventListener('click', async (e) => {
    const card = e.target.closest('.sv-card[data-id]');
    const btn = e.target.closest('[data-act]');
    if (!card || !btn) return;
    const g = goals.find((x) => x.id === card.dataset.id);
    if (!g) return;
    if (btn.dataset.act === 'edit') {
      editingId = g.id;
      const f = form.elements;
      f.name.value = g.name; f.emoji.value = g.emoji || ''; f.target.value = g.target; f.saved.value = g.saved; f.deadline.value = g.deadline || '';
      $('#sv-form-title').textContent = '目標を編集';
      $('#sv-submit').textContent = '更新';
      $('#sv-cancel').hidden = false;
      $('#sv-delete').hidden = false;
      render();
      form.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const v = await askText(btn.dataset.act === 'in' ? `「${g.name}」に入れる金額` : `「${g.name}」から出す金額`, '');
    const amount = Math.round(Number(v));
    if (!v || !(amount > 0)) return;
    move(g, btn.dataset.act === 'in' ? amount : -amount);
    render();
  });

  resetForm();
  Pages.savings = {
    render,
    all: () => goals,
    homeHTML: () => (goals.length
      ? goals.filter((g) => g.saved < g.target).slice(0, 3).map((g) => {
          const pct = Math.min(100, (g.saved / g.target) * 100);
          return `<div class="sv-mini"><div class="sv-mini-head"><span>${esc(g.emoji || '🎯')} ${esc(g.name)}</span><span>${yen(g.saved)} / ${yen(g.target)}</span></div>
            <div class="meter"><span style="width:${pct}%"></span></div></div>`;
        }).join('') || '<p class="note">🎉 すべての目標を達成しています！</p>'
      : '<p class="empty">貯金目標はまだありません。<a href="#savings">貯金</a>から作れます。</p>'),
  };
})();
