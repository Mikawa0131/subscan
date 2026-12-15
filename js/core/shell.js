'use strict';

// ===================== 画面の切り替え・ホーム・バックアップ =====================
(() => {
  // 下のタブ（グループ）と、その中のサブページ。まだ無いページは自動的に除く
  const GROUPS = {
    home: [['home', 'ホーム', 'home'], ['today', '今日のまとめ', 'today'], ['yearly', '1年のまとめ', 'book'], ['tools', '道具箱', 'toolbox'], ['lastyear', '去年とくらべる', 'compare'], ['mini', 'ミニ表示', 'phone'], ['all', 'すべての機能', 'grid']],
    events: [['events', 'カレンダー', 'calendar'], ['anniv', '記念日', 'cake'], ['expiry', '期限', 'hourglass'], ['trips', '旅行', 'suitcase'], ['timetable', '時間割', 'table'], ['worldclock', '世界時計', 'globe']],
    todo: [['todo', 'ToDo', 'check'], ['chores', '家事・お手入れ', 'sparkle'], ['garbage', 'ゴミ出し', 'trash'], ['plants', '植物', 'sprout'], ['care', '洗濯表示', 'shirt'], ['where', 'あれどこ？', 'pin'], ['car', '車・バイク', 'car'], ['repairs', '修理・工事', 'wrench'], ['timelog', '時間の記録', 'stopwatch'], ['decide', '比較して決める', 'scale']],
    habits: [['habits', '習慣', 'flame'], ['health', '体調・気分', 'heartpulse'], ['meds', 'お薬', 'pill'], ['meals', '食事・水分', 'bowl'], ['cycle', '周期', 'flower'], ['checkup', '検診結果', 'clipplus'], ['workout', '運動', 'dumbbell'], ['sleep', '睡眠', 'moon'], ['mind', '呼吸・休憩', 'wind'], ['vitals', '血圧・体温', 'gauge'], ['symptoms', '症状の日記', 'headache'], ['clinic', '通院', 'hospital'], ['quit', '禁煙・禁酒', 'nosmoke'], ['lifts', '筋トレ', 'barbell']],
    budget: [['budget', '家計簿', 'receipt'], ['subs', '支払い', 'card'], ['income', '定期収入', 'banknote'], ['assets', '資産', 'trend'], ['savings', '貯金', 'target'], ['loans', 'ローン', 'bank'], ['wish', '欲しいもの', 'bag'], ['split', '割り勘', 'calc'], ['points', 'ふるさと納税・ポイント', 'gift'], ['poikatsu', 'ポイ活', 'coins'], ['allowance', 'お小遣い帳', 'yen'], ['medical', '医療費控除', 'medical'], ['exchange', '両替メモ', 'exchange'], ['utility', '光熱費', 'bolt'], ['shift', 'シフト・バイト代', 'briefcase'], ['loansim', 'ローンの試算', 'percent'], ['future', '将来の見通し', 'forecast'], ['challenge', '貯金チャレンジ', 'piggy']],
    shop: [['shop', '買い物リスト', 'cart'], ['stock', '在庫', 'box'], ['fridge', '冷蔵庫', 'fridge'], ['mealprep', '作り置き', 'bento'], ['recipes', 'レシピ・献立', 'pot'], ['bousai', '防災備蓄', 'helmet'], ['prices', '底値メモ', 'tag'], ['parcels', '届く荷物', 'truck'], ['belongings', '持ち物台帳', 'tv'], ['shops', 'お店リスト', 'store'], ['closet', 'クローゼット', 'hanger']],
    notes: [['notes', 'メモ', 'note'], ['media', '読書・映画', 'film'], ['cards', '単語帳', 'cards'], ['til', '今日の学び', 'bulb'], ['quotes', '名言', 'quote'], ['bucket', 'やりたいこと', 'star'], ['phrase', '1日1フレーズ', 'chat'], ['practice', '練習ログ', 'music'], ['goals', '目標', 'flag'], ['family', '家族・ペット', 'users'], ['emergency', 'もしものとき', 'alert'], ['people', '人のメモ', 'user'], ['gifts', '贈り物', 'gift'], ['shugi', 'ご祝儀・香典', 'envelope'], ['nenga', '年賀状', 'postcard'], ['lend', '貸し借り', 'swap'], ['study', '学習計画', 'pencilbook'], ['sketch', '手書きメモ', 'pen'], ['voice', '録音メモ', 'mic'], ['mindmap', 'マインドマップ', 'mindmap'], ['brain', '脳トレ', 'brain'], ['typing', 'タイピング', 'keyboard']],
  };
  const exists = (p) => !!document.querySelector(`.page[data-page="${p}"]`);
  for (const g of Object.keys(GROUPS)) GROUPS[g] = GROUPS[g].filter(([p]) => exists(p));
  const GROUP_OF = Object.fromEntries(Object.entries(GROUPS).flatMap(([g, ps]) => ps.map(([p]) => [p, g])));
  const PAGE_NAMES = Object.keys(GROUP_OF);
  Pages.groupOf = (page) => GROUP_OF[page]; // ページ → 下のタブ（おすすめで「使う機能」かどうかを見るのに使う）
  const PAGE_KEY = 'kurashi-page-v1';
  let currentPage = 'home';
  let currentTab = 'home'; // 「すべての機能」は、来る前にいたタブのまま開く

  // ---------- 画面の切り替え（URLの #home などで管理） ----------
  function show(name) {
    if (!PAGE_NAMES.includes(name) || !Pages.features.enabled(GROUP_OF[name])) name = 'home';
    currentPage = name;
    document.querySelectorAll('.page').forEach((p) => { p.hidden = p.dataset.page !== name; });
    const tab = currentTab = name === 'all' && Pages.features.enabled(currentTab) ? currentTab : GROUP_OF[name];
    document.querySelectorAll('#tabbar [data-page]').forEach((a) => {
      if (a.dataset.page === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    renderBar();
    // 下のタブを押したら、そのグループで前回見ていたサブページを開く
    if (name !== 'all' && GROUPS[tab].length > 1) {
      try { localStorage.setItem(`kurashi-sub-${tab}`, name); } catch { /* 無視 */ }
      document.querySelector(`#tabbar [data-page="${tab}"]`).setAttribute('href', `#${name}`);
    }
    // 支払いのお知らせはホームと支払いタブにだけ出す
    $('#alert').classList.toggle('off', !['home', 'subs'].includes(name));
    refresh();
    Pages.game.check();
    try { localStorage.setItem(PAGE_KEY, name); } catch { /* 無視 */ }
  }
  // サブページの切り替えバー：ピン留めしたものと、いま開いているものだけを出す。残りは「すべて」から
  function renderBar() {
    const nav = $('#subnav');
    const link = (p, label, icon, attr = '') => `<a href="#${p}" ${attr} ${p === currentPage ? 'aria-current="page"' : ''}>${lineIcon(icon)}${label}</a>`;
    nav.hidden = false;
    nav.innerHTML = GROUPS[currentTab].filter(([p]) => p !== 'all' && (p === currentPage || Pages.all.isPinned(p))).map(([p, label, icon]) => link(p, label, icon)).join('')
      + link('all', '<span>すべて</span>', 'grid', 'data-all aria-label="すべての機能"');
    // はみ出すとき（スマホ）は、いま開いているページが見える位置までバーを動かす
    const cur = nav.querySelector('[aria-current="page"]');
    if (cur && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = cur.offsetLeft - (nav.clientWidth - cur.offsetWidth) / 2;
    syncSubnavFade();
  }
  Pages.nav = { GROUPS, renderBar };
  function refresh() {
    if (currentPage === 'home') renderHome();
    else if (currentPage === 'subs') render(); // app.js の描画
    else if (currentPage === 'shop') Pages.shopping.render();
    else if (currentPage === 'todo') { Pages.todo.render(); Pages.focus.render(); }
    else Pages[currentPage]?.render();
  }
  Pages.refresh = refresh;

  // サブページのバー：横にはみ出しているときは、続きがある側の端をうっすら消して「まだある」と分かるように
  function syncSubnavFade() {
    const nav = $('#subnav');
    const over = nav.scrollWidth - nav.clientWidth > 2;
    nav.classList.toggle('fade-l', over && nav.scrollLeft > 2);
    nav.classList.toggle('fade-r', over && nav.scrollLeft < nav.scrollWidth - nav.clientWidth - 2);
  }
  $('#subnav').addEventListener('scroll', syncSubnavFade, { passive: true });
  window.addEventListener('resize', syncSubnavFade);
  // マウスのホイール（縦）でも横に動かせるように
  $('#subnav').addEventListener('wheel', (e) => {
    const nav = e.currentTarget;
    if (nav.scrollWidth <= nav.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    nav.scrollLeft += e.deltaY;
    e.preventDefault();
  }, { passive: false });
  Pages.show = show;

  // 上のバーの高さに合わせて、タブを真下に固定する（文字の大きさを変えても重ならないように）
  const syncTopbar = () => document.documentElement.style.setProperty('--topbar-h', `${$('.topbar').offsetHeight}px`);
  syncTopbar();
  window.addEventListener('resize', syncTopbar);
  new ResizeObserver(syncTopbar).observe($('.topbar'));
  window.addEventListener('hashchange', () => { show(location.hash.slice(1)); if (currentPage === 'all') Pages.all.enter(currentTab); else window.scrollTo(0, 0); });
  // ToDoの期限・今日の予定を1日1回通知（支払いの通知と同じ設定）
  const notifyDaily = () => { Pages.todo.notify(); Pages.events.notify(); Pages.anniv.notify(); Pages.expiry.notify(); Pages.meds.notify(); Pages.chores.notify(); Pages.points.notify(); Pages.garbage.notify(); Pages.fridge.notify(); Pages.bousai.notify(); Pages.plants.notify(); Pages.things.notify(); };
  // 日付が変わったときなどに最新にする
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(); notifyDaily(); } });
  setInterval(notifyDaily, 30 * 60 * 1000);

  // ---------- ホームのカスタマイズ（並べ替え・表示/非表示。端末ごとに保存） ----------
  const grid = document.querySelector('.home-grid');
  let homeEditing = false;
  const cards = () => [...grid.querySelectorAll(':scope > [data-card]')];
  function homeLayout() {
    const ui = readStore(UI_KEY, {}) || {};
    return { order: ui.homeOrder || [], hidden: ui.homeHidden || [] };
  }
  function saveHomeLayout(order, hidden) {
    const ui = readStore(UI_KEY, {}) || {};
    writeStore(UI_KEY, { ...ui, homeOrder: order, homeHidden: hidden });
  }
  function applyHomeLayout() {
    const { order, hidden } = homeLayout();
    const list = cards();
    const rank = (id) => { const i = order.indexOf(id); return i < 0 ? 1000 + list.findIndex((c) => c.dataset.card === id) : i; };
    list.sort((a, b) => rank(a.dataset.card) - rank(b.dataset.card)).forEach((c) => grid.append(c));
    list.forEach((c) => {
      const off = hidden.includes(c.dataset.card);
      c.hidden = off && !homeEditing;
      c.classList.toggle('is-off', off);
      c.querySelector(':scope > .card-tools')?.remove();
      if (homeEditing) {
        c.insertAdjacentHTML('afterbegin', `<div class="card-tools">
          <span class="ct-name">${esc(c.dataset.name)}</span>
          <button class="mini" data-move="-1" aria-label="上へ">↑</button>
          <button class="mini" data-move="1" aria-label="下へ">↓</button>
          <button class="mini" data-toggle aria-label="表示・非表示">${off ? '🚫 非表示' : '👁 表示'}</button></div>`);
      }
    });
    grid.classList.toggle('editing', homeEditing);
    $('#home-edit').innerHTML = homeEditing ? `${lineIcon('check')}完了` : `${lineIcon('pencil')}ホームを編集`;
    $('#home-edit-note').hidden = !homeEditing;
  }
  $('#home-edit').addEventListener('click', () => { homeEditing = !homeEditing; applyHomeLayout(); });
  grid.addEventListener('click', (e) => {
    if (!homeEditing) return;
    const card = e.target.closest('[data-card]');
    const btn = e.target.closest('.card-tools button');
    if (!card || !btn) return;
    const ids = cards().map((c) => c.dataset.card);
    let { hidden } = homeLayout();
    const id = card.dataset.card;
    if (btn.dataset.move) {
      const i = ids.indexOf(id), j = i + Number(btn.dataset.move);
      if (j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]];
    } else {
      hidden = hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id];
    }
    saveHomeLayout(ids, hidden);
    applyHomeLayout();
    card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });

  // ---------- ホーム ----------
  function greeting() {
    const h = new Date().getHours();
    return h < 5 ? 'こんばんは' : h < 11 ? 'おはようございます' : h < 18 ? 'こんにちは' : 'こんばんは';
  }

  function renderHome() {
    const t = today();
    $('#home-greet').textContent = `${greeting()}　${t.getMonth() + 1}月${t.getDate()}日(${WEEKDAY[t.getDay()]})`;
    applyHomeLayout();

    // 今日の予定（＋明日の件数）
    const evs = Pages.events.on(toISO(t));
    const tmr = Pages.events.on(toISO(addDays(t, 1)));
    const nowHM = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
    $('#home-events').innerHTML = (evs.length
      ? evs.map((e) => `<li class="${e.time && (e.end || e.time) < nowHM ? 'past' : ''}"><span class="ev-time">${Pages.events.timeText(e)}</span>
          <span class="ev-title">${esc(Pages.events.titleOf(e, toISO(t)))}${e.place ? ` <span class="note">📍${esc(e.place)}</span>` : ''}</span></li>`).join('')
      : '<li class="empty">今日の予定はありません</li>')
      + (tmr.length ? `<li class="empty">明日の予定 ${tmr.length}件：${tmr.slice(0, 3).map((e) => esc(Pages.events.titleOf(e, toISO(addDays(t, 1))))).join('、')}</li>` : '')
      + Pages.garbage.on(t).map((x) => `<li class="garbage" data-go="#garbage"><span class="ev-time">🗑️ ゴミ</span><span class="ev-title">${esc(x.name)}${x.memo ? ` <span class="note">${esc(x.memo)}</span>` : ''}</span></li>`).join('')
      + (new Date().getHours() >= 17 ? Pages.garbage.on(addDays(t, 1)).map((x) => `<li class="garbage" data-go="#garbage"><span class="ev-time">🗑️ 明日</span><span class="ev-title">${esc(x.name)}</span></li>`).join('') : '')
      + Pages.recipes.todayMeals().map(([label, r]) => `<li class="meal" data-recipe="${r.id}"><span class="ev-time">🍳 ${label}ごはん</span><span class="ev-title">${esc(r.name)}</span></li>`).join('');

    // かんたん記録
    $('#home-quick').innerHTML = Pages.budget.quickHTML();

    // もうすぐの記念日（14日以内）・期限（知らせる期間に入ったもの）
    const soon = [
      ...Pages.anniv.soon(14).map(({ e, next, days }) => ({ days, html: `<li data-go="#anniv"><span class="dl-main">🎂 ${esc(Pages.events.titleOf(e, next).replace(/^🎂 /, ''))}</span><span class="dl-when">${fmtDate(parseDate(next))}<small>${days === 0 ? '今日' : `あと${days}日`}</small></span></li>` })),
      ...Pages.trips.soon(30).map(({ tr, days }) => ({ days, html: `<li data-go="#trips" class="${days <= 3 ? 'soon' : ''}"><span class="dl-main">🧳 ${esc(tr.title)}</span><span class="dl-when">${fmtDate(parseDate(tr.start))}<small>${days === 0 ? '今日から' : `あと${days}日`}</small></span></li>` })),
      ...Pages.points.soon(30).map(({ p, days }) => ({ days, html: `<li data-go="#points" class="${days < 0 ? 'over' : 'soon'}"><span class="dl-main">💳 ${esc(p.name)}${p.amount != null ? ` <span class="note">${Number(p.amount).toLocaleString()}${esc(p.unit)}</span>` : ''}</span><span class="dl-when">${fmtDate(parseDate(p.expiry))}<small>${days < 0 ? `${-days}日過ぎ` : days === 0 ? '今日まで' : `あと${days}日`}</small></span></li>` })),
      ...Pages.expiry.attention().map(({ x, days }) => ({ days, html: `<li data-go="#expiry" class="${days < 0 ? 'over' : 'soon'}"><span class="dl-main">⏳ ${esc(x.name)}</span><span class="dl-when">${fmtDate(parseDate(x.date))}<small>${days < 0 ? `${-days}日過ぎ` : days === 0 ? '今日まで' : `あと${days}日`}</small></span></li>` })),
      ...Pages.fridge.attention().map(({ x, days }) => ({ days, html: `<li data-go="#fridge" class="${days < 0 ? 'over' : 'soon'}"><span class="dl-main">🧊 ${esc(x.name)}</span><span class="dl-when">${fmtDate(parseDate(x.date))}<small>${days < 0 ? `${-days}日過ぎ` : days === 0 ? '今日まで' : `あと${days}日`}</small></span></li>` })),
      ...Pages.bousai.attention(30).map(({ x, days }) => ({ days, html: `<li data-go="#bousai" class="${days < 0 ? 'over' : 'soon'}"><span class="dl-main">⛑️ ${esc(x.name)}</span><span class="dl-when">${fmtDate(parseDate(x.date))}<small>${days < 0 ? `${-days}日過ぎ` : `あと${days}日`}</small></span></li>` })),
      ...Pages.poikatsu.soon(3).map(({ x, days }) => ({ days, html: `<li data-go="#poikatsu" class="${days < 0 ? 'over' : 'soon'}"><span class="dl-main">🪙 ${esc(x.name)} <span class="note">${esc(x.stage)}</span></span><span class="dl-when">${fmtDate(parseDate(x.deadline))}<small>${days < 0 ? '期限切れ' : days === 0 ? '今日まで' : `あと${days}日`}</small></span></li>` })),
      ...Pages.mealprep.soon().map(({ x, days }) => ({ days, html: `<li data-go="#mealprep" class="${days < 0 ? 'over' : 'soon'}"><span class="dl-main">🍱 ${esc(x.name)} <span class="note">残り${x.portions ?? '?'}食</span></span><span class="dl-when"><small>${days < 0 ? `${-days}日過ぎ` : days === 0 ? '今日まで' : '明日まで'}</small></span></li>` })),
      ...Pages.plants.due().map((x) => ({ days: Math.min(0, Pages.plants.left(x)), html: `<li data-go="#plants" class="soon"><span class="dl-main">🪴 ${esc(x.name)} に水やり</span><span class="dl-when"><small>${Pages.plants.left(x) < 0 ? `${-Pages.plants.left(x)}日遅れ` : '今日'}</small></span></li>` })),
      ...(Pages.cycle.soon(3) ? [{ days: Pages.cycle.soon(3).daysToNext, html: `<li data-go="#cycle" class="soon"><span class="dl-main">🌸 次の予定日（目安）</span><span class="dl-when">${fmtDate(Pages.cycle.soon(3).next)}<small>${Pages.cycle.soon(3).daysToNext === 0 ? '今日ごろ' : `あと${Pages.cycle.soon(3).daysToNext}日`}</small></span></li>` }] : []),
      ...Pages.loans.unpaid().map((x) => ({ days: 0, html: `<li data-go="#loans" class="soon"><span class="dl-main">🏦 ${esc(x.name)} の支払い</span><span class="dl-when">${yen(x.monthly || 0)}<small>${x.day}日払い・未記録</small></span></li>` })),
      ...Pages.things.soon().map((s) => ({ days: s.days, html: `<li data-go="${s.go}" class="${s.days < 0 ? 'over' : 'soon'}"><span class="dl-main">${s.icon} ${esc(s.text)}</span><span class="dl-when">${fmtDate(parseDate(s.date))}<small>${s.days < 0 ? `${-s.days}日過ぎ` : s.days === 0 ? '今日' : `あと${s.days}日`}</small></span></li>` })),
    ].sort((a, b) => a.days - b.days);
    Pages.smart.renderHome();
    Pages.start.render();
    $('#home-soon').innerHTML = soon.length ? soon.slice(0, 6).map((s) => s.html).join('') : '<li class="empty">近い記念日・期限はありません</li>';

    // 貯金目標・目標・単語帳
    $('#home-savings').innerHTML = Pages.savings.homeHTML();
    $('#home-goals').innerHTML = Pages.goals.homeHTML();
    const due = Pages.cards.dueTotal();
    $('#home-cards').hidden = !due;
    $('#home-cards').textContent = `🃏 単語帳の復習 ${due}枚 →`;

    // きょうの気分（1タップ）・水・お薬
    const hd = Pages.health.day(toISO(t));
    $('#home-mood').innerHTML = [5, 4, 3, 2, 1].map((v) => `<button class="mood-btn ${hd.mood === v ? 'on' : ''}" data-mood="${v}" aria-pressed="${hd.mood === v}" aria-label="気分：${Pages.health.MOOD_NAME[v]}" title="${Pages.health.MOOD_NAME[v]}">${Pages.health.MOOD[v]}</button>`).join('')
      + `<button class="chip water-btn" data-water title="水を1杯飲んだ">💧 ${hd.water || 0}杯 ＋</button>`;
    const meds = Pages.meds.todayList();
    $('#home-meds').innerHTML = meds.map(({ m, time, done }) => `<li class="${done ? 'done' : ''}" data-id="${m.id}" data-time="${time}">
      <input type="checkbox" class="tick" ${done ? 'checked' : ''} aria-label="飲んだ" />
      <span class="td-title">💊 ${esc(m.name)}</span><span class="td-meta"><span class="due ${!done && time < `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}` ? 'overdue' : ''}">${time}</span></span><span></span></li>`).join('');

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

    // いまやると良い家事（ToDoカードの下）
    const chores = Pages.chores.due();
    $('#home-chores').innerHTML = chores.length
      ? `<span class="quick-title">🧹 家事：</span>${chores.slice(0, 5).map((x) => `<button class="chip mini-chip" data-chore="${x.id}" title="押すと「やった」にします">✔ ${esc(x.name)}${Pages.chores.left(x) < 0 ? `<small>（${-Pages.chores.left(x)}日遅れ）</small>` : ''}</button>`).join('')}`
      : '';

    // 今日の習慣
    const habits = Pages.habits.list();
    const doneH = habits.filter((h) => h.doneToday).length;
    $('#home-habits').innerHTML = habits.length
      ? habits.map((h) => `
        <button class="chip ${h.doneToday ? 'on' : ''}" data-id="${h.id}" aria-pressed="${h.doneToday}">
          <span>${esc(h.emoji || '✨')}</span> ${esc(h.name)}${h.week ? ` <small>今週${h.weekCount}/${h.week}</small>` : h.streak ? ` <small>🔥${h.streak}</small>` : ''}
        </button>`).join('') + `<p class="note">${doneH}/${habits.length} 達成${doneH === habits.length ? ' 🎉 全部できました！' : ''}</p>`
      : '<p class="empty">習慣はまだありません。<a href="#habits">習慣タブ</a>から追加できます。</p>';

    // 今月の家計
    const s = Pages.budget.summary();
    const hasAny = s.income || s.expense || s.fixed || s.budget;
    $('#home-budget').innerHTML = hasAny
      ? `${s.budget ? `
          <div class="meter ${s.budgetLeft < 0 ? 'over' : s.spent / s.budget >= 0.8 ? 'near' : ''}"><span style="width:${Math.min(100, (s.spent / s.budget) * 100)}%"></span></div>
          <div class="meter-legend"><span>支出 <b>${yen(s.spent)}</b> / 予算 ${yen(s.budget)}</span>
            <span>${s.budgetLeft < 0 ? `<b class="up">${yen(-s.budgetLeft)} オーバー</b>` : `1日あたり <b>${yen(s.perDay || 0)}</b>`}</span></div>`
          : `<p>今月の支出 <b>${yen(s.expense)}</b></p>`}
        <dl class="mini-stats">
          <div><dt>収入</dt><dd>${yen(s.income)}</dd></div>
          <div><dt>サブスク・固定費</dt><dd>${yen(s.fixed)}</dd></div>
          <div><dt>残り</dt><dd class="${s.left < 0 ? 'up' : ''}">${s.left < 0 ? '−' : ''}${yen(Math.abs(s.left))}</dd></div>
        </dl>${Pages.budget.catBudgetRows().filter((r) => r.spent / r.budget >= 0.8).map((r) => `<p class="note cat-warn">${r.spent > r.budget ? '⚠️' : '⚡'} ${esc(r.cat)}：予算の${Math.round((r.spent / r.budget) * 100)}%（${yen(r.spent)} / ${yen(r.budget)}）</p>`).join('')}`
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

    // 1年前の今日・最近のメモ
    $('#home-memories').innerHTML = Pages.notes.memoriesHTML();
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
  $('#home-memories').addEventListener('click', (e) => {
    const b = e.target.closest('[data-note]');
    if (b) { Pages.notes.open(b.dataset.note); location.hash = '#notes'; }
  });
  $('#home-notes').addEventListener('click', (e) => {
    const a = e.target.closest('[data-note]');
    if (a) Pages.notes.open(a.dataset.note);
  });
  $('#home-events').addEventListener('click', (e) => {
    const li = e.target.closest('[data-recipe]');
    if (li) { location.hash = '#recipes'; Pages.recipes.open(li.dataset.recipe); return; }
    const g = e.target.closest('[data-go]');
    if (g) location.hash = g.dataset.go;
  });
  $('#home-chores').addEventListener('click', (e) => {
    const b = e.target.closest('[data-chore]');
    if (b) { Pages.chores.done(b.dataset.chore); renderHome(); }
  });
  $('#home-mood').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mood]');
    if (b) { Pages.health.setMood(Number(b.dataset.mood)); toast(`きょうの気分 ${Pages.health.MOOD[b.dataset.mood]} を記録しました`); }
    else if (e.target.closest('[data-water]')) Pages.health.addWater(1);
    else return;
    renderHome();
  });
  $('#home-meds').addEventListener('change', (e) => {
    const li = e.target.closest('li[data-id]');
    if (li && e.target.classList.contains('tick')) { Pages.meds.toggle(li.dataset.id, li.dataset.time); renderHome(); }
  });
  $('#home-soon').addEventListener('click', (e) => {
    const li = e.target.closest('[data-go]');
    if (li) location.hash = li.dataset.go;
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
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#3b6ef5';
    document.querySelector('meta[name="theme-color"]').content = dark ? '#1b2029' : accent;
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  const dlgSettings = $('#dlg-settings');
  // 設定を開く。section を渡すと、その欄まで送る（'cleanup' データの整理 / 'backup' バックアップ）
  const SETTING_SECTIONS = { cleanup: '#cl-usage', backup: '#btn-export' };
  function openSettings(section) {
    ui = readStore(UI_KEY, {}) || {};
    $('#form-settings').elements.theme.value = ui.theme || 'auto';
    $('#form-settings').elements.font.value = String(ui.font || 100);
    $('#form-settings').elements.accent.value = ui.accent || '';
    Pages.sync.renderSettings();
    Pages.lock.renderSettings();
    Pages.features.renderSettings();
    Pages.cleanup.render();
    renderBackup();
    if (!dlgSettings.open) dlgSettings.showModal();
    const target = SETTING_SECTIONS[section] && $(SETTING_SECTIONS[section]);
    if (target) target.closest('.set-section').scrollIntoView({ block: 'start' });
  }
  Pages.openSettings = openSettings;
  $('#btn-settings').addEventListener('click', () => openSettings());
  $('#settings-close').addEventListener('click', () => dlgSettings.close());
  $('#form-settings').querySelectorAll('input[name="theme"]').forEach((r) => r.addEventListener('change', (e) => {
    ui = { ...(readStore(UI_KEY, {}) || {}), theme: e.target.value };
    writeStore(UI_KEY, ui);
    applyTheme();
  }));
  // テーマカラー
  $('#form-settings').querySelectorAll('input[name="accent"]').forEach((r) => r.addEventListener('change', (e) => {
    ui = { ...(readStore(UI_KEY, {}) || {}), accent: e.target.value };
    writeStore(UI_KEY, ui);
    if (e.target.value) document.documentElement.dataset.accent = e.target.value; else delete document.documentElement.dataset.accent;
    applyTheme();
  }));
  // 文字の大きさ（画面全体を拡大・縮小）
  $('#form-settings').querySelectorAll('input[name="font"]').forEach((r) => r.addEventListener('change', (e) => {
    ui = { ...(readStore(UI_KEY, {}) || {}), font: Number(e.target.value) };
    writeStore(UI_KEY, ui);
    document.documentElement.style.fontSize = `${e.target.value}%`;
  }));
  applyTheme();

  // ---------- CSV ----------
  $('#csv-budget-all').addEventListener('click', () => Pages.budget.csvAll());
  $('#csv-subs').addEventListener('click', () => {
    if (!subs.length) { toast('支払いの登録はまだありません'); return; }
    downloadCSV(`支払い一覧_${toISO(today())}.csv`, [
      ['名前', '種類', 'カテゴリ', '金額', '周期', '月あたり', '次回支払日', '支払い方法', '状態', 'メモ'],
      ...subs.map((s) => [s.name, KIND_LABEL[kindOf(s)], s.category || '', s.amount, CYCLE_LABEL[s.cycle], Math.round(monthly(s)),
        s.active ? toISO(nextDate(s)) : '', s.payment || '', s.active ? '契約中' : '停止中', s.memo || '']),
    ]);
  });

  // ---------- バックアップ・復元（全機能まとめて） ----------
  $('#btn-export').addEventListener('click', () => {
    const data = {};
    for (const k of DATA_KEYS) {
      const v = readStore(k, undefined);
      if (v !== undefined) data[k] = v;
    }
    const blob = new Blob([JSON.stringify({ app: 'kurashi', version: 2, schema: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data }, null, 2)],
      { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `kurashi-backup-${toISO(today())}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    writeStore(BACKUP_KEY, { ...backupState(), lastAt: new Date().toISOString() });
    renderBackup();
    toast('バックアップを保存しました');
  });

  // ---------- バックアップのおすすめ ----------
  // データはこの端末のブラウザの中にしかないので、ときどき保存を促す。同期していれば、それをバックアップとみなす。
  const BACKUP_KEY = 'kurashi-backup-v1'; // { firstAt, lastAt, remindedAt } ※この端末だけの記録（同期・バックアップの対象外）
  const BACKUP_EVERY = 30; // この日数バックアップがなければ知らせる
  const FIRST_GRACE = 7;   // 使いはじめてから、最初に知らせるまでの日数
  const backupState = () => readStore(BACKUP_KEY, {}) || {};
  const daysSince = (iso) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86400000) : Infinity);
  // ファイルへの保存と同期のうち、新しいほう
  function lastBackup(st = backupState()) {
    const synced = Pages.sync.lastSyncAt();
    if (synced && (!st.lastAt || synced > st.lastAt)) return { at: synced, how: '同期' };
    return st.lastAt ? { at: st.lastAt, how: 'ファイルに保存' } : null;
  }
  function hasData() {
    return DATA_KEYS.some((k) => {
      if (k === 'subscan-settings-v1') return false;
      try { const v = localStorage.getItem(k); return !!v && v !== '[]' && v !== '{}'; } catch { return false; }
    });
  }
  // 起動時：しばらくバックアップしていなければ知らせる（同じお知らせは7日に1回まで）
  function maybeRemindBackup() {
    if (window.KURASHI_TEST != null || !hasData()) return;
    const st = backupState();
    const now = new Date().toISOString();
    if (!st.firstAt) { writeStore(BACKUP_KEY, { ...st, firstAt: now }); return; }
    const last = lastBackup(st);
    const due = last ? daysSince(last.at) >= BACKUP_EVERY : daysSince(st.firstAt) >= FIRST_GRACE;
    if (!due || daysSince(st.remindedAt) < 7) return;
    writeStore(BACKUP_KEY, { ...st, remindedAt: now });
    setTimeout(() => toast(
      last ? `💾 最後のバックアップから${daysSince(last.at)}日たちました` : '💾 まだバックアップがありません。故障や機種変更に備えて保存しておきましょう',
      { label: '今すぐ保存', run: () => $('#btn-export').click() }, 10000,
    ), 1500);
  }
  // 設定画面：最後のバックアップと、データが消されにくくなっているか
  async function renderBackup() {
    const last = lastBackup();
    const d = last && daysSince(last.at);
    $('#bk-status').textContent = last
      ? `最後のバックアップ：${fmtDate(new Date(last.at))}（${last.how}・${d === 0 ? '今日' : `${d}日前`}）`
      : 'まだバックアップしていません。この端末が壊れたり、ブラウザのデータを消したりすると、記録はすべてなくなります。';
    $('#bk-status').classList.toggle('warn', !last || d >= BACKUP_EVERY);
    const btn = $('#bk-persist');
    btn.hidden = true;
    try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) btn.hidden = false; } catch { /* 使えない環境 */ }
  }
  $('#bk-persist').addEventListener('click', async () => {
    let ok = false;
    try { ok = await navigator.storage.persist(); } catch { /* 使えない環境 */ }
    toast(ok ? '🔒 この端末のデータを消されにくくしました' : 'このブラウザでは許可されませんでした（ホーム画面に追加すると許可されやすくなります）', null, ok ? 2600 : 6000);
    renderBackup();
  });
  // ホーム画面に追加したアプリとして開いたときは、確認なしで「消されにくく」を頼む（多くのブラウザはそのまま許可する）
  if (window.KURASHI_TEST == null && matchMedia('(display-mode: standalone)').matches) {
    navigator.storage?.persisted?.().then((p) => { if (!p) navigator.storage.persist(); }).catch(() => {});
  }
  Pages.backup = { last: lastBackup, maybeRemind: maybeRemindBackup, hasData };

  $('#file-import').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      if (Array.isArray(json)) {
        // 旧「サブスク帳」の書き出し（支払いの配列）
        const valid = json.filter((s) => s && s.name && s.start && CYCLE_LABEL[s.cycle]);
        if (!await ask(`旧形式のファイルです。支払い ${valid.length}件を読み込み、今の「支払い」データと置き換えます。よろしいですか？`)) return;
        writeStore('subscan-v1', valid.map((s) => ({ ...s, id: s.id || uid(), active: s.active !== false })));
      } else if (json && json.app === 'kurashi' && json.data) {
        const keys = Object.keys(json.data).filter((k) => DATA_KEYS.includes(k));
        if (!keys.length) throw new Error('データが入っていません');
        if ((json.schema || 1) > SCHEMA_VERSION) throw new Error('新しい版のアプリで作られたバックアップです。画面を読み込み直してアプリを最新にしてから、もう一度復元してください');
        if (!await ask(`${json.exportedAt ? json.exportedAt.slice(0, 10) + ' の' : ''}バックアップから復元します。今のデータはすべて置き換えられます。よろしいですか？`)) return;
        for (const k of DATA_KEYS) {
          if (k in json.data) writeStore(k, json.data[k]); else localStorage.removeItem(k);
        }
        Schema.setStored(json.schema || 1); // 古い形のデータなら、読み直したときに新しい形に直る
      } else {
        throw new Error('くらし帳のバックアップファイルではありません');
      }
      location.reload();
    } catch (err) {
      await notice('復元に失敗しました: ' + err.message);
    }
  });

  // ---------- 起動 ----------
  let first = location.hash.slice(1);
  if (!PAGE_NAMES.includes(first)) {
    try { first = localStorage.getItem(PAGE_KEY) || 'home'; } catch { first = 'home'; }
  }
  for (const tab of Object.keys(GROUPS)) {
    try {
      const sub = localStorage.getItem(`kurashi-sub-${tab}`);
      if (sub && GROUP_OF[sub] === tab) document.querySelector(`#tabbar [data-page="${tab}"]`).setAttribute('href', `#${sub}`);
    } catch { /* 無視 */ }
  }
  if (location.hash.slice(1) !== first) {
    try { history.replaceState(null, '', `#${first}`); } catch { /* テスト用の隔離環境では使えない */ }
  }
  show(first);
  notifyDaily();
  Pages.features.maybeWelcome();
  maybeRemindBackup();
  // データの版の確認（migrate.js が起動時に実行した結果）
  if (Schema.result.status === 'newer') toast('⚠️ このデータは新しい版のアプリで保存されています。画面を読み込み直して、アプリを最新にしてください', null, 10000);
  if (Schema.result.status === 'error') toast(`⚠️ データを新しい形に直す途中で失敗しました（版${Schema.result.at}）。バックアップを保存してから、画面を読み込み直してください`, { label: '保存', run: () => $('#btn-export').click() }, 15000);

  // 自動テスト（tests.html から ?test で開かれたときだけ読み込む）
  if (window.KURASHI_TEST != null) parent.postMessage({ type: 'kurashi-test-progress', name: 'アプリの読み込み完了' }, '*');
  if (window.KURASHI_TEST != null && !window.__KURASHI_TEST_INLINE__) {
    const s = document.createElement('script');
    s.src = 'tests/tests.js';
    document.body.append(s);
  }

  // ---------- ホーム画面アイコンのショートカット（?action=…） ----------
  const action = new URLSearchParams(location.search).get('action');
  if (action) {
    history.replaceState(null, '', location.pathname + location.hash); // 読み直しで繰り返さないように
    setTimeout(() => {
      if (action === 'search') Pages.search.open();
      else if (action === 'expense') { location.hash = '#budget'; setTimeout(() => $('#bd-form').elements.amount.focus(), 100); }
      else if (action === 'todo') { location.hash = '#todo'; setTimeout(() => $('#td-form').elements.title.focus(), 100); }
      else if (action === 'focus') { location.hash = '#todo'; setTimeout(() => $('#focus-panel').scrollIntoView({ block: 'start' }), 100); }
      else if (action === 'diary') { location.hash = '#notes'; Pages.notes.openDiary(); }
    }, 50);
  }
})();
