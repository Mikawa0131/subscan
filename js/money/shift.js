'use strict';

// ===================== シフト・バイト代 =====================
(() => {
  const isoNow = () => toISO(today());
  const toMin = (hm) => { const [h, m] = String(hm || '').split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : null; };
  const hours = (min) => `${Math.floor(min / 60)}時間${min % 60 ? `${min % 60}分` : ''}`;
  // 深夜（22時〜翌5時）の時間帯。日をまたぐ勤務のため2日分を見る
  const NIGHT = [[0, 300], [1320, 1740], [2760, 2880]];

  // 勤務時間（休憩を引いた分）・深夜の分・給料の見込み
  function calc(x) {
    const s = toMin(x.start);
    let e = toMin(x.end);
    if (s == null || e == null) return { min: 0, night: 0, pay: x.transport || 0 };
    if (e <= s) e += 1440; // 日をまたぐ
    const min = Math.max(0, e - s - (x.rest || 0));
    // 休憩は深夜でない時間にとったものとして数える
    const night = Math.min(min, NIGHT.reduce((n, [a, b]) => n + Math.max(0, Math.min(e, b) - Math.max(s, a)), 0));
    const wage = x.wage || 0;
    const pay = Math.round((wage * min) / 60 + (x.night ? (wage * 0.25 * night) / 60 : 0)) + (x.transport || 0);
    return { min, night, pay };
  }

  const lastOf = (job) => [...(Pages.shift ? Pages.shift.all() : readStore('kurashi-shift-v1', []))].reverse().find((x) => !job || x.job === job);
  crudPage({
    key: 'kurashi-shift-v1',
    page: 'shift',
    title: 'シフト・バイト代',
    intro: '勤務の時間と時給から、給料の見込みを計算します。日をまたぐ勤務もそのまま入れられます。税金や保険料は引いていない目安です。',
    fields: [
      { name: 'job', label: '勤め先', required: true, placeholder: '例：駅前のカフェ', suggest: (xs) => xs.map((x) => x.job) },
      { name: 'date', label: '日付', type: 'date', required: true },
      { name: 'start', label: '開始', type: 'time', required: true },
      { name: 'end', label: '終了', type: 'time', required: true },
      { name: 'rest', label: '休憩（分）', type: 'number', min: 0, step: 5, value: 0 },
      { name: 'wage', label: '時給（円）', type: 'number', min: 0, step: 1, required: true },
      { name: 'transport', label: '交通費（円）', type: 'number', min: 0, step: 1 },
      { name: 'memo', label: 'メモ（任意）' },
      { name: 'night', label: '22時〜5時は25%増し', type: 'checkbox' },
    ],
    // 前回と同じ勤め先・時給・時間を最初から入れておく
    defaults: () => { const l = lastOf(); return { date: isoNow(), job: l?.job || '', wage: l?.wage ?? null, start: l?.start || '', end: l?.end || '', rest: l?.rest ?? 0, transport: l?.transport ?? null, night: !!l?.night }; },
    find: { icon: '💼', label: 'シフト', text: (x) => `${x.job} ${x.date} ${x.memo || ''}`, title: (x) => `${x.job} ${fmtDate(parseDate(x.date))}`, sub: (x) => `${x.start}〜${x.end}` },
    sort: (a, b) => b.date.localeCompare(a.date) || b.start.localeCompare(a.start),
    row: (x) => {
      const c = calc(x);
      const future = x.date > isoNow();
      return {
        main: `<b>${fmtDate(parseDate(x.date))} ${esc(x.start)}〜${esc(x.end)}</b>`,
        sub: [esc(x.job), hours(c.min), c.night && x.night ? `深夜${hours(c.night)}` : '', x.rest ? `休憩${x.rest}分` : '', esc(x.memo || '')].filter(Boolean).join('・'),
        right: `${yen(c.pay)}<small>${future ? '予定' : ''}</small>`,
        cls: x.date === isoNow() ? 'soon' : '',
      };
    },
    summary: (items) => {
      if (!items.length) return '';
      const ym = isoNow().slice(0, 7), y = ym.slice(0, 4);
      const month = items.filter((x) => x.date.startsWith(ym));
      const tot = (xs) => xs.reduce((a, x) => { const c = calc(x); return { min: a.min + c.min, pay: a.pay + c.pay }; }, { min: 0, pay: 0 });
      const m = tot(month), done = tot(month.filter((x) => x.date <= isoNow()));
      const jobs = [...new Set(month.map((x) => x.job))];
      const next = items.filter((x) => x.date >= isoNow()).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start)).slice(0, 3);
      return `<div class="stats-row">
          <div><small>今月の見込み</small><b>${yen(m.pay)}</b><small>${hours(m.min)}・${month.length}回</small></div>
          <div><small>今月ここまで</small><b>${yen(done.pay)}</b></div>
          <div><small>今年の合計</small><b>${yen(tot(items.filter((x) => x.date.startsWith(y))).pay)}</b></div>
        </div>
        ${jobs.length > 1 ? `<p class="note">${jobs.map((j) => `${esc(j)}：${yen(tot(month.filter((x) => x.job === j)).pay)}`).join('　')}</p>` : ''}
        ${next.length ? `<p>次のシフト：${next.map((x) => `${fmtDate(parseDate(x.date))} ${esc(x.start)}〜`).join('、')}</p>` : ''}`;
    },
    listTitle: 'シフト',
    addLabel: '記録する',
  });
  // 勤め先を選んだら、その勤め先の前回の時給などを入れる
  $('#shift-form').elements.job.addEventListener('change', (e) => {
    const l = lastOf(e.target.value);
    if (!l) return;
    const f = $('#shift-form').elements;
    f.wage.value = l.wage ?? '';
    f.transport.value = l.transport ?? '';
    f.night.checked = !!l.night;
  });

  Object.assign(Pages.shift, { calc, on: (iso) => Pages.shift.all().filter((x) => x.date === iso).sort((a, b) => a.start.localeCompare(b.start)) });
})();
