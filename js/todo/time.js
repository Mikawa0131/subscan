'use strict';

// ===================== 時間：時間の記録・時間割・試験の学習計画・世界時計 =====================
(() => {
  const isoNow = () => toISO(today());
  const left = (iso) => daysBetween(today(), parseDate(iso));
  const hours = (min) => (min >= 60 ? `${Math.floor(min / 60)}時間${min % 60 ? `${min % 60}分` : ''}` : `${min}分`);
  const isShown = (page) => !document.querySelector(`.page[data-page="${page}"]`).hidden;

  // ---------------- 時間の記録 ----------------
  const RUN_KEY = 'kurashi-timelog-run-v1'; // 計っている途中のもの（同期して、別の端末で止めてもよい）
  let run = readStore(RUN_KEY, null);
  const setRun = (v) => { run = v; writeStore(RUN_KEY, v); };
  crudPage({
    key: 'kurashi-timelog-v1',
    page: 'timelog',
    title: '時間の記録',
    intro: '何に何時間使ったかを記録します。「計りはじめる」を押して、終わったら「止める」。あとから手で入れることもできます。',
    fields: [
      { name: 'what', label: 'したこと', required: true, placeholder: '例：仕事・勉強・スマホ', suggest: (xs) => xs.map((x) => x.what) },
      { name: 'date', label: '日付', type: 'date', required: true },
      { name: 'minutes', label: '時間（分）', type: 'number', min: 1, step: 1, required: true },
      { name: 'memo', label: 'メモ（任意）' },
    ],
    defaults: () => ({ date: isoNow() }),
    find: { icon: '⏱️', label: '時間の記録', text: (x) => `${x.what} ${x.memo || ''}`, title: (x) => x.what, sub: (x) => `${fmtDate(parseDate(x.date))}・${hours(x.minutes)}` },
    sort: (a, b) => b.date.localeCompare(a.date) || b.created - a.created,
    row: (x) => ({ main: `<b>${esc(x.what)}</b>`, sub: [fmtDate(parseDate(x.date)), esc(x.memo || '')].filter(Boolean).join('・'), right: hours(x.minutes) }),
    summary: (items) => {
      const recent = [...new Set([...items].reverse().map((x) => x.what))].slice(0, 6);
      const runHTML = run
        ? `<p class="tl-run">計っています：<b>${esc(run.what)}</b> <span id="tl-elapsed">${elapsedText()}</span> <button type="button" class="primary mini" id="tl-stop">止める</button> <button type="button" class="ghost mini" id="tl-cancel">取り消す</button></p>`
        : `<div class="inline-add"><input id="tl-what" list="timelog-what-opts" placeholder="これからすること" aria-label="これからすること" autocomplete="off" maxlength="80" /><button type="button" class="primary" id="tl-start">計りはじめる</button></div>
          ${recent.length ? `<p class="chips">${recent.map((w) => `<button type="button" class="chip mini-chip" data-tl-start="${esc(w)}">${esc(w)}</button>`).join('')}</p>` : ''}`;
      const sumBy = (xs) => Object.entries(xs.reduce((m, x) => ({ ...m, [x.what]: (m[x.what] || 0) + (x.minutes || 0) }), {})).sort((a, b) => b[1] - a[1]);
      const week = items.filter((x) => left(x.date) > -7 && x.date <= isoNow());
      const rows = sumBy(week);
      const max = Math.max(1, ...rows.map(([, n]) => n));
      const todayMin = items.filter((x) => x.date === isoNow()).reduce((s, x) => s + x.minutes, 0);
      return `${runHTML}${items.length ? `<div class="stats-row"><div><small>今日</small><b>${hours(todayMin)}</b></div><div><small>この7日</small><b>${hours(week.reduce((s, x) => s + x.minutes, 0))}</b></div></div>
        <div class="breakdown">${rows.map(([w, n]) => `<div class="bar-row"><span class="name">${esc(w)}</span><div class="bar"><span style="width:${(n / max) * 100}%"></span></div><span class="amt">${hours(n)}</span></div>`).join('')}</div>` : ''}`;
    },
    listTitle: '記録',
    addLabel: '記録する',
  });
  function elapsedText() {
    if (!run) return '';
    const s = Math.max(0, Math.floor((Date.now() - run.start) / 1000));
    return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }
  function start(what) {
    what = String(what || '').trim();
    if (!what) { toast('することを書いてください'); return; }
    setRun({ what, start: Date.now() });
    Pages.timelog.render();
  }
  function stop() {
    if (!run) return null;
    const minutes = Math.max(1, Math.round((Date.now() - run.start) / 60000));
    const x = Pages.timelog.add({ what: run.what, date: toISO(new Date(run.start)), minutes, memo: '' });
    setRun(null);
    toast(`「${x.what}」${hours(minutes)}を記録しました`);
    Pages.timelog.render();
    return x;
  }
  const tlRoot = document.querySelector('.page[data-page="timelog"]');
  tlRoot.addEventListener('click', async (e) => {
    if (e.target.closest('#tl-start')) start($('#tl-what').value);
    const chip = e.target.closest('[data-tl-start]');
    if (chip) start(chip.dataset.tlStart);
    if (e.target.closest('#tl-stop')) stop();
    if (e.target.closest('#tl-cancel') && await ask('計っている時間を記録せずにやめますか？')) { setRun(null); Pages.timelog.render(); }
  });
  tlRoot.addEventListener('keydown', (e) => { if (e.target.id === 'tl-what' && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); start(e.target.value); } });
  setInterval(() => { const el = document.querySelector('#tl-elapsed'); if (el && isShown('timelog')) el.textContent = elapsedText(); }, 1000);
  Object.assign(Pages.timelog, { start, stop, running: () => run });

  // ---------------- 時間割 ----------------
  const DAYS = [['1', '月'], ['2', '火'], ['3', '水'], ['4', '木'], ['5', '金'], ['6', '土']];
  crudPage({
    key: 'kurashi-timetable-v1',
    page: 'timetable',
    title: '時間割',
    intro: '学校や習いごとの時間割です。下の表の空いているところを押すと、その曜日と時限で入力できます。',
    fields: [
      { name: 'day', label: '曜日', type: 'select', options: DAYS },
      { name: 'period', label: '時限', type: 'number', min: 1, max: 12, step: 1, required: true },
      { name: 'subject', label: '科目', required: true, suggest: (xs) => xs.map((x) => x.subject) },
      { name: 'room', label: '教室（任意）', suggest: (xs) => xs.map((x) => x.room) },
      { name: 'teacher', label: '先生（任意）', suggest: (xs) => xs.map((x) => x.teacher) },
      { name: 'memo', label: 'メモ（任意）', placeholder: '例：教科書を持っていく' },
    ],
    find: { icon: '🗓️', label: '時間割', text: (x) => `${x.subject} ${x.room || ''} ${x.teacher || ''}`, title: (x) => x.subject, sub: (x) => `${DAYS.find(([d]) => d === String(x.day))?.[1]}曜 ${x.period}限` },
    sort: (a, b) => Number(a.day) - Number(b.day) || a.period - b.period,
    row: (x) => ({ main: `<b>${esc(x.subject)}</b>`, sub: [esc(x.room || ''), esc(x.teacher || ''), esc(x.memo || '')].filter(Boolean).join('・'), right: `${DAYS.find(([d]) => d === String(x.day))?.[1]}曜 ${x.period}限` }),
    summary: (items) => {
      const days = DAYS.filter(([d]) => d !== '6' || items.some((x) => String(x.day) === '6'));
      const periods = Math.max(5, ...items.map((x) => x.period || 0));
      const todayDay = String(today().getDay());
      const cell = (d, p) => {
        const xs = items.filter((x) => String(x.day) === d && x.period === p);
        return xs.length
          ? xs.map((x) => `<button type="button" class="tt-cell" data-tt-edit="${x.id}" aria-label="${DAYS.find(([k]) => k === d)[1]}曜${p}限 ${esc(x.subject)}"><b>${esc(x.subject)}</b>${x.room ? `<small>${esc(x.room)}</small>` : ''}</button>`).join('')
          : `<button type="button" class="tt-cell tt-empty" data-tt-new="${d}-${p}" aria-label="${DAYS.find(([k]) => k === d)[1]}曜${p}限に追加">＋</button>`;
      };
      return `<div class="tt-wrap"><table class="tt-table"><thead><tr><th></th>${days.map(([d, n]) => `<th class="${d === todayDay ? 'today' : ''}">${n}</th>`).join('')}</tr></thead>
        <tbody>${Array.from({ length: periods }, (_, i) => `<tr><th>${i + 1}</th>${days.map(([d]) => `<td class="${d === todayDay ? 'today' : ''}">${cell(d, i + 1)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    },
    listTitle: '授業',
  });
  document.querySelector('.page[data-page="timetable"]').addEventListener('click', (e) => {
    const ed = e.target.closest('[data-tt-edit]');
    if (ed) { Pages.timetable.edit(ed.dataset.ttEdit); return; }
    const nw = e.target.closest('[data-tt-new]');
    if (!nw) return;
    const [d, p] = nw.dataset.ttNew.split('-');
    const f = $('#timetable-form');
    f.elements.day.value = d;
    f.elements.period.value = p;
    f.scrollIntoView({ behavior: 'smooth', block: 'start' });
    f.elements.subject.focus({ preventScroll: true });
  });
  Object.assign(Pages.timetable, { on: (d = today()) => Pages.timetable.all().filter((x) => String(x.day) === String(d.getDay())).sort((a, b) => a.period - b.period) });

  // ---------------- 試験の学習計画 ----------------
  const remain = (x) => Math.max(0, (x.total || 0) - (x.done || 0));
  const finished = (x) => x.total > 0 && remain(x) === 0;
  // 今日をふくめて、試験の前日までに使える日数
  const daysLeft = (x) => Math.max(1, left(x.exam));
  const perDay = (x) => Math.ceil(remain(x) / daysLeft(x));
  // 予定どおりなら、今日の終わりまでに終わっているはずの量
  function expected(x) {
    const span = Math.max(1, daysBetween(parseDate(x.from || x.exam), parseDate(x.exam)));
    const passed = Math.min(span, Math.max(0, daysBetween(parseDate(x.from || isoNow()), today()) + 1));
    return Math.round((x.total * passed) / span);
  }
  crudPage({
    key: 'kurashi-study-v1',
    page: 'study',
    title: '試験の学習計画',
    intro: '試験の日と、問題集などの量を入れると、1日にどれだけ進めればよいかを計算します。進めたら「今日進めた」で記録。',
    fields: [
      { name: 'name', label: '試験・教材', required: true, placeholder: '例：簿記2級 問題集' },
      { name: 'exam', label: '試験の日', type: 'date', required: true },
      { name: 'total', label: '全部の量', type: 'number', min: 1, step: 1, required: true },
      { name: 'unit', label: '単位', type: 'select', options: ['ページ', '問', '章', '回', '時間'] },
      { name: 'done', label: 'もう終わった量', type: 'number', min: 0, step: 1, value: 0 },
      { name: 'from', label: '始めた日', type: 'date' },
      { name: 'memo', label: 'メモ（任意）' },
    ],
    defaults: () => ({ from: isoNow() }),
    find: { icon: '📚', label: '学習計画', text: (x) => `${x.name} ${x.memo || ''}`, title: (x) => x.name, sub: (x) => `試験 ${fmtDate(parseDate(x.exam))}` },
    sort: (a, b) => finished(a) - finished(b) || a.exam.localeCompare(b.exam),
    row: (x) => {
      const u = esc(x.unit || '');
      const pct = x.total ? Math.round(((x.done || 0) / x.total) * 100) : 0;
      const d = left(x.exam);
      const late = expected(x) - (x.done || 0);
      const today = (x.log || {})[isoNow()] || 0;
      return {
        main: `<b>${esc(x.name)}</b>`,
        sub: `${x.done || 0} / ${x.total}${u}（${pct}%）${finished(x) ? '・すべて終わりました' : d < 0 ? '' : `・${late > 0 ? `<span class="up">予定より ${late}${u} 遅れ</span>` : '予定どおり'}`}${today ? `・今日 ${today}${u}` : ''}<span class="meter thin"><span style="width:${pct}%"></span></span>`,
        right: d < 0 ? '<small>試験は終わりました</small>' : `${finished(x) ? '' : `<b>1日 ${perDay(x)}${u}</b>`}<small>試験まで${d === 0 ? '今日' : `あと${d}日`}</small>`,
        cls: finished(x) || d < 0 ? 'done' : late > perDay(x) ? 'soon' : '',
      };
    },
    actions: [{ id: 'prog', label: '今日進めた', show: (x) => !finished(x) && left(x.exam) >= 0, run: async (x) => {
      const v = await askText(`「${x.name}」を今日どれだけ進めましたか？（${x.unit}）`, String(perDay(x)));
      const n = Math.round(Number(String(v ?? '').normalize('NFKC')));
      if (!n || n < 0) return;
      progress(x, n);
      Pages.study.save();
      Pages.study.render();
    } }],
    listTitle: '計画',
  });
  function progress(x, n) {
    x.done = Math.min(x.total, (x.done || 0) + n);
    x.log = { ...(x.log || {}), [isoNow()]: ((x.log || {})[isoNow()] || 0) + n };
    toast(finished(x) ? `「${x.name}」をすべて終えました！` : `${n}${x.unit} 進めました（残り ${remain(x)}${x.unit}）`);
  }
  Object.assign(Pages.study, {
    perDay, expected, progress,
    soon: (within = 7) => Pages.study.all().filter((x) => !finished(x) && left(x.exam) >= 0 && left(x.exam) <= within).map((x) => ({ id: x.id, icon: '📚', name: x.name, text: `${x.name}の試験（1日 ${perDay(x)}${x.unit}）`, date: x.exam, days: left(x.exam), go: '#study' })),
  });

  // ---------------- 世界時計 ----------------
  const CLOCK_KEY = 'kurashi-clocks-v1';
  const CITIES = [
    ['東京', 'Asia/Tokyo'], ['ソウル', 'Asia/Seoul'], ['北京・上海', 'Asia/Shanghai'], ['台北', 'Asia/Taipei'], ['香港', 'Asia/Hong_Kong'], ['シンガポール', 'Asia/Singapore'],
    ['バンコク', 'Asia/Bangkok'], ['ハノイ', 'Asia/Ho_Chi_Minh'], ['マニラ', 'Asia/Manila'], ['ジャカルタ', 'Asia/Jakarta'], ['デリー', 'Asia/Kolkata'], ['ドバイ', 'Asia/Dubai'],
    ['シドニー', 'Australia/Sydney'], ['オークランド', 'Pacific/Auckland'], ['ホノルル', 'Pacific/Honolulu'], ['ロサンゼルス', 'America/Los_Angeles'], ['シカゴ', 'America/Chicago'],
    ['ニューヨーク', 'America/New_York'], ['トロント', 'America/Toronto'], ['サンパウロ', 'America/Sao_Paulo'], ['ロンドン', 'Europe/London'], ['パリ', 'Europe/Paris'], ['ベルリン', 'Europe/Berlin'],
    ['ローマ', 'Europe/Rome'], ['マドリード', 'Europe/Madrid'], ['ヘルシンキ', 'Europe/Helsinki'], ['モスクワ', 'Europe/Moscow'], ['イスタンブール', 'Europe/Istanbul'], ['カイロ', 'Africa/Cairo'],
  ];
  const nameOf = (z) => CITIES.find(([, x]) => x === z)?.[0] || z;
  let clocks = readStore(CLOCK_KEY, null);
  if (!Array.isArray(clocks)) clocks = ['America/New_York', 'Europe/London'];
  const saveClocks = () => writeStore(CLOCK_KEY, clocks);
  // その時刻の、その地域の時差（分）。夏時間も Intl が計算する
  function offset(zone, at = new Date()) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(at).map((x) => [x.type, x.value]));
    const asUTC = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour) % 24, Number(p.minute));
    return Math.round((asUTC - Math.floor(at.getTime() / 60000) * 60000) / 60000);
  }
  // ある瞬間の、その地域の時刻と「前日・翌日」
  function zoneTime(zone, at = new Date()) {
    const off = offset(zone, at) + at.getTimezoneOffset(); // この端末との差（分）
    const d = new Date(at.getTime() + off * 60000);
    const dayDiff = daysBetween(new Date(at.getFullYear(), at.getMonth(), at.getDate()), new Date(d.getFullYear(), d.getMonth(), d.getDate()));
    return { hm: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, hour: d.getHours(), diff: off, dayDiff, d };
  }
  const diffText = (min) => (min === 0 ? '時差なし' : `${min > 0 ? '+' : '−'}${Math.floor(Math.abs(min) / 60)}時間${Math.abs(min) % 60 ? `${Math.abs(min) % 60}分` : ''}`);
  const dayText = (n) => (n === 0 ? '' : n > 0 ? '翌日' : '前日');
  const awake = (h) => h >= 8 && h < 21; // 連絡しやすい時間帯の目安
  const clockRoot = document.querySelector('.page[data-page="worldclock"]');
  clockRoot.innerHTML = `<section class="panel"><h2>世界時計</h2>
      <div class="wc-list" id="wc-list"></div>
      <div class="inline-add"><select id="wc-add-sel" aria-label="追加する都市">${CITIES.map(([n, z]) => `<option value="${z}">${n}</option>`).join('')}</select><button type="button" class="ghost" id="wc-add">都市を追加</button></div>
    </section>
    <section class="panel"><h2>会議の時刻を合わせる</h2>
      <p class="note">こちらの時刻を選ぶと、各都市が何時になるかを並べます。夜遅く・朝早くはオレンジで示します。</p>
      <div class="inline-add"><input type="date" id="wc-date" aria-label="日付" /><input type="time" id="wc-time" aria-label="こちらの時刻" step="900" /></div>
      <ul class="date-list" id="wc-plan"></ul>
    </section>`;
  function renderClocks() {
    const now = new Date();
    $('#wc-list').innerHTML = clocks.length ? clocks.map((z) => { const t = zoneTime(z, now); return `<div class="wc-item">
        <div><b>${esc(nameOf(z))}</b><small>${diffText(t.diff)}${dayText(t.dayDiff) ? `・${dayText(t.dayDiff)}` : ''}</small></div>
        <span class="wc-time ${awake(t.hour) ? '' : 'night'}">${t.hm}</span>
        <button type="button" class="ghost mini" data-wc-del="${esc(z)}" aria-label="${esc(nameOf(z))}を外す">×</button></div>`; }).join('') : '<p class="empty">下から都市を追加してください</p>';
    if (!$('#wc-date').value) $('#wc-date').value = isoNow();
    if (!$('#wc-time').value) $('#wc-time').value = `${String(Math.min(23, now.getHours() + 1)).padStart(2, '0')}:00`;
    const [h, m] = $('#wc-time').value.split(':').map(Number);
    const at = parseDate($('#wc-date').value);
    at.setHours(h, m || 0, 0, 0);
    $('#wc-plan').innerHTML = `<li><span class="dl-main"><b>こちら</b></span><span class="dl-when">${$('#wc-time').value}</span></li>` + clocks.map((z) => {
      const t = zoneTime(z, at);
      return `<li class="${awake(t.hour) ? '' : 'soon'}"><span class="dl-main"><b>${esc(nameOf(z))}</b></span><span class="dl-when">${t.hm}<small>${[dayText(t.dayDiff), awake(t.hour) ? '' : t.hour < 8 ? '朝早い' : '夜遅い'].filter(Boolean).join('・')}</small></span></li>`;
    }).join('');
  }
  clockRoot.addEventListener('click', (e) => {
    if (e.target.closest('#wc-add')) {
      const z = $('#wc-add-sel').value;
      if (clocks.includes(z)) { toast(`${nameOf(z)}はもう入っています`); return; }
      clocks.push(z); saveClocks(); renderClocks();
    }
    const del = e.target.closest('[data-wc-del]');
    if (del) { clocks = clocks.filter((z) => z !== del.dataset.wcDel); saveClocks(); renderClocks(); }
  });
  clockRoot.addEventListener('input', (e) => { if (['wc-date', 'wc-time'].includes(e.target.id)) renderClocks(); });
  setInterval(() => { if (isShown('worldclock')) renderClocks(); }, 15000);
  Pages.worldclock = { render: renderClocks, offset, zoneTime, all: () => clocks };
})();
