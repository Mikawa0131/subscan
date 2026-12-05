'use strict';

// ===================== 🧰 道具箱（電卓・単位換算・タイマー・くじ・カウンター・QR・パスワード・日付計算） =====================
(() => {
  const KEY = 'kurashi-tools-v1';
  // state = { tool: 'calc', lotto: '…', counters: [{ id, name, n }] }
  let state = { tool: 'calc', lotto: '', counters: [], ...readStore(KEY, {}) };
  const save = () => writeStore(KEY, state);
  const root = document.querySelector('.page[data-page="tools"]');
  const num = (v) => {
    if (!Number.isFinite(v)) return '—';
    const r = Math.abs(v) >= 1e15 || (v !== 0 && Math.abs(v) < 1e-6) ? v.toExponential(4) : Number(v.toPrecision(10)).toLocaleString('ja-JP', { maximumFractionDigits: 6 });
    return r;
  };

  // ---------------- 計算式の読み取り（eval を使わない安全な電卓） ----------------
  function calc(expr) {
    const s = String(expr).replace(/[０-９．（）＋－−×÷＊／％]/g, (c) => ({ '．': '.', '（': '(', '）': ')', '＋': '+', '－': '-', '−': '-', '×': '*', '÷': '/', '＊': '*', '／': '/', '％': '%' }[c] || String.fromCharCode(c.charCodeAt(0) - 0xFEE0)))
      .replace(/[,，\s円]/g, '').replace(/x/gi, '*');
    let i = 0;
    const peek = () => s[i];
    function expr0() {
      let v = term();
      while (peek() === '+' || peek() === '-') { const op = s[i++]; const r = term(); v = op === '+' ? v + r : v - r; }
      return v;
    }
    function term() {
      let v = factor();
      while (peek() === '*' || peek() === '/') { const op = s[i++]; const r = factor(); v = op === '*' ? v * r : v / r; }
      return v;
    }
    function factor() {
      if (peek() === '-') { i++; return -factor(); }
      if (peek() === '+') { i++; return factor(); }
      let v;
      if (peek() === '(') { i++; v = expr0(); if (s[i++] !== ')') throw new Error('かっこが閉じていません'); }
      else {
        const m = s.slice(i).match(/^\d*\.?\d+(?:e[+-]?\d+)?/i);
        if (!m) throw new Error('式を読み取れません');
        i += m[0].length;
        v = Number(m[0]);
      }
      while (peek() === '%') { i++; v /= 100; }
      return v;
    }
    if (!s) return null;
    const v = expr0();
    if (i < s.length) throw new Error('式を読み取れません');
    return v;
  }
  // 税・割引・割り勘
  const money = (price, { rate = 10, off = 0, people = 1 } = {}) => {
    const p = Number(price) || 0;
    return {
      // 小数の誤差（1000×1.1＝1100.0000000002 など）を避けるため、整数で計算してから丸める
      withTax: Math.floor((p * (100 + rate)) / 100 + 1e-9),
      withoutTax: Math.round((p * 100) / (100 + rate)),
      tax: Math.floor((p * rate) / 100 + 1e-9),
      discounted: Math.round(p * (1 - off / 100)),
      perPerson: people > 0 ? Math.ceil(p / people) : 0,
      remainder: people > 0 ? Math.ceil(p / people) * people - p : 0,
    };
  };

  // ---------------- 単位換算 ----------------
  const UNITS = {
    長さ: { mm: 0.001, cm: 0.01, m: 1, km: 1000, インチ: 0.0254, フィート: 0.3048, ヤード: 0.9144, マイル: 1609.344, 尺: 10 / 33, 寸: 1 / 33 },
    重さ: { mg: 0.001, g: 1, kg: 1000, t: 1e6, オンス: 28.349523125, ポンド: 453.59237, 匁: 3.75, 貫: 3750 },
    '体積・料理': { mL: 1, cc: 1, L: 1000, 小さじ: 5, 大さじ: 15, カップ: 200, 合: 180.39, '米液量オンス': 29.5735, 米ガロン: 3785.41 },
    面積: { '㎡': 1, 畳: 1.62, 坪: 400 / 121, a: 100, ha: 10000, 'km²': 1e6, '平方フィート': 0.09290304 },
    速さ: { 'km/h': 1, 'm/s': 3.6, 'マイル/h': 1.609344, ノット: 1.852 },
    データ: { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 },
    温度: { '℃': 'c', '℉': 'f', K: 'k' },
  };
  function convert(v, cat, from) {
    const u = UNITS[cat];
    if (cat === '温度') {
      const c = from === '℃' ? v : from === '℉' ? (v - 32) * 5 / 9 : v - 273.15;
      return { '℃': c, '℉': c * 9 / 5 + 32, K: c + 273.15 };
    }
    const base = v * u[from];
    return Object.fromEntries(Object.keys(u).map((k) => [k, base / u[k]]));
  }

  // ---------------- 日付・年齢・和暦 ----------------
  const ERAS = [['令和', '2019-05-01'], ['平成', '1989-01-08'], ['昭和', '1926-12-25'], ['大正', '1912-07-30'], ['明治', '1868-10-23']];
  function wareki(d) {
    const iso = toISO(d);
    const e = ERAS.find(([, start]) => iso >= start);
    if (!e) return '';
    const y = d.getFullYear() - Number(e[1].slice(0, 4)) + 1;
    return `${e[0]}${y === 1 ? '元' : y}年`;
  }
  const seireki = (era, y) => { const e = ERAS.find(([n]) => n === era); return e ? Number(e[1].slice(0, 4)) + Number(y) - 1 : null; };
  function age(birth, at = today()) {
    let a = at.getFullYear() - birth.getFullYear();
    if (at.getMonth() < birth.getMonth() || (at.getMonth() === birth.getMonth() && at.getDate() < birth.getDate())) a--;
    return a;
  }
  const ETO = '子丑寅卯辰巳午未申酉戌亥';

  // ---------------- パスワード ----------------
  const SETS = { lower: 'abcdefghijkmnopqrstuvwxyz', upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ', digit: '23456789', symbol: '!#$%&*+-=?@_' };
  const SETS_ALL = { lower: 'abcdefghijklmnopqrstuvwxyz', upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digit: '0123456789', symbol: '!#$%&*+-=?@_' };
  const rand = (n) => { const a = new Uint32Array(1); const lim = Math.floor(0x100000000 / n) * n; do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; };
  function password(len = 16, opts = { lower: true, upper: true, digit: true, symbol: false, clear: true }) {
    const src = opts.clear ? SETS : SETS_ALL;
    const sets = Object.keys(src).filter((k) => opts[k]).map((k) => src[k]);
    if (!sets.length) return '';
    const all = sets.join('');
    const out = sets.map((s) => s[rand(s.length)]); // 選んだ種類を最低1文字ずつ
    while (out.length < len) out.push(all[rand(all.length)]);
    for (let i = out.length - 1; i > 0; i--) { const j = rand(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
    return out.slice(0, len).join('');
  }
  const bits = (len, opts) => { const src = opts.clear ? SETS : SETS_ALL; const n = Object.keys(src).filter((k) => opts[k]).reduce((a, k) => a + src[k].length, 0); return n ? Math.round(len * Math.log2(n)) : 0; };

  // ---------------- くじ ----------------
  const parseItems = (text) => String(text).split(/[\n、,，]/).map((s) => s.trim()).filter(Boolean);
  const pick = (items) => items[rand(items.length)];
  const shuffle = (items) => { const a = [...items]; for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const groups = (items, n) => { const a = shuffle(items); const g = [...Array(Math.max(1, n))].map(() => []); a.forEach((x, i) => g[i % g.length].push(x)); return g; };

  // ---------------- 画面 ----------------
  const TOOLS = [
    ['calc', '🧮 電卓・税・割引'], ['unit', '📏 単位換算'], ['timer', '⏱️ タイマー'], ['lotto', '🎲 くじ・ルーレット'],
    ['counter', '🔢 カウンター'], ['qr', '🔳 QRコード'], ['pass', '🔑 パスワード'], ['date', '📆 日付・年齢・和暦'],
  ];
  root.innerHTML = `
    <section class="panel">
      <h2>🧰 道具箱</h2>
      <div class="tool-pick" role="tablist" aria-label="道具を選ぶ">${TOOLS.map(([k, l]) => `<button type="button" class="chip" role="tab" data-tool="${k}">${l}</button>`).join('')}</div>
    </section>

    <section class="panel tool" data-tool-panel="calc" hidden>
      <h2>🧮 電卓</h2>
      <label class="tool-row">式<input id="tl-expr" inputmode="decimal" autocomplete="off" placeholder="例：1980*3-500　（％・かっこも使えます）" aria-label="計算式" /></label>
      <p class="tool-result" id="tl-expr-out" aria-live="polite"></p>
      <h3>税・割引・割り勘</h3>
      <div class="crud-fields">
        <label>金額（円）<input id="tl-price" type="number" inputmode="decimal" min="0" step="any" /></label>
        <label>税率<select id="tl-rate"><option value="10">10%</option><option value="8">8%（食品など）</option></select></label>
        <label>割引（%）<input id="tl-off" type="number" inputmode="decimal" min="0" max="100" step="any" value="20" /></label>
        <label>人数<input id="tl-people" type="number" inputmode="numeric" min="1" step="1" value="2" /></label>
      </div>
      <div class="stats-row" id="tl-money"></div>
    </section>

    <section class="panel tool" data-tool-panel="unit" hidden>
      <h2>📏 単位換算</h2>
      <div class="crud-fields">
        <label>種類<select id="tl-ucat">${Object.keys(UNITS).map((c) => `<option>${c}</option>`).join('')}</select></label>
        <label>数値<input id="tl-uval" type="number" inputmode="decimal" step="any" value="1" /></label>
        <label>単位<select id="tl-ufrom"></select></label>
      </div>
      <ul class="date-list compact" id="tl-uout"></ul>
      <p class="note">※ 畳は地域で広さが違うため、約1.62㎡で計算しています。カップは日本の200mLです。</p>
    </section>

    <section class="panel tool" data-tool-panel="timer" hidden>
      <h2>⏱️ タイマー（いくつでも同時に）</h2>
      <div class="inline-add">
        <input id="tl-tlabel" placeholder="名前（例：パスタ）" aria-label="タイマーの名前" maxlength="30" />
        <input id="tl-tmin" type="number" min="0" step="1" value="3" aria-label="分" inputmode="numeric" class="emoji-input" style="width:5em" />分
        <input id="tl-tsec" type="number" min="0" max="59" step="1" value="0" aria-label="秒" inputmode="numeric" class="emoji-input" style="width:5em" />秒
        <button type="button" class="primary" id="tl-tadd">スタート</button>
      </div>
      <p class="chips">${[[1, '1分'], [3, '3分（カップ麺）'], [5, '5分'], [10, '10分'], [15, '15分'], [30, '30分']].map(([m, l]) => `<button type="button" class="chip mini-chip" data-tpreset="${m}">${l}</button>`).join('')}</p>
      <ul class="date-list" id="tl-timers"></ul>
      <h3>ストップウォッチ</h3>
      <p class="tool-big" id="tl-sw" aria-live="off">0:00.0</p>
      <div class="dlg-actions"><button type="button" class="primary" id="tl-sw-start">スタート</button><button type="button" class="ghost" id="tl-sw-lap">ラップ</button><button type="button" class="ghost" id="tl-sw-reset">リセット</button></div>
      <ol class="note" id="tl-laps"></ol>
    </section>

    <section class="panel tool" data-tool-panel="lotto" hidden>
      <h2>🎲 くじ・ルーレット</h2>
      <label class="tool-row">候補（1行に1つ、または「、」区切り）<textarea id="tl-litems" rows="4" placeholder="例：カレー&#10;ラーメン&#10;パスタ"></textarea></label>
      <div class="dlg-actions wrap">
        <button type="button" class="primary" id="tl-lpick">🎯 1つ選ぶ</button>
        <button type="button" class="ghost" id="tl-lshuffle">🔀 順番を決める</button>
        <label class="check">組の数<input id="tl-lgroups" type="number" min="2" value="2" style="width:4em" aria-label="組の数" /></label>
        <button type="button" class="ghost" id="tl-lgroup">👥 グループ分け</button>
      </div>
      <p class="tool-big" id="tl-lout" aria-live="polite"></p>
      <div class="dlg-actions wrap"><button type="button" class="ghost" id="tl-dice">🎲 サイコロ</button><button type="button" class="ghost" id="tl-coin">🪙 コイン</button><button type="button" class="ghost" id="tl-yesno">🤔 YES / NO</button></div>
    </section>

    <section class="panel tool" data-tool-panel="counter" hidden>
      <h2>🔢 カウンター</h2>
      <form class="inline-add" id="tl-cform"><input id="tl-cname" placeholder="数えるもの（例：腕立て・来客）" aria-label="カウンターの名前" maxlength="30" /><button class="primary">追加</button></form>
      <ul class="date-list" id="tl-counters"></ul>
    </section>

    <section class="panel tool" data-tool-panel="qr" hidden>
      <h2>🔳 QRコードを作る</h2>
      <label class="tool-row">文字・URL・Wi-Fi など<textarea id="tl-qtext" rows="2" placeholder="例：https://example.com"></textarea></label>
      <details><summary>Wi-Fi のQRコードを作る</summary>
        <div class="crud-fields"><label>ネットワーク名（SSID）<input id="tl-wssid" autocomplete="off" /></label><label>パスワード<input id="tl-wpass" type="text" autocomplete="off" /></label><button type="button" class="ghost" id="tl-wifi">Wi-Fi用の文字を入れる</button></div>
      </details>
      <div class="dlg-actions"><button type="button" class="primary" id="tl-qmake">作る</button><button type="button" class="ghost" id="tl-qsave" hidden>画像を保存</button></div>
      <div id="tl-qout" class="tool-qr"></div>
      <p class="note">QRコードの作成部品をはじめて使うときだけ、インターネットから読み込みます。入れた文字は外に送りません。</p>
    </section>

    <section class="panel tool" data-tool-panel="pass" hidden>
      <h2>🔑 パスワードを作る</h2>
      <div class="crud-fields">
        <label>長さ<input id="tl-plen" type="number" min="6" max="64" value="16" inputmode="numeric" /></label>
        <fieldset class="checks-field wide-field"><legend>使う文字</legend>
          <label class="check"><input type="checkbox" id="tl-plower" checked /> 小文字</label>
          <label class="check"><input type="checkbox" id="tl-pupper" checked /> 大文字</label>
          <label class="check"><input type="checkbox" id="tl-pdigit" checked /> 数字</label>
          <label class="check"><input type="checkbox" id="tl-psymbol" /> 記号</label>
          <label class="check"><input type="checkbox" id="tl-pclear" checked /> まぎらわしい文字（0とO、1とl など）を除く</label>
        </fieldset>
      </div>
      <p class="tool-big mono" id="tl-pout" aria-live="polite"></p>
      <p class="note" id="tl-pstrength"></p>
      <div class="dlg-actions"><button type="button" class="primary" id="tl-pmake">作り直す</button><button type="button" class="ghost" id="tl-pcopy">コピー</button></div>
      <p class="note">作ったパスワードはこのアプリには保存しません。パスワード管理アプリなどに保存してください。</p>
    </section>

    <section class="panel tool" data-tool-panel="date" hidden>
      <h2>📆 日付・年齢・和暦</h2>
      <h3>年齢・和暦</h3>
      <label class="tool-row">生年月日・日付<input id="tl-birth" type="date" /></label>
      <p id="tl-birth-out" aria-live="polite"></p>
      <h3>和暦 ↔ 西暦</h3>
      <div class="inline-add"><select id="tl-era" aria-label="元号">${ERAS.map(([n]) => `<option>${n}</option>`).join('')}</select><input id="tl-eray" type="number" min="1" max="99" value="1" aria-label="和暦の年" inputmode="numeric" />年 → <b id="tl-era-out"></b></div>
      <h3>2つの日付のあいだ</h3>
      <div class="inline-add"><input id="tl-d1" type="date" aria-label="はじめの日" /> 〜 <input id="tl-d2" type="date" aria-label="おわりの日" /></div>
      <p id="tl-diff-out" aria-live="polite"></p>
      <h3>◯日後・◯日前</h3>
      <div class="inline-add"><input id="tl-d3" type="date" aria-label="基準の日" /><input id="tl-dn" type="number" value="100" aria-label="日数（マイナスで前）" inputmode="numeric" />日後 → <b id="tl-add-out"></b></div>
    </section>`;
  const $t = (id) => root.querySelector(`#${id}`);

  function open(tool) {
    if (!TOOLS.some(([k]) => k === tool)) tool = 'calc';
    state.tool = tool;
    save();
    root.querySelectorAll('[data-tool]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tool === tool));
    root.querySelectorAll('[data-tool-panel]').forEach((p) => { p.hidden = p.dataset.toolPanel !== tool; });
    render();
  }
  root.querySelector('.tool-pick').addEventListener('click', (e) => { const b = e.target.closest('[data-tool]'); if (b) open(b.dataset.tool); });

  // ---- 電卓 ----
  function renderCalc() {
    const v = $t('tl-expr').value;
    try { const r = calc(v); $t('tl-expr-out').innerHTML = r == null ? '' : `= <b>${num(r)}</b>`; } catch (e) { $t('tl-expr-out').textContent = e.message; }
    const price = calc($t('tl-price').value || '0') || 0;
    const m = money(price, { rate: Number($t('tl-rate').value), off: Number($t('tl-off').value) || 0, people: Math.max(1, Number($t('tl-people').value) || 1) });
    $t('tl-money').innerHTML = price ? `
      <div><small>税込（${$t('tl-rate').value}%）</small><b>${yen(m.withTax)}</b></div>
      <div><small>税抜にすると</small><b>${yen(m.withoutTax)}</b></div>
      <div><small>${Number($t('tl-off').value) || 0}%引き</small><b>${yen(m.discounted)}</b></div>
      <div><small>${$t('tl-people').value}人で割ると</small><b>${yen(m.perPerson)}</b>${m.remainder ? `<small>（${m.remainder}円あまる）</small>` : ''}</div>` : '';
  }
  ['tl-expr', 'tl-price', 'tl-rate', 'tl-off', 'tl-people'].forEach((id) => $t(id).addEventListener('input', renderCalc));
  $t('tl-expr').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    try { const r = calc(e.target.value); if (r != null && Number.isFinite(r)) e.target.value = String(Number(r.toPrecision(12))); renderCalc(); } catch { /* 表示済み */ }
  });

  // ---- 単位換算 ----
  function fillUnits() { $t('tl-ufrom').innerHTML = Object.keys(UNITS[$t('tl-ucat').value]).map((u) => `<option>${u}</option>`).join(''); }
  function renderUnit() {
    const v = Number($t('tl-uval').value);
    const r = convert(v, $t('tl-ucat').value, $t('tl-ufrom').value);
    $t('tl-uout').innerHTML = Object.entries(r).filter(([k]) => k !== $t('tl-ufrom').value).map(([k, x]) => `<li><span class="dl-main">${esc(k)}</span><span class="dl-when"><b>${num(x)}</b></span></li>`).join('');
  }
  $t('tl-ucat').addEventListener('change', () => { fillUnits(); renderUnit(); });
  ['tl-uval', 'tl-ufrom'].forEach((id) => $t(id).addEventListener('input', renderUnit));
  fillUnits();

  // ---- タイマー ----
  let timers = []; // { id, label, total(ms), end(ms), left(ms), running }
  let tick = null;
  const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`; };
  function beep() {
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.35, 0.7].forEach((t0) => { const o = ac.createOscillator(); const g = ac.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ac.destination); g.gain.setValueAtTime(0.2, ac.currentTime + t0); o.start(ac.currentTime + t0); o.stop(ac.currentTime + t0 + 0.2); });
      setTimeout(() => ac.close(), 1500);
    } catch { /* 音が出せない環境 */ }
    navigator.vibrate?.([200, 100, 200]);
  }
  function addTimer(label, ms) {
    if (!(ms > 0)) return null;
    const x = { id: uid(), label: label || `${mmss(ms)}のタイマー`, total: ms, end: Date.now() + ms, left: ms, running: true };
    timers.push(x);
    startTick();
    renderTimers();
    return x;
  }
  function startTick() {
    if (tick) return;
    tick = setInterval(() => {
      const now = Date.now();
      for (const x of timers) {
        if (!x.running) continue;
        x.left = x.end - now;
        if (x.left <= 0) {
          x.running = false; x.left = 0; x.rang = true;
          beep();
          toast(`⏰ 「${x.label}」の時間です`);
          if (settings.notify && notifyAvailable && Notification.permission === 'granted') { try { new Notification('⏰ タイマー', { body: x.label, tag: `timer-${x.id}` }); } catch { /* 無視 */ } }
        }
      }
      if (sw.running) $t('tl-sw').textContent = swText(swNow());
      if (!timers.some((x) => x.running) && !sw.running) { clearInterval(tick); tick = null; }
      if (!root.hidden) renderTimers();
    }, 200);
  }
  function renderTimers() {
    $t('tl-timers').innerHTML = timers.length ? timers.map((x) => `<li data-id="${x.id}" class="${x.rang ? 'over' : ''}">
        <span class="dl-main"><b>${esc(x.label)}</b><span class="meter thin"><span style="width:${Math.round((1 - x.left / x.total) * 100)}%"></span></span></span>
        <span class="dl-when"><b class="tool-time">${x.rang ? '⏰ 終了' : mmss(x.left)}</b><span class="actions">
          ${x.rang ? '' : `<button class="mini" data-t="toggle">${x.running ? '一時停止' : '再開'}</button>`}
          <button class="mini" data-t="again">もう一度</button><button class="mini" data-t="del">消す</button></span></span></li>`).join('')
      : '<li class="empty">動いているタイマーはありません</li>';
  }
  $t('tl-tadd').addEventListener('click', () => {
    const ms = ((Number($t('tl-tmin').value) || 0) * 60 + (Number($t('tl-tsec').value) || 0)) * 1000;
    if (!addTimer($t('tl-tlabel').value.trim(), ms)) toast('時間を入れてください');
    $t('tl-tlabel').value = '';
  });
  root.querySelector('[data-tool-panel="timer"]').addEventListener('click', (e) => {
    const p = e.target.closest('[data-tpreset]');
    if (p) { addTimer('', Number(p.dataset.tpreset) * 60000); return; }
    const b = e.target.closest('[data-t]');
    if (!b) return;
    const x = timers.find((i) => i.id === b.closest('li').dataset.id);
    if (!x) return;
    if (b.dataset.t === 'del') timers = timers.filter((i) => i !== x);
    if (b.dataset.t === 'again') Object.assign(x, { end: Date.now() + x.total, left: x.total, running: true, rang: false });
    if (b.dataset.t === 'toggle') { if (x.running) { x.running = false; x.left = x.end - Date.now(); } else { x.running = true; x.end = Date.now() + x.left; } }
    startTick();
    renderTimers();
  });
  // ストップウォッチ
  const sw = { running: false, start: 0, acc: 0, laps: [] };
  const swNow = () => sw.acc + (sw.running ? Date.now() - sw.start : 0);
  const swText = (ms) => { const t = Math.floor(ms / 100); const s = Math.floor(t / 10); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.${t % 10}`; };
  $t('tl-sw-start').addEventListener('click', () => {
    if (sw.running) { sw.acc = swNow(); sw.running = false; } else { sw.start = Date.now(); sw.running = true; startTick(); }
    $t('tl-sw-start').textContent = sw.running ? 'ストップ' : 'スタート';
    $t('tl-sw').textContent = swText(swNow());
  });
  $t('tl-sw-lap').addEventListener('click', () => { if (!swNow()) return; sw.laps.push(swNow()); $t('tl-laps').innerHTML = sw.laps.map((l, i) => `<li>ラップ${i + 1}：${swText(l - (sw.laps[i - 1] || 0))}（${swText(l)}）</li>`).join(''); });
  $t('tl-sw-reset').addEventListener('click', () => { Object.assign(sw, { running: false, acc: 0, laps: [] }); $t('tl-sw').textContent = swText(0); $t('tl-laps').innerHTML = ''; $t('tl-sw-start').textContent = 'スタート'; });

  // ---- くじ ----
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function show(text, pool) {
    const out = $t('tl-lout');
    if (reduce || !pool || pool.length < 2) { out.textContent = text; return; }
    let n = 0;
    const iv = setInterval(() => {
      out.textContent = pool[n++ % pool.length];
      if (n > 14) { clearInterval(iv); out.textContent = text; }
    }, 60);
  }
  $t('tl-litems').addEventListener('input', (e) => { state.lotto = e.target.value; save(); });
  $t('tl-lpick').addEventListener('click', () => { const items = parseItems($t('tl-litems').value); if (!items.length) { toast('候補を入れてください'); return; } show(`🎯 ${pick(items)}`, items); });
  $t('tl-lshuffle').addEventListener('click', () => { const items = parseItems($t('tl-litems').value); if (!items.length) { toast('候補を入れてください'); return; } $t('tl-lout').textContent = shuffle(items).map((x, i) => `${i + 1}. ${x}`).join('　'); });
  $t('tl-lgroup').addEventListener('click', () => {
    const items = parseItems($t('tl-litems').value);
    if (!items.length) { toast('候補を入れてください'); return; }
    $t('tl-lout').textContent = groups(items, Number($t('tl-lgroups').value) || 2).map((g, i) => `${'ABCDEFGHIJ'[i] || i + 1}組：${g.join('・')}`).join('　');
  });
  $t('tl-dice').addEventListener('click', () => { const n = rand(6); show(`🎲 ${'⚀⚁⚂⚃⚄⚅'[n]} ${n + 1}`, ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅']); });
  $t('tl-coin').addEventListener('click', () => show(rand(2) ? '🪙 表' : '🪙 裏', ['表', '裏']));
  $t('tl-yesno').addEventListener('click', () => show(rand(2) ? '⭕ YES' : '❌ NO', ['YES', 'NO']));

  // ---- カウンター ----
  function renderCounters() {
    $t('tl-counters').innerHTML = state.counters.length ? state.counters.map((c) => `<li data-id="${c.id}"><span class="dl-main"><b>${esc(c.name)}</b></span>
        <span class="dl-when"><button class="mini" data-c="-1" aria-label="${esc(c.name)}を1減らす">−</button><b class="tool-count">${c.n}</b><button class="mini primary" data-c="1" aria-label="${esc(c.name)}を1増やす">＋</button>
        <span class="actions"><button class="mini" data-c="reset">0に戻す</button><button class="mini" data-c="del">消す</button></span></span></li>`).join('')
      : '<li class="empty">まだありません</li>';
  }
  function addCounter(name) { const c = { id: uid(), name, n: 0 }; state.counters.push(c); save(); return c; }
  function bump(id, d) { const c = state.counters.find((x) => x.id === id); if (c) { c.n = Math.max(0, c.n + d); save(); } return c; }
  $t('tl-cform').addEventListener('submit', (e) => { e.preventDefault(); const n = $t('tl-cname').value.trim(); if (!n) return; addCounter(n); $t('tl-cname').value = ''; renderCounters(); });
  $t('tl-counters').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    const id = b.closest('li').dataset.id;
    const v = b.dataset.c;
    if (v === 'del') { const c = state.counters.find((x) => x.id === id); if (c && await ask(`「${c.name}」を消しますか？`)) { state.counters = state.counters.filter((x) => x !== c); save(); } }
    else if (v === 'reset') { const c = state.counters.find((x) => x.id === id); if (c) { c.n = 0; save(); } }
    else { bump(id, Number(v)); navigator.vibrate?.(10); }
    renderCounters();
  });

  // ---- QRコード（必要になったときだけ部品を読み込む） ----
  let qrLib = null;
  function loadQR() {
    if (window.qrcode) return Promise.resolve(window.qrcode);
    if (qrLib) return qrLib;
    qrLib = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
      // 改ざん検知（SRI）：cdnjs が公開している指紋。中身が違えばブラウザは実行しない
      s.integrity = 'sha512-ZDSPMa/JM1D+7kdg2x3BsruQ6T/JpJo3jWDWkCZsP+5yVyp1KfESqLI+7RqB5k24F7p2cV7i2YHh/890y6P6Sw==';
      s.crossOrigin = 'anonymous';
      s.onload = () => res(window.qrcode);
      s.onerror = () => { qrLib = null; rej(new Error('QRコードの部品を読み込めませんでした（インターネット接続を確認してください）')); };
      document.head.append(s);
    });
    return qrLib;
  }
  // 日本語も読めるよう UTF-8 のバイト列にして渡す
  const utf8 = (s) => Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join('');
  async function makeQR(text) {
    const lib = await loadQR();
    const qr = lib(0, 'M');
    qr.addData(utf8(text), 'Byte');
    qr.make();
    return qr;
  }
  $t('tl-wifi').addEventListener('click', () => {
    const q = (s) => s.replace(/([\\;,:"])/g, '\\$1');
    const ssid = $t('tl-wssid').value.trim();
    if (!ssid) { toast('ネットワーク名を入れてください'); return; }
    const pass = $t('tl-wpass').value;
    $t('tl-qtext').value = `WIFI:T:${pass ? 'WPA' : 'nopass'};S:${q(ssid)};${pass ? `P:${q(pass)};` : ''};`;
  });
  $t('tl-qsave').addEventListener('click', () => {
    const c = $t('tl-qout').querySelector('canvas');
    if (!c) return;
    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = 'qrcode.png';
    a.click();
  });
  $t('tl-qmake').addEventListener('click', async () => {
    const text = $t('tl-qtext').value.trim();
    if (!text) { toast('文字を入れてください'); return; }
    try {
      const qr = await makeQR(text);
      const n = qr.getModuleCount();
      const cell = Math.max(4, Math.floor(320 / (n + 8)));
      const c = document.createElement('canvas');
      c.width = c.height = (n + 8) * cell;
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = '#000';
      for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) g.fillRect((k + 4) * cell, (r + 4) * cell, cell, cell);
      c.setAttribute('role', 'img');
      c.setAttribute('aria-label', `QRコード：${text.slice(0, 40)}`);
      $t('tl-qout').replaceChildren(c);
      $t('tl-qsave').hidden = false;
    } catch (e) { toast(e.message); }
  });

  // ---- パスワード ----
  const popts = () => ({ lower: $t('tl-plower').checked, upper: $t('tl-pupper').checked, digit: $t('tl-pdigit').checked, symbol: $t('tl-psymbol').checked, clear: $t('tl-pclear').checked });
  function makePass() {
    const len = Math.max(6, Math.min(64, Number($t('tl-plen').value) || 16));
    const o = popts();
    $t('tl-pout').textContent = password(len, o) || '使う文字を1つ以上選んでください';
    const b = bits(len, o);
    $t('tl-pstrength').textContent = b ? `強さ：約${b}ビット（${b >= 80 ? 'とても強い 💪' : b >= 60 ? '強い' : b >= 45 ? 'ふつう' : '弱い・長くしましょう'}）` : '';
  }
  ['tl-plen', 'tl-plower', 'tl-pupper', 'tl-pdigit', 'tl-psymbol', 'tl-pclear'].forEach((id) => $t(id).addEventListener('input', makePass));
  $t('tl-pmake').addEventListener('click', makePass);
  $t('tl-pcopy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($t('tl-pout').textContent); toast('コピーしました（貼り付けたら、クリップボードは別の文字で上書きしておくと安心です）'); } catch { toast('コピーできませんでした。長押しで選んでコピーしてください'); }
  });

  // ---- 日付・年齢・和暦 ----
  function renderDate() {
    const b = $t('tl-birth').value;
    if (b) {
      const d = parseDate(b);
      const a = age(d);
      let next = new Date(today().getFullYear(), d.getMonth(), d.getDate());
      if (next < today()) next = new Date(today().getFullYear() + 1, d.getMonth(), d.getDate());
      const left = daysBetween(today(), next);
      $t('tl-birth-out').innerHTML = `${wareki(d)}（${WEEKDAY[d.getDay()]}曜日）・${ETO[(d.getFullYear() - 4) % 12]}年<br>`
        + (d <= today() ? `満 <b>${a}歳</b>（生まれてから ${daysBetween(d, today()).toLocaleString()}日）・次の誕生日まで あと${left}日（${a + 1}歳）` : `あと ${daysBetween(today(), d).toLocaleString()}日`);
    } else $t('tl-birth-out').textContent = '';
    const y = seireki($t('tl-era').value, $t('tl-eray').value);
    $t('tl-era-out').textContent = y ? `西暦${y}年` : '';
    const d1 = $t('tl-d1').value, d2 = $t('tl-d2').value;
    if (d1 && d2) {
      const n = daysBetween(parseDate(d1), parseDate(d2));
      $t('tl-diff-out').innerHTML = `<b>${n.toLocaleString()}日</b>（${Math.floor(Math.abs(n) / 7)}週と${Math.abs(n) % 7}日）・両方の日を含めると ${(Math.abs(n) + 1).toLocaleString()}日`;
    } else $t('tl-diff-out').textContent = '';
    const d3 = $t('tl-d3').value;
    const dn = Number($t('tl-dn').value) || 0;
    if (d3) { const r = addDays(parseDate(d3), dn); $t('tl-add-out').textContent = `${r.getFullYear()}年${r.getMonth() + 1}月${r.getDate()}日（${WEEKDAY[r.getDay()]}）`; }
  }
  ['tl-birth', 'tl-era', 'tl-eray', 'tl-d1', 'tl-d2', 'tl-d3', 'tl-dn'].forEach((id) => $t(id).addEventListener('input', renderDate));
  $t('tl-d1').value = $t('tl-d3').value = toISO(today());

  function render() {
    root.querySelectorAll('[data-tool]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tool === state.tool));
    root.querySelectorAll('[data-tool-panel]').forEach((p) => { p.hidden = p.dataset.toolPanel !== state.tool; });
    if (state.tool === 'calc') renderCalc();
    if (state.tool === 'unit') renderUnit();
    if (state.tool === 'timer') renderTimers();
    if (state.tool === 'lotto' && !$t('tl-litems').value) $t('tl-litems').value = state.lotto || '';
    if (state.tool === 'counter') renderCounters();
    if (state.tool === 'pass' && !$t('tl-pout').textContent) makePass();
    if (state.tool === 'date') renderDate();
  }

  Pages.tools = {
    render, open, calc, money, convert, wareki, seireki, age, password, bits, parseItems, pick, shuffle, groups, addTimer, addCounter, bump,
    counters: () => state.counters,
    timers: () => timers,
    TOOLS,
  };
})();
