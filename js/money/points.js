'use strict';

// ===================== ふるさと納税・ポイント =====================
(() => {
  const KEY = 'kurashi-points-v1';
  const ONESTOP_MAX = 5; // ワンストップ特例が使える自治体の数

  // state = { furusato: { 'YYYY': { limit, items: [{ id, date, city, amount, gift, onestop, sent }] } },
  //           points: [{ id, name, amount, unit, expiry, memo }] }
  let state = readStore(KEY, null);
  if (!state || typeof state.furusato !== 'object' || !Array.isArray(state.points)) state = { furusato: {}, points: [] };
  const save = () => writeStore(KEY, state);

  let year = String(today().getFullYear());
  const yearData = (y = year) => (state.furusato[y] ||= { limit: 0, items: [] });

  function summary(y = year) {
    const d = state.furusato[y] || { limit: 0, items: [] };
    const total = d.items.reduce((a, x) => a + x.amount, 0);
    const cities = new Set(d.items.map((x) => x.city.trim()));
    const onestopCities = new Set(d.items.filter((x) => x.onestop).map((x) => x.city.trim()));
    const unsent = d.items.filter((x) => x.onestop && !x.sent);
    return { limit: d.limit || 0, total, cities: cities.size, onestopCities: onestopCities.size, unsent, overOnestop: cities.size > ONESTOP_MAX && onestopCities.size > 0 };
  }

  function renderFurusato() {
    const t = today();
    const ys = [...new Set([String(t.getFullYear()), String(t.getFullYear() - 1), ...Object.keys(state.furusato)])].sort().reverse();
    $('#fz-year').innerHTML = ys.map((y) => `<option ${y === year ? 'selected' : ''}>${y}</option>`).join('');
    const d = yearData();
    if (document.activeElement !== $('#fz-limit')) $('#fz-limit').value = d.limit || '';
    const s = summary();
    const pct = s.limit ? Math.min(100, (s.total / s.limit) * 100) : 0;
    $('#fz-summary').innerHTML = `
      ${s.limit ? `<div class="meter ${s.total > s.limit ? 'over' : pct >= 90 ? 'near' : ''}"><span style="width:${pct}%"></span></div>` : ''}
      <div class="meter-legend"><span>${year}年の寄付 <b>${yen(s.total)}</b>${s.limit ? ` / 上限の目安 ${yen(s.limit)}` : ''}</span>
        <span>${s.limit ? (s.total > s.limit ? `<b class="up">${yen(s.total - s.limit)} 上限を超えています</b>` : `あと <b>${yen(s.limit - s.total)}</b>`) : ''}</span></div>
      ${s.overOnestop ? `<p class="note"><b class="up">⚠️ 寄付先が${s.cities}自治体あります。6自治体以上はワンストップ特例が使えないため、確定申告が必要です。</b></p>` : ''}
      ${s.unsent.length ? `<p class="note">📮 ワンストップ特例の申請書がまだの寄付：<b>${s.unsent.length}件</b>（${Number(year) + 1}年1月10日必着）</p>` : ''}`;
    $('#fz-list').innerHTML = d.items.length
      ? [...d.items].sort((a, b) => b.date.localeCompare(a.date)).map((x) => `
        <li data-id="${x.id}" class="${x.onestop && !x.sent ? 'soon' : ''}">
          <span class="dl-main"><b>${esc(x.city)}</b>${x.gift ? ` <span class="note">🎁 ${esc(x.gift)}</span>` : ''}
            <span class="note dl-memo">${fmtDate(parseDate(x.date))}${x.onestop ? `・ワンストップ ${x.sent ? '✔ 申請済み' : '未申請'}` : '・確定申告'}</span></span>
          <span class="dl-when"><b>${yen(x.amount)}</b>
            <span class="actions">${x.onestop ? `<button class="mini" data-sent>${x.sent ? '未申請に戻す' : '✔ 申請した'}</button>` : ''}<button class="mini danger" data-del aria-label="削除">×</button></span></span>
        </li>`).join('')
      : '<li class="empty">この年の寄付はまだありません</li>';
    if (!$('#fz-form').elements.date.value) $('#fz-form').elements.date.value = toISO(t);
  }

  const daysLeft = (p) => (p.expiry ? daysBetween(today(), parseDate(p.expiry)) : null);
  function renderPoints() {
    const list = [...state.points].sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999'));
    $('#pt-list').innerHTML = list.length
      ? list.map((p) => {
          const d = daysLeft(p);
          return `<li data-id="${p.id}" class="${d != null && d < 0 ? 'over' : d != null && d <= 30 ? 'soon' : ''}">
            <span class="dl-main"><b>${esc(p.name)}</b>${p.memo ? `<span class="note dl-memo">${esc(p.memo)}</span>` : ''}</span>
            <span class="dl-when"><b>${p.amount != null ? `${Number(p.amount).toLocaleString()}${esc(p.unit)}` : ''}</b>
              <small>${d == null ? '期限なし' : d < 0 ? `<b class="up">期限切れ（${-d}日前）</b>` : d === 0 ? '<b class="up">今日まで</b>' : `${fmtDate(parseDate(p.expiry))}まで（あと${d}日）`}</small>
              <span class="actions"><button class="mini" data-use>残りを変更</button><button class="mini danger" data-del aria-label="削除">×</button></span></span>
          </li>`;
        }).join('')
      : '<li class="empty">まだありません。期限のあるポイントや商品券を登録しておくと、失効を防げます。</li>';
  }

  function render() { renderFurusato(); renderPoints(); }

  $('#fz-year').addEventListener('change', (e) => { year = e.target.value; render(); });
  $('#fz-limit').addEventListener('change', (e) => { yearData().limit = Math.max(0, Math.round(Number(e.target.value)) || 0); save(); render(); });
  $('#fz-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target.elements;
    addDonation({ date: f.date.value, city: f.city.value.trim(), amount: Math.round(Number(f.amount.value)) || 0, gift: f.gift.value.trim(), onestop: f.onestop.checked });
    f.city.value = ''; f.amount.value = ''; f.gift.value = '';
    render();
  });
  function addDonation(x) {
    if (!x.city || !(x.amount > 0) || !x.date) return null;
    const item = { id: uid(), sent: false, ...x };
    (state.furusato[x.date.slice(0, 4)] ||= { limit: 0, items: [] }).items.push(item);
    year = x.date.slice(0, 4);
    save();
    return item;
  }
  $('#fz-list').addEventListener('click', async (e) => {
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    const d = yearData();
    const x = d.items.find((i) => i.id === li.dataset.id);
    if (!x) return;
    if (e.target.closest('[data-sent]')) x.sent = !x.sent;
    else if (e.target.closest('[data-del]')) { if (!await ask(`${x.city} への寄付を削除しますか？`)) return; d.items = d.items.filter((i) => i.id !== x.id); }
    else return;
    save();
    render();
  });

  $('#pt-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target.elements;
    addPoint({ name: f.name.value.trim(), amount: f.amount.value === '' ? null : Number(f.amount.value), unit: f.unit.value, expiry: f.expiry.value, memo: f.memo.value.trim() });
    e.target.reset();
    render();
  });
  function addPoint(p) {
    if (!p.name) return null;
    const x = { id: uid(), amount: null, unit: 'pt', expiry: '', memo: '', ...p };
    state.points.push(x);
    save();
    return x;
  }
  $('#pt-list').addEventListener('click', async (e) => {
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    const p = state.points.find((i) => i.id === li.dataset.id);
    if (!p) return;
    if (e.target.closest('[data-use]')) {
      const v = await askText(`「${p.name}」の今の残り（${p.unit}）`, p.amount ?? '');
      if (v === null) return;
      p.amount = v === '' ? null : Math.max(0, Number(v) || 0);
    } else if (e.target.closest('[data-del]')) {
      if (!await ask(`「${p.name}」を削除しますか？`)) return;
      state.points = state.points.filter((i) => i.id !== p.id);
    } else return;
    save();
    render();
  });

  // 12月〜翌1月10日：ワンストップ特例の申請書が残っていれば知らせる。ポイントは期限の7日前と当日
  function notify() {
    const t = today();
    const y = t.getMonth() === 11 ? String(t.getFullYear()) : t.getMonth() === 0 && t.getDate() <= 10 ? String(t.getFullYear() - 1) : null;
    if (y) {
      const s = summary(y);
      if (s.unsent.length) notifyOnce(`fz|${toISO(t)}`, `📮 ワンストップ特例の申請書 ${s.unsent.length}件`, `${Number(y) + 1}年1月10日必着です`);
    }
    for (const p of state.points) {
      const d = daysLeft(p);
      if (d === 0 || d === 7) notifyOnce(`pt|${p.id}|${d}|${p.expiry}`, `💳 ${p.name} の期限が${d === 0 ? '今日' : 'あと7日'}です`, p.amount != null ? `残り ${p.amount}${p.unit}` : '');
    }
  }

  Pages.points = {
    render,
    notify,
    summary,
    addDonation,
    addPoint,
    all: () => state.points,
    soon: (within = 30) => state.points.map((p) => ({ p, days: daysLeft(p) })).filter((x) => x.days != null && x.days <= within).sort((a, b) => a.days - b.days),
  };
})();
