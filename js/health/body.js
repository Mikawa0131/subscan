'use strict';

// ===================== からだ：周期・検診結果・運動・睡眠・呼吸と瞑想・目の休憩 =====================
(() => {
  const sum = (xs, f) => xs.reduce((a, x) => a + (Number(f(x)) || 0), 0);
  const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const stats = (cells) => `<div class="stats-row">${cells.map(([l, v, sub]) => `<div><small>${l}</small><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`).join('')}</div>`;
  const weekStart = (d = today()) => addDays(d, -((d.getDay() + 6) % 7)); // 月曜はじまり

  // ---------------- 🌸 周期の記録 ----------------
  // { start, end, flow, symptoms: [], memo }
  const SYM = ['腹痛', '頭痛', '腰痛', 'だるい', 'ねむい', 'イライラ', '気分の落ち込み', 'むくみ', '肌あれ'];
  function cycleInfo(items) {
    const starts = items.map((x) => x.start).filter(Boolean).sort();
    const lens = [];
    for (let i = 1; i < starts.length; i++) {
      const n = daysBetween(parseDate(starts[i - 1]), parseDate(starts[i]));
      if (n >= 15 && n <= 60) lens.push(n); // 記録漏れなどの極端な値は除く
    }
    const recent = lens.slice(-6);
    const length = recent.length ? Math.round(avg(recent)) : 28;
    const last = starts.at(-1);
    if (!last) return { length, known: false };
    let next = addDays(parseDate(last), length);
    while (next < today()) next = addDays(next, length);
    const day = daysBetween(parseDate(last), today()) + 1;
    return { length, known: recent.length > 0, last, day, next, ovulation: addDays(next, -14), daysToNext: daysBetween(today(), next) };
  }
  const cycle = crudPage({
    key: 'kurashi-cycle-v1',
    page: 'cycle',
    title: '🌸 周期の記録',
    intro: '始まった日を記録すると、平均の周期から次の予定日の目安を出します。※ 目安です。避妊や診断には使わないでください。',
    fields: [
      { name: 'start', label: '始まった日', type: 'date', value: () => toISO(today()), required: true },
      { name: 'end', label: '終わった日（任意）', type: 'date' },
      { name: 'flow', label: '量', type: 'select', options: ['ふつう', '少なめ', '多め'] },
      { name: 'symptoms', label: '気になる症状', type: 'checks', options: SYM, wide: true },
      { name: 'memo', label: 'メモ', wide: true },
    ],
    sort: (a, b) => (b.start || '').localeCompare(a.start || ''),
    row: (x) => ({
      main: `<b>${fmtDate(parseDate(x.start))}〜${x.end ? fmtDate(parseDate(x.end)) : ''}</b>`,
      sub: `${x.end ? `${daysBetween(parseDate(x.start), parseDate(x.end)) + 1}日間・` : ''}${esc(x.flow || '')}${(x.symptoms || []).length ? `・${x.symptoms.map(esc).join('、')}` : ''}${x.memo ? `・${esc(x.memo)}` : ''}`,
    }),
    actions: [{ id: 'end', label: '今日で終わり', show: (x) => !x.end && daysBetween(parseDate(x.start), today()) <= 14, run: (x) => { x.end = toISO(today()); } }],
    summary: (items) => {
      const c = cycleInfo(items);
      if (!c.last) return '';
      return stats([
        ['次の予定日（目安）', `${fmtDate(c.next)}`, c.daysToNext === 0 ? '今日ごろ' : `あと${c.daysToNext}日`],
        ['今日は', `${c.day}日目`],
        ['平均の周期', `${c.length}日`, c.known ? '直近6回の平均' : '記録が2回以上で計算'],
        ['排卵日（目安）', fmtDate(c.ovulation)],
      ]);
    },
    addLabel: '記録',
    listTitle: '記録',
    emptyText: 'まだありません。',
  });
  Object.assign(Pages.cycle, {
    info: () => cycleInfo(cycle.all()),
    soon: (within = 3) => { const c = cycleInfo(cycle.all()); return c.last && c.daysToNext <= within ? c : null; },
  });

  // ---------------- 🩺 検診結果 ----------------
  // 基準値はおおまかな一般的な目安（施設によって違う）
  const ITEMS = {
    体重: ['kg'], BMI: ['', 18.5, 25], 腹囲: ['cm', null, 85], '血圧（上）': ['mmHg', null, 130], '血圧（下）': ['mmHg', null, 85],
    空腹時血糖: ['mg/dL', null, 100], HbA1c: ['%', null, 5.6], LDLコレステロール: ['mg/dL', null, 120], HDLコレステロール: ['mg/dL', 40, null],
    中性脂肪: ['mg/dL', null, 150], AST: ['U/L', null, 31], ALT: ['U/L', null, 31], 'γ-GTP': ['U/L', null, 51], 尿酸: ['mg/dL', null, 7], 'eGFR': ['', 60, null], ヘモグロビン: ['g/dL', 12, null],
  };
  const judge = (item, v) => {
    const [, lo, hi] = ITEMS[item] || [];
    if (v == null) return '';
    if (hi != null && v > hi) return 'high';
    if (lo != null && v < lo) return 'low';
    return 'ok';
  };
  let lastCheckDate = '';
  const checkup = crudPage({
    key: 'kurashi-checkup-v1',
    page: 'checkup',
    title: '🩺 健康診断の結果',
    intro: '毎年の結果を入れておくと、項目ごとに前回とくらべられます。基準値はおおまかな目安です（施設によって違います）。',
    fields: [
      { name: 'date', label: '受けた日', type: 'date', value: () => toISO(today()), required: true },
      { name: 'item', label: '項目', type: 'select', options: Object.keys(ITEMS) },
      { name: 'value', label: '値', type: 'number', step: 'any', required: true },
      { name: 'memo', label: 'メモ（判定・医師のコメントなど）', wide: true },
    ],
    sort: (a, b) => (b.date || '').localeCompare(a.date || '') || Object.keys(ITEMS).indexOf(a.item) - Object.keys(ITEMS).indexOf(b.item),
    row: (x) => {
      const j = judge(x.item, x.value);
      return {
        main: `<b>${esc(x.item)}</b> ${x.value}${esc(ITEMS[x.item]?.[0] || '')}`,
        sub: `${fmtDate(parseDate(x.date))}${x.memo ? `・${esc(x.memo)}` : ''}`,
        right: j === 'high' ? '<small class="up">高め</small>' : j === 'low' ? '<small class="up">低め</small>' : '',
      };
    },
    summary: (items) => {
      const latest = Object.keys(ITEMS).map((k) => {
        const xs = items.filter((x) => x.item === k).sort((a, b) => a.date.localeCompare(b.date));
        return xs.length ? [k, xs.at(-1), xs.at(-2)] : null;
      }).filter(Boolean);
      if (!latest.length) return '';
      return `<table class="ck-table"><thead><tr><th>項目</th><th>最新</th><th>前回から</th></tr></thead><tbody>${latest.map(([k, x, prev]) => {
        const j = judge(k, x.value);
        const d = prev ? Math.round((x.value - prev.value) * 100) / 100 : null;
        return `<tr><td>${esc(k)}</td><td class="${j === 'ok' ? '' : 'up'}">${x.value}${esc(ITEMS[k][0])}</td><td>${d == null ? '—' : `${d > 0 ? '+' : ''}${d}`}</td></tr>`;
      }).join('')}</tbody></table>`;
    },
    onSave: (x) => { lastCheckDate = x.date; },
    addLabel: '記録',
    listTitle: '記録（新しい順）',
    emptyText: 'まだありません。',
    defaults: () => ({ date: lastCheckDate || toISO(today()) }),
  });
  Object.assign(Pages.checkup, { judge, ITEMS });

  // ---------------- 🏃 運動ログ ----------------
  const METS = { ウォーキング: 3.5, ランニング: 8, 自転車: 6, 筋トレ: 5, ヨガ: 2.5, ストレッチ: 2.3, 水泳: 7, 球技: 6, ダンス: 5, 登山: 6.5, その他: 4 };
  // 体重は検診結果のいちばん新しい値（なければ60kg）
  const weight = () => { const w = checkup.all().filter((x) => x.item === '体重').sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.value; return w > 20 ? w : 60; };
  const kcalOf = (x) => Math.round((METS[x.kind] || 4) * weight() * ((Number(x.minutes) || 0) / 60) * 1.05);
  const workout = crudPage({
    key: 'kurashi-workout-v1',
    page: 'workout',
    title: '🏃 運動ログ',
    intro: '1週間に150分（早歩き以上の運動）が、からだを動かす目安と言われています。',
    fields: [
      { name: 'date', label: '日付', type: 'date', value: () => toISO(today()) },
      { name: 'kind', label: '種類', type: 'select', options: Object.keys(METS) },
      { name: 'minutes', label: '時間（分）', type: 'number', min: 1, step: 1, required: true, value: 30 },
      { name: 'distance', label: '距離（km・任意）', type: 'number', min: 0, step: 'any' },
      { name: 'memo', label: 'メモ（メニュー・回数など）', wide: true },
    ],
    sort: (a, b) => (b.date || '').localeCompare(a.date || '') || b.created - a.created,
    row: (x) => ({
      main: `<b>${esc(x.kind)}</b> ${x.minutes}分${x.distance ? `・${x.distance}km` : ''}`,
      sub: `${fmtDate(parseDate(x.date))}・約${kcalOf(x)}kcal${x.memo ? `・${esc(x.memo)}` : ''}`,
    }),
    summary: (items) => {
      if (!items.length) return '';
      const ws = toISO(weekStart());
      const week = items.filter((x) => x.date >= ws);
      const mins = sum(week, (x) => x.minutes);
      const days = new Set(items.map((x) => x.date));
      let streak = 0;
      for (let d = days.has(toISO(today())) ? today() : addDays(today(), -1); days.has(toISO(d)); d = addDays(d, -1)) streak++;
      const m = toISO(today()).slice(0, 7);
      const month = items.filter((x) => (x.date || '').startsWith(m));
      return stats([['今週', `${mins}分`, `目標150分まで ${Math.max(0, 150 - mins)}分`], ['連続', `${streak}日`], ['今月', `${sum(month, (x) => x.minutes)}分`, `約${sum(month, kcalOf).toLocaleString()}kcal`], ['今月の距離', `${Math.round(sum(month, (x) => x.distance) * 10) / 10}km`]])
        + `<span class="meter"><span style="width:${Math.min(100, (mins / 150) * 100)}%"></span></span>`;
    },
    addLabel: '記録',
    listTitle: '記録',
    emptyText: 'まだありません。',
    defaults: () => ({ date: toISO(today()), kind: (readStore('kurashi-workout-v1', []).at?.(-1) || {}).kind || 'ウォーキング', minutes: 30 }),
  });
  Object.assign(Pages.workout, {
    kcal: kcalOf,
    weekMinutes: () => sum(workout.all().filter((x) => x.date >= toISO(weekStart())), (x) => x.minutes),
  });

  // ---------------- 😴 睡眠リズム ----------------
  // { date（起きた日）, bed 'HH:MM', wake 'HH:MM', quality 1-5, memo }
  const toMin = (hm) => { const [h, m] = String(hm || '').split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : null; };
  const hm = (min) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  const duration = (x) => { const b = toMin(x.bed), w = toMin(x.wake); if (b == null || w == null) return null; return (w - b + 1440) % 1440 || 1440; };
  const QUAL = ['', '😫', '😪', '😐', '🙂', '😄'];
  // 寝る時刻は 0時をまたぐので、正午を境に「前日の夜」として平均する
  const bedAvg = (xs) => { const v = xs.map((x) => toMin(x.bed)).filter((m) => m != null).map((m) => (m < 720 ? m + 1440 : m)); return v.length ? avg(v) : null; };
  const sleep = crudPage({
    key: 'kurashi-sleep-v1',
    page: 'sleep',
    title: '😴 睡眠リズム',
    intro: '寝た時刻と起きた時刻を記録すると、睡眠時間の平均や、寝る時刻のばらつきが分かります。',
    fields: [
      { name: 'date', label: '起きた日', type: 'date', value: () => toISO(today()) },
      { name: 'bed', label: '寝た時刻', type: 'time', value: '23:30', required: true },
      { name: 'wake', label: '起きた時刻', type: 'time', value: '07:00', required: true },
      { name: 'quality', label: 'ぐっすり度', type: 'select', options: [['3', '😐 ふつう'], ['5', '😄 とても良い'], ['4', '🙂 良い'], ['2', '😪 いまいち'], ['1', '😫 悪い']] },
      { name: 'memo', label: 'メモ（夜中に起きた・カフェインなど）', wide: true },
    ],
    sort: (a, b) => (b.date || '').localeCompare(a.date || ''),
    row: (x) => {
      const d = duration(x);
      return { main: `<b>${d == null ? '—' : `${Math.floor(d / 60)}時間${d % 60 ? `${d % 60}分` : ''}`}</b> ${QUAL[x.quality] || ''}`, sub: `${fmtDate(parseDate(x.date))}・${x.bed}〜${x.wake}${x.memo ? `・${esc(x.memo)}` : ''}`, cls: d != null && d < 360 ? 'soon' : '' };
    },
    summary: (items) => {
      if (!items.length) return '';
      const from = toISO(addDays(today(), -6));
      const week = items.filter((x) => x.date >= from);
      const durs = week.map(duration).filter((v) => v != null);
      const a = avg(durs);
      const bedV = week.map((x) => toMin(x.bed)).filter((m) => m != null).map((m) => (m < 720 ? m + 1440 : m));
      const spread = bedV.length > 1 ? Math.max(...bedV) - Math.min(...bedV) : 0;
      const days = [...Array(14)].map((_, i) => toISO(addDays(today(), i - 13)));
      const byDay = Object.fromEntries(items.map((x) => [x.date, duration(x)]));
      const goalWake = toMin(items.slice().sort((p, q) => q.date.localeCompare(p.date))[0].wake);
      return stats([
        ['この7日の平均', a == null ? '—' : `${Math.floor(a / 60)}時間${Math.round(a % 60)}分`, a != null && a < 360 ? '少なめです' : ''],
        ['寝る時刻の平均', bedAvg(week) == null ? '—' : hm(bedAvg(week))],
        ['寝る時刻のばらつき', `${Math.round(spread / 60 * 10) / 10}時間`, spread > 120 ? 'リズムが乱れぎみ' : ''],
      ]) + `<div class="mini-bars sleep-bars" role="img" aria-label="この2週間の睡眠時間">${days.map((d) => `<span title="${d}：${byDay[d] ? `${Math.round(byDay[d] / 6) / 10}時間` : '記録なし'}" style="height:${byDay[d] ? Math.min(100, (byDay[d] / 600) * 100) : 0}%"></span>`).join('')}</div>`
        + (goalWake != null ? `<p class="note">💡 ${hm(goalWake)}に起きるなら、${[6, 5].map((c) => hm(goalWake - c * 90 - 15)).join(' か ')} ごろに布団に入ると、眠りの区切り（約90分）で起きやすいと言われます。</p>` : '');
    },
    addLabel: '記録',
    listTitle: '記録',
    emptyText: 'まだありません。',
    defaults: () => { const last = [...(readStore('kurashi-sleep-v1', []) || [])].sort((p, q) => q.date.localeCompare(p.date))[0]; return { date: toISO(today()), bed: last?.bed || '23:30', wake: last?.wake || '07:00', quality: '3' }; },
  });
  Object.assign(Pages.sleep, { duration, avg7: () => avg(sleep.all().filter((x) => x.date >= toISO(addDays(today(), -6))).map(duration).filter((v) => v != null)) });

  // ---------------- 🧘 呼吸・瞑想 と 👀 目の休憩 ----------------
  const MKEY = 'kurashi-mind-v1';
  // mind = { log: [{ date, kind, sec }], eyes: { 'YYYY-MM-DD': 回数 } }
  let mind = { log: [], eyes: {}, ...readStore(MKEY, {}) };
  const saveMind = () => writeStore(MKEY, mind);
  const PATTERNS = {
    box: ['ボックス呼吸（4-4-4-4）', [['吸う', 4], ['止める', 4], ['吐く', 4], ['止める', 4]]],
    478: ['4-7-8 呼吸（眠る前に）', [['吸う', 4], ['止める', 7], ['吐く', 8]]],
    calm: ['ゆったり呼吸（5-5）', [['吸う', 5], ['吐く', 5]]],
  };
  const root = document.querySelector('.page[data-page="mind"]');
  root.innerHTML = `
    <section class="panel">
      <h2>🧘 呼吸・瞑想</h2>
      <div class="inline-add">
        <select id="mi-pattern" aria-label="呼吸のしかた">${Object.entries(PATTERNS).map(([k, [l]]) => `<option value="${k}">${l}</option>`).join('')}<option value="sit">🔔 瞑想タイマー（ベルだけ）</option></select>
        <select id="mi-min" aria-label="時間">${[1, 2, 3, 5, 10, 15, 20].map((m) => `<option value="${m}" ${m === 3 ? 'selected' : ''}>${m}分</option>`).join('')}</select>
        <button type="button" class="primary" id="mi-start">はじめる</button>
      </div>
      <div class="breath-stage" id="mi-stage" aria-live="polite"><div class="breath-circle" id="mi-circle"><span id="mi-phase">準備ができたら「はじめる」</span><small id="mi-left"></small></div></div>
      <p class="note" id="mi-stats"></p>
    </section>
    <section class="panel">
      <h2>👀 目の休憩（20-20-20）</h2>
      <p class="note">20分ごとに、20フィート（約6m）先を20秒ながめると、目の疲れがやわらぐと言われます。この画面を開いている間（またはアプリが動いている間）お知らせします。</p>
      <div class="inline-add"><button type="button" class="primary" id="ey-toggle">開始する</button><span id="ey-status" class="note"></span></div>
      <p class="tool-big" id="ey-big"></p>
    </section>`;
  const $m = (id) => root.querySelector(`#${id}`);
  function bell(freq = 528) {
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(); const g = ac.createGain();
      o.frequency.value = freq; o.type = 'sine'; o.connect(g); g.connect(ac.destination);
      g.gain.setValueAtTime(0.25, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 2.5);
      o.start(); o.stop(ac.currentTime + 2.6);
      setTimeout(() => ac.close(), 3000);
    } catch { /* 音が出せない環境 */ }
  }
  let session = null; // { kind, end, timer, started }
  function stopSession(done) {
    if (!session) return;
    clearInterval(session.timer);
    const sec = Math.round((Date.now() - session.started) / 1000);
    if (done || sec >= 30) { mind.log.push({ date: toISO(today()), kind: session.kind, sec }); mind.log = mind.log.slice(-500); saveMind(); }
    if (done) { bell(); toast('🧘 おつかれさまでした'); }
    session = null;
    $m('mi-start').textContent = 'はじめる';
    $m('mi-phase').textContent = done ? 'おつかれさまでした' : '準備ができたら「はじめる」';
    $m('mi-left').textContent = '';
    $m('mi-circle').style.transform = '';
    renderMind();
  }
  function startSession(kind, minutes) {
    const started = Date.now();
    const end = started + minutes * 60000;
    const steps = PATTERNS[kind]?.[1];
    const cycleLen = steps ? steps.reduce((a, [, s]) => a + s, 0) : 0;
    bell(396);
    session = { kind, end, started, timer: setInterval(tickSession, 200) };
    function tickSession() {
      const now = Date.now();
      if (now >= end) { stopSession(true); return; }
      const leftS = Math.ceil((end - now) / 1000);
      $m('mi-left').textContent = `のこり ${Math.floor(leftS / 60)}:${String(leftS % 60).padStart(2, '0')}`;
      if (!steps) { $m('mi-phase').textContent = '🔔 ただ呼吸に意識を向けて'; return; }
      let t = ((now - started) / 1000) % cycleLen;
      for (const [label, s] of steps) {
        if (t < s) {
          $m('mi-phase').textContent = `${label}　${Math.ceil(s - t)}`;
          const scale = label === '吸う' ? 0.6 + 0.4 * (t / s) : label === '吐く' ? 1 - 0.4 * (t / s) : null;
          if (scale != null) $m('mi-circle').style.transform = `scale(${scale})`;
          break;
        }
        t -= s;
      }
    }
    tickSession();
    $m('mi-start').textContent = 'やめる';
  }
  $m('mi-start').addEventListener('click', () => (session ? stopSession(false) : startSession($m('mi-pattern').value, Number($m('mi-min').value))));
  const mindWeekMin = () => Math.round(sum(mind.log.filter((l) => l.date >= toISO(weekStart())), (l) => l.sec) / 60);
  function renderMind() {
    const todayN = mind.log.filter((l) => l.date === toISO(today())).length;
    $m('mi-stats').textContent = mind.log.length ? `今日 ${todayN}回・今週 ${mindWeekMin()}分・これまで ${mind.log.length}回` : '';
    $m('ey-status').textContent = `${eyes ? '動いています（次の休憩まで ' + Math.max(0, Math.ceil((eyes.next - Date.now()) / 60000)) + '分）' : '止まっています'}・今日の休憩 ${mind.eyes[toISO(today())] || 0}回`;
    $m('ey-toggle').textContent = eyes ? '止める' : '開始する';
  }
  // 目の休憩
  let eyes = null; // { next, timer, resting }
  const EVERY = 20 * 60000;
  function eyesTick() {
    if (!eyes) return;
    const now = Date.now();
    if (eyes.restEnd) {
      const left = Math.ceil((eyes.restEnd - now) / 1000);
      $m('ey-big').textContent = left > 0 ? `👀 遠くを見て… ${left}` : '';
      if (left <= 0) {
        eyes.restEnd = null;
        const k = toISO(today());
        mind.eyes[k] = (mind.eyes[k] || 0) + 1;
        saveMind();
        bell(660);
        eyes.next = now + EVERY;
      }
    } else if (now >= eyes.next) {
      eyes.restEnd = now + 20000;
      bell(528);
      toast('👀 20秒、遠くをながめましょう');
      if (settings.notify && notifyAvailable && Notification.permission === 'granted' && document.hidden) { try { new Notification('👀 目の休憩', { body: '20秒、遠く（約6m先）をながめましょう', tag: 'eyes' }); } catch { /* 無視 */ } }
    }
    if (!root.hidden) renderMind();
  }
  $m('ey-toggle').addEventListener('click', () => {
    if (eyes) { clearInterval(eyes.timer); eyes = null; $m('ey-big').textContent = ''; }
    else eyes = { next: Date.now() + EVERY, timer: setInterval(eyesTick, 1000), restEnd: null };
    renderMind();
  });
  Pages.mind = {
    render: renderMind,
    log: () => mind.log,
    eyesToday: () => mind.eyes[toISO(today())] || 0,
    weekMinutes: mindWeekMin,
    start: startSession,
    stop: stopSession,
    running: () => !!session,
  };
})();
