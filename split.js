'use strict';

// ===================== 割り勘・立て替えの精算 =====================
(() => {
  const KEY = 'kurashi-split-v1';
  const CUR_KEY = 'kurashi-split-cur-v1';

  // group = { id, title, members: [], pays: [{ id, who, amount, memo, for: [] }], done, created }
  let groups = readStore(KEY, []);
  if (!Array.isArray(groups)) groups = [];
  const save = () => writeStore(KEY, groups);
  let curId = null;
  try { curId = localStorage.getItem(CUR_KEY); } catch { /* 無視 */ }
  const cur = () => groups.find((g) => g.id === curId) || null;

  // 各自の「払った額」「負担する額」と、最小の受け渡し
  function settle(g) {
    const paid = Object.fromEntries(g.members.map((m) => [m, 0]));
    const owe = Object.fromEntries(g.members.map((m) => [m, 0]));
    for (const p of g.pays) {
      const who = p.for.length ? p.for : g.members;
      paid[p.who] = (paid[p.who] || 0) + p.amount;
      // 1円単位で割り切れない分は、前の人から1円ずつ多めに
      const base = Math.floor(p.amount / who.length);
      let rest = p.amount - base * who.length;
      for (const m of who) { owe[m] = (owe[m] || 0) + base + (rest > 0 ? 1 : 0); rest--; }
    }
    const bal = g.members.map((m) => ({ m, v: (paid[m] || 0) - (owe[m] || 0) }));
    const debt = bal.filter((b) => b.v < 0).map((b) => ({ ...b, v: -b.v })).sort((a, b) => b.v - a.v);
    const cred = bal.filter((b) => b.v > 0).sort((a, b) => b.v - a.v);
    const moves = [];
    let i = 0, j = 0;
    while (i < debt.length && j < cred.length) {
      const x = Math.min(debt[i].v, cred[j].v);
      if (x > 0) moves.push({ from: debt[i].m, to: cred[j].m, amount: x });
      debt[i].v -= x; cred[j].v -= x;
      if (!debt[i].v) i++;
      if (!cred[j].v) j++;
    }
    return { paid, owe, moves, total: g.pays.reduce((a, p) => a + p.amount, 0) };
  }

  function render() {
    // 選択肢
    $('#sp-select').innerHTML = groups.length
      ? [...groups].sort((a, b) => b.created - a.created).map((g) => `<option value="${g.id}" ${g.id === curId ? 'selected' : ''}>${g.done ? '✔ ' : ''}${esc(g.title)}</option>`).join('')
      : '<option value="">（まだありません）</option>';
    $('#sp-select').disabled = !groups.length;
    if (!cur() && groups.length) curId = [...groups].sort((a, b) => b.created - a.created)[0].id;
    const g = cur();
    $('#sp-empty').hidden = !!g;
    $('#sp-body').hidden = !g;
    if (!g) return;
    $('#sp-select').value = g.id;
    $('#sp-title').textContent = `${g.title}（${g.members.length}人）${g.done ? ' ✔ 精算済み' : ''}`;
    const f = $('#sp-pay-form').elements;
    const prevWho = f.who.value;
    f.who.innerHTML = g.members.map((m) => `<option ${m === prevWho ? 'selected' : ''}>${esc(m)}</option>`).join('');
    if (!$('#sp-for').dataset.gid || $('#sp-for').dataset.gid !== g.id) {
      $('#sp-for').dataset.gid = g.id;
      $('#sp-for').innerHTML = g.members.map((m) => `<label class="check"><input type="checkbox" value="${esc(m)}" checked /> ${esc(m)}</label>`).join('');
    }
    $('#sp-pays').innerHTML = g.pays.length
      ? g.pays.map((p) => `<li data-id="${p.id}"><span class="dl-main"><b>${esc(p.who)}</b> が ${esc(p.memo || '立て替え')}
          <span class="note dl-memo">${p.for.length && p.for.length < g.members.length ? `${p.for.map(esc).join('・')} の分` : '全員の分'}</span></span>
          <span class="dl-when"><b>${yen(p.amount)}</b><button class="mini danger" data-del aria-label="削除">×</button></span></li>`).join('')
      : '<li class="empty">まだ立て替えはありません</li>';
    const s = settle(g);
    $('#sp-result').innerHTML = !g.pays.length ? '<p class="empty">立て替えを追加すると、ここに精算方法が出ます。</p>' : `
      <p class="note">合計 ${yen(s.total)}・1人あたり 約${yen(s.total / g.members.length)}</p>
      <table class="pay-table"><thead><tr><th>メンバー</th><th>払った</th><th>負担分</th><th>差し引き</th></tr></thead><tbody>
        ${g.members.map((m) => { const d = (s.paid[m] || 0) - (s.owe[m] || 0); return `<tr><td>${esc(m)}</td><td>${yen(s.paid[m] || 0)}</td><td>${yen(s.owe[m] || 0)}</td><td class="${d > 0 ? 'down' : d < 0 ? 'up' : ''}">${d > 0 ? '+' : d < 0 ? '−' : ''}${yen(Math.abs(d))}</td></tr>`; }).join('')}
      </tbody></table>
      <ul class="moves">${s.moves.length ? s.moves.map((mv) => `<li><b>${esc(mv.from)}</b> → <b>${esc(mv.to)}</b><span>${yen(mv.amount)}</span></li>`).join('') : '<li>精算の必要はありません 🎉</li>'}</ul>`;
    $('#sp-done').textContent = g.done ? '未精算に戻す' : '精算済みにする';
  }

  function resultText(g) {
    const s = settle(g);
    return [`【${g.title}】合計 ${yen(s.total)}`, ...s.moves.map((mv) => `${mv.from} → ${mv.to}：${yen(mv.amount)}`), s.moves.length ? '' : '精算の必要はありません'].filter(Boolean).join('\n');
  }

  $('#sp-new').addEventListener('click', () => { $('#sp-new-form').hidden = false; $('#sp-new-form').elements.title.focus(); });
  $('#sp-new-cancel').addEventListener('click', () => { $('#sp-new-form').hidden = true; });
  $('#sp-new-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const members = [...new Set(f.members.value.split(/[、,，\s]+/).map((s) => s.trim()).filter(Boolean))];
    if (members.length < 2) { alert('メンバーは2人以上入れてください（「、」で区切ります）'); return; }
    const g = { id: uid(), title: f.title.value.trim() || '割り勘', members, pays: [], done: false, created: Date.now() };
    groups.push(g);
    curId = g.id;
    try { localStorage.setItem(CUR_KEY, curId); } catch { /* 無視 */ }
    save();
    e.target.reset();
    e.target.hidden = true;
    render();
  });
  $('#sp-select').addEventListener('change', (e) => {
    curId = e.target.value;
    try { localStorage.setItem(CUR_KEY, curId); } catch { /* 無視 */ }
    render();
  });
  $('#sp-pay-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const g = cur();
    if (!g) return;
    const f = e.target.elements;
    const amount = Math.round(Number(f.amount.value));
    if (!(amount > 0)) return;
    const forList = [...$('#sp-for').querySelectorAll('input:checked')].map((c) => c.value);
    if (!forList.length) { alert('「だれの分」を1人以上選んでください'); return; }
    g.pays.push({ id: uid(), who: f.who.value, amount, memo: f.memo.value.trim(), for: forList.length === g.members.length ? [] : forList });
    save();
    f.amount.value = '';
    f.memo.value = '';
    render();
    f.amount.focus();
  });
  $('#sp-pays').addEventListener('click', (e) => {
    const li = e.target.closest('li[data-id]');
    const g = cur();
    if (!li || !g || !e.target.closest('[data-del]')) return;
    g.pays = g.pays.filter((p) => p.id !== li.dataset.id);
    save();
    render();
  });
  $('#sp-copy').addEventListener('click', async () => {
    const g = cur();
    if (!g) return;
    try { await navigator.clipboard.writeText(resultText(g)); toast('📋 精算結果をコピーしました（LINEなどに貼り付けできます）'); }
    catch { prompt('コピーしてください', resultText(g)); }
  });
  $('#sp-done').addEventListener('click', () => { const g = cur(); if (!g) return; g.done = !g.done; save(); render(); });
  $('#sp-delete').addEventListener('click', () => {
    const g = cur();
    if (!g || !confirm(`「${g.title}」を削除しますか？`)) return;
    groups = groups.filter((x) => x.id !== g.id);
    curId = null;
    save();
    render();
  });

  Pages.split = {
    render,
    settle,
    all: () => groups,
    create: (title, members) => {
      const g = { id: uid(), title: title || '割り勘', members, pays: [], done: false, created: Date.now() };
      groups.push(g);
      curId = g.id;
      try { localStorage.setItem(CUR_KEY, curId); } catch { /* 無視 */ }
      save();
      return g;
    },
  };
})();
