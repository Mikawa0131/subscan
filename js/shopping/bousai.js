'use strict';

// ===================== 防災備蓄（人数×日数で必要な量・期限のお知らせ） =====================
(() => {
  const CONF_KEY = 'kurashi-bousai-conf-v1';
  let conf = { people: 2, days: 3, ...readStore(CONF_KEY, {}) };
  // [アイコン, 名前, 単位, 1人1日あたり]
  const PRESETS = [
    ['💧', '飲料水', 'L', 3], ['🍙', '非常食（主食）', '食', 3], ['🚽', '簡易トイレ', '回', 5], ['🔥', 'カセットボンベ', '本', 0.3],
    ['🔦', '懐中電灯', '個', 0], ['🔋', '乾電池', '本', 0], ['📻', '携帯ラジオ', '台', 0], ['🔌', 'モバイルバッテリー', '個', 0],
    ['🩹', '救急セット', '個', 0], ['💊', '常備薬', '日分', 1], ['🧻', 'トイレットペーパー', 'ロール', 0.2], ['🧤', '軍手', '組', 0],
  ];
  const needOf = (x) => (x.need ? Math.ceil(x.need * conf.people * conf.days * 10) / 10 : null);
  const shortOf = (x) => { const n = needOf(x); return n == null ? 0 : Math.max(0, Math.round((n - (x.qty || 0)) * 10) / 10); };
  const left = (x) => (x.date ? daysBetween(today(), parseDate(x.date)) : null);
  // 期限が近いもの（既定：60日以内）
  const attention = (within = 60) => api.all().map((x) => ({ x, days: left(x) })).filter(({ days }) => days != null && days <= within).sort((a, b) => a.days - b.days);

  const api = crudPage({
    key: 'kurashi-bousai-v1',
    page: 'bousai',
    title: '⛑️ 防災備蓄',
    intro: '家族の人数と日数から必要な量を計算し、足りないもの・期限が近いもの（ローリングストックの入れ替え）を知らせます。',
    fields: [
      { name: 'name', label: '品目', required: true, placeholder: '例：飲料水' },
      { name: 'qty', label: 'いまある量', type: 'number', min: 0, step: 'any', value: 0 },
      { name: 'unit', label: '単位', placeholder: '例：L・食・本' },
      { name: 'need', label: '1人1日あたりの必要量（任意）', type: 'number', min: 0, step: 'any' },
      { name: 'date', label: 'いちばん早い期限（任意）', type: 'date' },
    ],
    sort: (a, b) => (shortOf(b) > 0) - (shortOf(a) > 0) || (left(a) ?? 99999) - (left(b) ?? 99999),
    row: (x) => {
      const n = needOf(x), s = shortOf(x), d = left(x);
      const u = esc(x.unit || '');
      const when = d == null ? '' : d < 0 ? `<b class="up">期限切れ</b>` : d <= 60 ? `<b class="up">期限まで${d}日</b>` : `期限 ${fmtDate(parseDate(x.date))}`;
      return {
        main: `<b>${esc(x.name)}</b>`,
        sub: `あり ${x.qty ?? 0}${u}${n != null ? `／必要 ${n}${u}` : ''}`,
        right: `<small>${s > 0 ? `<b class="up">あと${s}${u}</b>` : n != null ? '✔ 足りています' : ''}${when ? `<br>${when}` : ''}</small>`,
        cls: (d != null && d < 0) || s > 0 ? 'over' : d != null && d <= 60 ? 'soon' : '',
      };
    },
    actions: [{ id: 'buy', label: '🛒 買う', show: (x) => shortOf(x) > 0 || (left(x) ?? 999) <= 60, run: (x) => { if (Pages.shopping.add(x.name, { from: '防災備蓄', quiet: true })) toast(`🛒 「${x.name}」を買い物リストに追加しました`); } }],
    summary: (items) => {
      const shorts = items.filter((x) => shortOf(x) > 0);
      const att = attention();
      const have = new Set(items.map((x) => x.name));
      const presets = PRESETS.filter(([, n]) => !have.has(n));
      return `<div class="inline-add">
          <label>人数 <input type="number" id="bs-people" min="1" max="20" value="${conf.people}" aria-label="家族の人数" inputmode="numeric" /></label>
          <label>日数 <input type="number" id="bs-days" min="1" max="30" value="${conf.days}" aria-label="備える日数" inputmode="numeric" /></label>
          <span class="note">（目安は3日分、できれば7日分）</span>
        </div>
        ${items.length ? `<p>${shorts.length ? `<b class="up">足りないもの ${shorts.length}品</b>：${shorts.map((x) => esc(x.name)).join('、')}` : '✔ 必要量はそろっています'}${att.length ? `　<b class="up">期限が近いもの ${att.length}品</b>` : ''}</p>` : ''}
        ${presets.length ? `<p class="chips">${presets.map(([i, n, u, need]) => `<button type="button" class="chip mini-chip" data-bs-preset="${esc(n)}" data-unit="${esc(u)}" data-need="${need}">${i} ${esc(n)}</button>`).join('')}</p>` : ''}`;
    },
    addLabel: '追加',
    listTitle: '備蓄リスト',
    emptyText: 'まだありません。上のボタンから、よくある備蓄品を追加できます。',
  });

  const root = document.querySelector('.page[data-page="bousai"]');
  root.addEventListener('change', (e) => {
    if (!['bs-people', 'bs-days'].includes(e.target.id)) return;
    const v = Math.max(1, Math.min(e.target.id === 'bs-people' ? 20 : 30, Math.round(Number(e.target.value)) || 1));
    conf[e.target.id === 'bs-people' ? 'people' : 'days'] = v;
    writeStore(CONF_KEY, conf);
    api.render();
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-bs-preset]');
    if (!b) return;
    api.add({ name: b.dataset.bsPreset, qty: 0, unit: b.dataset.unit, need: Number(b.dataset.need) || null, date: '' });
    toast(`「${b.dataset.bsPreset}」を追加しました。押して、いまある量と期限を入れてください`);
    api.render();
  });

  function notify() {
    const list = attention(30);
    if (list.length) notifyOnce(`bousai|${toISO(today()).slice(0, 7)}`, `⛑️ 防災備蓄の期限が近いもの ${list.length}品`, list.slice(0, 5).map(({ x, days }) => `・${x.name}（${days < 0 ? '期限切れ' : `あと${days}日`}）`).join('\n'));
  }

  Object.assign(Pages.bousai, {
    attention, needOf, shortOf, notify,
    setConf: (c) => { Object.assign(conf, c); writeStore(CONF_KEY, conf); },
  });
})();
