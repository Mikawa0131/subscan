'use strict';

// ===================== 体調・気分の記録 =====================
(() => {
  const KEY = 'kurashi-health-v1';
  const MOOD = { 5: '😄', 4: '🙂', 3: '😐', 2: '😟', 1: '😢' };
  // 読み上げ用の名前（絵文字だけだと「笑顔」「悲しい顔」などとしか読まれず、点数が伝わらない）
  const MOOD_NAME = { 5: 'とても良い', 4: '良い', 3: 'ふつう', 2: 'いまいち', 1: 'つらい' };
  const FIELDS = ['mood', 'weight', 'sleep', 'steps', 'water'];
  const META = {
    mood: { label: '気分', unit: '', kind: 'line', min: 1, max: 5 },
    sleep: { label: '睡眠', unit: '時間', kind: 'bar', goal: 7 },
    weight: { label: '体重', unit: 'kg', kind: 'line' },
    steps: { label: '歩数', unit: '歩', kind: 'bar', goal: 8000 },
    water: { label: '水', unit: '杯', kind: 'bar', goal: 8 },
  };

  // state = { days: { 'YYYY-MM-DD': { mood, weight, sleep, steps, water, memo } } }
  let state = readStore(KEY, null);
  if (!state || typeof state.days !== 'object') state = { days: {} };
  const save = () => writeStore(KEY, state);

  let chartKey = 'mood';
  const form = $('#hl-form');
  const dateInput = $('#hl-date');
  const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));

  function load(iso) {
    const d = state.days[iso] || {};
    const f = form.elements;
    form.querySelectorAll('input[name="mood"]').forEach((r) => { r.checked = Number(r.value) === d.mood; });
    f.weight.value = d.weight ?? '';
    f.sleep.value = d.sleep ?? '';
    f.steps.value = d.steps ?? '';
    f.water.value = d.water ?? 0;
    f.memo.value = d.memo || '';
    $('#hl-saved').textContent = state.days[iso] ? '記録済み（直して保存できます）' : '';
  }

  function setDay(iso, patch) {
    const d = { ...(state.days[iso] || {}), ...patch };
    // 空の項目は消す
    for (const k of Object.keys(d)) if (d[k] === null || d[k] === '') delete d[k];
    if (Object.keys(d).length) state.days[iso] = d; else delete state.days[iso];
    save();
  }

  // ---------- グラフ（30日） ----------
  function chart(key) {
    const m = META[key];
    const days = Array.from({ length: 30 }, (_, i) => toISO(addDays(today(), i - 29)));
    const vals = days.map((iso) => num(state.days[iso]?.[key]));
    const have = vals.filter((v) => v != null);
    if (!have.length) return `<p class="empty">まだ${m.label}の記録がありません。上のフォームから記録しましょう。</p>`;
    const W = 600, H = 190, L = 40, R = 10, T = 12, B = 26;
    let lo = m.min ?? Math.min(...have), hi = m.max ?? Math.max(...have, m.goal ?? -Infinity);
    if (m.kind === 'bar') lo = 0;
    if (key === 'weight') { const pad = Math.max(0.5, (hi - lo) * 0.2); lo = Math.floor((lo - pad) * 2) / 2; hi = Math.ceil((hi + pad) * 2) / 2; }
    if (hi === lo) hi = lo + 1;
    const x = (i) => L + (i + 0.5) * ((W - L - R) / days.length);
    const y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    const bw = Math.max(4, ((W - L - R) / days.length) - 3);
    const fmt = (v) => (key === 'steps' ? Math.round(v).toLocaleString() : key === 'mood' ? MOOD[Math.round(v)] : String(Math.round(v * 10) / 10));
    // 横線（目盛り）
    const ticks = key === 'mood' ? [1, 2, 3, 4, 5] : [lo, (lo + hi) / 2, hi];
    let svg = ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${L - 6}" y="${y(t) + 4}" class="axis" text-anchor="end">${fmt(t)}</text>`).join('');
    if (m.goal != null) svg += `<line x1="${L}" x2="${W - R}" y1="${y(m.goal)}" y2="${y(m.goal)}" class="goal"/><text x="${W - R}" y="${y(m.goal) - 4}" class="axis" text-anchor="end">目安 ${fmt(m.goal)}${m.unit}</text>`;
    // 日付（5日ごと）
    svg += days.map((iso, i) => (i % 5 === 4 || i === 29 ? `<text x="${x(i)}" y="${H - 6}" class="axis" text-anchor="middle">${Number(iso.slice(5, 7))}/${Number(iso.slice(8))}</text>` : '')).join('');
    if (m.kind === 'bar') {
      svg += vals.map((v, i) => (v == null ? '' : `<g class="pt"><rect x="${x(i) - bw / 2}" y="${y(v)}" width="${bw}" height="${Math.max(1, y(lo) - y(v))}" rx="3" class="bar ${m.goal != null && v >= m.goal ? 'ok' : ''}"/><title>${days[i].slice(5).replace('-', '/')}：${fmt(v)}${m.unit}</title></g>`)).join('');
    } else {
      const pts = vals.map((v, i) => (v == null ? null : [x(i), y(v)])).filter(Boolean);
      svg += `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" class="line"/>`;
      svg += vals.map((v, i) => (v == null ? '' : `<g class="pt"><circle cx="${x(i)}" cy="${y(v)}" r="5" class="dot"/><title>${days[i].slice(5).replace('-', '/')}：${key === 'mood' ? MOOD[v] : fmt(v) + m.unit}</title></g>`)).join('');
    }
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${m.label}の30日の推移">${svg}</svg>`;
  }

  const avg = (arr) => (arr.length ? arr.reduce((a, v) => a + v, 0) / arr.length : null);
  function values(key, from, to) {
    return Object.entries(state.days).filter(([d]) => d >= from && d <= to).map(([, v]) => num(v[key])).filter((v) => v != null);
  }

  function renderStats() {
    const t = toISO(today()), w = toISO(addDays(today(), -6)), pw1 = toISO(addDays(today(), -13)), pw2 = toISO(addDays(today(), -7));
    const tile = (title, value, sub = '') => `<div class="rp-tile"><div class="label">${title}</div><div class="rp-val">${value}</div>${sub ? `<div class="rp-sub">${sub}</div>` : ''}</div>`;
    const mood = avg(values('mood', w, t)), moodP = avg(values('mood', pw1, pw2));
    const sleep = avg(values('sleep', w, t)), sleepP = avg(values('sleep', pw1, pw2));
    const steps = avg(values('steps', w, t));
    const weights = Object.entries(state.days).filter(([, v]) => num(v.weight) != null).sort(([a], [b]) => a.localeCompare(b));
    const wNow = weights.length ? num(weights[weights.length - 1][1].weight) : null;
    const w30 = weights.filter(([d]) => d >= toISO(addDays(today(), -30)));
    const wDiff = w30.length > 1 ? wNow - num(w30[0][1].weight) : null;
    const cmp = (a, b, unit, d = 1) => (a == null || b == null ? '' : `先週より ${a - b >= 0 ? '+' : '−'}${Math.abs(Math.round((a - b) * 10 ** d) / 10 ** d)}${unit}`);
    $('#hl-stats').innerHTML = [
      tile('気分（7日平均）', mood == null ? '—' : `${MOOD[Math.round(mood)]} ${mood.toFixed(1)}`, cmp(mood, moodP, '')),
      tile('睡眠（7日平均）', sleep == null ? '—' : `${sleep.toFixed(1)}時間`, cmp(sleep, sleepP, '時間')),
      tile('歩数（7日平均）', steps == null ? '—' : `${Math.round(steps).toLocaleString()}歩`),
      tile('体重（最新）', wNow == null ? '—' : `${wNow}kg`, wDiff == null ? '' : `30日で ${wDiff >= 0 ? '+' : '−'}${Math.abs(Math.round(wDiff * 10) / 10)}kg`),
    ].join('');

    // 気づき：睡眠・習慣・予定と気分の関係（データが少ないときは出さない）
    const insights = [];
    const daysMood = Object.entries(state.days).filter(([, v]) => v.mood);
    const split = (test) => {
      const a = daysMood.filter(([d, v]) => test(d, v)).map(([, v]) => v.mood);
      const b = daysMood.filter(([d, v]) => !test(d, v)).map(([, v]) => v.mood);
      return a.length >= 3 && b.length >= 3 ? [avg(a), avg(b)] : null;
    };
    const s1 = split((d, v) => num(v.sleep) != null && v.sleep >= 7);
    if (s1 && Math.abs(s1[0] - s1[1]) >= 0.3) insights.push(`😴 7時間以上眠れた日は、気分が平均 ${s1[0] > s1[1] ? '+' : '−'}${Math.abs(s1[0] - s1[1]).toFixed(1)} ${s1[0] > s1[1] ? '高め' : '低め'}です`);
    const s2 = split((d) => Pages.habits.rangeStats(d, d).done > 0);
    if (s2 && Math.abs(s2[0] - s2[1]) >= 0.3) insights.push(`🔥 習慣をこなせた日は、気分が平均 ${s2[0] > s2[1] ? '+' : '−'}${Math.abs(s2[0] - s2[1]).toFixed(1)} ${s2[0] > s2[1] ? '高め' : '低め'}です`);
    const s3 = split((d, v) => num(v.steps) != null && v.steps >= 8000);
    if (s3 && Math.abs(s3[0] - s3[1]) >= 0.3) insights.push(`🚶 8,000歩以上歩いた日は、気分が平均 ${s3[0] > s3[1] ? '+' : '−'}${Math.abs(s3[0] - s3[1]).toFixed(1)} ${s3[0] > s3[1] ? '高め' : '低め'}です`);
    $('#hl-insights').innerHTML = insights.length
      ? insights.map((s) => `<li>${s}</li>`).join('')
      : `<li class="note">記録が増えると（気分つきで3日以上ずつ）、睡眠・習慣・歩数と気分の関係をお知らせします。</li>`;
  }

  function render() {
    if (!dateInput.value) dateInput.value = toISO(today());
    load(dateInput.value);
    document.querySelectorAll('#hl-tabs [data-k]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.k === chartKey)));
    $('#hl-chart').innerHTML = chart(chartKey);
    renderStats();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements;
    const mood = form.querySelector('input[name="mood"]:checked');
    setDay(dateInput.value, {
      mood: mood ? Number(mood.value) : null, weight: num(f.weight.value), sleep: num(f.sleep.value),
      steps: num(f.steps.value), water: num(f.water.value) || null, memo: f.memo.value.trim() || null,
    });
    toast(`${fmtDate(parseDate(dateInput.value))} の体調を記録しました`);
    render();
  });
  form.addEventListener('click', (e) => {
    const b = e.target.closest('[data-water]');
    if (!b) return;
    const f = form.elements.water;
    f.value = Math.max(0, (Number(f.value) || 0) + Number(b.dataset.water));
  });
  dateInput.addEventListener('change', () => load(dateInput.value));
  $('#hl-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    chartKey = b.dataset.k;
    render();
  });

  Pages.health = {
    render,
    MOOD,
    MOOD_NAME,
    day: (iso) => state.days[iso] || {},
    setMood: (mood) => setDay(toISO(today()), { mood }),
    addWater: (n) => { const d = state.days[toISO(today())] || {}; setDay(toISO(today()), { water: Math.max(0, (d.water || 0) + n) }); },
    count: () => Object.keys(state.days).length,
    removeBefore: (iso, dry = false) => {
      const old = Object.keys(state.days).filter((d) => d < iso);
      if (!dry && old.length) { old.forEach((d) => delete state.days[d]); save(); }
      return old.length;
    },
    avgBetween: (key, f, t) => avg(values(key, f, t)),
  };
})();
