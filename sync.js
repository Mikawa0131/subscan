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
    return JSON.parse(text);
  }
  const payload = (data) => ({ app: 'kurashi', version: 2, updatedAt: new Date().toISOString(), device: deviceName(), data });

  async function push(data) {
    const body = payload(data);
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
    location.reload();
  }

  // 両方が変わっているとき：どちらを残すか聞く
  function resolve(remote, local) {
    const when = remote.updatedAt ? `${fmtTime(remote.updatedAt)}（${remote.device || '別の端末'}）` : '不明';
    const head = cfg.lastRemoteAt
      ? 'クラウドとこの端末の両方でデータが変わっています。'
      : 'クラウドにはすでに、ほかの端末のデータがあります。';
    if (confirm(`${head}\n\nクラウドの最終更新：${when}\n\n【OK】クラウドの内容をこの端末に読み込む（この端末の今のデータは置き換わります）\n【キャンセル】次の選択へ`)) {
      applyRemote(remote);
      return 'applied';
    }
    if (confirm('この端末の内容でクラウドを上書きしますか？\n（クラウド側の変更は消えます）')) {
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
      setBadge(needsAttention ? 'attention' : 'ok');
    } catch (err) {
      setBadge('error', err.message);
      if (manual) alert(`同期できませんでした：${err.message}`);
    } finally {
      busy = false;
      renderSettings();
    }
  }

  // 画面を閉じる・隠すときに、変更があれば送る
  function flush() {
    if (!cfg.token || !cfg.gistId || busy || needsAttention) return;
    const local = snapshot();
    if (hash(JSON.stringify(local)) === cfg.lastHash) return;
    // 前回の同期以降にクラウドが変わっていないかは次回の起動時に確認する。ここでは送るだけ
    const body = payload(local);
    const content = JSON.stringify(body);
    fetch(`${API}/gists/${cfg.gistId}`, {
      method: 'PATCH',
      keepalive: content.length < 60000,
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ files: { [FILE]: { content } } }),
    }).then((res) => {
      if (!res.ok) return;
      cfg.lastHash = hash(JSON.stringify(local));
      cfg.lastRemoteAt = body.updatedAt;
      cfg.lastSyncAt = new Date().toISOString();
      saveCfg();
    }).catch(() => { /* 次回に再挑戦 */ });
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
  }

  $('#sync-connect').addEventListener('click', async () => {
    const token = $('#sync-token').value.trim();
    if (!/^(ghp_|github_pat_|gho_)/.test(token)) { alert('トークンは「ghp_」または「github_pat_」で始まる文字列です。'); return; }
    cfg = { token };
    saveCfg();
    $('#sync-token').value = '';
    await sync({ manual: true });
    if (!cfg.gistId) { cfg = {}; saveCfg(); setBadge('ok'); $('#sync-badge').hidden = true; renderSettings(); }
  });
  $('#sync-now').addEventListener('click', () => sync({ manual: true }));
  $('#sync-disconnect').addEventListener('click', () => {
    if (!confirm('この端末の同期をやめますか？（この端末のデータとクラウドのGistはそのまま残ります）')) return;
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
  window.addEventListener('pagehide', flush);
  setInterval(() => { if (cfg.token && localHash() !== cfg.lastHash) sync(); }, AUTO_INTERVAL);

  renderSettings();
  if (cfg.token) { setBadge('ok'); setTimeout(() => sync(), 800); }

  Pages.sync = { sync, renderSettings, _snapshot: snapshot, _hash: hash };
})();
