'use strict';

// ===================== PCとスマホの同期（GitHub の非公開 Gist に保存） =====================
// 仕組み：全データを1つのJSONにして Gist に置く。前回の同期から
//   ・この端末だけ変わった → アップロード
//   ・クラウドだけ変わった → ダウンロードして画面を読み直す
//   ・両方変わった         → どちらを残すか確認する（勝手に上書きしない）
(() => {
  const SYNC_KEY = 'kurashi-sync-v1'; // { token, gistId, lastHash, lastRemoteAt, lastSyncAt } ※同期・バックアップの対象外
  const FILE = 'kurashi-data.json';
  const API = 'https://api.github.com';
  const AUTO_INTERVAL = 2 * 60 * 1000;

  let cfg = readStore(SYNC_KEY, {}) || {};
  const saveCfg = () => writeStore(SYNC_KEY, cfg);
  let busy = false;
  let needsAttention = false;
  let lastErrorCode = ''; // 'need-pass' / 'bad-pass' のとき、合言葉の入力を待っている

  // ---------- データ ----------
  function snapshot() {
    const data = {};
    for (const k of DATA_KEYS) {
      const v = readStore(k, undefined);
      if (v !== undefined) data[k] = v;
    }
    return data;
  }
  function hash(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return (h >>> 0).toString(16) + ':' + str.length;
  }
  const localHash = () => hash(JSON.stringify(snapshot()));
  const deviceName = () => {
    const ua = navigator.userAgent;
    return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
      : /Windows/.test(ua) ? 'Windows PC' : /Mac/.test(ua) ? 'Mac' : 'ブラウザ';
  };
  const fmtTime = (iso) => {
    const d = new Date(iso);
    return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  // ---------- 暗号化（合言葉 → PBKDF2 で鍵を作り AES-GCM で暗号化） ----------
  // 非公開 Gist でも URL を知っている人は読めるため、合言葉を設定すると中身を暗号化して保存する。
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function deriveKey(pass, salt) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
    );
  }
  async function encrypt(obj, pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(pass, salt);
    // 大きなデータでも btoa できるよう分割して変換
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj))));
    let bin = '';
    for (let i = 0; i < ct.length; i += 0x8000) bin += String.fromCharCode(...ct.subarray(i, i + 0x8000));
    return { alg: 'AES-GCM/PBKDF2-SHA256/250000', salt: b64(salt), iv: b64(iv), ct: btoa(bin) };
  }
  async function decrypt(enc, pass) {
    try {
      const key = await deriveKey(pass, unb64(enc.salt));
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(enc.iv) }, key, unb64(enc.ct));
      return JSON.parse(new TextDecoder().decode(pt));
    } catch {
      const err = new Error('合言葉が違うため、クラウドのデータを開けません');
      err.code = 'bad-pass';
      throw err;
    }
  }

  // ---------- GitHub API ----------
  async function gh(path, opts = {}) {
    const res = await fetch(API + path, {
      ...opts,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${cfg.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
    if (!res.ok) {
      const msg = res.status === 401 ? 'トークンが無効です（期限切れ・入力ミスの可能性）'
        : res.status === 403 || res.status === 404 ? 'Gist を読み書きする権限がありません（トークンの「gist」にチェックが必要）'
          : `GitHub との通信に失敗しました（${res.status}）`;
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return res.status === 204 ? null : res.json();
  }

  async function findGist() {
    const list = await gh('/gists?per_page=100');
    const g = list.find((x) => x.files && x.files[FILE]);
    return g ? g.id : null;
  }
  async function readRemote() {
    const g = await gh(`/gists/${cfg.gistId}`);
    const f = g.files && g.files[FILE];
    if (!f) return null;
    const text = f.truncated ? await (await fetch(f.raw_url)).text() : f.content;
    const remote = JSON.parse(text);
    if (remote.enc) {
      if (!cfg.pass) {
        const err = new Error('クラウドのデータは合言葉で暗号化されています。設定で合言葉を入れてください');
        err.code = 'need-pass';
        throw err;
      }
      remote.data = await decrypt(remote.enc, cfg.pass);
    }
    return remote;
  }
  // 送る中身（合言葉があれば data を暗号化して enc に入れる）
  async function payload(data) {
    const head = { app: 'kurashi', schema: SCHEMA_VERSION, updatedAt: new Date().toISOString(), device: deviceName() };
    return cfg.pass ? { ...head, version: 3, enc: await encrypt(data, cfg.pass) } : { ...head, version: 2, data };
  }

  async function push(data) {
    const body = await payload(data);
    const content = JSON.stringify(body);
    if (!cfg.gistId) {
      const g = await gh('/gists', {
        method: 'POST',
        body: JSON.stringify({ description: 'くらし帳の同期データ（アプリが自動で作成）', public: false, files: { [FILE]: { content } } }),
      });
      cfg.gistId = g.id;
    } else {
      await gh(`/gists/${cfg.gistId}`, { method: 'PATCH', body: JSON.stringify({ files: { [FILE]: { content } } }) });
    }
    cfg.lastHash = hash(JSON.stringify(data));
    cfg.lastRemoteAt = body.updatedAt;
    cfg.lastSyncAt = new Date().toISOString();
    saveCfg();
  }

  function applyRemote(remote) {
    for (const k of DATA_KEYS) {
      if (k in remote.data) writeStore(k, remote.data[k]); else localStorage.removeItem(k);
    }
    cfg.lastHash = localHash();
    cfg.lastRemoteAt = remote.updatedAt;
    cfg.lastSyncAt = new Date().toISOString();
    saveCfg();
    Schema.setStored(remote.schema || 1); // 古い形のデータなら、読み直したときに新しい形に直る
    location.reload();
  }

  // 両方が変わっているとき：どちらを残すか聞く
  async function resolve(remote, local) {
    const when = remote.updatedAt ? `${fmtTime(remote.updatedAt)}（${remote.device || '別の端末'}）` : '不明';
    const head = cfg.lastRemoteAt
      ? 'クラウドとこの端末の両方でデータが変わっています。'
      : 'クラウドにはすでに、ほかの端末のデータがあります。';
    // ボタンの名前で何が起きるか分かるようにする（「OK／キャンセル」の意味を本文で説明しない）
    if (await ask(`${head}\n\nクラウドの最終更新：${when}\n\nクラウドの内容をこの端末に読み込みますか？（この端末の今のデータは置き換わります）`, { ok: 'クラウドを読み込む', cancel: '次へ' })) {
      applyRemote(remote);
      return 'applied';
    }
    if (await ask('この端末の内容でクラウドを上書きしますか？\n（クラウド側の変更は消えます）', { ok: '上書きする', cancel: '何もしない' })) {
      return push(local).then(() => 'pushed');
    }
    return 'skipped';
  }

  // ---------- 同期の本体 ----------
  async function sync({ manual = false } = {}) {
    if (!cfg.token || busy) return;
    busy = true;
    setBadge('syncing');
    let attention = false;
    try {
      const local = snapshot();
      const localChanged = hash(JSON.stringify(local)) !== cfg.lastHash;
      if (!cfg.gistId) cfg.gistId = await findGist();
      const remote = cfg.gistId ? await readRemote() : null;
      // ほかの端末のアプリが新しい版：古い形で上書きしないよう、ここで止める
      if (remote && (remote.schema || 1) > SCHEMA_VERSION) throw new Error('ほかの端末のアプリが新しい版です。画面を読み込み直して、アプリを最新にしてください');

      if (!remote || !remote.data) {
        await push(local);
        if (manual) toast('クラウドに保存しました');
      } else {
        const remoteChanged = remote.updatedAt !== cfg.lastRemoteAt;
        if (!remoteChanged && !localChanged) {
          cfg.lastSyncAt = new Date().toISOString();
          saveCfg();
          if (manual) toast('最新の状態です');
        } else if (!remoteChanged) {
          await push(local);
          if (manual) toast('クラウドに保存しました');
        } else if (!localChanged) {
          applyRemote(remote); // 画面を読み直す
          return;
        } else if (manual) {
          const r = await resolve(remote, local);
          if (r === 'applied') return;
          attention = r === 'skipped';
          if (attention) toast('同期を保留しました');
        } else {
          // 自動同期では勝手に決めず、確認待ちにする
          attention = true;
        }
      }
      needsAttention = attention;
      lastErrorCode = '';
      setBadge(needsAttention ? 'attention' : 'ok');
    } catch (err) {
      lastErrorCode = err.code || '';
      setBadge('error', err.message);
      if (manual) await notice(`同期できませんでした：${err.message}`);
    } finally {
      busy = false;
      renderSettings();
    }
  }

  // 画面を隠す（アプリを切り替える）ときに、変更があれば同期する。
  // 必ず先にクラウドを読んでから送る（ほかの端末の変更を確認せずに上書きしないため）
  function flush() {
    if (!cfg.token || !cfg.gistId || busy || needsAttention) return;
    if (localHash() === cfg.lastHash) return;
    sync();
  }

  // ---------- 表示 ----------
  function setBadge(state, detail = '') {
    const b = $('#sync-badge');
    b.hidden = !cfg.token;
    b.dataset.state = state;
    b.textContent = { syncing: '☁️ 同期中…', ok: '☁️ 同期済み', attention: '⚠️ 同期の確認', error: '⚠️ 同期エラー' }[state] || '☁️';
    b.title = state === 'attention' ? 'クラウドとこの端末の両方で変更があります。押して選んでください'
      : state === 'error' ? detail : cfg.lastSyncAt ? `最終同期 ${fmtTime(cfg.lastSyncAt)}` : '';
  }

  function renderSettings() {
    const on = !!cfg.token;
    $('#sync-setup').hidden = on;
    $('#sync-actions').hidden = !on;
    $('#sync-state').textContent = on
      ? `この端末は同期中です。${cfg.lastSyncAt ? `最終同期：${fmtTime(cfg.lastSyncAt)}` : ''}${needsAttention ? '　⚠️ クラウドとこの端末の両方に変更があります。「今すぐ同期」で選んでください。' : ''}`
      : 'まだ同期していません。データはこの端末のブラウザの中にだけあります。';
    const waiting = lastErrorCode === 'need-pass' || lastErrorCode === 'bad-pass';
    $('#sync-enc-state').innerHTML = waiting
      ? '⚠️ <b>クラウドのデータは合言葉で暗号化されています。</b>ほかの端末で決めた合言葉を入れて「保存」してください。'
      : cfg.pass
        ? '🔒 暗号化：<b>オン</b>（クラウドには暗号化したデータだけを保存しています）'
        : '🔓 暗号化：<b>オフ</b>　合言葉を設定すると、クラウドのデータを暗号化して保存します（おすすめ）。';
    $('#sync-pass-save').textContent = waiting ? '保存' : cfg.pass ? '合言葉を変更' : '暗号化をオンにする';
    $('#sync-pass-off').hidden = !cfg.pass || waiting;
  }

  $('#sync-connect').addEventListener('click', async () => {
    const token = $('#sync-token').value.trim();
    if (!/^(ghp_|github_pat_|gho_)/.test(token)) { await notice('トークンは「ghp_」または「github_pat_」で始まる文字列です。'); return; }
    const pass = $('#sync-pass-setup').value;
    if (pass && pass.length < 8) { await notice('合言葉は8文字以上にしてください。'); return; }
    cfg = { token, ...(pass ? { pass } : {}) };
    saveCfg();
    $('#sync-token').value = '';
    $('#sync-pass-setup').value = '';
    await sync({ manual: true });
    if (!cfg.gistId) { cfg = {}; saveCfg(); setBadge('ok'); $('#sync-badge').hidden = true; renderSettings(); }
  });

  // 合言葉の設定・変更・入力
  $('#sync-pass-save').addEventListener('click', async () => {
    const pass = $('#sync-pass').value;
    if (pass.length < 8) { await notice('合言葉は8文字以上にしてください。'); return; }
    if (lastErrorCode === 'need-pass' || lastErrorCode === 'bad-pass') {
      // ほかの端末で設定済みの合言葉を入れる → そのまま同期
      cfg.pass = pass;
      saveCfg();
      $('#sync-pass').value = '';
      await sync({ manual: true });
      return;
    }
    // 新しく設定・変更：まず今の状態をそろえてから、新しい合言葉で暗号化し直して送る
    await sync({ manual: true });
    if (needsAttention || lastErrorCode) return;
    if (!await ask('この合言葉で暗号化します。\nほかの端末でも同じ合言葉を入れる必要があります。忘れるとクラウドのデータを開けなくなるので、控えておいてください。')) return;
    cfg.pass = pass;
    saveCfg();
    $('#sync-pass').value = '';
    try {
      busy = true;
      await push(snapshot());
      toast('🔒 暗号化して保存しました');
    } catch (err) {
      await notice(`保存できませんでした：${err.message}`);
    } finally {
      busy = false;
      renderSettings();
    }
  });
  $('#sync-pass-off').addEventListener('click', async () => {
    if (!await ask('暗号化をやめて、クラウドに暗号化しないデータを保存しますか？')) return;
    await sync({ manual: true });
    if (needsAttention || lastErrorCode) return;
    delete cfg.pass;
    saveCfg();
    try { busy = true; await push(snapshot()); toast('暗号化をオフにしました'); } catch (err) { await notice(err.message); } finally { busy = false; renderSettings(); }
  });
  $('#sync-now').addEventListener('click', () => sync({ manual: true }));
  $('#sync-disconnect').addEventListener('click', async () => {
    if (!await ask('この端末の同期をやめますか？（この端末のデータとクラウドのGistはそのまま残ります）')) return;
    cfg = {};
    saveCfg();
    needsAttention = false;
    $('#sync-badge').hidden = true;
    renderSettings();
  });
  $('#sync-badge').addEventListener('click', () => sync({ manual: true }));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flush(); else sync();
  });
  setInterval(() => { if (cfg.token && localHash() !== cfg.lastHash) sync(); }, AUTO_INTERVAL);

  renderSettings();
  if (cfg.token) { setBadge('ok'); setTimeout(() => sync(), 800); }

  // 最後に同期した時刻（同期していなければ null）。バックアップのおすすめで使う
  const lastSyncAt = () => (cfg.gistId && cfg.lastSyncAt) || null;
  Pages.sync = { sync, renderSettings, lastSyncAt, _snapshot: snapshot, _hash: hash, _encrypt: encrypt, _decrypt: decrypt };
})();
