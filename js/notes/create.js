'use strict';

// ===================== つくる：手書きメモ・録音メモ・マインドマップ =====================
// 絵と音は IndexedDB（写真と同じ保存場所）に置き、一覧には番号だけを書く。
// 写真の「使われていないものを消す」で消されないよう、番号を crudPage.photoIds に知らせておく。
(() => {
  const nowLabel = () => { const d = new Date(); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const dateText = (ms) => fmtDate(new Date(ms));
  const blobURLs = new Map();
  async function blobURL(id) {
    if (blobURLs.has(id)) return blobURLs.get(id);
    const b = await Pages.photos._get(id).catch(() => null);
    if (!b) return null;
    const u = URL.createObjectURL(b);
    blobURLs.set(id, u);
    return u;
  }
  function dropBlob(id) {
    if (!id) return;
    if (blobURLs.has(id)) { URL.revokeObjectURL(blobURLs.get(id)); blobURLs.delete(id); }
    Pages.photos.removeAll([id]);
  }

  // =============== 手書きメモ ===============
  const SK_KEY = 'kurashi-sketch-v1';
  let sketches = readStore(SK_KEY, []);
  if (!Array.isArray(sketches)) sketches = [];
  const skSave = () => writeStore(SK_KEY, sketches);
  crudPage.photoIds.push(() => sketches.map((s) => s.img).filter(Boolean));
  const W = 1200, H = 900;
  const COLORS = ['#1f2328', '#d9480f', '#2f64e6', '#1f8a4c', '#e8a400'];
  const SIZES = [['3', '細'], ['7', '中'], ['16', '太']];
  let pen = { color: COLORS[0], size: 7, eraser: false };
  let editing = null; // 開いている手書きメモの id（新しいものなら null）
  let dirty = false;
  const undo = [];

  const skRoot = document.querySelector('.page[data-page="sketch"]');
  skRoot.innerHTML = `<section class="panel"><div class="list-head"><h2 id="sk-head">手書きメモ</h2><button type="button" class="ghost mini" id="sk-new">新しく描く</button></div>
      <p class="note">指やペンで描けます。図・地図・ちょっとしたイラストに。絵はこの端末だけに保存されます。</p>
      <div class="sk-tools" role="toolbar" aria-label="ペン">
        ${COLORS.map((c, i) => `<button type="button" class="sk-color ${i ? '' : 'on'}" data-sk-color="${c}" style="--c:${c}" aria-label="色${i + 1}" aria-pressed="${!i}"></button>`).join('')}
        <span class="sk-sep"></span>
        ${SIZES.map(([v, l]) => `<button type="button" class="chip mini-chip ${v === '7' ? 'on' : ''}" data-sk-size="${v}" aria-pressed="${v === '7'}">${l}</button>`).join('')}
        <button type="button" class="chip mini-chip" id="sk-eraser" aria-pressed="false">消しゴム</button>
        <span class="sk-sep"></span>
        <button type="button" class="ghost mini" id="sk-undo" disabled>元に戻す</button>
        <button type="button" class="ghost mini" id="sk-clear">全部消す</button>
      </div>
      <canvas id="sk-canvas" width="${W}" height="${H}" aria-label="手書きの紙"></canvas>
      <div class="inline-add"><input id="sk-title" maxlength="40" placeholder="名前（例：駅からの道）" aria-label="名前" /><button type="button" class="primary" id="sk-save">保存</button></div>
    </section>
    <section class="panel"><div class="list-head"><h2>保存した絵</h2><span class="note" id="sk-count"></span></div><div class="sk-list" id="sk-list"></div></section>`;
  const cv = $('#sk-canvas');
  const ctx = cv.getContext('2d');
  function blank() { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
  blank();
  const snap = () => { undo.push(ctx.getImageData(0, 0, W, H)); if (undo.length > 20) undo.shift(); $('#sk-undo').disabled = false; };
  let last = null;
  const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };
  function line(a, b, pressure) {
    ctx.strokeStyle = pen.eraser ? '#fff' : pen.color;
    ctx.lineWidth = (pen.eraser ? pen.size * 3 : pen.size) * (pressure ? 0.5 + pressure : 1);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  cv.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch { /* 合成されたイベントなど */ }
    snap();
    last = pos(e);
    line(last, { x: last.x + 0.01, y: last.y }, e.pointerType === 'pen' ? e.pressure : 0);
    dirty = true;
  });
  cv.addEventListener('pointermove', (e) => {
    if (!last) return;
    const evs = e.getCoalescedEvents?.();
    for (const ev of evs?.length ? evs : [e]) { const p = pos(ev); line(last, p, ev.pointerType === 'pen' ? ev.pressure : 0); last = p; }
  });
  const end = () => { last = null; };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);

  function skOpen(s) {
    editing = s?.id || null;
    undo.length = 0; $('#sk-undo').disabled = true;
    blank();
    dirty = false;
    $('#sk-title').value = s?.title || '';
    $('#sk-head').textContent = s ? `「${s.title}」を描き直す` : '手書きメモ';
    if (s?.img) blobURL(s.img).then((u) => { if (!u || editing !== s.id) return; const im = new Image(); im.onload = () => ctx.drawImage(im, 0, 0, W, H); im.src = u; });
  }
  async function skStore(title) {
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    const id = uid();
    try { await Pages.photos._put(id, blob); } catch { toast('保存できませんでした（容量がいっぱいの可能性があります）'); return null; }
    let s = sketches.find((x) => x.id === editing);
    if (s) { dropBlob(s.img); Object.assign(s, { title, img: id, updated: Date.now() }); }
    else { s = { id: uid(), title, img: id, created: Date.now(), updated: Date.now() }; sketches.push(s); }
    skSave();
    editing = s.id; dirty = false;
    return s;
  }
  function skRender() {
    const list = [...sketches].sort((a, b) => b.updated - a.updated);
    $('#sk-count').textContent = list.length ? `${list.length}枚` : '';
    $('#sk-list').innerHTML = list.map((s) => `<div class="sk-item ${s.id === editing ? 'on' : ''}"><button type="button" class="sk-thumb" data-sk-open="${s.id}" aria-label="「${esc(s.title)}」を開く"><span data-sk-img="${s.img}"></span></button><span class="sk-name">${esc(s.title)}<small>${dateText(s.updated)}</small></span><button type="button" class="ghost mini" data-sk-del="${s.id}" aria-label="「${esc(s.title)}」を削除">×</button></div>`).join('') || '<p class="empty">まだありません</p>';
    $('#sk-list').querySelectorAll('[data-sk-img]').forEach(async (el) => { const u = await blobURL(el.dataset.skImg); el.innerHTML = u ? `<img src="${u}" alt="" />` : '<small>この端末にない絵</small>'; });
  }
  skRoot.addEventListener('click', async (e) => {
    const t = e.target;
    const color = t.closest('[data-sk-color]'), size = t.closest('[data-sk-size]');
    if (color) {
      pen.color = color.dataset.skColor; pen.eraser = false;
      skRoot.querySelectorAll('[data-sk-color]').forEach((b) => { b.classList.toggle('on', b === color); b.setAttribute('aria-pressed', b === color); });
      $('#sk-eraser').classList.remove('on'); $('#sk-eraser').setAttribute('aria-pressed', 'false');
    } else if (size) {
      pen.size = Number(size.dataset.skSize);
      skRoot.querySelectorAll('[data-sk-size]').forEach((b) => { b.classList.toggle('on', b === size); b.setAttribute('aria-pressed', b === size); });
    } else if (t.closest('#sk-eraser')) {
      pen.eraser = !pen.eraser;
      $('#sk-eraser').classList.toggle('on', pen.eraser); $('#sk-eraser').setAttribute('aria-pressed', pen.eraser);
    } else if (t.closest('#sk-undo')) {
      const im = undo.pop(); if (im) ctx.putImageData(im, 0, 0);
      $('#sk-undo').disabled = !undo.length;
    } else if (t.closest('#sk-clear')) {
      snap(); blank(); dirty = true;
    } else if (t.closest('#sk-save')) {
      const title = $('#sk-title').value.trim() || `手書き ${nowLabel()}`;
      const s = await skStore(title);
      if (s) { $('#sk-title').value = s.title; $('#sk-head').textContent = `「${s.title}」を描き直す`; skRender(); toast('保存しました'); }
    } else if (t.closest('#sk-new')) {
      if (dirty && !(await ask('保存していない線があります。消して新しく描きますか？'))) return;
      skOpen(null); skRender();
    } else if (t.closest('[data-sk-open]')) {
      if (dirty && !(await ask('保存していない線があります。消して別の絵を開きますか？'))) return;
      skOpen(sketches.find((x) => x.id === t.closest('[data-sk-open]').dataset.skOpen)); skRender();
      cv.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } else if (t.closest('[data-sk-del]')) {
      const s = sketches.find((x) => x.id === t.closest('[data-sk-del]').dataset.skDel);
      if (!s || !(await ask(`「${s.title}」を削除しますか？`))) return;
      sketches = sketches.filter((x) => x !== s); skSave(); dropBlob(s.img);
      if (editing === s.id) skOpen(null);
      skRender();
    }
  });

  // =============== 録音メモ ===============
  const VC_KEY = 'kurashi-voice-v1';
  let voices = readStore(VC_KEY, []);
  if (!Array.isArray(voices)) voices = [];
  const vcSave = () => writeStore(VC_KEY, voices);
  crudPage.photoIds.push(() => voices.map((v) => v.audio).filter(Boolean));
  const canRecord = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  let rec = null; // { mr, chunks, start, timer, stream }
  const player = new Audio();
  let playing = null;

  const vcRoot = document.querySelector('.page[data-page="voice"]');
  vcRoot.innerHTML = `<section class="panel"><h2>録音メモ</h2>
      <p class="note">思いついたこと・会議・子どもの声などを録音しておけます。音はこの端末だけに保存されます（バックアップには入りません。残したいものは「保存」でファイルにしてください）。</p>
      ${canRecord ? `<div class="vc-rec"><button type="button" class="primary vc-btn" id="vc-toggle">● 録音する</button><span id="vc-time" class="vc-time" aria-live="polite"></span></div>` : '<p class="empty">このブラウザは録音に対応していません</p>'}
    </section>
    <section class="panel"><div class="list-head"><h2>録音</h2><span class="note" id="vc-count"></span></div><ul class="date-list" id="vc-list"></ul></section>`;
  function pickType() { return ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported?.(t)) || ''; }
  async function startRec() {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { toast('マイクを使えませんでした。ブラウザの設定でマイクを許可してください'); return; }
    const type = pickType();
    const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    rec = { mr, chunks: [], start: Date.now(), stream, timer: setInterval(() => { $('#vc-time').textContent = `録音中 ${mmss((Date.now() - rec.start) / 1000)}`; }, 250) };
    mr.ondataavailable = (e) => { if (e.data.size) rec.chunks.push(e.data); };
    mr.onstop = () => finishRec();
    mr.start(1000);
    $('#vc-toggle').textContent = '■ 止めて保存';
    $('#vc-toggle').classList.add('rec');
    $('#vc-time').textContent = '録音中 0:00';
  }
  async function finishRec() {
    const r = rec; rec = null;
    clearInterval(r.timer);
    r.stream.getTracks().forEach((t) => t.stop());
    $('#vc-toggle').textContent = '● 録音する';
    $('#vc-toggle').classList.remove('rec');
    $('#vc-time').textContent = '';
    const blob = new Blob(r.chunks, { type: r.mr.mimeType || 'audio/webm' });
    if (!blob.size) { toast('録音できませんでした'); return; }
    await addVoice(blob, (Date.now() - r.start) / 1000);
  }
  async function addVoice(blob, sec, title) {
    const id = uid();
    try { await Pages.photos._put(id, blob); } catch { toast('保存できませんでした（容量がいっぱいの可能性があります）'); return null; }
    const v = { id: uid(), title: title || `録音 ${nowLabel()}`, audio: id, sec: Math.round(sec), type: blob.type, memo: '', created: Date.now() };
    voices.push(v); vcSave(); vcRender();
    toast(`保存しました（${mmss(sec)}）`);
    return v;
  }
  function vcRender() {
    const list = [...voices].sort((a, b) => b.created - a.created);
    $('#vc-count').textContent = list.length ? `${list.length}件・合計${mmss(list.reduce((a, v) => a + v.sec, 0))}` : '';
    $('#vc-list').innerHTML = list.map((v) => `<li><button type="button" class="ghost mini vc-play" data-vc-play="${v.id}" aria-label="「${esc(v.title)}」を${playing === v.id ? '止める' : '再生'}">${playing === v.id ? '■' : '▶'}</button>
        <span class="dl-main"><b>${esc(v.title)}</b><span class="note">${dateText(v.created)}・${mmss(v.sec)}${v.memo ? `・${esc(v.memo)}` : ''}</span></span>
        <span class="vc-acts"><button type="button" class="ghost mini" data-vc-edit="${v.id}">名前・メモ</button><button type="button" class="ghost mini" data-vc-dl="${v.id}">保存</button><button type="button" class="ghost mini" data-vc-del="${v.id}" aria-label="「${esc(v.title)}」を削除">×</button></span></li>`).join('') || '<li class="empty">まだありません</li>';
  }
  player.addEventListener('ended', () => { playing = null; vcRender(); });
  vcRoot.addEventListener('click', async (e) => {
    const t = e.target;
    if (t.closest('#vc-toggle')) { if (rec) rec.mr.stop(); else startRec(); return; }
    const id = t.closest('[data-vc-play],[data-vc-edit],[data-vc-dl],[data-vc-del]');
    if (!id) return;
    const v = voices.find((x) => x.id === (id.dataset.vcPlay || id.dataset.vcEdit || id.dataset.vcDl || id.dataset.vcDel));
    if (!v) return;
    if (id.dataset.vcPlay) {
      if (playing === v.id) { player.pause(); playing = null; vcRender(); return; }
      const u = await blobURL(v.audio);
      if (!u) { toast('この録音は、録音した端末にだけあります'); return; }
      player.src = u; player.play().catch(() => toast('再生できませんでした'));
      playing = v.id; vcRender();
      $(`[data-vc-play="${v.id}"]`)?.focus({ preventScroll: true });
    } else if (id.dataset.vcEdit) {
      const title = await askText('名前', v.title);
      if (title == null) return;
      const memo = await askText('メモ（任意）', v.memo || '');
      v.title = title.trim() || v.title; v.memo = (memo ?? v.memo).trim(); vcSave(); vcRender();
    } else if (id.dataset.vcDl) {
      const u = await blobURL(v.audio);
      if (!u) { toast('この録音は、録音した端末にだけあります'); return; }
      const a = document.createElement('a');
      a.href = u; a.download = `${v.title.replace(/[\\/:*?"<>|]/g, '_')}.${/mp4/.test(v.type) ? 'm4a' : /ogg/.test(v.type) ? 'ogg' : 'webm'}`;
      a.click();
    } else if (id.dataset.vcDel) {
      if (!(await ask(`「${v.title}」を削除しますか？`))) return;
      if (playing === v.id) { player.pause(); playing = null; }
      voices = voices.filter((x) => x !== v); vcSave(); dropBlob(v.audio); vcRender();
    }
  });

  // =============== マインドマップ ===============
  const MM_KEY = 'kurashi-mindmap-v1';
  let maps = readStore(MM_KEY, []);
  if (!Array.isArray(maps)) maps = [];
  const mmSave = () => writeStore(MM_KEY, maps);
  let mmId = maps.at(-1)?.id || null;
  let sel = null;
  const BRANCH = ['#2f64e6', '#d9480f', '#1f8a4c', '#8a4fd6', '#e8a400', '#0f8a9a'];
  const node = (text) => ({ id: uid(), text, children: [] });
  const curMap = () => maps.find((m) => m.id === mmId);
  function findNode(n, id, parent = null) {
    if (n.id === id) return { n, parent };
    for (const c of n.children) { const r = findNode(c, id, n); if (r) return r; }
    return null;
  }
  function createMap(title) { const m = { id: uid(), title, root: node(title), created: Date.now() }; maps.push(m); mmSave(); mmId = m.id; sel = m.root.id; return m; }
  function addChild(m, id, text) { const r = findNode(m.root, id); if (!r) return null; const c = node(text); r.n.children.push(c); mmSave(); return c; }
  function addSibling(m, id, text) { const r = findNode(m.root, id); if (!r?.parent) return addChild(m, id, text); const c = node(text); r.parent.children.splice(r.parent.children.indexOf(r.n) + 1, 0, c); mmSave(); return c; }
  function removeNode(m, id) { const r = findNode(m.root, id); if (!r?.parent) return null; r.parent.children.splice(r.parent.children.indexOf(r.n), 1); mmSave(); return r.parent; }
  // 字下げの文章にする（ほかのアプリに貼るとき用）
  const outline = (n, d = 0) => [`${'  '.repeat(d)}${d ? '- ' : ''}${n.text}`, ...n.children.flatMap((c) => outline(c, d + 1))].join('\n');
  // 左から右へ広がる木の配置。葉の順番で縦の位置を決め、親は子のまん中に置く
  function layout(root) {
    const out = [];
    let row = 0;
    const width = (t) => Math.min(220, 28 + [...t].reduce((a, ch) => a + (ch.charCodeAt(0) > 255 ? 15 : 8.5), 0));
    const colW = [];
    (function measure(n, d) { colW[d] = Math.max(colW[d] || 0, width(n.text)); n.children.forEach((c) => measure(c, d + 1)); })(root, 0);
    const colX = colW.map((_, d) => colW.slice(0, d).reduce((a, w) => a + w + 48, 0));
    (function place(n, d, color) {
      const kids = n.children.map((c, i) => place(c, d + 1, d === 0 ? BRANCH[i % BRANCH.length] : color));
      const y = kids.length ? (kids[0].y + kids.at(-1).y) / 2 : row++ * 46;
      const box = { n, d, x: colX[d], y, w: width(n.text), color: color || 'var(--accent)', kids };
      out.push(box);
      return box;
    })(root, 0, null);
    return { boxes: out, w: colX.at(-1) + colW.at(-1) + 8, h: Math.max(1, row) * 46 };
  }
  const cut = (t, w) => { let s = ''; let px = 28; for (const ch of t) { px += ch.charCodeAt(0) > 255 ? 15 : 8.5; if (px > w) return `${s}…`; s += ch; } return s; };

  const mmRoot = document.querySelector('.page[data-page="mindmap"]');
  mmRoot.innerHTML = `<section class="panel"><h2>マインドマップ</h2>
      <p class="note">まん中のテーマから考えを枝分かれさせて整理します。枝を選んで、下のボタン（キーボードなら Tab＝枝を足す・Enter＝となりに足す・F2＝名前・Delete＝消す）で育てます。</p>
      <div class="inline-add"><input id="mm-title" maxlength="40" placeholder="テーマ（例：夏休みの計画）" aria-label="テーマ" /><button type="button" class="primary" id="mm-new">新しく作る</button></div>
      <p class="chips" id="mm-tabs"></p>
    </section>
    <section class="panel" id="mm-board" hidden>
      <div class="list-head"><h2 id="mm-name"></h2><span class="chips"><button type="button" class="ghost mini" id="mm-copy">文章でコピー</button><button type="button" class="ghost mini" id="mm-del">このマップを削除</button></span></div>
      <div class="mm-tools" role="toolbar" aria-label="枝の操作"><button type="button" class="primary mini" id="mm-child">＋ 枝を足す</button><button type="button" class="ghost mini" id="mm-sib">＋ となりに足す</button><button type="button" class="ghost mini" id="mm-ren">名前を変える</button><button type="button" class="ghost mini" id="mm-rm">消す</button></div>
      <div class="mm-wrap" id="mm-wrap" tabindex="0" aria-label="マインドマップ。矢印キーで枝を選べます"></div>
    </section>`;
  function mmRender() {
    $('#mm-tabs').innerHTML = maps.map((m) => `<button type="button" class="chip mini-chip ${m.id === mmId ? 'on' : ''}" data-mm-open="${m.id}" aria-pressed="${m.id === mmId}">${esc(m.title)}</button>`).join('');
    const m = curMap();
    $('#mm-board').hidden = !m;
    if (!m) return;
    if (!sel || !findNode(m.root, sel)) sel = m.root.id;
    $('#mm-name').textContent = m.title;
    const { boxes, w, h } = layout(m.root);
    const H2 = 34;
    const edges = boxes.flatMap((b) => b.kids.map((k) => { const x1 = b.x + b.w, y1 = b.y + H2 / 2 + 4, x2 = k.x, y2 = k.y + H2 / 2 + 4, mx = (x1 + x2) / 2; return `<path d="M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}" stroke="${k.color}" />`; })).join('');
    const nodes = boxes.map((b) => `<g class="mm-node ${b.d ? '' : 'root'} ${b.n.id === sel ? 'sel' : ''}" data-mm-node="${b.n.id}" transform="translate(${b.x} ${b.y + 4})" style="--c:${b.color}"><rect width="${b.w}" height="${H2}" rx="${b.d ? 8 : 17}" /><text x="${b.w / 2}" y="${H2 / 2 + 5}" text-anchor="middle">${esc(cut(b.n.text, b.w))}</text><title>${esc(b.n.text)}</title></g>`).join('');
    $('#mm-wrap').innerHTML = `<svg width="${w}" height="${h + 8}" viewBox="0 0 ${w} ${h + 8}" role="img" aria-label="${esc(outline(m.root).replace(/\n/g, '、'))}"><g class="mm-edges">${edges}</g>${nodes}</svg>`;
    $('#mm-rm').disabled = sel === m.root.id;
  }
  async function mmAct(kind) {
    const m = curMap();
    if (!m) return;
    if (kind === 'child' || kind === 'sib') {
      const text = (await askText(kind === 'child' ? '足す枝の言葉' : 'となりに足す言葉', ''))?.trim();
      if (!text) return;
      sel = (kind === 'child' ? addChild(m, sel, text) : addSibling(m, sel, text)).id;
    } else if (kind === 'ren') {
      const r = findNode(m.root, sel);
      const text = (await askText('名前', r.n.text))?.trim();
      if (!text) return;
      r.n.text = text;
      if (r.n === m.root) m.title = text;
      mmSave();
    } else if (kind === 'rm') {
      const r = findNode(m.root, sel);
      if (!r?.parent) return;
      if (r.n.children.length && !(await ask(`「${r.n.text}」と、その先の枝${r.n.children.length}本を消しますか？`))) return;
      sel = removeNode(m, sel).id;
    }
    mmRender();
    $('#mm-wrap').focus({ preventScroll: true });
    $('#mm-wrap').querySelector('.mm-node.sel')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
  mmRoot.addEventListener('click', async (e) => {
    const t = e.target;
    const g = t.closest('[data-mm-node]');
    if (g) { sel = g.dataset.mmNode; mmRender(); $('#mm-wrap').focus({ preventScroll: true }); return; }
    if (t.closest('#mm-new')) {
      const title = $('#mm-title').value.trim();
      if (!title) { toast('テーマを入れてください'); $('#mm-title').focus(); return; }
      createMap(title); $('#mm-title').value = ''; mmRender(); return;
    }
    if (t.closest('[data-mm-open]')) { mmId = t.closest('[data-mm-open]').dataset.mmOpen; sel = null; mmRender(); return; }
    if (t.closest('#mm-child')) return mmAct('child');
    if (t.closest('#mm-sib')) return mmAct('sib');
    if (t.closest('#mm-ren')) return mmAct('ren');
    if (t.closest('#mm-rm')) return mmAct('rm');
    if (t.closest('#mm-copy')) { navigator.clipboard?.writeText(outline(curMap().root)).then(() => toast('文章にしてコピーしました'), () => toast('コピーできませんでした')); return; }
    if (t.closest('#mm-del')) {
      const m = curMap();
      if (m && (await ask(`「${m.title}」を削除しますか？`))) { maps = maps.filter((x) => x !== m); mmSave(); mmId = maps.at(-1)?.id || null; sel = null; mmRender(); }
    }
  });
  mmRoot.addEventListener('dblclick', (e) => { if (e.target.closest('[data-mm-node]')) mmAct('ren'); });
  mmRoot.addEventListener('keydown', (e) => {
    if (e.target.id === 'mm-title' && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('#mm-new').click(); return; }
    if (e.target.id !== 'mm-wrap') return;
    const m = curMap();
    if (!m) return;
    const r = findNode(m.root, sel);
    const keys = { Tab: () => mmAct('child'), Enter: () => mmAct('sib'), F2: () => mmAct('ren'), Delete: () => mmAct('rm'), Backspace: () => mmAct('rm'),
      ArrowLeft: () => { if (r.parent) sel = r.parent.id; }, ArrowRight: () => { if (r.n.children[0]) sel = r.n.children[0].id; },
      ArrowUp: () => { const s = r.parent?.children; const i = s?.indexOf(r.n); if (i > 0) sel = s[i - 1].id; }, ArrowDown: () => { const s = r.parent?.children; const i = s?.indexOf(r.n); if (s && i < s.length - 1) sel = s[i + 1].id; } };
    if (!keys[e.key] || e.shiftKey) return;
    e.preventDefault();
    const p = keys[e.key]();
    if (!p) { mmRender(); $('#mm-wrap').focus({ preventScroll: true }); }
  });

  Pages.sketch = { render: () => { skRender(); }, all: () => sketches, store: skStore, open: skOpen, remove: (id) => { const s = sketches.find((x) => x.id === id); sketches = sketches.filter((x) => x.id !== id); skSave(); if (s) dropBlob(s.img); } };
  Pages.voice = { render: vcRender, all: () => voices, add: addVoice, remove: (id) => { const v = voices.find((x) => x.id === id); voices = voices.filter((x) => x.id !== id); vcSave(); if (v) dropBlob(v.audio); } };
  Pages.mindmap = {
    render: mmRender, all: () => maps, create: createMap, addChild, addSibling, removeNode, outline, layout,
    select: (id) => { sel = id; }, remove: (id) => { maps = maps.filter((x) => x.id !== id); mmSave(); if (mmId === id) mmId = maps.at(-1)?.id || null; },
  };
})();
