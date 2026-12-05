'use strict';

// ===================== 旅行・お出かけプラン =====================
(() => {
  const KEY = 'kurashi-trips-v1';
  const CUR_KEY = 'kurashi-trips-cur-v1';
  const TEMPLATE = ['財布', 'スマホ', '充電器', 'モバイルバッテリー', '身分証・保険証', '常備薬', '着替え', '歯ブラシ', '折りたたみ傘', 'エコバッグ'];

  // trip = { id, title, place, start, end, budget, checklist: [{ id, text, done }], memo, eventId, created }
  let trips = readStore(KEY, []);
  if (!Array.isArray(trips)) trips = [];
  const save = () => writeStore(KEY, trips);
  let curId = null;
  try { curId = localStorage.getItem(CUR_KEY); } catch { /* 無視 */ }
  const cur = () => trips.find((x) => x.id === curId) || null;
  const setCur = (id) => { curId = id; try { localStorage.setItem(CUR_KEY, id); } catch { /* 無視 */ } };

  const tag = (tr) => `🧳${tr.title}`;
  // 家計簿のうち、この旅行で使った分（メモが「🧳旅行名」で始まるもの）
  const spent = (tr) => Pages.budget.all().filter((x) => x.type === 'expense' && (x.memo || '').startsWith(tag(tr))).reduce((a, x) => a + x.amount, 0);
  function status(tr) {
    const t = toISO(today());
    if (t < tr.start) return { label: `あと${daysBetween(today(), parseDate(tr.start))}日`, cls: '' };
    if (t <= tr.end) return { label: '旅行中', cls: 'trial' };
    return { label: '終わった旅行', cls: 'gray' };
  }

  function render() {
    const sorted = [...trips].sort((a, b) => a.start.localeCompare(b.start));
    // これからの旅行を先に、終わった旅行はあとに
    const t = toISO(today());
    const ordered = [...sorted.filter((x) => x.end >= t), ...sorted.filter((x) => x.end < t).reverse()];
    if (!cur() && ordered.length) setCur(ordered[0].id);
    $('#tr-select').innerHTML = ordered.length
      ? ordered.map((x) => `<option value="${x.id}" ${x.id === curId ? 'selected' : ''}>${esc(x.title)}（${fmtDate(parseDate(x.start))}）</option>`).join('')
      : '<option value="">（まだありません）</option>';
    $('#tr-select').disabled = !trips.length;
    const tr = cur();
    $('#tr-empty').hidden = !!tr;
    $('#tr-body').hidden = !tr;
    if (!tr) return;
    const st = status(tr);
    const nights = daysBetween(parseDate(tr.start), parseDate(tr.end));
    $('#tr-title').textContent = `🧳 ${tr.title}`;
    $('#tr-when').textContent = st.label;
    $('#tr-when').className = `tag ${st.cls}`;
    $('#tr-info').textContent = `${tr.place ? `📍${tr.place}・` : ''}${fmtDate(parseDate(tr.start))}〜${fmtDate(parseDate(tr.end))}（${nights ? `${nights}泊${nights + 1}日` : '日帰り'}）`;
    const sp = spent(tr);
    $('#tr-budget').innerHTML = tr.budget
      ? `<div class="meter ${sp > tr.budget ? 'over' : sp / tr.budget >= 0.8 ? 'near' : ''}"><span style="width:${Math.min(100, (sp / tr.budget) * 100)}%"></span></div>
         <div class="meter-legend"><span>使った金額 <b>${yen(sp)}</b> / 予算 ${yen(tr.budget)}</span><span>${sp > tr.budget ? `<b class="up">${yen(sp - tr.budget)} オーバー</b>` : `残り <b>${yen(tr.budget - sp)}</b>`}</span></div>`
      : `<p>使った金額 <b>${yen(sp)}</b></p>`;
    const done = tr.checklist.filter((c) => c.done).length;
    $('#tr-check-title').textContent = `持ち物チェック ${done}/${tr.checklist.length}`;
    $('#tr-checklist').innerHTML = tr.checklist.length
      ? tr.checklist.map((c) => `<li class="${c.done ? 'done' : ''}" data-id="${c.id}"><input type="checkbox" class="tick" ${c.done ? 'checked' : ''} aria-label="準備した" />
          <span class="td-title">${esc(c.text)}</span><span></span><button class="mini danger" data-del aria-label="削除">×</button></li>`).join('')
      : '<li class="empty">「よく使う持ち物を追加」や、下の入力欄から追加しましょう</li>';
    if (document.activeElement !== $('#tr-memo')) $('#tr-memo').value = tr.memo || '';
  }

  function create(fields) {
    const tr = { id: uid(), title: '', place: '', budget: 0, checklist: [], memo: '', created: Date.now(), ...fields };
    if (!tr.title || !tr.start) return null;
    if (!tr.end || tr.end < tr.start) tr.end = tr.start;
    if (fields.cal) {
      const e = Pages.events.add({ title: `🧳 ${tr.title}`, date: tr.start, place: tr.place, repeat: tr.end > tr.start ? 'daily' : '', until: tr.end > tr.start ? tr.end : '' });
      tr.eventId = e.id;
    }
    delete tr.cal;
    trips.push(tr);
    setCur(tr.id);
    save();
    return tr;
  }

  $('#tr-new').addEventListener('click', () => { const f = $('#tr-form'); f.hidden = false; f.elements.start.value = f.elements.start.value || toISO(today()); f.elements.title.focus(); });
  $('#tr-form-cancel').addEventListener('click', () => { $('#tr-form').hidden = true; });
  $('#tr-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const tr = create({ title: f.title.value.trim(), place: f.place.value.trim(), start: f.start.value, end: f.end.value, budget: Math.max(0, Math.round(Number(f.budget.value)) || 0), cal: f.cal.checked });
    if (!tr) return;
    toast(`🧳「${tr.title}」を作りました`);
    e.target.reset();
    e.target.hidden = true;
    render();
  });
  $('#tr-select').addEventListener('change', (e) => { setCur(e.target.value); render(); });
  $('#tr-spend').addEventListener('submit', (e) => {
    e.preventDefault();
    const tr = cur();
    const f = e.target.elements;
    const amount = Math.round(Number(f.amount.value));
    if (!tr || !(amount > 0)) return;
    Pages.budget.addTx({ amount, category: '趣味・娯楽', memo: `${tag(tr)}：${f.memo.value.trim() || '旅行'}`.slice(0, 80) });
    toast(`📒 ${yen(amount)} を記録しました`);
    e.target.reset();
    render();
  });
  $('#tr-template').addEventListener('click', () => {
    const tr = cur();
    if (!tr) return;
    const have = new Set(tr.checklist.map((c) => c.text));
    const add = TEMPLATE.filter((x) => !have.has(x));
    tr.checklist.push(...add.map((text) => ({ id: uid(), text, done: false })));
    save();
    toast(add.length ? `${add.length}個の持ち物を追加しました` : 'もう全部入っています');
    render();
  });
  $('#tr-check-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const tr = cur();
    const text = e.target.elements.text.value.trim();
    if (!tr || !text) return;
    tr.checklist.push({ id: uid(), text, done: false });
    save();
    e.target.reset();
    render();
  });
  $('#tr-checklist').addEventListener('click', (e) => {
    const tr = cur();
    const li = e.target.closest('li[data-id]');
    if (!tr || !li) return;
    const c = tr.checklist.find((x) => x.id === li.dataset.id);
    if (e.target.classList.contains('tick') || e.target.closest('.td-title')) c.done = !c.done;
    else if (e.target.closest('[data-del]')) tr.checklist = tr.checklist.filter((x) => x.id !== c.id);
    else return;
    save();
    render();
  });
  $('#tr-share').addEventListener('click', () => {
    const tr = cur();
    if (!tr) return;
    const left = tr.checklist.filter((c) => !c.done);
    const text = `🧳 ${tr.title}（${fmtDate(parseDate(tr.start))}〜${fmtDate(parseDate(tr.end))}${tr.place ? `・${tr.place}` : ''}）\n持ち物：\n${tr.checklist.map((c) => `${c.done ? '✅' : '⬜'} ${c.text}`).join('\n')}${left.length ? `\n（あと${left.length}個）` : ''}`;
    shareText(tr.title, text);
  });
  $('#tr-memo').addEventListener('input', (e) => { const tr = cur(); if (tr) { tr.memo = e.target.value; save(); } });
  $('#tr-split').addEventListener('click', async () => {
    const tr = cur();
    if (!tr) return;
    const members = (await askText('割り勘するメンバー（「、」区切り）', 'わたし、') || '').split(/[、,，\s]+/).map((s) => s.trim()).filter(Boolean);
    if (members.length < 2) { if (members.length) await notice('2人以上入れてください'); return; }
    Pages.split.create(tr.title, members);
    location.hash = '#split';
  });
  $('#tr-delete').addEventListener('click', async () => {
    const tr = cur();
    if (!tr || !await ask(`「${tr.title}」を削除しますか？（家計簿の記録は残ります）`)) return;
    if (tr.eventId) Pages.events.remove(tr.eventId);
    trips = trips.filter((x) => x.id !== tr.id);
    curId = null;
    save();
    render();
  });

  Pages.trips = {
    render,
    create,
    spent,
    all: () => trips,
    soon: (within = 30) => trips.map((tr) => ({ tr, days: daysBetween(today(), parseDate(tr.start)) })).filter((x) => x.days >= 0 && x.days <= within).sort((a, b) => a.days - b.days),
  };
})();
