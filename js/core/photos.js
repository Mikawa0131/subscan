'use strict';

// ===================== メモなどの写真（IndexedDB に保存。この端末だけ） =====================
// localStorage は容量が小さい（数MB）ので、写真はブラウザの大きな保存領域（IndexedDB）に置く。
// メモには写真の番号だけを書き、同期・バックアップには写真そのものは含めない。
(() => {
  const DB = 'kurashi-photos';
  const STORE = 'images';
  const MAX = 1600;      // 長い辺をこのピクセルまで縮める
  const QUALITY = 0.8;   // JPEG の画質

  let dbp = null;
  function db() {
    if (!dbp) {
      dbp = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbp;
  }
  async function tx(mode, fn) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const t = d.transaction(STORE, mode);
      const r = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(r && 'result' in r ? r.result : undefined);
      t.onerror = () => reject(t.error);
    });
  }
  const put = (id, blob) => tx('readwrite', (s) => s.put(blob, id));
  const get = (id) => tx('readonly', (s) => s.get(id));
  const del = (id) => tx('readwrite', (s) => s.delete(id));

  // 画像を縮めて JPEG にする
  async function shrink(file) {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
    const scale = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    return new Promise((r) => c.toBlob(r, 'image/jpeg', QUALITY));
  }

  // 表示中の写真URL（使い終わったら解放する）
  let urls = [];
  let viewing = null;
  async function show(note) {
    urls.forEach((u) => URL.revokeObjectURL(u));
    urls = [];
    const box = $('#nt-photos');
    const ids = note?.photos || [];
    if (!ids.length) { box.innerHTML = ''; return; }
    const blobs = await Promise.all(ids.map((id) => get(id).catch(() => null)));
    if (Pages.notes.current()?.id !== note.id) return; // 読み込み中に別のメモを開いた
    box.innerHTML = ids.map((id, i) => {
      if (!blobs[i]) return `<div class="nt-photo missing" data-id="${id}" title="この端末には写真がありません（ほかの端末で追加した写真）">📷<small>この端末にはない写真</small></div>`;
      const u = URL.createObjectURL(blobs[i]);
      urls.push(u);
      return `<button type="button" class="nt-photo" data-id="${id}" aria-label="写真を大きく見る"><img src="${u}" alt="" loading="lazy" /></button>`;
    }).join('');
  }

  // ---------- ほかの機能（crudPage の写真の欄）から使う ----------
  const cache = new Map(); // 番号 → 表示用のURL
  async function urlOf(id) {
    if (cache.has(id)) return cache.get(id);
    const blob = await get(id).catch(() => null);
    if (!blob) return null;
    if (!cache.has(id)) cache.set(id, URL.createObjectURL(blob));
    return cache.get(id);
  }
  // [data-photo="番号"] の中に写真を入れる
  function fill(box) {
    box.querySelectorAll('[data-photo]').forEach(async (el) => {
      const u = await urlOf(el.dataset.photo);
      if (u) el.innerHTML = `<img src="${u}" alt="" />`;
      else { el.classList.add('missing'); el.title = 'この端末には写真がありません（ほかの端末で追加した写真）'; el.innerHTML = lineIcon('camera'); }
    });
  }
  // 写真を縮めて保存し、番号を返す
  async function store(files) {
    try { await navigator.storage?.persist?.(); } catch { /* 無視 */ }
    const ids = [];
    for (const f of files) {
      if (!f.type.startsWith('image/')) continue;
      try { const id = uid(); await put(id, await shrink(f)); ids.push(id); } catch { toast('写真を保存できませんでした（容量がいっぱいの可能性があります）'); }
    }
    if (ids.length) warnIfFull();
    return ids;
  }
  async function view(id) {
    const u = await urlOf(id);
    if (!u) { toast('この写真は、追加した端末にだけあります'); return; }
    viewing = null;
    $('#photo-big').src = u;
    $('#photo-del').hidden = true; // 外すのは編集の画面から
    $('#dlg-photo').showModal();
  }

  async function addFiles(files) {
    const n = Pages.notes.current();
    if (!n || !files.length) return;
    // 消えにくい保存をお願いする（ブラウザが容量不足で消さないように）
    try { await navigator.storage?.persist?.(); } catch { /* 無視 */ }
    const ids = [...(n.photos || [])];
    let added = 0;
    for (const f of files) {
      if (!f.type.startsWith('image/')) continue;
      try {
        const blob = await shrink(f);
        const id = uid();
        await put(id, blob);
        ids.push(id);
        added++;
      } catch {
        toast('写真を保存できませんでした（容量がいっぱいの可能性があります）');
      }
    }
    if (!added) return;
    Pages.notes.setPhotos(ids);
    await show(Pages.notes.current());
    toast(`📷 写真を${added}枚追加しました`);
    warnIfFull();
  }

  async function warnIfFull() {
    try {
      const { usage, quota } = await navigator.storage.estimate();
      if (quota && usage / quota > 0.8) toast(`⚠️ 保存容量の${Math.round((usage / quota) * 100)}%を使っています。古い写真を整理してください`);
    } catch { /* 無視 */ }
  }

  $('#nt-photo-input').addEventListener('change', (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    addFiles(files);
  });
  $('#nt-photos').addEventListener('click', async (e) => {
    const b = e.target.closest('.nt-photo[data-id]');
    if (!b) return;
    if (b.classList.contains('missing')) {
      if (await ask('この端末にはない写真です。メモから写真の記録を外しますか？')) {
        Pages.notes.setPhotos((Pages.notes.current().photos || []).filter((x) => x !== b.dataset.id));
        show(Pages.notes.current());
      }
      return;
    }
    viewing = b.dataset.id;
    $('#photo-big').src = b.querySelector('img').src;
    $('#photo-del').hidden = false;
    $('#dlg-photo').showModal();
  });
  $('#photo-close').addEventListener('click', () => $('#dlg-photo').close());
  $('#dlg-photo').addEventListener('click', (e) => { if (e.target.id === 'dlg-photo' || e.target.id === 'photo-big') $('#dlg-photo').close(); });
  $('#photo-del').addEventListener('click', async () => {
    if (!viewing || !await ask('この写真を削除しますか？')) return;
    await del(viewing).catch(() => {});
    Pages.notes.setPhotos((Pages.notes.current()?.photos || []).filter((x) => x !== viewing));
    $('#dlg-photo').close();
    show(Pages.notes.current());
  });
  // メモ本文に画像を貼り付けたときも追加する
  $('#nt-body').addEventListener('paste', (e) => {
    const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (files.length) { e.preventDefault(); addFiles(files); }
  });

  // この端末の写真の枚数と大きさ、どこからも使われていない写真
  async function stats() {
    const d = await db();
    const all = await new Promise((resolve, reject) => {
      const out = [];
      const req = d.transaction(STORE).objectStore(STORE).openCursor();
      req.onsuccess = () => { const c = req.result; if (!c) return resolve(out); out.push({ id: c.key, size: c.value?.size || 0 }); c.continue(); };
      req.onerror = () => reject(req.error);
    });
    // メモのほかに、写真の欄があるすべての機能も見る（見落とすと、使っている写真を消してしまう）
    const used = new Set([...Pages.notes.all().flatMap((n) => n.photos || []), ...crudPage.photoIds.flatMap((f) => f())]);
    const orphans = all.filter((p) => !used.has(p.id));
    return { count: all.length, bytes: all.reduce((a, p) => a + p.size, 0), orphans };
  }

  Pages.photos = {
    show, fill, store, view,
    stats,
    cleanOrphans: async () => { const s = await stats(); await Promise.all(s.orphans.map((p) => del(p.id).catch(() => {}))); return s.orphans.length; },
    removeAll: (ids) => ids.forEach((id) => { if (cache.has(id)) { URL.revokeObjectURL(cache.get(id)); cache.delete(id); } del(id).catch(() => {}); }),
    _put: put, _get: get,
  };
})();
