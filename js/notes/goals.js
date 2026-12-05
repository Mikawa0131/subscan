'use strict';

// ===================== 目標（数字で測れる指標つき） =====================
(() => {
  const KEY = 'kurashi-goals-v1';

  // goal = { id, title, why, deadline, krs: [{ id, title, target, current, unit }], done, created }
  let goals = readStore(KEY, []);
  if (!Array.isArray(goals)) goals = [];
  const save = () => writeStore(KEY, goals);

  const krPct = (k) => (k.target > 0 ? Math.min(100, (k.current / k.target) * 100) : 0);
  const goalPct = (g) => (g.krs.length ? g.krs.reduce((a, k) => a + krPct(k), 0) / g.krs.length : 0);

  function cardHTML(g) {
    const pct = goalPct(g);
    const days = g.deadline ? daysBetween(today(), parseDate(g.deadline)) : null;
    return `<section class="panel gl-card ${g.done ? 'done' : ''}" data-id="${g.id}">
      <div class="list-head">
        <h2>🏁 ${esc(g.title)}</h2>
        <span class="note">${g.done ? '✔ 達成' : days == null ? '' : days < 0 ? `<b class="up">期限を${-days}日過ぎ</b>` : `あと${days}日（${fmtDate(parseDate(g.deadline))}）`}</span>
      </div>
      ${g.why ? `<p class="note">💭 ${esc(g.why)}</p>` : ''}
      <div class="gl-total"><b>${Math.floor(pct)}%</b><div class="meter"><span style="width:${pct}%"></span></div></div>
      <ul class="kr-list">
        ${g.krs.map((k) => `<li data-kr="${k.id}">
          <span class="kr-title">${esc(k.title)}</span>
          <span class="kr-num"><button class="mini" data-d="-1" aria-label="1減らす">−</button>
            <input type="number" value="${k.current}" step="any" data-cur aria-label="現在の値" /> / ${k.target}${esc(k.unit || '')}
            <button class="mini" data-d="1" aria-label="1増やす">＋</button></span>
          <span class="meter thin"><span style="width:${krPct(k)}%"></span></span>
          <button class="mini danger" data-del-kr aria-label="指標を削除">×</button>
        </li>`).join('') || '<li class="empty">下から「指標」を追加しましょう（例：オンライン英会話 30回）。</li>'}
      </ul>
      <form class="inline-add kr-form">
        <input name="title" aria-label="指標の名前" placeholder="指標（例：単語を覚える）" maxlength="50" required />
        <input name="target" aria-label="目標値" type="number" min="1" step="any" placeholder="目標値" required style="max-width:90px" />
        <input name="unit" aria-label="単位" placeholder="単位" maxlength="6" style="max-width:70px" />
        <button class="ghost">＋ 指標</button>
      </form>
      <div class="actions gl-actions">
        <button class="mini ghost" data-done>${g.done ? '達成を取り消す' : '✔ 達成にする'}</button>
        <button class="mini danger" data-del>削除</button>
      </div>
    </section>`;
  }

  function render() {
    const list = [...goals].sort((a, b) => a.done - b.done || (a.deadline || '9999').localeCompare(b.deadline || '9999'));
    $('#gl-list').innerHTML = list.length
      ? list.map(cardHTML).join('')
      : '<section class="panel"><p class="empty">まだ目標がありません。今年やりたいこと・身につけたいことを書いてみましょう。</p></section>';
  }

  $('#gl-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const title = f.title.value.trim();
    if (!title) return;
    goals.push({ id: uid(), title, why: f.why.value.trim(), deadline: f.deadline.value, krs: [], done: false, created: Date.now() });
    save();
    e.target.reset();
    render();
  });

  const find = (el) => {
    const card = el.closest('.gl-card[data-id]');
    const g = card && goals.find((x) => x.id === card.dataset.id);
    const li = el.closest('[data-kr]');
    const k = g && li && g.krs.find((x) => x.id === li.dataset.kr);
    return { g, k };
  };
  const afterChange = (g, k) => {
    save();
    if (k && k.current >= k.target && !k.reached) { k.reached = true; save(); toast(`🎯 「${k.title}」を達成しました！`); }
    if (g.krs.length && g.krs.every((x) => x.current >= x.target) && !g.done) {
      g.done = true; save(); toast(`🏁 目標「${g.title}」を達成しました！おめでとうございます！`);
    }
    render();
  };

  $('#gl-list').addEventListener('click', async (e) => {
    const { g, k } = find(e.target);
    if (!g) return;
    const d = e.target.closest('[data-d]');
    if (d && k) { k.current = Math.max(0, Math.round((k.current + Number(d.dataset.d)) * 100) / 100); afterChange(g, k); return; }
    if (e.target.closest('[data-del-kr]') && k) { g.krs = g.krs.filter((x) => x.id !== k.id); save(); render(); return; }
    if (e.target.closest('[data-done]')) { g.done = !g.done; save(); render(); return; }
    if (e.target.closest('[data-del]') && await ask(`目標「${g.title}」を削除しますか？`)) { goals = goals.filter((x) => x.id !== g.id); save(); render(); }
  });
  $('#gl-list').addEventListener('change', (e) => {
    if (!e.target.matches('[data-cur]')) return;
    const { g, k } = find(e.target);
    if (!g || !k) return;
    k.current = Math.max(0, Number(e.target.value) || 0);
    afterChange(g, k);
  });
  $('#gl-list').addEventListener('submit', (e) => {
    if (!e.target.matches('.kr-form')) return;
    e.preventDefault();
    const { g } = find(e.target);
    if (!g) return;
    const f = e.target.elements;
    g.krs.push({ id: uid(), title: f.title.value.trim(), target: Number(f.target.value) || 1, current: 0, unit: f.unit.value.trim() });
    g.done = false;
    save();
    render();
  });

  Pages.goals = {
    render,
    all: () => goals,
    homeHTML: () => {
      const open = goals.filter((g) => !g.done);
      return open.length
        ? open.slice(0, 3).map((g) => `<div class="sv-mini"><div class="sv-mini-head"><span>🏁 ${esc(g.title)}</span><span>${Math.floor(goalPct(g))}%</span></div><div class="meter"><span style="width:${goalPct(g)}%"></span></div></div>`).join('')
        : goals.length
          ? `<p class="note">🎉 目標をすべて達成しました（${goals.length}件）。次の目標を立ててみましょう。</p>`
          : '<p class="empty">目標はまだありません。<a href="#goals">目標</a>から作れます。</p>';
    },
  };
})();
