'use strict';

// ===================== ゴミ出しカレンダー（曜日＋第◯週のルール） =====================
(() => {
  const WD_OPTS = [...WEEKDAY].map((w, i) => [String(i), w]);
  const PRESETS = [
    ['🔥', '燃えるゴミ'], ['🧴', 'プラスチック'], ['🥫', '缶・びん・ペットボトル'], ['📰', '古紙・段ボール'], ['🪨', '燃えないゴミ'], ['🧯', '有害ゴミ'],
  ];
  // 何週目か（1〜5）
  const nth = (d) => Math.ceil(d.getDate() / 7);
  const matches = (x, d) => (x.days || []).includes(String(d.getDay())) && (!(x.weeks || []).length || x.weeks.includes(String(nth(d))));
  const ruleText = (x) => {
    const days = (x.days || []).map((v) => WEEKDAY[v]).join('・');
    if (!days) return '曜日が未設定';
    return (x.weeks || []).length ? `第${x.weeks.join('・')} ${days}曜` : `毎週 ${days}曜`;
  };
  // 次の回収日（今日を含む・60日先まで）
  const next = (x, from = today()) => {
    for (let i = 0; i < 62; i++) { const d = addDays(from, i); if (matches(x, d)) return d; }
    return null;
  };
  const whenText = (d) => {
    const n = daysBetween(today(), d);
    return n === 0 ? '<b class="up">今日</b>' : n === 1 ? '<b>明日</b>' : `${fmtDate(d)}（あと${n}日）`;
  };

  const api = crudPage({
    key: 'kurashi-garbage-v1',
    page: 'garbage',
    title: '🗑️ ゴミ出しカレンダー',
    intro: '曜日と「第◯週」を選ぶだけ。「第◯週」を選ばなければ毎週です。前の晩と当日の朝にお知らせします（通知をオンにしている場合）。',
    fields: [
      { name: 'name', label: '種類', required: true, placeholder: '例：燃えるゴミ' },
      { name: 'days', label: '曜日', type: 'checks', options: WD_OPTS, wide: true },
      { name: 'weeks', label: '第◯週（選ばなければ毎週）', type: 'checks', options: ['1', '2', '3', '4', '5'].map((v) => [v, `第${v}`]), wide: true },
      { name: 'memo', label: 'メモ（出す時間・場所など）', placeholder: '例：朝8時まで・集積所A', wide: true },
    ],
    sort: (a, b) => (next(a)?.getTime() ?? Infinity) - (next(b)?.getTime() ?? Infinity),
    row: (x) => {
      const d = next(x);
      const n = d ? daysBetween(today(), d) : null;
      return { main: `<b>${esc(x.name)}</b>`, sub: `${ruleText(x)}${x.memo ? `・${esc(x.memo)}` : ''}`, right: d ? `<small>${whenText(d)}</small>` : '', cls: n === 0 ? 'soon' : '' };
    },
    summary: (items) => {
      const week = [...Array(7)].map((_, i) => addDays(today(), i)).map((d) => [d, items.filter((x) => matches(x, d))]);
      const have = new Set(items.map((x) => x.name));
      const presets = PRESETS.filter(([, n]) => !have.has(n));
      return (items.length ? `<div class="gb-week">${week.map(([d, xs], i) => `<div class="gb-day ${i === 0 ? 'today' : ''}"><b>${i === 0 ? '今日' : i === 1 ? '明日' : `${d.getDate()}日`}<small>(${WEEKDAY[d.getDay()]})</small></b>${xs.map((x) => `<span>${esc(x.name)}</span>`).join('') || '<span class="note">—</span>'}</div>`).join('')}</div>` : '')
        + (presets.length ? `<p class="chips">${presets.map(([i, n]) => `<button type="button" class="chip mini-chip" data-gb-preset="${esc(n)}">${i} ${esc(n)}</button>`).join('')}</p>` : '');
    },
    addLabel: '追加',
    listTitle: 'ゴミの種類',
    emptyText: 'まだありません。上の「種類」と曜日を選んで追加してください。',
  });

  document.querySelector('.page[data-page="garbage"]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-gb-preset]');
    if (!b) return;
    const f = document.querySelector('#garbage-form');
    f.elements.name.value = b.dataset.gbPreset;
    f.querySelector('input[name="days"]').focus();
    toast('曜日を選んで「追加」を押してください');
  });

  const on = (d) => api.all().filter((x) => matches(x, d));

  // 前の晩（18時以降）は明日の分、朝（10時まで）は今日の分をお知らせ
  function notify() {
    const h = new Date().getHours();
    const t = today();
    if (h >= 18) {
      const xs = on(addDays(t, 1));
      if (xs.length) notifyOnce(`garbage-eve|${toISO(t)}`, '🗑️ 明日のゴミ出し', xs.map((x) => `・${x.name}${x.memo ? `（${x.memo}）` : ''}`).join('\n'));
    } else if (h < 10) {
      const xs = on(t);
      if (xs.length) notifyOnce(`garbage-am|${toISO(t)}`, '🗑️ 今日のゴミ出し', xs.map((x) => `・${x.name}${x.memo ? `（${x.memo}）` : ''}`).join('\n'));
    }
  }

  Object.assign(Pages.garbage, { on, next, notify, ruleText });
})();
