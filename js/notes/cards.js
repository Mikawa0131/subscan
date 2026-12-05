'use strict';

// ===================== 単語帳（忘れかけたころに出題） =====================
// ライトナー方式：覚えたカードほど次の出題までの間隔が長くなる（1→3→7→14→30→60日）。
(() => {
  const KEY = 'kurashi-cards-v1';
  const DECK_KEY = 'kurashi-cards-deck-v1';
  const GAP = [0, 1, 3, 7, 14, 30, 60]; // box ごとの次回までの日数

  // state = { decks: [{ id, name }], cards: [{ id, deck, front, back, box(1-6), due, created }], log: { 'YYYY-MM-DD': 枚数 } }
  let state = readStore(KEY, null);
  if (!state || !Array.isArray(state.cards)) state = { decks: [], cards: [], log: {} };
  const save = () => writeStore(KEY, state);

  let deckId = null;
  try { deckId = localStorage.getItem(DECK_KEY); } catch { /* 無視 */ }
  // 学習中の状態（この画面の中だけ）
  let session = null; // { queue: [cardId], shown: false, done: 0, again: Set }

  const deck = () => state.decks.find((d) => d.id === deckId) || null;
  const deckCards = () => state.cards.filter((c) => c.deck === deckId);
  const dueCards = () => deckCards().filter((c) => c.due <= toISO(today()));

  function ensureDeck() {
    if (!deck() && state.decks.length) deckId = state.decks[0].id;
  }

  function renderStudy() {
    const el = $('#cd-study');
    if (!deck()) {
      el.innerHTML = '<p class="empty">まず「＋ 単語帳」で単語帳を作りましょう（例：英単語、資格試験、歴史年号）。</p>';
      return;
    }
    const todayCount = state.log[toISO(today())] || 0;
    if (!session || !session.queue.length) {
      const due = dueCards().length;
      const learned = deckCards().filter((c) => c.box >= 4).length;
      el.innerHTML = `
        <div class="cd-summary">
          <div><b>${due}</b><small>今日の復習</small></div>
          <div><b>${deckCards().length}</b><small>カード</small></div>
          <div><b>${learned}</b><small>覚えた（7日以上）</small></div>
          <div><b>${todayCount}</b><small>今日学習</small></div>
        </div>
        ${session && session.done ? `<p class="cd-done">🎉 おつかれさまでした！ ${session.done}枚 復習しました</p>` : ''}
        <button id="cd-start" class="primary wide" ${due ? '' : 'disabled'}>${due ? `▶ 復習を始める（${due}枚）` : '今日の復習はありません 🎉'}</button>`;
      return;
    }
    const c = state.cards.find((x) => x.id === session.queue[0]);
    el.innerHTML = `
      <div class="cd-progress note">のこり ${session.queue.length}枚</div>
      <div class="cd-card ${session.shown ? 'flipped' : ''}">
        <div class="cd-front">${esc(c.front)}</div>
        ${session.shown ? `<div class="cd-back">${esc(c.back)}</div>` : ''}
      </div>
      ${session.shown
        ? `<div class="cd-grade">
            <button class="ghost" data-grade="0">😵 忘れた</button>
            <button class="ghost" data-grade="1">🤔 あやしい</button>
            <button class="primary" data-grade="2">😊 覚えた</button></div>`
        : '<button class="primary wide" data-show>答えを見る（スペースキー）</button>'}`;
  }

  function renderList() {
    const cards = deckCards().sort((a, b) => a.due.localeCompare(b.due));
    $('#cd-list-title').textContent = deck() ? `カード（${cards.length}）` : 'カード';
    $('#cd-del-deck').hidden = !deck();
    $('#cd-add-panel').hidden = !deck();
    $('#cd-list').innerHTML = cards.length
      ? cards.map((c) => `<li data-id="${c.id}"><span class="dl-main"><b>${esc(c.front)}</b><span class="note dl-memo">${esc(c.back)}</span></span>
          <span class="dl-when"><small>${'●'.repeat(Math.min(c.box, 6))}${'○'.repeat(6 - Math.min(c.box, 6))}</small><small>次 ${c.due <= toISO(today()) ? '今日' : fmtDate(parseDate(c.due))}</small>
          <button class="mini danger" data-del aria-label="削除">×</button></span></li>`).join('')
      : `<li class="empty">${deck() ? 'まだカードがありません' : ''}</li>`;
  }

  function render() {
    ensureDeck();
    $('#cd-deck').innerHTML = state.decks.length
      ? state.decks.map((d) => `<option value="${d.id}" ${d.id === deckId ? 'selected' : ''}>${esc(d.name)}（${state.cards.filter((c) => c.deck === d.id && c.due <= toISO(today())).length}）</option>`).join('')
      : '<option value="">（まだありません）</option>';
    $('#cd-deck').disabled = !state.decks.length;
    renderStudy();
    renderList();
  }

  function grade(g) {
    const c = state.cards.find((x) => x.id === session.queue[0]);
    session.queue.shift();
    if (g === 0) {
      c.box = 1;
      c.due = toISO(addDays(today(), 1));
      if (!session.again.has(c.id)) { session.again.add(c.id); session.queue.push(c.id); } // もう一度出す
    } else if (g === 1) {
      c.box = Math.max(1, c.box);
      c.due = toISO(addDays(today(), Math.max(1, GAP[c.box] / 2 | 0)));
    } else {
      c.box = Math.min(6, c.box + 1);
      c.due = toISO(addDays(today(), GAP[c.box]));
    }
    session.done++;
    session.shown = false;
    const k = toISO(today());
    state.log[k] = (state.log[k] || 0) + 1;
    save();
    renderStudy();
    if (!session.queue.length) renderList();
  }

  $('#cd-study').addEventListener('click', (e) => {
    if (e.target.closest('#cd-start')) {
      session = { queue: dueCards().sort(() => Math.random() - 0.5).map((c) => c.id), shown: false, done: 0, again: new Set() };
      renderStudy();
    } else if (e.target.closest('[data-show]')) {
      session.shown = true;
      renderStudy();
    } else if (e.target.closest('[data-grade]')) {
      grade(Number(e.target.closest('[data-grade]').dataset.grade));
    }
  });
  // キーボード：スペースで答え、1/2/3 で評価
  document.addEventListener('keydown', (e) => {
    if ($('[data-page="cards"]').hidden || !session || !session.queue.length) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
    if (!session.shown && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); session.shown = true; renderStudy(); }
    else if (session.shown && ['1', '2', '3'].includes(e.key)) grade(Number(e.key) - 1);
  });

  $('#cd-new-deck').addEventListener('click', async () => {
    const name = (await askText('単語帳の名前（例：英単語、TOEIC、宅建）', '') || '').trim();
    if (!name) return;
    const d = { id: uid(), name };
    state.decks.push(d);
    deckId = d.id;
    try { localStorage.setItem(DECK_KEY, deckId); } catch { /* 無視 */ }
    save();
    session = null;
    render();
  });
  $('#cd-deck').addEventListener('change', (e) => {
    deckId = e.target.value;
    try { localStorage.setItem(DECK_KEY, deckId); } catch { /* 無視 */ }
    session = null;
    render();
  });
  $('#cd-del-deck').addEventListener('click', async () => {
    const d = deck();
    if (!d || !await ask(`単語帳「${d.name}」とカード${deckCards().length}枚を削除しますか？`)) return;
    state.cards = state.cards.filter((c) => c.deck !== d.id);
    state.decks = state.decks.filter((x) => x.id !== d.id);
    deckId = null;
    session = null;
    save();
    render();
  });

  const addCard = (front, back) => {
    front = front.trim(); back = back.trim();
    if (!front || !back || !deck()) return false;
    state.cards.push({ id: uid(), deck: deckId, front, back, box: 1, due: toISO(today()), created: Date.now() });
    return true;
  };
  $('#cd-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target.elements;
    if (addCard(f.front.value, f.back.value)) { save(); toast('カードを追加しました'); }
    e.target.reset();
    f.front.focus();
    render();
  });
  $('#cd-bulk').addEventListener('submit', (e) => {
    e.preventDefault();
    const lines = e.target.elements.lines.value.split('\n');
    let n = 0;
    for (const line of lines) {
      const m = line.match(/^(.+?)[,，\t](.+)$/);
      if (m && addCard(m[1], m[2])) n++;
    }
    save();
    toast(`${n}枚のカードを追加しました`);
    e.target.reset();
    render();
  });
  $('#cd-list').addEventListener('click', (e) => {
    const li = e.target.closest('li[data-id]');
    if (!li || !e.target.closest('[data-del]')) return;
    state.cards = state.cards.filter((c) => c.id !== li.dataset.id);
    save();
    render();
  });

  Pages.cards = {
    render,
    reviewed: () => Object.values(state.log).reduce((a, v) => a + v, 0),
    dueTotal: () => state.cards.filter((c) => c.due <= toISO(today())).length,
    reviewedBetween: (f, t) => Object.entries(state.log).filter(([d]) => d >= f && d <= t).reduce((a, [, v]) => a + v, 0),
  };
})();
