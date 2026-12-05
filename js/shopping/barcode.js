'use strict';

// ===================== バーコードで在庫・買い物リストに追加 =====================
// ブラウザに付いているバーコード読み取り（BarcodeDetector）を使う。カメラの映像は端末の外に出ない。
// 商品の名前のデータベースは使わず、初めてのバーコードは名前を1回聞いて覚える。
(() => {
  const KEY = 'kurashi-barcodes-v1'; // { バーコード: 名前 }
  let names = readStore(KEY, null) || {};
  const save = () => writeStore(KEY, names);

  const dlg = $('#dlg-scan');
  const video = $('#scan-video');
  let stream = null, timer = null, mode = 'stock', busy = false;
  const supported = () => 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;

  function stop() {
    clearInterval(timer);
    timer = null;
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    if (dlg.open) dlg.close();
  }

  // 読み取ったバーコードを処理（名前が分からなければ聞いて覚える）
  async function handle(code) {
    let name = names[code];
    if (!name) {
      name = (await askText(`はじめてのバーコードです（${code}）。\n商品の名前を入れてください。次からは自動で分かります。`, '') || '').trim();
      if (!name) return false;
      names[code] = name;
      save();
    }
    if (mode === 'shop') {
      toast(Pages.shopping.add(name, { from: 'バーコード', quiet: true }) ? `🛒 「${name}」を買い物リストに入れました` : `「${name}」はもうリストにあります`);
    } else if (Pages.stock.find(name)) {
      Pages.stock.bought(name, 1);
    } else {
      Pages.stock.add({ name, qty: 1, min: 1, auto: true });
      toast(`📦 「${name}」を在庫に追加しました`);
    }
    Pages.refresh();
    return true;
  }

  async function start(m) {
    mode = m;
    if (!supported()) {
      await notice('このブラウザはバーコードの読み取りに対応していません。\nAndroid の Chrome などで使えます（iPhone では今のところ使えません）。');
      return;
    }
    $('#scan-title').textContent = m === 'shop' ? 'バーコードで買い物リストに追加' : 'バーコードで在庫を増やす';
    $('#scan-msg').textContent = '商品のバーコードをカメラに映してください。';
    dlg.showModal();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    } catch {
      $('#scan-msg').textContent = 'カメラを使えませんでした（カメラの使用が許可されていない可能性があります）。';
      return;
    }
    video.srcObject = stream;
    await video.play().catch(() => {});
    const detector = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'] });
    let last = '';
    timer = setInterval(async () => {
      if (busy || video.readyState < 2) return;
      busy = true;
      try {
        const [hit] = await detector.detect(video);
        if (hit && hit.rawValue !== last) {
          last = hit.rawValue;
          navigator.vibrate?.(80);
          if (handle(hit.rawValue)) $('#scan-msg').textContent = `✅ 読み取りました（${names[hit.rawValue]}）。続けて別の商品も読み取れます。`;
          setTimeout(() => { last = ''; }, 2500); // 同じ商品を続けて読み取れるように
        }
      } catch { /* 読み取りに失敗しても続ける */ }
      busy = false;
    }, 300);
  }

  $('#scan-close').addEventListener('click', stop);
  dlg.addEventListener('close', stop);
  $('#st-scan').addEventListener('click', () => start('stock'));
  $('#sh-scan').addEventListener('click', () => start('shop'));

  Pages.barcode = { handle: (code, m = 'stock') => { mode = m; return handle(code); }, names: () => names, supported };
})();
