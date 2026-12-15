'use strict';

// ===================== あそぶ：脳トレ・タイピング練習 =====================
(() => {
  const isoNow = () => toISO(today());
  const rand = (n) => Math.floor(Math.random() * n);
  const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = rand(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  // 続けて遊んだ日数（今日か昨日まで続いていれば数える）
  function streakOf(log) {
    const days = new Set(log.map((x) => x.date));
    let d = today();
    if (!days.has(toISO(d))) d = addDays(d, -1);
    let n = 0;
    while (days.has(toISO(d))) { n++; d = addDays(d, -1); }
    return n;
  }

  // =============== 脳トレ ===============
  const BR_KEY = 'kurashi-brain-v1';
  let br = readStore(BR_KEY, { log: [] });
  if (!Array.isArray(br.log)) br = { log: [] };
  const brSave = () => writeStore(BR_KEY, br);
  const GAMES = {
    calc: { name: '計算', icon: '➕', desc: '30秒でできるだけ多く答えます', unit: '問' },
    span: { name: '数字の記憶', icon: '🔢', desc: '出た数字を覚えて、消えたら入力します。1つずつ長くなります', unit: 'けた' },
    stroop: { name: '色と文字', icon: '🎨', desc: '文字の「意味」ではなく、文字の「色」を選びます（30秒）', unit: '点' },
  };
  const COLORS = [['あか', '#d9480f'], ['あお', '#2f64e6'], ['みどり', '#1f8a4c'], ['きいろ', '#c99700']];
  const best = (g) => Math.max(0, ...br.log.filter((x) => x.game === g).map((x) => x.score));
  function record(game, score) {
    const prev = best(game);
    br.log.push({ game, score, date: isoNow() });
    if (br.log.length > 2000) br.log = br.log.slice(-2000);
    brSave();
    return score > prev && prev > 0;
  }
  // 計算の問題：足し算・引き算（答えは0以上）・かけ算（九九）
  function problem() {
    const k = rand(3);
    if (k === 2) { const a = 2 + rand(8), b = 2 + rand(8); return { q: `${a} × ${b}`, a: a * b }; }
    const a = 10 + rand(90), b = 1 + rand(k ? a : 90);
    return k ? { q: `${a} − ${b}`, a: a - b } : { q: `${a} ＋ ${b}`, a: a + b };
  }
  let play = null; // 遊んでいる途中の状態

  const brRoot = document.querySelector('.page[data-page="brain"]');
  function brRender() {
    if (play) return;
    const todayN = br.log.filter((x) => x.date === isoNow()).length;
    brRoot.innerHTML = `<section class="panel"><h2>脳トレ</h2>
        <p class="note">1回30秒ほどの3つのゲーム。毎日少しずつ続けると、記録の伸びが分かります。</p>
        <div class="stats-row"><div><small>今日遊んだ回数</small><b>${todayN}回</b></div><div><small>続けている日数</small><b>${streakOf(br.log)}日</b></div></div>
      </section>
      <div class="br-games">${Object.entries(GAMES).map(([k, g]) => {
        const recent = br.log.filter((x) => x.game === k).slice(-7);
        return `<section class="panel br-game"><h3>${g.name}</h3><p class="note">${g.desc}</p>
          <p>いちばん良い記録 <b>${best(k) ? `${best(k)}${g.unit}` : '—'}</b>${recent.length ? `<br><small class="note">最近：${recent.map((x) => x.score).join('・')}</small>` : ''}</p>
          <button type="button" class="primary" data-br-start="${k}">はじめる</button></section>`;
      }).join('')}</div>`;
  }
  function brFinish(score) {
    const g = play.game;
    clearInterval(play.timer); clearTimeout(play.hide);
    play = null;
    const up = record(g, score);
    brRender();
    toast(`${GAMES[g].name}：${score}${GAMES[g].unit}${up ? '　🎉 記録更新！' : ''}`);
    brRoot.querySelector(`[data-br-start="${g}"]`)?.focus({ preventScroll: true });
  }
  const pad = (id) => `<div class="br-pad" id="${id}">${[7, 8, 9, 4, 5, 6, 1, 2, 3].map((n) => `<button type="button" data-br-key="${n}">${n}</button>`).join('')}<button type="button" data-br-key="del" aria-label="1文字消す">⌫</button><button type="button" data-br-key="0">0</button><button type="button" data-br-key="ok">OK</button></div>`;
  function frame(body) {
    brRoot.innerHTML = `<section class="panel br-play"><div class="list-head"><h2>${GAMES[play.game].name}</h2><span class="br-time" id="br-time"></span><button type="button" class="ghost mini" id="br-quit">やめる</button></div>${body}</section>`;
  }
  function tick(sec, onEnd) {
    play.end = Date.now() + sec * 1000;
    const draw = () => { const left = Math.max(0, Math.ceil((play.end - Date.now()) / 1000)); const t = $('#br-time'); if (t) t.textContent = `残り ${left}秒`; if (left <= 0) onEnd(); };
    play.timer = setInterval(draw, 200);
    draw();
  }
  function startCalc() {
    play = { game: 'calc', score: 0, miss: 0, input: '', p: problem() };
    frame(`<p class="br-q" id="br-q" aria-live="polite"></p><p class="br-in" id="br-in" aria-label="入力した答え"></p><p class="note" id="br-sc"></p>${pad('br-pad')}`);
    const draw = () => { $('#br-q').textContent = `${play.p.q} ＝`; $('#br-in').textContent = play.input || '　'; $('#br-sc').textContent = `正解 ${play.score}・まちがい ${play.miss}`; };
    play.key = (k) => {
      if (k === 'del') play.input = play.input.slice(0, -1);
      else if (k === 'ok') { if (play.input) { play.miss++; play.input = ''; } }
      else if (play.input.length < 4) play.input += k;
      if (Number(play.input) === play.p.a && play.input !== '') { play.score++; play.input = ''; play.p = problem(); }
      else if (play.input.length >= String(play.p.a).length && k !== 'del' && Number(play.input) !== play.p.a) { play.miss++; play.input = ''; brRoot.querySelector('#br-in').classList.add('ng'); setTimeout(() => $('#br-in')?.classList.remove('ng'), 250); }
      draw();
    };
    draw();
    tick(30, () => brFinish(play.score));
  }
  function startSpan() {
    play = { game: 'span', len: 3, input: '', digits: '', strikes: 0 };
    frame(`<p class="br-q br-digits" id="br-q" aria-live="polite"></p><p class="br-in" id="br-in"></p><p class="note" id="br-sc"></p>${pad('br-pad')}`);
    const show = () => {
      play.digits = Array.from({ length: play.len }, () => rand(10)).join('');
      play.input = ''; play.showing = true;
      $('#br-q').textContent = play.digits; $('#br-in').textContent = '覚えてください'; $('#br-sc').textContent = `${play.len}けた`;
      play.hide = setTimeout(() => { if (!play) return; play.showing = false; $('#br-q').textContent = '？'.repeat(play.len); $('#br-in').textContent = '　'; }, 600 + play.len * 550);
    };
    play.key = (k) => {
      if (play.showing) return;
      if (k === 'del') play.input = play.input.slice(0, -1);
      else if (k !== 'ok' && play.input.length < play.len) play.input += k;
      $('#br-in').textContent = play.input || '　';
      if (play.input.length === play.len || (k === 'ok' && play.input)) {
        if (play.input === play.digits) { play.len++; play.strikes = 0; toast('正解！'); setTimeout(() => play && show(), 500); }
        else if (++play.strikes >= 2) brFinish(play.len - 1);
        else { toast(`ちがいます（正しくは ${play.digits}）。もう1回`); setTimeout(() => play && show(), 900); }
      }
    };
    show();
  }
  function startStroop() {
    play = { game: 'stroop', score: 0, ok: 0, ng: 0 };
    frame(`<p class="br-q br-word" id="br-q" aria-live="polite"></p><p class="note" id="br-sc"></p><div class="br-colors">${COLORS.map(([n, c]) => `<button type="button" data-br-color="${c}" style="--c:${c}">${n}</button>`).join('')}</div>`);
    const next = () => { const w = COLORS[rand(4)]; let c = COLORS[rand(4)]; if (Math.random() < 0.7) while (c === w) c = COLORS[rand(4)]; play.cur = c[1]; const q = $('#br-q'); q.textContent = w[0]; q.style.color = c[1]; q.setAttribute('aria-label', `「${w[0]}」という文字が${c[0]}色で書かれています`); $('#br-sc').textContent = `正解 ${play.ok}・まちがい ${play.ng}`; };
    play.color = (c) => { if (c === play.cur) play.ok++; else play.ng++; next(); };
    next();
    tick(30, () => brFinish(Math.max(0, play.ok - play.ng)));
  }
  brRoot.addEventListener('click', (e) => {
    const t = e.target;
    const s = t.closest('[data-br-start]');
    if (s) { ({ calc: startCalc, span: startSpan, stroop: startStroop })[s.dataset.brStart](); brRoot.querySelector('.br-play')?.scrollIntoView({ block: 'start' }); return; }
    if (t.closest('#br-quit')) { clearInterval(play.timer); clearTimeout(play.hide); play = null; brRender(); return; }
    const k = t.closest('[data-br-key]');
    if (k && play?.key) { play.key(k.dataset.brKey); return; }
    const c = t.closest('[data-br-color]');
    if (c && play?.color) play.color(c.dataset.brColor);
  });
  document.addEventListener('keydown', (e) => {
    if (!play?.key || brRoot.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[0-9]$/.test(e.key)) play.key(e.key);
    else if (e.key === 'Backspace') play.key('del');
    else if (e.key === 'Enter') play.key('ok');
    else return;
    e.preventDefault();
  });

  // =============== タイピング練習 ===============
  // ---- ローマ字の表（ヘボン式を先に書く＝お手本に出る） ----
  const T = {};
  const add = (kana, ...r) => { T[kana] = r; };
  'あいうえお'.split('').forEach((k, i) => add(k, 'aiueo'[i]));
  const rows = { か: 'k', さ: 's', た: 't', な: 'n', は: 'h', ま: 'm', ら: 'r', が: 'g', ざ: 'z', だ: 'd', ば: 'b', ぱ: 'p' };
  const KANA = { か: 'かきくけこ', さ: 'さしすせそ', た: 'たちつてと', な: 'なにぬねの', は: 'はひふへほ', ま: 'まみむめも', ら: 'らりるれろ', が: 'がぎぐげご', ざ: 'ざじずぜぞ', だ: 'だぢづでど', ば: 'ばびぶべぼ', ぱ: 'ぱぴぷぺぽ' };
  for (const [h, c] of Object.entries(rows)) KANA[h].split('').forEach((k, i) => add(k, c + 'aiueo'[i]));
  add('し', 'shi', 'si', 'ci'); add('ち', 'chi', 'ti'); add('つ', 'tsu', 'tu'); add('ふ', 'fu', 'hu'); add('じ', 'ji', 'zi'); add('ぢ', 'di'); add('づ', 'du');
  add('か', 'ka', 'ca'); add('く', 'ku', 'cu', 'qu'); add('こ', 'ko', 'co'); add('せ', 'se', 'ce');
  add('や', 'ya'); add('ゆ', 'yu'); add('よ', 'yo'); add('わ', 'wa'); add('を', 'wo'); add('ー', '-'); add('ゔ', 'vu');
  'ぁぃぅぇぉ'.split('').forEach((k, i) => add(k, `x${'aiueo'[i]}`, `l${'aiueo'[i]}`));
  add('ゃ', 'xya', 'lya'); add('ゅ', 'xyu', 'lyu'); add('ょ', 'xyo', 'lyo'); add('ゎ', 'xwa', 'lwa');
  const YOON = { き: ['ky'], し: ['sh', 'sy'], ち: ['ch', 'ty', 'cy'], に: ['ny'], ひ: ['hy'], み: ['my'], り: ['ry'], ぎ: ['gy'], じ: ['j', 'zy', 'jy'], ぢ: ['dy'], び: ['by'], ぴ: ['py'] };
  for (const [k, ps] of Object.entries(YOON)) [['ゃ', 'a'], ['ゅ', 'u'], ['ぇ', 'e'], ['ょ', 'o']].forEach(([s, v]) => add(k + s, ...ps.map((p) => p + v)));
  add('ふぁ', 'fa'); add('ふぃ', 'fi'); add('ふぇ', 'fe'); add('ふぉ', 'fo'); add('てぃ', 'thi'); add('でぃ', 'dhi'); add('うぃ', 'wi'); add('うぇ', 'we'); add('うぉ', 'who'); add('とぅ', 'twu'); add('ゔぁ', 'va');
  const toHira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  // pos から始まる打ち方の一覧：[ローマ字, 何文字ぶん進むか]
  function opts(kana, pos) {
    const out = [];
    const two = kana.slice(pos, pos + 2), one = kana[pos];
    if (one === undefined) return out;
    if (one === 'っ') {
      opts(kana, pos + 1).forEach(([r, l]) => { if (/^[bcdfghjkmpqrstvwxyz]/.test(r)) out.push([r[0] + r, l + 1]); });
      out.push(['xtu', 1], ['ltu', 1], ['xtsu', 1]);
      return out;
    }
    if (one === 'ん') {
      const next = opts(kana, pos + 1);
      if (next.length && next.every(([r]) => !/^[aiueony']/.test(r))) out.push(['n', 1]);
      out.push(['nn', 1], ['xn', 1], ["n'", 1]);
      return out;
    }
    if (two.length === 2 && T[two]) T[two].forEach((r) => out.push([r, 2]));
    (T[one] || [one]).forEach((r) => out.push([r, 1]));
    return out;
  }
  // お手本（今打っている途中のものを優先し、そのあとはいちばん普通の打ち方）
  function guide(kana, pos, buf) {
    let s = '';
    let p = pos;
    if (buf) { const o = opts(kana, p).find(([r]) => r.startsWith(buf)); if (o) { s += o[0].slice(buf.length); p += o[1]; } }
    while (p < kana.length) {
      const os = opts(kana, p);
      // 「ん」は n 1つで済むときはそれを見せる。それ以外は表の先頭
      const o = os.find(([r]) => r === 'n') || os.find(([r, l]) => kana[p] === 'っ' && l > 1) || os.find(([, l]) => l === 2) || os[0];
      s += o[0]; p += o[1];
    }
    return s;
  }
  // 1キー打つ。{ ok, pos, buf, done } を返す
  function typeKey(kana, pos, buf, k) {
    const os = opts(kana, pos);
    const cand = os.filter(([r]) => r.startsWith(buf + k));
    if (!cand.length) {
      const exact = os.find(([r]) => r === buf);
      if (buf && exact) return typeKey(kana, pos + exact[1], '', k); // 「n」で「ん」を確定して、次の文字として打つ
      return { ok: false, pos, buf, done: false };
    }
    const nb = buf + k;
    const exact = cand.find(([r]) => r === nb);
    if (exact && !cand.some(([r]) => r.length > nb.length)) return { ok: true, pos: pos + exact[1], buf: '', done: pos + exact[1] >= kana.length };
    return { ok: true, pos, buf: nb, done: false };
  }

  const WORDS_JA = [['ありがとう', 'ありがとう'], ['おはようございます', 'おはようございます'], ['お疲れさまです', 'おつかれさまです'], ['よろしくお願いします', 'よろしくおねがいします'], ['今日はいい天気', 'きょうはいいてんき'], ['冷蔵庫', 'れいぞうこ'], ['しゃぶしゃぶ', 'しゃぶしゃぶ'], ['新幹線', 'しんかんせん'], ['一緒に行こう', 'いっしょにいこう'], ['ちょっと待って', 'ちょっとまって'], ['ファミリーレストラン', 'ふぁみりーれすとらん'], ['自転車', 'じてんしゃ'], ['お茶を飲む', 'おちゃをのむ'], ['図書館', 'としょかん'], ['夏休み', 'なつやすみ'], ['日曜日', 'にちようび'], ['観覧車', 'かんらんしゃ'], ['洗濯物', 'せんたくもの'], ['晩ごはん', 'ばんごはん'], ['駐車場', 'ちゅうしゃじょう'], ['きっぷを買う', 'きっぷをかう'], ['雨が降りそう', 'あめがふりそう'], ['花火大会', 'はなびたいかい'], ['猫が好き', 'ねこがすき'], ['パーティー', 'ぱーてぃー'], ['写真を撮る', 'しゃしんをとる'], ['美術館', 'びじゅつかん'], ['お弁当', 'おべんとう'], ['宿題', 'しゅくだい'], ['チョコレート', 'ちょこれーと'], ['旅行の計画', 'りょこうのけいかく'], ['温泉に入る', 'おんせんにはいる'], ['電子レンジ', 'でんしれんじ'], ['会議室', 'かいぎしつ'], ['お誕生日おめでとう', 'おたんじょうびおめでとう'], ['コンビニ', 'こんびに'], ['原因', 'げんいん'], ['天ぷら', 'てんぷら'], ['まっすぐ進む', 'まっすぐすすむ'], ['ジェットコースター', 'じぇっとこーすたー']];
  const WORDS_EN = ['apple', 'keyboard', 'morning coffee', 'thank you', 'good night', 'weekend', 'library', 'umbrella', 'shopping list', 'birthday', 'mountain', 'practice makes perfect', 'see you soon', 'travel', 'kitchen', 'notebook', 'sunshine', 'window', 'happy new year', 'calendar'];
  const TY_KEY = 'kurashi-typing-v1';
  let ty = readStore(TY_KEY, { log: [] });
  if (!Array.isArray(ty.log)) ty = { log: [] };
  let mode = ty.mode || 'ja';
  let run = null; // { words, i, pos, buf, ok, miss, start, end, timer, done }

  const tyRoot = document.querySelector('.page[data-page="typing"]');
  const tyBest = (m) => Math.max(0, ...ty.log.filter((x) => x.mode === m).map((x) => x.kpm));
  function tyRender() {
    if (run) return;
    const recent = ty.log.filter((x) => x.mode === mode).slice(-5).reverse();
    tyRoot.innerHTML = `<section class="panel"><h2>タイピング練習</h2>
        <p class="note">60秒で、出てきた言葉を打ちます。日本語はローマ字で（「shi」「si」、「っ」は子音を重ねるなど、どの打ち方でもOK）。キーボードのある端末向けです。</p>
        <p class="chips" role="group" aria-label="言葉の種類"><button type="button" class="chip ${mode === 'ja' ? 'on' : ''}" data-ty-mode="ja" aria-pressed="${mode === 'ja'}">日本語（ローマ字）</button><button type="button" class="chip ${mode === 'en' ? 'on' : ''}" data-ty-mode="en" aria-pressed="${mode === 'en'}">英語</button></p>
        <div class="stats-row"><div><small>いちばん速い記録</small><b>${tyBest(mode) ? `${tyBest(mode)}打/分` : '—'}</b></div><div><small>続けている日数</small><b>${streakOf(ty.log)}日</b></div></div>
        ${recent.length ? `<p class="note">最近：${recent.map((x) => `${x.kpm}打/分（正確さ${x.acc}%）`).join('・')}</p>` : ''}
        <p><button type="button" class="primary" id="ty-start">はじめる（スペースキーでも）</button></p>
      </section>`;
  }
  const word = () => run.words[run.i % run.words.length];
  const kanaOf = (w) => (mode === 'ja' ? toHira(w[1]) : w);
  function tyDraw() {
    const w = word(), kana = kanaOf(w);
    const done = mode === 'ja' ? run.typed : kana.slice(0, run.pos);
    const rest = mode === 'ja' ? guide(kana, run.pos, run.buf) : kana.slice(run.pos);
    $('#ty-word').textContent = mode === 'ja' ? w[0] : w;
    $('#ty-kana').innerHTML = mode === 'ja' ? `<span class="ty-done">${esc(kana.slice(0, run.pos))}</span>${esc(kana.slice(run.pos))}` : '';
    $('#ty-roma').innerHTML = `<span class="ty-done">${esc(done)}</span><span class="ty-next">${esc(rest.slice(0, 1))}</span>${esc(rest.slice(1))}`;
    $('#ty-sc').textContent = `${run.ok}打・ミス${run.miss}・${run.i}語`;
  }
  function tyStart() {
    run = { words: shuffle(mode === 'ja' ? WORDS_JA : WORDS_EN), i: 0, pos: 0, buf: '', typed: '', ok: 0, miss: 0 };
    tyRoot.innerHTML = `<section class="panel ty-play"><div class="list-head"><h2>タイピング練習</h2><span class="br-time" id="ty-time"></span><button type="button" class="ghost mini" id="ty-quit">やめる</button></div>
        <p class="ty-word" id="ty-word"></p><p class="ty-kana" id="ty-kana"></p><p class="ty-roma" id="ty-roma" aria-live="off"></p><p class="note" id="ty-sc"></p>
        <input id="ty-input" class="ty-input" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" inputmode="latin" aria-label="ここに打つ" placeholder="ここに打つ" /></section>`;
    run.end = Date.now() + 60000;
    run.timer = setInterval(() => { const left = Math.max(0, Math.ceil((run.end - Date.now()) / 1000)); $('#ty-time').textContent = `残り ${left}秒`; if (left <= 0) tyFinish(); }, 200);
    $('#ty-time').textContent = '残り 60秒';
    tyDraw();
    $('#ty-input').focus();
  }
  function tyKey(k) {
    if (!run) return;
    const kana = kanaOf(word());
    if (mode === 'ja') {
      const r = typeKey(kana, run.pos, run.buf, k.toLowerCase());
      if (!r.ok) { run.miss++; flash(); tyDraw(); return; }
      run.ok++; run.typed += k.toLowerCase(); run.pos = r.pos; run.buf = r.buf;
      if (r.done) { run.i++; run.pos = 0; run.buf = ''; run.typed = ''; }
    } else {
      if (k !== kana[run.pos]) { run.miss++; flash(); tyDraw(); return; }
      run.ok++; run.pos++;
      if (run.pos >= kana.length) { run.i++; run.pos = 0; }
    }
    tyDraw();
  }
  function flash() { const r = $('#ty-roma'); r.classList.remove('ng'); void r.offsetWidth; r.classList.add('ng'); clearTimeout(flash.t); flash.t = setTimeout(() => $('#ty-roma')?.classList.remove('ng'), 300); }
  function tyFinish() {
    clearInterval(run.timer);
    const r = run; run = null;
    const kpm = r.ok; // 60秒なので打った数＝1分あたり
    const acc = r.ok + r.miss ? Math.round((r.ok / (r.ok + r.miss)) * 100) : 0;
    const prev = tyBest(mode);
    if (r.ok) { ty.log.push({ date: isoNow(), mode, kpm, acc, words: r.i }); if (ty.log.length > 1000) ty.log = ty.log.slice(-1000); writeStore(TY_KEY, ty); }
    tyRender();
    toast(`${kpm}打/分・正確さ${acc}%・${r.i}語${kpm > prev && prev ? '　🎉 記録更新！' : ''}`);
  }
  tyRoot.addEventListener('click', (e) => {
    const m = e.target.closest('[data-ty-mode]');
    if (m) { mode = m.dataset.tyMode; ty.mode = mode; writeStore(TY_KEY, ty); tyRender(); tyRoot.querySelector(`[data-ty-mode="${mode}"]`)?.focus(); return; }
    if (e.target.closest('#ty-start')) tyStart();
    else if (e.target.closest('#ty-quit')) { clearInterval(run.timer); run = null; tyRender(); }
    else if (run) $('#ty-input')?.focus();
  });
  tyRoot.addEventListener('keydown', (e) => {
    if (!run || e.target.id !== 'ty-input' || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (e.key.length === 1) { e.preventDefault(); tyKey(e.key); }
  });
  // スマホのキーボードなど keydown で文字が分からないとき
  tyRoot.addEventListener('input', (e) => {
    if (!run || e.target.id !== 'ty-input') return;
    const v = e.target.value; e.target.value = '';
    [...v].forEach(tyKey);
  });
  document.addEventListener('keydown', (e) => {
    if (run || tyRoot.hidden || e.key !== ' ' || /INPUT|TEXTAREA|SELECT|BUTTON/.test(document.activeElement?.tagName)) return;
    e.preventDefault(); tyStart();
  });

  // ほかのページへ移ったら、遊んでいる途中のものは止める
  window.addEventListener('hashchange', () => {
    if (play && location.hash !== '#brain') { clearInterval(play.timer); clearTimeout(play.hide); play = null; }
    if (run && location.hash !== '#typing') { clearInterval(run.timer); run = null; }
  });

  Pages.brain = { render: brRender, record, best, problem, log: () => br.log, streak: () => streakOf(br.log) };
  Pages.typing = { render: tyRender, typeKey, guide, opts, best: tyBest, log: () => ty.log };
})();
