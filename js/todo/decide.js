'use strict';

// ===================== 比較して決める表 =====================
// 候補（行）を、大事にしたいこと（列）ごとに 1〜5 点で採点し、重要度をかけた合計で比べる。
(() => {
  const KEY = 'kurashi-decide-v1';
  let list = readStore(KEY, []);
  if (!Array.isArray(list)) list = [];
  let currentId = list.at(-1)?.id || null;
  const save = () => writeStore(KEY, list);
  const cur = () => list.find((x) => x.id === currentId);
  const WEIGHTS = [['1', '少し大事'], ['2', '大事'], ['3', 'とても大事']];

  // 各候補の点数（満点に対する割合 0〜100）。採点していないところは数えない
  function scores(d) {
    return d.options.map((o) => {
      let got = 0, max = 0;
      d.criteria.forEach((c) => { const s = Number(o.s?.[c.id]); if (s) { got += s * c.w; max += 5 * c.w; } });
      return { o, pct: max ? Math.round((got / max) * 100) : null };
    });
  }

  const root = document.querySelector('.page[data-page="decide"]');
  root.innerHTML = `<section class="panel"><h2>比較して決める表</h2>
      <p class="note">候補を、大事にしたいことごとに1〜5点で採点します。重要度をかけた合計で、いちばん合う候補が分かります。</p>
      <div class="inline-add"><input id="dc-title" placeholder="決めたいこと（例：引っ越し先）" aria-label="決めたいこと" maxlength="80" autocomplete="off" /><button type="button" class="primary" id="dc-new">新しく作る</button></div>
      <p class="chips" id="dc-tabs"></p>
    </section>
    <section class="panel" id="dc-board" hidden></section>`;

  function render() {
    $('#dc-tabs').innerHTML = list.map((d) => `<button type="button" class="chip mini-chip ${d.id === currentId ? 'on' : ''}" data-dc-open="${d.id}" aria-pressed="${d.id === currentId}">${esc(d.title)}</button>`).join('');
    const d = cur();
    const board = $('#dc-board');
    board.hidden = !d;
    if (!d) return;
    const sc = scores(d);
    const best = Math.max(-1, ...sc.map((x) => x.pct ?? -1));
    const opt = (o, c) => `<select data-dc-score="${o.id}|${c.id}" aria-label="${esc(o.name)}の「${esc(c.name)}」の点数"><option value="">—</option>${[5, 4, 3, 2, 1].map((n) => `<option ${Number(o.s?.[c.id]) === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    board.innerHTML = `<div class="list-head"><h2>${esc(d.title)}</h2><button type="button" class="ghost mini" id="dc-del">この表を削除</button></div>
      <h3 class="dc-h">大事にしたいこと</h3>
      <div class="dc-crits">${d.criteria.map((c) => `<div class="dc-crit"><input value="${esc(c.name)}" data-dc-cname="${c.id}" aria-label="大事にしたいこと" maxlength="30" />
        <select data-dc-w="${c.id}" aria-label="「${esc(c.name)}」の重要度">${WEIGHTS.map(([v, l]) => `<option value="${v}" ${String(c.w) === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <button type="button" class="ghost mini" data-dc-cdel="${c.id}" aria-label="「${esc(c.name)}」を外す">×</button></div>`).join('')}</div>
      <div class="inline-add"><input id="dc-crit" placeholder="大事にしたいことを足す（例：家賃）" aria-label="大事にしたいことを足す" maxlength="30" autocomplete="off" /><button type="button" class="ghost" id="dc-crit-add">項目を足す</button></div>
      <h3 class="dc-h">候補と点数（5がいちばん良い）</h3>
      <div class="dc-opts">${[...sc].sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1)).map(({ o, pct }) => `<div class="dc-opt ${pct != null && pct === best ? 'best' : ''}">
        <div class="dc-opt-head"><input value="${esc(o.name)}" data-dc-oname="${o.id}" aria-label="候補の名前" maxlength="40" />
          <span class="dc-total">${pct == null ? '—' : `${pct}点`}${pct != null && pct === best ? '<small>いちばん合う</small>' : ''}</span>
          <button type="button" class="ghost mini" data-dc-odel="${o.id}" aria-label="「${esc(o.name)}」を外す">×</button></div>
        <div class="dc-scores">${d.criteria.map((c) => `<label>${esc(c.name)}${opt(o, c)}</label>`).join('')}</div></div>`).join('') || '<p class="empty">下から候補を足してください</p>'}</div>
      <div class="inline-add"><input id="dc-opt" placeholder="候補を足す（例：A駅の部屋）" aria-label="候補を足す" maxlength="40" autocomplete="off" /><button type="button" class="ghost" id="dc-opt-add">候補を足す</button></div>
      <p class="note">点数は「その候補が、その点でどれだけ良いか」です（家賃なら、安いほど高い点）。決め手は数字だけでなく、迷ったときの整理に使ってください。</p>`;
  }

  function create(title) {
    title = String(title || '').trim();
    if (!title) { toast('決めたいことを書いてください'); return null; }
    const d = { id: uid(), title, created: Date.now(), criteria: [{ id: uid(), name: '値段', w: 2 }, { id: uid(), name: '便利さ', w: 2 }], options: [] };
    list.push(d); currentId = d.id; save(); render();
    return d;
  }
  const addOption = (d, name) => { name = String(name || '').trim(); if (!name) return null; const o = { id: uid(), name, s: {} }; d.options.push(o); save(); render(); return o; };
  const addCriterion = (d, name, w = 2) => { name = String(name || '').trim(); if (!name) return null; const c = { id: uid(), name, w }; d.criteria.push(c); save(); render(); return c; };

  root.addEventListener('click', async (e) => {
    const t = e.target;
    if (t.closest('#dc-new')) { if (create($('#dc-title').value)) $('#dc-title').value = ''; return; }
    const open = t.closest('[data-dc-open]');
    if (open) { currentId = open.dataset.dcOpen; render(); return; }
    const d = cur();
    if (!d) return;
    if (t.closest('#dc-opt-add')) { if (addOption(d, $('#dc-opt').value)) $('#dc-opt').focus(); }
    if (t.closest('#dc-crit-add')) { if (addCriterion(d, $('#dc-crit').value)) $('#dc-crit').focus(); }
    const od = t.closest('[data-dc-odel]');
    if (od) { d.options = d.options.filter((o) => o.id !== od.dataset.dcOdel); save(); render(); }
    const cd = t.closest('[data-dc-cdel]');
    if (cd) { d.criteria = d.criteria.filter((c) => c.id !== cd.dataset.dcCdel); d.options.forEach((o) => { delete o.s?.[cd.dataset.dcCdel]; }); save(); render(); }
    if (t.closest('#dc-del') && await ask(`「${d.title}」の表を削除しますか？`)) { list = list.filter((x) => x.id !== d.id); currentId = list.at(-1)?.id || null; save(); render(); }
  });
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    const map = { 'dc-title': '#dc-new', 'dc-opt': '#dc-opt-add', 'dc-crit': '#dc-crit-add' };
    if (map[e.target.id]) { e.preventDefault(); $(map[e.target.id]).click(); }
  });
  // 名前・点数・重要度の変更（名前は入力し終わったときに保存）
  root.addEventListener('change', (e) => {
    const d = cur();
    if (!d) return;
    const t = e.target;
    if (t.dataset.dcScore) { const [oid, cid] = t.dataset.dcScore.split('|'); const o = d.options.find((x) => x.id === oid); o.s = { ...(o.s || {}), [cid]: t.value ? Number(t.value) : undefined }; }
    else if (t.dataset.dcW) d.criteria.find((c) => c.id === t.dataset.dcW).w = Number(t.value);
    else if (t.dataset.dcCname) d.criteria.find((c) => c.id === t.dataset.dcCname).name = t.value.trim() || '（名前なし）';
    else if (t.dataset.dcOname) d.options.find((o) => o.id === t.dataset.dcOname).name = t.value.trim() || '（名前なし）';
    else return;
    save();
    render();
    // 描き直しても、いま操作していた場所にキーボードの位置を戻す
    const key = Object.keys(t.dataset)[0];
    root.querySelector(`[data-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}="${t.dataset[key]}"]`)?.focus({ preventScroll: true });
  });

  Pages.decide = { render, all: () => list, create, addOption, addCriterion, scores, open: (id) => { currentId = id; render(); } };
})();
