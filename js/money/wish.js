'use strict';

// ===================== 欲しいものリスト（冷却期間つき） =====================
(() => {
  const KEY = 'kurashi-wish-v1';

  // item = { id, name, price, url, reason, wait(日), added(ms), status: 'waiting'|'bought'|'skipped', decidedAt }
  let items = readStore(KEY, []);
  if (!Array.isArray(items)) items = [];
  const save = () => writeStore(KEY, items);

  const form = $('#ws-form');
  const ageDays = (x) => daysBetween(new Date(new Date(x.added).toDateString()), today());
  const left = (x) => Math.max(0, x.wait - ageDays(x));

  function render() {
    const waiting = items.filter((x) => x.status === 'waiting').sort((a, b) => left(a) - left(b));
    const decided = items.filter((x) => x.status !== 'waiting').sort((a, b) => (b.decidedAt || 0) - (a.decidedAt || 0));
    const sum = (st) => items.filter((x) => x.status === st).reduce((a, x) => a + (Number(x.price) || 0), 0);
    $('#ws-title').textContent = `欲しいもの ${waiting.length}件`;
    $('#ws-stats').innerHTML = items.some((x) => x.status === 'skipped')
      ? `🎉 我慢できた金額 <b>${yen(sum('skipped'))}</b>（${items.filter((x) => x.status === 'skipped').length}件）`
      : '';
    const row = (x) => {
      const ready = x.status === 'waiting' && left(x) === 0;
      const pct = Math.min(100, (ageDays(x) / x.wait) * 100);
      return `<li data-id="${x.id}" class="${x.status} ${ready ? 'soon' : ''}">
        <span class="dl-main"><b>🛍️ ${esc(x.name)}</b>${x.price ? ` <span class="tag gray">${yen(x.price)}</span>` : ''}
          ${x.reason ? `<span class="note dl-memo">理由：${esc(x.reason)}</span>` : ''}
          ${x.url ? `<a class="note" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">リンクを開く ↗</a>` : ''}
          ${x.status === 'waiting' && !ready ? `<span class="meter thin"><span style="width:${pct}%"></span></span>` : ''}</span>
        <span class="dl-when">
          ${x.status === 'waiting'
            ? (ready ? '<small><b>考える期間が終わりました。まだ欲しい？</b></small><span class="actions"><button class="mini primary" data-act="buy">買う</button><button class="mini" data-act="skip">やめる</button></span>'
              : `<small>あと${left(x)}日</small><span class="actions"><button class="mini ghost" data-act="skip">もういらない</button></span>`)
            : `<small>${x.status === 'bought' ? '買った' : 'やめた'}・${fmtDate(new Date(x.decidedAt))}</small><button class="mini ghost" data-act="del">消す</button>`}
        </span>
      </li>`;
    };
    $('#ws-list').innerHTML = [...waiting, ...decided].map(row).join('')
      || '<li class="empty">欲しいものはありません。衝動買いしそうになったら、まずここに入れてみましょう。</li>';
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements;
    const name = f.name.value.trim();
    if (!name) return;
    items.push({
      id: uid(), name, price: Math.max(0, Math.round(Number(f.price.value)) || 0), url: f.url.value.trim(),
      reason: f.reason.value.trim(), wait: Number(f.wait.value), added: Date.now(), status: 'waiting',
    });
    save();
    toast(`🛍️ 「${name}」を${f.wait.value}日間考えます`);
    form.reset();
    render();
  });

  $('#ws-list').addEventListener('click', async (e) => {
    const li = e.target.closest('li[data-id]');
    const btn = e.target.closest('[data-act]');
    if (!li || !btn) return;
    const x = items.find((i) => i.id === li.dataset.id);
    if (!x) return;
    if (btn.dataset.act === 'buy') {
      const v = await askText(`「${x.name}」の実際の金額（家計簿に記録します。空欄なら記録しません）`, x.price || '');
      if (v === null) return;
      const amount = Math.round(Number(v));
      if (amount > 0) {
        Pages.budget.addTx({ amount, category: NLP.guessCategory(x.name) === 'その他' ? '趣味・娯楽' : NLP.guessCategory(x.name), memo: x.name });
        toast(`📒 ${x.name} ${yen(amount)} を家計簿に記録しました`);
      }
      x.status = 'bought';
      x.decidedAt = Date.now();
    } else if (btn.dataset.act === 'skip') {
      x.status = 'skipped';
      x.decidedAt = Date.now();
      toast(x.price ? `🎉 ${yen(x.price)} 節約できました！` : '🎉 衝動買いをがまんできました！');
    } else if (btn.dataset.act === 'del') {
      items = items.filter((i) => i.id !== x.id);
    }
    save();
    render();
  });

  Pages.wish = {
    render,
    all: () => items,
    skippedTotal: () => items.filter((x) => x.status === 'skipped').reduce((a, x) => a + (Number(x.price) || 0), 0),
  };
})();
