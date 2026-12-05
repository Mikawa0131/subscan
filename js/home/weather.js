'use strict';

// ===================== 天気（ホーム） =====================
// Open-Meteo（APIキー不要の無料天気サービス）を使う。
// 場所は端末ごとに保存し、送るのは市区町村の緯度・経度（小数2桁＝約1km単位に丸める）だけ。
(() => {
  const CACHE_MIN = 30;
  const WMO = {
    0: ['☀️', '快晴'], 1: ['🌤️', '晴れ'], 2: ['⛅', 'くもり時々晴れ'], 3: ['☁️', 'くもり'],
    45: ['🌫️', '霧'], 48: ['🌫️', '霧'],
    51: ['🌦️', '霧雨'], 53: ['🌦️', '霧雨'], 55: ['🌦️', '霧雨'], 56: ['🌧️', '着氷性の霧雨'], 57: ['🌧️', '着氷性の霧雨'],
    61: ['🌧️', '小雨'], 63: ['🌧️', '雨'], 65: ['🌧️', '大雨'], 66: ['🌧️', '着氷性の雨'], 67: ['🌧️', '着氷性の雨'],
    71: ['🌨️', '小雪'], 73: ['🌨️', '雪'], 75: ['❄️', '大雪'], 77: ['🌨️', '霧雪'],
    80: ['🌦️', 'にわか雨'], 81: ['🌧️', 'にわか雨'], 82: ['⛈️', '激しいにわか雨'],
    85: ['🌨️', 'にわか雪'], 86: ['❄️', '激しいにわか雪'],
    95: ['⛈️', '雷雨'], 96: ['⛈️', '雷雨（ひょう）'], 99: ['⛈️', '雷雨（ひょう）'],
  };
  const wx = (code) => WMO[code] || ['🌡️', '—'];

  const getUI = () => readStore(UI_KEY, {}) || {};
  const setUI = (patch) => writeStore(UI_KEY, { ...getUI(), ...patch });
  let loading = false;

  function hints(d) {
    const out = [];
    const rain = d.daily.precipitation_probability_max[0];
    const hi = d.daily.temperature_2m_max[0], lo = d.daily.temperature_2m_min[0];
    if (rain >= 50) out.push('☔ 傘を持っていきましょう');
    else if (rain >= 30) out.push('🌂 折りたたみ傘があると安心');
    if (hi >= 30) out.push('🥵 暑くなります。水分補給を');
    if (lo <= 3) out.push('🧣 冷え込みます。あたたかくして');
    if (hi - lo >= 10) out.push('🧥 寒暖差が大きい日です');
    return out;
  }

  function draw() {
    const ui = getUI();
    const loc = ui.wxLoc;
    $('#wx-form').hidden = !!loc;
    $('#wx-change').hidden = !loc;
    if (!loc) { $('#wx-title').textContent = '天気'; $('#wx-body').innerHTML = ''; return; }
    $('#wx-title').textContent = `天気・${loc.name}`;
    const c = ui.wxCache;
    if (!c || c.key !== `${loc.lat},${loc.lon}`) { $('#wx-body').innerHTML = '<p class="note">読み込み中…</p>'; return; }
    const d = c.data;
    const [icon, text] = wx(d.current.weather_code);
    const age = Math.round((Date.now() - c.at) / 60000);
    const hs = hints(d);
    $('#wx-body').innerHTML = `
      <div class="wx-now">
        <span class="wx-icon">${icon}</span>
        <div><div class="wx-temp">${Math.round(d.current.temperature_2m)}°<small> 体感 ${Math.round(d.current.apparent_temperature)}°</small></div>
          <div class="note">${text}・最高 ${Math.round(d.daily.temperature_2m_max[0])}° / 最低 ${Math.round(d.daily.temperature_2m_min[0])}°・降水 ${d.daily.precipitation_probability_max[0] ?? '—'}%</div></div>
      </div>
      ${hs.length ? `<div class="wx-hints">${hs.map((h) => `<span>${h}</span>`).join('')}</div>` : ''}
      <div class="wx-week">${d.daily.time.slice(1, 7).map((iso, i) => {
        const k = i + 1;
        const dd = parseDate(iso);
        return `<div class="wx-day"><small>${WEEKDAY[dd.getDay()]}</small><span>${wx(d.daily.weather_code[k])[0]}</span>
          <small><b>${Math.round(d.daily.temperature_2m_max[k])}°</b>/${Math.round(d.daily.temperature_2m_min[k])}°</small>
          <small class="wx-rain">${d.daily.precipitation_probability_max[k] ?? '—'}%</small></div>`;
      }).join('')}</div>
      <p class="note wx-src">Open-Meteo より・${age < 1 ? 'たった今' : `${age}分前`}に取得</p>`;
  }

  async function load(force = false) {
    const ui = getUI();
    const loc = ui.wxLoc;
    if (!loc || loading) return draw();
    const key = `${loc.lat},${loc.lon}`;
    const fresh = ui.wxCache && ui.wxCache.key === key && Date.now() - ui.wxCache.at < CACHE_MIN * 60000;
    draw();
    if (fresh && !force) return;
    if (!navigator.onLine) return;
    loading = true;
    try {
      const url = 'https://api.open-meteo.com/v1/forecast'
        + `?latitude=${loc.lat}&longitude=${loc.lon}`
        + '&current=temperature_2m,apparent_temperature,weather_code'
        + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
        + '&timezone=auto&forecast_days=7';
      const res = await fetch(url);
      if (!res.ok) throw new Error(String(res.status));
      setUI({ wxCache: { key, at: Date.now(), data: await res.json() } });
    } catch {
      if (!getUI().wxCache) $('#wx-body').innerHTML = '<p class="note">天気を取得できませんでした。通信できるときにもう一度開いてください。</p>';
    } finally {
      loading = false;
      if (getUI().wxCache) draw();
    }
  }

  const round = (n) => Math.round(n * 100) / 100;
  function setLocation(name, lat, lon) {
    setUI({ wxLoc: { name, lat: round(lat), lon: round(lon) }, wxCache: null });
    $('#wx-results').innerHTML = '';
    load(true);
  }

  // 市区町村名で検索
  $('#wx-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = e.target.elements.city.value.trim();
    if (!q) return;
    $('#wx-results').innerHTML = '<li class="note">検索中…</li>';
    try {
      // 「横浜」だけだと同名の小さな町が先に出るので、「横浜市」でも探して人口の多い順に並べる
      const names = /[市区町村]$/.test(q) ? [q] : [q, `${q}市`];
      const lists = await Promise.all(names.map((n) =>
        fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(n)}&count=8&language=ja&format=json`)
          .then((r) => r.json()).then((j) => j.results || []).catch(() => [])));
      const seen = new Set();
      const list = lists.flat()
        .filter((r) => { const k = `${r.latitude.toFixed(2)},${r.longitude.toFixed(2)}`; if (seen.has(k)) return false; seen.add(k); return true; })
        .sort((a, b) => (b.population || 0) - (a.population || 0))
        .slice(0, 6);
      $('#wx-results').innerHTML = list.length
        ? list.map((r) => `<li><button type="button" class="ghost wide" data-lat="${r.latitude}" data-lon="${r.longitude}" data-name="${esc(r.name)}">
            ${esc(r.name)} <small class="note">${esc([r.admin1, r.country].filter(Boolean).join('・'))}</small></button></li>`).join('')
        : '<li class="note">見つかりませんでした。別の書き方（ひらがな・ローマ字など）で試してください。</li>';
    } catch {
      $('#wx-results').innerHTML = '<li class="note">検索できませんでした。通信状態を確認してください。</li>';
    }
  });
  $('#wx-results').addEventListener('click', (e) => {
    const b = e.target.closest('[data-lat]');
    if (b) setLocation(b.dataset.name, Number(b.dataset.lat), Number(b.dataset.lon));
  });
  $('#wx-geo').addEventListener('click', () => {
    if (!navigator.geolocation) { toast('このブラウザは位置情報に対応していません'); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => setLocation('現在地', p.coords.latitude, p.coords.longitude),
      () => toast('位置情報を使えませんでした（許可されていない可能性があります）'),
      { timeout: 10000, maximumAge: 3600000 },
    );
  });
  $('#wx-change').addEventListener('click', () => {
    $('#wx-form').hidden = !$('#wx-form').hidden;
    if (!$('#wx-form').hidden) $('#wx-form').elements.city.focus();
  });

  Pages.weather = {
    render: () => load(false),
    refresh: () => load(true),
    // 今日の天気をひとことで（取得済みのデータから。なければ null）
    brief: () => {
      const ui = getUI();
      const c = ui.wxCache;
      if (!ui.wxLoc || !c || c.key !== `${ui.wxLoc.lat},${ui.wxLoc.lon}`) return null;
      const d = c.data;
      const [icon, text] = wx(d.current.weather_code);
      return { icon, text, place: ui.wxLoc.name, temp: Math.round(d.current.temperature_2m), hi: Math.round(d.daily.temperature_2m_max[0]), lo: Math.round(d.daily.temperature_2m_min[0]), rain: d.daily.precipitation_probability_max[0], hints: hints(d) };
    },
  };
})();
