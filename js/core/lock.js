'use strict';

// ===================== アプリのロック（のぞき見防止） =====================
// 暗証番号そのものは保存せず、塩（ランダムな値）を混ぜて PBKDF2 で変換した値だけを端末に保存する。
(() => {
  const MAX_TRY = 5;       // 続けて間違えられる回数
  const WAIT_SEC = 30;     // 間違えすぎたときの待ち時間
  let pin = '';
  let hiddenAt = null;
  let fails = 0;
  let blockedUntil = 0;

  const getUI = () => readStore(UI_KEY, {}) || {};
  const conf = () => getUI().lock || null;
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  async function digest(p, salt) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(p), 'PBKDF2', false, ['deriveBits']);
    return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, key, 256));
  }

  // ---------- ロック画面 ----------
  function lock() {
    if (!conf()) return;
    pin = '';
    document.documentElement.classList.add('locked');
    $('#lock-screen').hidden = false;
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    drawDots();
    $('#lock-msg').textContent = '暗証番号を入れてください';
  }
  function unlock() {
    document.documentElement.classList.remove('locked');
    $('#lock-screen').hidden = true;
    $('#lock-em-card').hidden = true;
    pin = '';
    fails = 0;
  }
  function drawDots() {
    const len = Math.max(4, pin.length);
    $('#lock-dots').innerHTML = Array.from({ length: len }, (_, i) => `<span class="${i < pin.length ? 'on' : ''}"></span>`).join('');
  }
  async function tryPin() {
    const c = conf();
    if (!c || pin.length < 4) return;
    if (await digest(pin, unb64(c.salt)) === c.hash) { unlock(); return; }
    // 4〜8けたなので、けた数が揃うまでは間違い扱いにしない
    if (pin.length >= (c.len || 8)) {
      fails++;
      pin = '';
      drawDots();
      const box = document.querySelector('.lock-box');
      box.classList.remove('shake');
      void box.offsetWidth; // アニメーションをやり直す
      box.classList.add('shake');
      if (fails >= MAX_TRY) {
        blockedUntil = Date.now() + WAIT_SEC * 1000;
        fails = 0;
        $('#lock-msg').textContent = `間違いが続いたので、${WAIT_SEC}秒待ってください`;
      } else {
        $('#lock-msg').textContent = `暗証番号が違います（あと${MAX_TRY - fails}回）`;
      }
    }
  }
  function press(k) {
    if (Date.now() < blockedUntil) { $('#lock-msg').textContent = `あと${Math.ceil((blockedUntil - Date.now()) / 1000)}秒待ってください`; return; }
    if (k === 'back') pin = pin.slice(0, -1);
    else if (k === 'clear') pin = '';
    else if (/^\d$/.test(k) && pin.length < 8) pin += k;
    drawDots();
    tryPin();
  }
  $('#lock-pad').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); });
  document.addEventListener('keydown', (e) => {
    if ($('#lock-screen').hidden) return;
    e.stopPropagation();
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('back');
    else if (e.key === 'Escape') press('clear');
  }, true);

  // ---------- 自動ロック ----------
  document.addEventListener('visibilitychange', () => {
    const c = conf();
    if (!c) return;
    if (document.hidden) {
      hiddenAt = Date.now();
      if (c.after === 0) lock(); // すぐロック（アプリ切り替えの画面にも映らないように）
    } else if (hiddenAt && c.after > 0 && Date.now() - hiddenAt >= c.after * 60000) {
      lock();
    }
  });

  // ---------- 設定画面 ----------
  function renderSettings() {
    const c = conf();
    $('#lock-state').textContent = c ? `🔒 ロックはオンです（${c.after === -1 ? '開いたときだけ' : c.after === 0 ? 'アプリを離れたらすぐ' : `離れて${c.after}分たったら`}ロック）` : 'ロックはオフです。';
    $('#lock-save').textContent = c ? '暗証番号・設定を変更' : 'ロックを設定';
    $('#lock-now').hidden = !c;
    $('#lock-off').hidden = !c;
    if (c) $('#lock-after').value = String(c.after);
  }
  $('#lock-save').addEventListener('click', async () => {
    const p1 = $('#lock-pin').value, p2 = $('#lock-pin2').value;
    if (!/^\d{4,8}$/.test(p1)) { await notice('暗証番号は4〜8けたの数字にしてください'); return; }
    if (p1 !== p2) { await notice('確認用の暗証番号が一致しません'); return; }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const ui = getUI();
    ui.lock = { salt: b64(salt), hash: await digest(p1, salt), len: p1.length, after: Number($('#lock-after').value) };
    writeStore(UI_KEY, ui);
    $('#lock-pin').value = '';
    $('#lock-pin2').value = '';
    toast('🔒 ロックを設定しました');
    renderSettings();
  });
  $('#lock-after').addEventListener('change', () => {
    const ui = getUI();
    if (!ui.lock) return;
    ui.lock.after = Number($('#lock-after').value);
    writeStore(UI_KEY, ui);
    renderSettings();
  });
  $('#lock-off').addEventListener('click', async () => {
    if (!await ask('ロックを解除しますか？（次からは暗証番号なしで開けます）')) return;
    const ui = getUI();
    delete ui.lock;
    writeStore(UI_KEY, ui);
    toast('ロックを解除しました');
    renderSettings();
  });
  $('#lock-now').addEventListener('click', lock);

  // 起動時：ロックが設定されていればロック画面から
  if (conf()) lock(); else document.documentElement.classList.remove('locked');
  renderSettings();

  Pages.lock = { lock, renderSettings, isOn: () => !!conf() };
})();
