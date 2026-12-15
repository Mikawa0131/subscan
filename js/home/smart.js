'use strict';

// ===================== アプリを賢く：おすすめ・ミニ表示・去年とくらべる・季節の飾り・キーボードショートカット =====================
(() => {
  const now = () => new Date();
  const ui = () => readStore(UI_KEY, {}) || {};
  const setUI = (patch) => writeStore(UI_KEY, { ...ui(), ...patch }); // 書く直前に読み直す（ほかの設定を消さない）
  const safe = (fn, fallback) => { try { return fn(); } catch { return fallback; } };

  // ---------------- 🎍 季節の飾り ----------------
  const SEASONS = [
    ['01-01', '01-07', '🎍', 'あけましておめでとうございます'], ['02-01', '02-03', '👹', '節分（鬼は外、福は内）'], ['02-10', '02-14', '🍫', 'バレンタイン'],
    ['03-01', '03-03', '🎎', 'ひな祭り'], ['03-20', '04-10', '🌸', 'お花見の季節'], ['05-01', '05-05', '🎏', 'こどもの日'],
    ['07-01', '07-07', '🎋', '七夕'], ['06-05', '07-15', '☔', '梅雨の季節'], ['07-16', '08-31', '🎆', '夏本番'],
    ['09-10', '09-30', '🎑', 'お月見の季節'], ['10-20', '10-31', '🎃', 'ハロウィン'], ['11-01', '11-30', '🍁', '紅葉の季節'],
    ['12-01', '12-25', '🎄', 'クリスマスシーズン'], ['12-31', '12-31', '🔔', '大晦日'], ['12-26', '12-30', '🧹', '年の瀬'],
  ];
  function season(d = today()) {
    const md = toISO(d).slice(5);
    const hit = SEASONS.find(([a, b]) => md >= a && md <= b);
    if (hit) return { emoji: hit[2], label: hit[3] };
    const m = d.getMonth() + 1;
    return m <= 2 || m === 12 ? { emoji: '⛄', label: '冬' } : m <= 5 ? { emoji: '🌷', label: '春' } : m <= 8 ? { emoji: '🌻', label: '夏' } : { emoji: '🍂', label: '秋' };
  }
  const seasonOn = () => ui().season !== false;

  // ---------------- 💡 おすすめ（いまやると良いこと） ----------------
  function suggestions() {
    const h = now().getHours();
    const t = today();
    const out = [];
    const add = (icon, text, go, prio = 5) => {
      // 「使う機能」で外した機能のおすすめは出さない
      const g = Pages.groupOf?.(go.slice(1));
      if (g && !Pages.features.enabled(g)) return;
      out.push({ icon, text, go, prio });
    };
    // 記録したことがない人には「少なめです」「0分です」と言わない（使っていない機能の催促になるので）
    const usesWater = () => [...Array(14)].some((_, i) => Pages.health.day(toISO(addDays(t, -i))).water != null);
    const usesWorkout = () => Pages.workout.all().length > 0;
    safe(() => {
      if (h >= 17) Pages.garbage.on(addDays(t, 1)).forEach((x) => add('🗑️', `明日は「${x.name}」の日です。今夜のうちにまとめておきましょう`, '#garbage', 1));
      else if (h < 10) Pages.garbage.on(t).forEach((x) => add('🗑️', `今日は「${x.name}」の日です${x.memo ? `（${x.memo}）` : ''}`, '#garbage', 1));
    });
    safe(() => {
      const f = Pages.fridge.attention(1);
      if (f.length) {
        const r = Pages.fridge.suggest()[0];
        add('🧊', `「${f.map(({ x }) => x.name).slice(0, 2).join('・')}」の期限が近いです${r ? `。「${r.r.name}」はどうですか？` : ''}`, '#fridge', 2);
      }
    });
    safe(() => { const m = Pages.mealprep.soon(); if (m.length) add('🍱', `作り置きの「${m[0].x.name}」を早めに食べましょう`, '#mealprep', 2); });
    safe(() => { const p = Pages.plants.due(); if (p.length) add('🪴', `${p.map((x) => x.name).slice(0, 3).join('・')}に水やりの時期です`, '#plants', 3); });
    safe(() => { Pages.parcels.soon().filter((s) => s.days === 0).forEach((s) => add('🚚', `今日「${s.name}」が届く予定です`, '#parcels', 1)); });
    safe(() => { const r = Pages.social.returnsDue(); if (r.length) add('🎁', `お返しがまだのものが${r.length}件あります（${r.slice(0, 2).map((x) => x.person).join('・')}）`, Pages.gifts.all().includes(r[0]) ? '#gifts' : '#shugi', 4); });
    safe(() => { const n = Pages.social.nengaTodo(); if (n.length) add('📮', today().getMonth() === 0 ? `年賀状が届いたけれど、まだ出していない人が${n.length}人います` : `年賀状をまだ出していない人が${n.length}人います`, '#nenga', 3); });
    safe(() => { if (h < 12) Pages.shift.on(toISO(t)).filter((x) => x.start >= `${String(h).padStart(2, '0')}`).forEach((x) => add('💼', `今日は${x.start}から${x.job}のシフトです`, '#shift', 2)); });
    safe(() => { if (h < 9) { const c = Pages.timetable.on(t); if (c.length) add('🗓️', `今日の時間割：${c.map((x) => x.subject).join('・')}`, '#timetable', 6); } });
    safe(() => { Pages.study.all().filter((x) => x.done < x.total && x.exam >= toISO(t) && !(x.log || {})[toISO(t)] && h >= 18).slice(0, 1).forEach((x) => add('📚', `「${x.name}」今日の分は ${Pages.study.perDay(x)}${x.unit} です`, '#study', 4)); });
    safe(() => { const r = Pages.timelog.running(); if (r && Date.now() - r.start > 3 * 3600000) add('⏱️', `「${r.what}」を計ったままです（${Math.floor((Date.now() - r.start) / 3600000)}時間）`, '#timelog', 2); });
    safe(() => { Pages.clinic.soon(1).forEach((s) => add('🏥', s.days === 0 ? `今日は${s.name}の受診です${Pages.clinic.find(s.id)?.ask ? '。聞きたいことを確認しておきましょう' : ''}` : `明日は${s.name}の受診です`, '#clinic', 2)); });
    safe(() => { Pages.quit.all().filter((x) => Pages.quit.streak(x) > 0 && Pages.quit.MILESTONES.includes(Pages.quit.streak(x))).forEach((x) => add('🎉', `「${x.name}」をやめて${Pages.quit.streak(x)}日です。すごい！`, '#quit', 3)); });
    safe(() => { Pages.challenge.dueThisWeek().slice(0, 1).forEach((c) => add('🐷', `「${c.name}」今週は${Pages.challenge.weekIndex(c) + 1}週目：${yen(c.base * (Pages.challenge.weekIndex(c) + 1))}`, '#challenge', 5)); });
    safe(() => { Pages.loans.unpaid().forEach((x) => add('🏦', `「${x.name}」の今月分を記録しましょう`, '#loans', 3)); });
    safe(() => { Pages.poikatsu.soon(2).forEach(({ x }) => add('🪙', `ポイ活「${x.name}」の期限が近いです（${x.stage}）`, '#poikatsu', 2)); });
    safe(() => { if (h >= 14 && usesWater() && (Pages.health.day(toISO(t)).water || 0) < 4) add('💧', '水分が少なめです。コップ1杯どうぞ', '#meals', 4); });
    safe(() => { if ((t.getDay() >= 4 || t.getDay() === 0) && usesWorkout()) { const m = Pages.workout.weekMinutes(); if (m < 60) add('🏃', `今週の運動は${m}分。10分だけ歩いてみませんか？`, '#workout', 5); } });
    safe(() => { const a = Pages.sleep.avg7(); if (a != null && a < 360) add('😴', `この7日の睡眠は平均${Math.floor(a / 60)}時間${Math.round(a % 60)}分。今夜は早めに休みましょう`, '#sleep', 4); });
    safe(() => { if (h >= 18) { const left = Pages.habits.list().filter((x) => !x.doneToday); if (left.length) add('🔥', `今日の習慣があと${left.length}つ：${left.slice(0, 3).map((x) => x.name).join('・')}`, '#habits', 3); } });
    safe(() => { const n = Pages.cards.dueTotal(); if (n >= 5) add('🃏', `単語帳の復習が${n}枚たまっています`, '#cards', 5); });
    safe(() => { const s = Pages.bousai.all().filter((x) => Pages.bousai.shortOf(x) > 0); if (s.length && t.getDate() === 1) add('⛑️', `防災備蓄で足りないものが${s.length}品あります`, '#bousai', 6); });
    safe(() => { if (h >= 20 && Pages.til.all().length && !Pages.til.all().some((x) => x.date === toISO(t))) add('💡', '今日知ったことを1行メモしませんか？', '#til', 7); });
    safe(() => { const p = Pages.phrase.today(); if (p) add('🗣️', `今日のフレーズ：${p.phrase}`, '#phrase', 8); });
    return out.sort((a, b) => a.prio - b.prio);
  }

  // ホームに「おすすめ」カードを足す（ホームの編集で並べ替え・非表示ができる）
  const grid = document.querySelector('.home-grid');
  grid?.insertAdjacentHTML('afterbegin', `<section class="panel tips-card" data-card="tips" data-name="おすすめ">
      <div class="list-head"><h2>おすすめ</h2><span class="note" id="tips-season"></span></div>
      <ul class="date-list compact" id="home-tips"></ul>
      <p class="quote-mini note" id="home-quote" hidden></p>
    </section>`);
  const tipHTML = (s) => `<li data-go="${s.go}"><span class="dl-main">${s.icon} ${esc(s.text)}</span><span class="dl-when" aria-hidden="true">→</span></li>`;
  function renderHome() {
    const tips = suggestions();
    const el = document.querySelector('#home-tips');
    if (!el) return;
    el.innerHTML = tips.length ? tips.slice(0, 4).map(tipHTML).join('') : '<li class="empty">✨ いまは特にありません。いい一日を！</li>';
    const q = safe(() => Pages.quotes.today(), null);
    const qe = document.querySelector('#home-quote');
    qe.hidden = !q;
    if (q) qe.textContent = `💬 「${q.text}」${q.author ? ` — ${q.author}` : ''}`;
    // 季節の飾り
    const s = season();
    document.querySelector('#tips-season').textContent = seasonOn() ? `${s.emoji} ${s.label}` : '';
    const g = document.querySelector('#home-greet');
    if (g && seasonOn() && !g.textContent.includes(s.emoji)) g.textContent += `　${s.emoji}`;
    document.documentElement.dataset.season = seasonOn() ? s.emoji : '';
  }
  document.querySelector('#home-tips')?.addEventListener('click', (e) => { const li = e.target.closest('[data-go]'); if (li) location.hash = li.dataset.go; });

  // 設定に「季節の飾り」のスイッチを足す
  const setForm = document.querySelector('#form-settings');
  const firstSection = setForm?.querySelector('.set-section:nth-of-type(3)');
  firstSection?.insertAdjacentHTML('afterend', `<div class="set-section"><div class="hist-title">表示</div>
      <label class="check"><input type="checkbox" id="set-season" /> 季節の飾り（ホームのあいさつ・おすすめ）</label></div>`);
  const seasonBox = document.querySelector('#set-season');
  if (seasonBox) {
    seasonBox.checked = seasonOn();
    document.querySelector('#btn-settings')?.addEventListener('click', () => { seasonBox.checked = seasonOn(); });
    seasonBox.addEventListener('change', () => { setUI({ season: seasonBox.checked }); Pages.refresh?.(); });
  }

  // ---------------- 📱 ミニ表示（今日だけをコンパクトに） ----------------
  const miniRoot = document.querySelector('.page[data-page="mini"]');
  function renderMini() {
    if (!miniRoot) return;
    const t = today();
    const s = season();
    const evs = safe(() => Pages.events.on(toISO(t)), []);
    const todos = safe(() => Pages.todo.todayItems(), []);
    const habits = safe(() => Pages.habits.list(), []);
    const gb = safe(() => Pages.garbage.on(t), []);
    const tips = suggestions().slice(0, 3);
    miniRoot.innerHTML = `<section class="panel mini-view">
      <div class="list-head"><h2>${t.getMonth() + 1}月${t.getDate()}日(${WEEKDAY[t.getDay()]})${seasonOn() ? ` ${s.emoji}` : ''}</h2>
        <button type="button" class="ghost" id="mini-full">${document.documentElement.classList.contains('mini-mode') ? 'ふつうの表示に戻す' : '📱 この画面だけ表示'}</button></div>
      ${gb.length ? `<p>🗑️ 今日のゴミ：<b>${gb.map((x) => esc(x.name)).join('・')}</b></p>` : ''}
      <h3>予定</h3>
      <ul class="event-list">${evs.length ? evs.map((e) => `<li><span class="ev-time">${Pages.events.timeText(e)}</span><span class="ev-title">${esc(Pages.events.titleOf(e, toISO(t)))}</span></li>`).join('') : '<li class="empty">なし</li>'}</ul>
      <h3>ToDo</h3>
      <ul class="check-list" id="mini-todo">${todos.length ? todos.slice(0, 10).map((x) => `<li data-id="${x.id}"><input type="checkbox" class="tick" aria-label="「${esc(x.title)}」を完了" /><span class="td-title">${esc(x.title)}</span></li>`).join('') : '<li class="empty">なし</li>'}</ul>
      ${habits.length ? `<h3>習慣</h3><p>${habits.map((x) => `${x.doneToday ? '✅' : '⬜'} ${esc(x.emoji || '')}${esc(x.name)}`).join('　')}</p>` : ''}
      ${tips.length ? `<h3>おすすめ</h3><ul class="date-list compact">${tips.map(tipHTML).join('')}</ul>` : ''}
    </section>`;
  }
  miniRoot?.addEventListener('change', (e) => {
    const li = e.target.closest('#mini-todo li[data-id]');
    if (!li) return;
    li.classList.add('done');
    setTimeout(() => { Pages.todo.toggle(li.dataset.id); renderMini(); }, 250);
  });
  miniRoot?.addEventListener('click', (e) => {
    if (e.target.id === 'mini-full') { setMiniMode(!document.documentElement.classList.contains('mini-mode')); renderMini(); return; }
    const li = e.target.closest('[data-go]');
    if (li) { setMiniMode(false); location.hash = li.dataset.go; }
  });
  function setMiniMode(on) {
    document.documentElement.classList.toggle('mini-mode', on);
    const u = new URL(location.href);
    if (on) u.searchParams.set('mini', ''); else u.searchParams.delete('mini');
    history.replaceState(null, '', u.toString().replace('mini=&', 'mini&').replace(/mini=$/, 'mini').replace('mini=#', 'mini#'));
  }
  // ?mini で開くと、上下のバーを隠して今日だけを表示（小さいウィンドウやスマホのショートカット用）
  if (new URLSearchParams(location.search).has('mini')) {
    document.documentElement.classList.add('mini-mode');
    if (location.hash !== '#mini') location.hash = '#mini';
  }

  // ---------------- 📊 去年とくらべる ----------------
  const lyRoot = document.querySelector('.page[data-page="lastyear"]');
  // 期間 [from, to]（YYYY-MM-DD）の集計
  function metrics(from, to) {
    const inR = (d) => d && d >= from && d <= to;
    // 各機能が持っている最新のデータを使う
    const tx = safe(() => Pages.budget.all(), []);
    const log = safe(() => Pages.todo.log(), {});
    const notes = safe(() => Pages.notes.all(), []);
    const media = safe(() => Pages.media.all(), []);
    const work = safe(() => Pages.workout.all(), []);
    const sleep = safe(() => Pages.sleep.all(), []);
    const til = safe(() => Pages.til.all(), []);
    const sleepD = sleep.filter((x) => inR(x.date)).map((x) => Pages.sleep.duration(x)).filter((v) => v != null);
    return {
      expense: tx.filter((x) => x.type === 'expense' && inR(x.date)).reduce((a, x) => a + (Number(x.amount) || 0), 0),
      income: tx.filter((x) => x.type === 'income' && inR(x.date)).reduce((a, x) => a + (Number(x.amount) || 0), 0),
      todos: Object.entries(log).filter(([d]) => inR(d)).reduce((a, [, v]) => a + (typeof v === 'number' ? v : (v?.length || 0)), 0),
      diary: notes.filter((n) => inR(n.diary)).length,
      media: media.filter((x) => x.status === 'done' && inR(x.date)).length,
      workout: work.filter((x) => inR(x.date)).reduce((a, x) => a + (Number(x.minutes) || 0), 0),
      sleep: sleepD.length ? Math.round(sleepD.reduce((a, b) => a + b, 0) / sleepD.length) : null,
      til: til.filter((x) => inR(x.date)).length,
    };
  }
  const ROWS = [
    ['expense', '📒 支出', (v) => yen(v), -1], ['income', '💴 収入', (v) => yen(v), 1], ['todos', '✅ 完了したToDo', (v) => `${v}件`, 1],
    ['diary', '📔 日記', (v) => `${v}日`, 1], ['media', '📚 読んだ・観た', (v) => `${v}本`, 1], ['workout', '🏃 運動', (v) => `${v}分`, 1],
    ['sleep', '😴 睡眠の平均', (v) => (v == null ? '—' : `${Math.floor(v / 60)}時間${v % 60}分`), 0], ['til', '💡 今日の学び', (v) => `${v}個`, 1],
  ];
  function compare(kind = 'month', base = today()) {
    const y = base.getFullYear(), m = base.getMonth(), d = base.getDate();
    const range = (yy) => (kind === 'month'
      ? [toISO(new Date(yy, m, 1)), toISO(new Date(yy, m, Math.min(d, new Date(yy, m + 1, 0).getDate())))]
      : [toISO(new Date(yy, 0, 1)), toISO(new Date(yy, m, Math.min(d, new Date(yy, m + 1, 0).getDate())))]);
    return { now: metrics(...range(y)), last: metrics(...range(y - 1)), range: range(y), lastRange: range(y - 1) };
  }
  let lyKind = 'month';
  function renderLastYear() {
    if (!lyRoot) return;
    const c = compare(lyKind);
    const t = today();
    lyRoot.innerHTML = `<section class="panel">
      <div class="list-head"><h2>去年とくらべる</h2>
        <select id="ly-kind" aria-label="くらべる期間"><option value="month" ${lyKind === 'month' ? 'selected' : ''}>今月（${t.getMonth() + 1}月1日〜今日）</option><option value="year" ${lyKind === 'year' ? 'selected' : ''}>今年（1月1日〜今日）</option></select></div>
      <p class="note">去年の同じ期間（${fmtDate(parseDate(c.lastRange[0]))}〜${fmtDate(parseDate(c.lastRange[1]))}）とくらべます。</p>
      <table class="ck-table ly-table"><thead><tr><th>項目</th><th>${t.getFullYear() - 1}年</th><th>${t.getFullYear()}年</th><th>変化</th></tr></thead><tbody>
      ${ROWS.map(([k, label, f, good]) => {
        const a = c.last[k], b = c.now[k];
        const diff = a == null || b == null ? null : b - a;
        const cls = !diff || !good ? '' : diff * good > 0 ? 'down' : 'up';
        const pct = a ? Math.round((diff / a) * 100) : null;
        return `<tr><td>${label}</td><td>${f(a)}</td><td><b>${f(b)}</b></td><td class="${cls}">${diff == null || diff === 0 ? '—' : `${diff > 0 ? '+' : ''}${k === 'sleep' ? `${diff}分` : f(diff).replace('¥-', '-¥')}${pct != null && Number.isFinite(pct) ? `（${pct > 0 ? '+' : ''}${pct}%）` : ''}`}</td></tr>`;
      }).join('')}</tbody></table>
      <p class="note">緑は良い方向、オレンジは気をつけたい方向の変化です。</p>
    </section>`;
  }
  lyRoot?.addEventListener('change', (e) => { if (e.target.id === 'ly-kind') { lyKind = e.target.value; renderLastYear(); } });

  // ---------------- ⌨️ キーボードショートカット ----------------
  const GO = { h: ['#home', 'ホーム'], e: ['#events', '予定'], t: ['#todo', 'ToDo'], b: ['#budget', '家計簿'], s: ['#shop', '買い物'], n: ['#notes', 'メモ'], m: ['#habits', '習慣'], k: ['#tools', '道具箱'], y: ['#lastyear', '去年とくらべる'], i: ['#mini', 'ミニ表示'], a: ['#all', 'すべての機能'] };
  const KEYS = [
    ['Ctrl＋K ／ /', '検索・追加を開く'], ['?', 'この一覧を開く'], ['Esc', '開いている画面（ダイアログ）を閉じる'],
    ...Object.entries(GO).map(([k, [, l]]) => [`G → ${k.toUpperCase()}`, `${l}へ移動`]),
    ['[ ／ ]', '同じタブの前・次のページへ'],
  ];
  document.body.insertAdjacentHTML('beforeend', `<dialog id="dlg-keys" aria-labelledby="keys-title"><div class="dlg-form">
      <h2 id="keys-title">⌨️ キーボードショートカット</h2>
      <table class="ck-table"><tbody>${KEYS.map(([k, l]) => `<tr><td><kbd>${esc(k)}</kbd></td><td>${esc(l)}</td></tr>`).join('')}</tbody></table>
      <p class="note">文字を入力しているときは働きません。</p>
      <div class="dlg-actions"><span class="spacer"></span><button type="button" class="primary" id="keys-close">閉じる</button></div></div></dialog>`);
  const keysDlg = document.querySelector('#dlg-keys');
  document.querySelector('#keys-close').addEventListener('click', () => keysDlg.close());
  keysDlg.addEventListener('click', (e) => { if (e.target === keysDlg) keysDlg.close(); });
  let gPressed = 0;
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const a = document.activeElement;
    const typing = /INPUT|TEXTAREA|SELECT/.test(a?.tagName) || a?.isContentEditable;
    if (typing || document.querySelector('dialog[open]') || document.documentElement.classList.contains('locked')) return;
    if (e.key === '?') { e.preventDefault(); keysDlg.showModal(); return; }
    if (e.key === 'g' || e.key === 'G') { gPressed = Date.now(); return; }
    if (gPressed && Date.now() - gPressed < 1500 && GO[e.key.toLowerCase()]) { e.preventDefault(); gPressed = 0; location.hash = GO[e.key.toLowerCase()][0]; return; }
    gPressed = 0;
    if (e.key === '[' || e.key === ']') {
      const links = [...document.querySelectorAll('#subnav a:not([data-all])')];
      const i = links.findIndex((l) => l.getAttribute('aria-current') === 'page');
      const next = links[i + (e.key === ']' ? 1 : -1)];
      if (next) location.hash = next.getAttribute('href');
    }
  }
  document.addEventListener('keydown', onKey);

  Pages.smart = { suggestions, season, renderHome, compare, metrics, KEYS, onKey, setMiniMode };
  Pages.mini = { render: renderMini };
  Pages.lastyear = { render: renderLastYear, compare };
})();
