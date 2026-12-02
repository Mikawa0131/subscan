'use strict';

// ===================== 画面の切り替え・ホーム・バックアップ =====================
(() => {
  const PAGE_NAMES = ['home', 'events', 'subs', 'budget', 'todo', 'habits', 'notes', 'shop', 'stock', 'recipes'];
  // 下のタブのどれを光らせるか（サブページ → 親のタブ）
  const TAB_OF = { subs: 'budget', stock: 'shop', recipes: 'shop' };
  const PAGE_KEY = 'kurashi-page-v1';
  let currentPage = 'home';

  // ---------- 画面の切り替え（URLの #home などで管理） ----------
  function show(name) {
    if (!PAGE_NAMES.includes(name)) name = 'home';
    currentPage = name;
    document.querySelectorAll('.page').forEach((p) => { p.hidden = p.dataset.page !== name; });
    const tab = TAB_OF[name] || name;
    document.querySelectorAll('#tabbar [data-page]').forEach((a) => {
      if (a.dataset.page === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    // 「お金」「買い物」タブを押したら、前回見ていたサブページを開く
    if (TAB_OF[name] || Object.values(TAB_OF).includes(name)) {
      try { localStorage.setItem(`kurashi-sub-${tab}`, name); } catch { /* 無視 */ }
      document.querySelector(`#tabbar [data-page="${tab}"]`).setAttribute('href', `#${name}`);
    }
    // 支払いのお知らせはホームと支払いタブにだけ出す
    $('#alert').classList.toggle('off', !['home', 'subs'].includes(name));
    refresh();
    Pages.game.check();
    try { localStorage.setItem(PAGE_KEY, name); } catch { /* 無視 */ }
  }
  function refresh() {
    if (currentPage === 'home') renderHome();
    else if (currentPage === 'subs') render(); // app.js の描画
    else if (currentPage === 'shop') Pages.shopping.render();
    else if (currentPage === 'todo') { Pages.todo.render(); Pages.focus.render(); }
    else Pages[currentPage]?.render();
  }
  Pages.refresh = refresh;
  window.addEventListener('hashchange', () => { show(location.hash.slice(1)); window.scrollTo(0, 0); });
  // ToDoの期限・今日の予定を1日1回通知（支払いの通知と同じ設定）
  const notifyDaily = () => { Pages.todo.notify(); Pages.events.notify(); };
  // 日付が変わったときなどに最新にする
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(); notifyDaily(); } });
  setInterval(notifyDaily, 30 * 60 * 1000);

  // ---------- ホーム ----------
  function greeting() {
    const h = new Date().getHours();
    return h < 5 ? 'こんばんは' : h < 11 ? 'おはようございます' : h < 18 ? 'こんにちは' : 'こんばんは';
  }

  function renderHome() {
    const t = today();
    $('#home-greet').textContent = `${greeting()}　${t.getMonth() + 1}月${t.getDate()}日(${WEEKDAY[t.getDay()]})`;

    // 今日の予定（＋明日の件数）
    const evs = Pages.events.on(toISO(t));
    const tmr = Pages.events.on(toISO(addDays(t, 1)));
    const nowHM = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
    $('#home-events').innerHTML = (evs.length
      ? evs.map((e) => `<li class="${e.time && (e.end || e.time) < nowHM ? 'past' : ''}"><span class="ev-time">${Pages.events.timeText(e)}</span>
          <span class="ev-title">${esc(e.title)}${e.place ? ` <span class="note">📍${esc(e.place)}</span>` : ''}</span></li>`).join('')
      : '<li class="empty">今日の予定はありません</li>')
      + (tmr.length ? `<li class="empty">明日の予定 ${tmr.length}件：${tmr.slice(0, 3).map((e) => esc(e.title)).join('、')}</li>` : '')
      + Pages.recipes.todayMeals().map(([label, r]) => `<li class="meal" data-recipe="${r.id}"><span class="ev-time">🍳 ${label}ごはん</span><span class="ev-title">${esc(r.name)}</span></li>`).join('');

    // かんたん記録
    $('#home-quick').innerHTML = Pages.budget.quickHTML();

    // 振り返り・レベル・天気
    Pages.report.render();
    Pages.game.render();
    Pages.weather.render();

    // 今日のToDo
    const todos = Pages.todo.todayItems();
    const doneN = Pages.todo.doneToday();
    $('#home-todo').innerHTML = todos.length
      ? todos.slice(0, 7).map((x) => `
        <li data-id="${x.id}">
          <input type="checkbox" class="tick" aria-label="完了" />
          <span class="td-title">${x.high ? '<b class="up">!</b> ' : ''}${esc(x.title)}</span>
          <span class="td-meta">${x.due && x.due < toISO(t) ? '<span class="due overdue">期限切れ</span>' : ''}${x.repeat ? '<span class="due">🔁</span>' : ''}</span>
        </li>`).join('') + (todos.length > 7 ? `<li class="empty">ほか ${todos.length - 7}件</li>` : '')
      : `<li class="empty">${doneN ? `今日は ${doneN}件 完了しました 🎉` : '今日やることはありません'}</li>`;

    // 今日の習慣
    const habits = Pages.habits.list();
    const doneH = habits.filter((h) => h.doneToday).length;
    $('#home-habits').innerHTML = habits.length
      ? habits.map((h) => `
        <button class="chip ${h.doneToday ? 'on' : ''}" data-id="${h.id}" aria-pressed="${h.doneToday}">
          <span>${esc(h.emoji || '✨')}</span> ${esc(h.name)}${h.streak ? ` <small>🔥${h.streak}</small>` : ''}
        </button>`).join('') + `<p class="note">${doneH}/${habits.length} 達成${doneH === habits.length ? ' 🎉 全部できました！' : ''}</p>`
      : '<p class="empty">習慣はまだありません。<a href="#habits">習慣タブ</a>から追加できます。</p>';

    // 今月の家計
    const s = Pages.budget.summary();
    const hasAny = s.income || s.expense || s.fixed || s.budget;
    $('#home-budget').innerHTML = hasAny
      ? `${s.budget ? `
          <div class="meter ${s.budgetLeft < 0 ? 'over' : s.expense / s.budget >= 0.8 ? 'near' : ''}"><span style="width:${Math.min(100, (s.expense / s.budget) * 100)}%"></span></div>
          <div class="meter-legend"><span>支出 <b>${yen(s.expense)}</b> / 予算 ${yen(s.budget)}</span>
            <span>${s.budgetLeft < 0 ? `<b class="up">${yen(-s.budgetLeft)} オーバー</b>` : `1日あたり <b>${yen(s.perDay || 0)}</b>`}</span></div>`
          : `<p>今月の支出 <b>${yen(s.expense)}</b></p>`}
        <dl class="mini-stats">
          <div><dt>収入</dt><dd>${yen(s.income)}</dd></div>
          <div><dt>サブスク・固定費</dt><dd>${yen(s.fixed)}</dd></div>
          <div><dt>残り</dt><dd class="${s.left < 0 ? 'up' : ''}">${s.left < 0 ? '−' : ''}${yen(Math.abs(s.left))}</dd></div>
        </dl>`
      : '<p class="empty">家計簿はまだ空です。<a href="#budget">家計簿タブ</a>で記録を始めましょう。</p>';

    // 1週間以内の支払い
    const pays = subs.filter((x) => x.active)
      .map((x) => ({ x, next: nextDate(x, t) }))
      .filter(({ next }) => daysBetween(t, next) <= 7)
      .sort((a, b) => a.next - b.next);
    $('#home-pay').innerHTML = pays.length
      ? pays.map(({ x, next }) => {
          const d = daysBetween(t, next);
          return `<li class="${d <= SOON_DAYS ? 'soon' : ''}"><span>${esc(x.name)} <span class="when">${fmtDate(next)}・${whenLabel(d)}</span></span><b>${amt(x)}</b></li>`;
        }).join('')
      : '<li class="empty">1週間以内の支払いはありません</li>';

    // 最近のメモ
    const notes = Pages.notes.recent(4);
    $('#home-notes').innerHTML = notes.length
      ? notes.map((n) => `<li><a href="#notes" data-note="${n.id}">${n.diary ? '📔 ' : ''}${esc(n.title)}</a><span class="note">${n.when}</span></li>`).join('')
      : '<li class="empty">メモはまだありません</li>';
  }

  $('#home-todo').addEventListener('change', (e) => {
    const li = e.target.closest('li[data-id]');
    if (!li || !e.target.classList.contains('tick')) return;
    li.classList.add('done');
    // チェックの手応えを少し見せてから消す
    setTimeout(() => { Pages.todo.toggle(li.dataset.id); renderHome(); }, 250);
  });
  $('#home-todo-add').addEventListener('submit', (e) => {
    e.preventDefault();
    const title = e.target.elements.title.value.trim();
    if (!title) return;
    Pages.todo.add(title, toISO(today()));
    e.target.reset();
    renderHome();
  });
  $('#home-habits').addEventListener('click', (e) => {
    const b = e.target.closest('.chip[data-id]');
    if (!b) return;
    Pages.habits.toggle(b.dataset.id);
    renderHome();
  });
  $('#home-notes').addEventListener('click', (e) => {
    const a = e.target.closest('[data-note]');
    if (a) Pages.notes.open(a.dataset.note);
  });
  $('#home-events').addEventListener('click', (e) => {
    const li = e.target.closest('[data-recipe]');
    if (li) { location.hash = '#recipes'; Pages.recipes.open(li.dataset.recipe); }
  });
  $('#home-quick').addEventListener('click', (e) => {
    const b = e.target.closest('[data-quick]');
    if (!b) return;
    Pages.budget.quickRecord(Number(b.dataset.quick));
    renderHome();
  });
  $('#home-diary').addEventListener('click', () => {
    location.hash = '#notes';
    Pages.notes.openDiary();
  });

  // ---------- 設定（テーマ） ----------
  let ui = readStore(UI_KEY, {}) || {};
  function applyTheme() {
    const t = ui.theme === 'light' || ui.theme === 'dark' ? ui.theme : '';
    if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
    const dark = t === 'dark' || (!t && matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelector('meta[name="theme-color"]').content = dark ? '#1b2029' : '#3b6ef5';
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  const dlgSettings = $('#dlg-settings');
  $('#btn-settings').addEventListener('click', () => {
    $('#form-settings').elements.theme.value = ui.theme || 'auto';
    Pages.sync.renderSettings();
    dlgSettings.showModal();
  });
  $('#settings-close').addEventListener('click', () => dlgSettings.close());
  $('#form-settings').querySelectorAll('input[name="theme"]').forEach((r) => r.addEventListener('change', (e) => {
    ui.theme = e.target.value;
    writeStore(UI_KEY, ui);
    applyTheme();
  }));
  applyTheme();

  // ---------- バックアップ・復元（全機能まとめて） ----------
  $('#btn-export').addEventListener('click', () => {
    const data = {};
    for (const k of DATA_KEYS) {
      const v = readStore(k, undefined);
      if (v !== undefined) data[k] = v;
    }
    const blob = new Blob([JSON.stringify({ app: 'kurashi', version: 2, exportedAt: new Date().toISOString(), data }, null, 2)],
      { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `kurashi-backup-${toISO(today())}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('バックアップを保存しました');
  });

  $('#file-import').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      if (Array.isArray(json)) {
        // 旧「サブスク帳」の書き出し（支払いの配列）
        const valid = json.filter((s) => s && s.name && s.start && CYCLE_LABEL[s.cycle]);
        if (!confirm(`旧形式のファイルです。支払い ${valid.length}件を読み込み、今の「支払い」データと置き換えます。よろしいですか？`)) return;
        writeStore('subscan-v1', valid.map((s) => ({ ...s, id: s.id || uid(), active: s.active !== false })));
      } else if (json && json.app === 'kurashi' && json.data) {
        const keys = Object.keys(json.data).filter((k) => DATA_KEYS.includes(k));
        if (!keys.length) throw new Error('データが入っていません');
        if (!confirm(`${json.exportedAt ? json.exportedAt.slice(0, 10) + ' の' : ''}バックアップから復元します。今のデータはすべて置き換えられます。よろしいですか？`)) return;
        for (const k of DATA_KEYS) {
          if (k in json.data) writeStore(k, json.data[k]); else localStorage.removeItem(k);
        }
      } else {
        throw new Error('くらし帳のバックアップファイルではありません');
      }
      location.reload();
    } catch (err) {
      alert('復元に失敗しました: ' + err.message);
    }
  });

  // ---------- 起動 ----------
  let first = location.hash.slice(1);
  if (!PAGE_NAMES.includes(first)) {
    try { first = localStorage.getItem(PAGE_KEY) || 'home'; } catch { first = 'home'; }
  }
  for (const tab of ['budget', 'shop']) {
    try {
      const sub = localStorage.getItem(`kurashi-sub-${tab}`);
      if (sub) document.querySelector(`#tabbar [data-page="${tab}"]`).setAttribute('href', `#${sub}`);
    } catch { /* 無視 */ }
  }
  if (location.hash.slice(1) !== first) history.replaceState(null, '', `#${first}`);
  show(first);
  notifyDaily();
})();
