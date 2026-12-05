'use strict';

// ===================== レシートの読み取り（試験版） =====================
// 文字の読み取り（OCR）は Tesseract.js を使い、端末の中で行う（写真はどこにも送らない）。
// ただし最初に、読み取りの仕組みと日本語のデータ（合わせて約10MB）をインターネットから読み込む。
(() => {
  const LIB = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  // 改ざん検知（SRI）：中身がこの指紋と違えば、ブラウザは実行しない。版を上げたら指紋も作り直す：
  //   curl -sL <URL> | openssl dgst -sha384 -binary | openssl base64 -A
  // ※この部品が後から読み込む読み取り用の部品と日本語データには、仕組み上 SRI を付けられない
  const LIB_SRI = 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F';
  let loading = null;

  function loadLib() {
    if (window.Tesseract) return Promise.resolve();
    if (!loading) {
      loading = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = LIB;
        s.integrity = LIB_SRI;
        s.crossOrigin = 'anonymous';
        s.onload = resolve;
        s.onerror = () => { loading = null; reject(new Error('読み取りの仕組みを読み込めませんでした（通信できるときに試してください）')); };
        document.head.append(s);
      });
    }
    return loading;
  }

  // 読み取った文字から、合計金額・日付・お店の名前を探す
  function extract(text) {
    const Z2H = (s) => s.replace(/[０-９，．：／]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[¥￥]/g, '¥');
    const lines = Z2H(text).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const num = (l) => { const m = l.replace(/(\d),(\d{3})/g, '$1$2').match(/¥?\s*(\d{2,7})(?!.*\d)/); return m ? Number(m[1]) : null; };
    let amount = null;
    // 「合計」「お買上」などの行を優先（小計・税・お預り・お釣りは除く）
    for (const re of [/合\s*計|総\s*計|お?買\s*上|お支払|ご請求/, /計/]) {
      const hits = lines.filter((l) => re.test(l) && !/小計|税|対象|預|釣|点数/.test(l)).map(num).filter((n) => n);
      if (hits.length) { amount = Math.max(...hits); break; }
    }
    if (!amount) {
      const yenNums = lines.filter((l) => /¥/.test(l)).map(num).filter((n) => n);
      if (yenNums.length) amount = Math.max(...yenNums);
    }
    const dm = Z2H(text).match(/(20\d{2})\s*[年/.\-]\s*(\d{1,2})\s*[月/.\-]\s*(\d{1,2})/);
    const date = dm ? toISO(new Date(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]))) : '';
    // お店の名前：最初の数行で、数字や記号だけではない行
    const store = lines.slice(0, 4).find((l) => /[ぁ-んァ-ン一-龥A-Za-z]{2,}/.test(l) && !/領収|レシート|TEL|電話|〒/.test(l)) || '';
    return { amount, date, store: store.slice(0, 30) };
  }

  async function read(file) {
    const ui = readStore(UI_KEY, {}) || {};
    if (!ui.ocrOk) {
      if (!await ask('レシートの読み取り（試験版）を使います。\n\n・はじめての時だけ、読み取りの仕組みと日本語のデータ（約10MB）をインターネットから読み込みます\n・写真そのものは、どこにも送りません\n・読み取りは完ぺきではないので、金額は必ず確認してください\n\n続けますか？')) return null;
      writeStore(UI_KEY, { ...ui, ocrOk: true });
    }
    toast('📷 レシートを読み取っています…（はじめては1分ほどかかります）');
    await loadLib();
    const { data } = await window.Tesseract.recognize(file, 'jpn+eng');
    return extract(data.text || '');
  }

  $('#rc-photo').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const r = await read(file);
      if (!r) return;
      const f = $('#bd-form').elements;
      f.type.value = 'expense';
      $('#bd-form').querySelector('input[name="type"][value="expense"]').dispatchEvent(new Event('change')); // 支出のカテゴリに切り替え
      if (r.amount) f.amount.value = r.amount;
      if (r.date) f.date.value = r.date;
      if (r.store) { f.memo.value = r.store; f.category.value = NLP.guessCategory(r.store); }
      toast(r.amount ? `読み取りました：${yen(r.amount)}${r.store ? `（${r.store}）` : ''}。内容を確認して「追加」を押してください` : '金額を読み取れませんでした。手で入れてください');
      f.amount.focus();
    } catch (err) {
      await notice(err.message || '読み取れませんでした');
    }
  });

  Pages.receipt = { extract };
})();
