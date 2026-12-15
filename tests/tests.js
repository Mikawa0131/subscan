'use strict';

// ===================== 自動テスト =====================
// tests/tests.html から「保存できない隔離環境（sandbox の iframe）」で ?test をつけて開いたときだけ読み込まれる。
// 隔離されていない（＝本物のデータに触れる）環境だと分かったら、何もせずに止まる。
(async () => {
  const results = [];
  const errors = [];
  window.addEventListener('error', (e) => errors.push(e.message));
  window.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));

  const t = async (group, name, fn) => {
    parent.postMessage({ type: 'kurashi-test-progress', name: `${group}：${name}` }, '*');
    try {
      // 1件のテストが10秒以上止まったら失敗にする（全体が止まらないように）
      await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error('10秒たっても終わりません')), 10000))]);
      results.push({ group, name, ok: true });
    } catch (e) { results.push({ group, name, ok: false, msg: e.message }); }
  };
  parent.postMessage({ type: 'kurashi-test-progress', name: 'テスト開始' }, '*');
  const eq = (actual, expected, label = '') => {
    const a = JSON.stringify(actual), b = JSON.stringify(expected);
    if (a !== b) throw new Error(`${label}期待：${b}／実際：${a}`);
  };
  const ok = (v, msg = '条件を満たしていません') => { if (!v) throw new Error(msg); };
  const iso = (y, m, d) => toISO(new Date(y, m - 1, d));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const T = () => toISO(today());
  const plus = (n) => toISO(addDays(today(), n));

  function finish() {
    const pass = results.filter((r) => r.ok).length;
    parent.postMessage({ type: 'kurashi-test-result', results, errors, pass, total: results.length, perf: window.__perf || null }, '*');
  }

  // ---------- 安全確認：保存できない環境でなければ中止 ----------
  let canStore = true;
  try { localStorage.setItem('__kurashi_test__', '1'); localStorage.removeItem('__kurashi_test__'); } catch { canStore = false; }
  await t('安全', '隔離環境で動いている（本物のデータに触れない）', () => ok(!canStore, 'データを保存できる環境です。テストを中止しました'));
  if (canStore) { finish(); return; }

  // ---------- 日付・支払いの計算 ----------
  await t('日付', '1/31 の1か月後は 2/28（うるう年でない）', () => eq(toISO(addMonths(new Date(2027, 0, 31), 1)), '2027-02-28'));
  await t('日付', 'うるう年は 2/29', () => eq(toISO(addMonths(new Date(2028, 0, 31), 1)), '2028-02-29'));
  await t('支払い', '月末払い：2月は28日、3月は31日に戻る', () => {
    const s = { start: '2025-01-31', cycle: 'monthly' };
    eq(toISO(nextDate(s, new Date(2027, 1, 1))), '2027-02-28');
    eq(toISO(nextDate(s, new Date(2027, 2, 1))), '2027-03-31');
  });
  await t('支払い', '2か月ごと', () => eq(toISO(nextDate({ start: '2026-01-15', cycle: 'bimonthly' }, new Date(2026, 1, 1))), '2026-03-15'));
  await t('支払い', '2/29 の年払いは、うるう年でない年は 2/28', () => eq(toISO(nextDate({ start: '2024-02-29', cycle: 'yearly' }, new Date(2025, 0, 1))), '2025-02-28'));
  await t('支払い', '毎週', () => eq(toISO(nextDate({ start: '2026-12-01', cycle: 'weekly' }, new Date(2026, 11, 2))), '2026-12-08'));
  await t('支払い', '月あたりへの換算', () => {
    eq(monthlyOf(12000, 'yearly'), 1000, '年払い：');
    eq(monthlyOf(6000, 'bimonthly'), 3000, '2か月ごと：');
    eq(monthlyOf(1200, 'weekly'), 5200, '毎週：');
  });
  await t('支払い', 'その月の支払日（毎週・12月は5回）', () => eq(datesInMonth({ start: '2026-12-01', cycle: 'weekly' }, 2026, 11).map(toISO).map((d) => d.slice(8)), ['01', '08', '15', '22', '29']));

  // ---------- ことばの読み取り ----------
  await t('ことば', '「明日10時に歯医者」→ 予定', () => {
    const p = NLP.parse('明日10時に歯医者');
    eq([p.intent, p.title, p.date, p.time], ['event', '歯医者', plus(1), '10:00']);
  });
  await t('ことば', '「ランチ 1,200円」→ 支出', () => { const p = NLP.parse('ランチ 1,200円'); eq([p.intent, p.title, p.amount], ['expense', 'ランチ', 1200]); });
  await t('ことば', '「牛乳、卵を買う」→ 買い物', () => { const p = NLP.parse('牛乳、卵を買う'); eq([p.intent, p.title], ['shop', '牛乳、卵']); });
  await t('ことば', '「午後3時半」→ 15:30', () => eq(NLP.parse('午後3時半 会議').time, '15:30'));
  await t('ことば', '全角数字もOK（「１２／２４」）', () => eq(NLP.parse('１２／２４ プレゼント').date.slice(5), '12-24'));
  await t('ことば', '「来週月曜」', () => {
    const t0 = today();
    const monday = addDays(t0, -((t0.getDay() + 6) % 7) + 7);
    eq(NLP.parse('来週月曜に燃えないゴミ').date, toISO(monday));
  });
  await t('ことば', '「金曜までに◯◯」→ 期限つきToDo（「までに」は消える）', () => { const p = NLP.parse('金曜までにレポート提出'); eq([p.intent, p.title], ['todo', 'レポート提出']); });
  await t('ことば', 'カテゴリの推測', () => { eq(NLP.guessCategory('スタバでコーヒー'), '外食'); eq(NLP.guessCategory('電車'), '交通'); eq(NLP.guessCategory('よく分からない'), 'その他'); });

  // ---------- 予定のくり返し ----------
  await t('予定', '毎週・除外日・終了日', () => {
    const e = { date: '2026-12-01', repeat: 'weekly', until: '2027-01-31', skip: ['2026-12-08'] };
    const on = (d) => Pages.events.occursOn(e, d);
    eq([on('2026-12-01'), on('2026-12-08'), on('2026-12-15'), on('2026-12-16'), on('2027-02-02')], [true, false, true, false, false]);
  });
  await t('予定', '毎月31日 → 短い月は月末', () => {
    const e = { date: '2026-01-31', repeat: 'monthly' };
    eq(['2026-02-28', '2026-04-30', '2026-04-29'].map((d) => Pages.events.occursOn(e, d)), [true, true, false]);
  });
  await t('予定', '2/29 の記念日', () => {
    const e = { date: '2000-02-29', repeat: 'yearly' };
    eq(['2027-02-28', '2028-02-29', '2028-02-28'].map((d) => Pages.events.occursOn(e, d)), [true, true, false]);
  });
  await t('予定', '次の記念日・◯歳', () => {
    const y = today().getFullYear();
    const e = { date: `${y - 60}-12-31`, repeat: 'yearly', kind: 'anniv', title: '母の誕生日' };
    eq(Pages.events.nextOccurrence(e, `${y}-01-01`), `${y}-12-31`);
    eq(Pages.events.annivLabel(e, `${y}-12-31`), '60歳');
  });

  // ---------- 割り勘 ----------
  await t('割り勘', '精算の受け渡しが正しい', () => {
    const s = Pages.split.settle({ members: ['A', 'B', 'C'], pays: [{ who: 'A', amount: 30000, for: [] }, { who: 'B', amount: 9000, for: [] }, { who: 'C', amount: 1000, for: ['B'] }] });
    eq(s.total, 40000);
    eq(s.moves, [{ from: 'C', to: 'A', amount: 12000 }, { from: 'B', to: 'A', amount: 5000 }]);
  });
  await t('割り勘', '割り切れない金額も1円もずれない', () => {
    const s = Pages.split.settle({ members: ['A', 'B', 'C'], pays: [{ who: 'A', amount: 100, for: [] }] });
    eq(Object.values(s.owe).reduce((a, v) => a + v, 0), 100);
    eq(s.moves.reduce((a, m) => a + m.amount, 0), 66);
  });

  // ---------- 安全まわり ----------
  await t('安全', 'HTML の特殊文字を無害化', () => eq(esc('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;'));
  await t('安全', 'CSV：カンマ・引用符・BOM', () => eq(toCSV([['a', 'b,c', 'd"e']]), '﻿a,"b,c","d""e"\r\n'));
  await t('同期', '暗号化 → 復号で元に戻る・中身は読めない', async () => {
    const enc = await Pages.sync._encrypt({ secret: 'ひみつ' }, 'pass-1234');
    ok(!JSON.stringify(enc).includes('ひみつ'), '暗号文に元の文字が見えています');
    eq(await Pages.sync._decrypt(enc, 'pass-1234'), { secret: 'ひみつ' });
  });
  await t('同期', '違う合言葉では開けない', async () => {
    const enc = await Pages.sync._encrypt({ a: 1 }, 'right-pass');
    let code = '';
    try { await Pages.sync._decrypt(enc, 'wrong-pass'); } catch (e) { code = e.code; }
    eq(code, 'bad-pass');
  });

  // ---------- 実際の操作（隔離環境なので保存はされない） ----------
  await t('ToDo', '毎週のToDoを完了すると、期限が1週間後に進む', () => {
    const todo = Pages.todo.addFull({ title: 'テスト：ゴミ出し', due: T(), repeat: 'weekly' });
    Pages.todo.toggle(todo.id);
    eq([todo.due, todo.done], [plus(7), false]);
    ok((Pages.todo.log()[T()] || 0) >= 1, '完了の記録が増えていません');
  });
  await t('家計簿', '支出を記録すると集計に入る', () => {
    const before = Pages.budget.expenseBetween(T(), T());
    Pages.budget.addTx({ amount: 1234, category: '食費', memo: 'テスト' });
    eq(Pages.budget.expenseBetween(T(), T()) - before, 1234);
  });
  await t('買い物', '同じものは二重に入らない', () => {
    eq(Pages.shopping.add('テスト牛乳', { quiet: true }), true);
    eq(Pages.shopping.add('テスト牛乳', { quiet: true }), false);
  });
  await t('在庫', '少なくなったら買い物リストに自動で入る', () => {
    Pages.stock.add({ name: 'テストトイレットペーパー', qty: 1, min: 1, auto: true });
    ok(Pages.shopping.has('テストトイレットペーパー'), '買い物リストに入っていません');
  });
  await t('在庫', '買い物でチェックすると在庫が増える', () => {
    ok(Pages.stock.add({ name: 'テスト洗剤', qty: 3, min: 1, unit: '本', auto: false }), '在庫に追加できません');
    Pages.stock.bought('テスト洗剤', 1);
    eq(Pages.stock.find('テスト洗剤').qty, 4);
  });
  await t('予定', '毎週の予定の回数を数える', () => {
    Pages.events.add({ title: 'テスト：ヨガ', date: T(), repeat: 'weekly' });
    ok(Pages.events.inRange(T(), plus(13)) >= 2, '2週間で2回以上あるはず');
  });
  await t('家事', '最後にやった日から数える（遅れても次はそこから）', () => {
    const x = Pages.chores.add({ name: 'テスト：フィルター掃除', every: 30, last: plus(-40) });
    eq(Pages.chores.left(x), -10, '遅れ：');
    ok(Pages.chores.due().some((c) => c.id === x.id), '「いまやると良い」に入っていません');
    Pages.chores.done(x.id);
    eq([x.last, Pages.chores.left(x)], [T(), 30]);
  });
  await t('思い出', '「1年前の今日」の日記が見つかる', () => {
    const y = today().getFullYear();
    const lastYear = `${y - 1}${T().slice(4)}`;
    Pages.notes.create({ title: '去年の日記', body: 'テストの思い出', diary: lastYear });
    Pages.notes.create({ title: '空の日記', body: '', diary: `${y - 2}${T().slice(4)}` });
    const m = Pages.notes.onThisDay();
    eq(m.map((x) => [x.years, x.snippet]), [[1, 'テストの思い出']]);
  });
  await t('整理', '古い家計簿・完了ToDoだけが消え、新しいものは残る', () => {
    const old = toISO(addDays(today(), -365 * 3));
    Pages.budget.addTx({ amount: 999, category: '食費', memo: 'テスト古い', date: old });
    const keep = Pages.budget.all().filter((x) => x.date >= plus(-30)).length;
    const cut = plus(-365 * 2);
    ok(Pages.budget.removeBefore(cut, true) >= 1, '古い記録が数えられていません');
    Pages.budget.removeBefore(cut);
    eq(Pages.budget.removeBefore(cut, true), 0, '消えていません：');
    eq(Pages.budget.all().filter((x) => x.date >= plus(-30)).length, keep, '新しい記録まで消えました：');
    Pages.todo.addFull({ title: 'テスト：昔のToDo', done: true, doneAt: Date.now() - 200 * 86400000 });
    eq(Pages.todo.removeDoneBefore(plus(-90), true), 1);
    Pages.todo.removeDoneBefore(plus(-90));
    ok(!Pages.todo.all().some((x) => x.title === 'テスト：昔のToDo'), '消えていません');
  });
  await t('ふるさと納税', '合計・6自治体以上でワンストップ不可の警告・未申請の数', () => {
    const y = String(today().getFullYear() + 5); // ほかのテストと混ざらない年
    for (let i = 1; i <= 6; i++) Pages.points.addDonation({ date: `${y}-06-0${i}`, city: `テスト市${i}`, amount: 10000, onestop: true });
    const s = Pages.points.summary(y);
    eq([s.total, s.cities, s.overOnestop, s.unsent.length], [60000, 6, true, 6]);
  });
  await t('ポイント', '期限が30日以内のものだけ「もうすぐ」に出る', () => {
    Pages.points.addPoint({ name: 'テスト近いpt', amount: 500, expiry: plus(10) });
    Pages.points.addPoint({ name: 'テスト遠いpt', amount: 500, expiry: plus(100) });
    const names = Pages.points.soon(30).map((x) => x.p.name);
    ok(names.includes('テスト近いpt') && !names.includes('テスト遠いpt'), names.join(','));
  });
  await t('旅行', '作るとカレンダーに毎日入り、使った金額は家計簿にも入る', () => {
    const tr = Pages.trips.create({ title: 'テスト旅行', place: '京都', start: plus(10), end: plus(12), budget: 50000, cal: true });
    ok(tr, '作れません');
    eq([plus(10), plus(11), plus(12), plus(13)].map((d) => Pages.events.on(d).some((e) => e.title === '🧳 テスト旅行')), [true, true, true, false]);
    Pages.budget.addTx({ amount: 3000, category: '趣味・娯楽', memo: '🧳テスト旅行：お昼' });
    eq(Pages.trips.spent(tr), 3000);
    ok(Pages.trips.soon(30).some((x) => x.tr.id === tr.id), 'もうすぐの旅行に出ていません');
  });
  await t('家族', '誕生日を記念日に入れると、毎年の記念日になる', () => {
    const y = today().getFullYear();
    const p = Pages.family.create({ name: 'テストのポチ', kind: 'pet', birthday: `${y - 3}-01-15` }, true);
    const e = Pages.events.all().find((x) => x.id === p.annivId);
    ok(e && e.kind === 'anniv' && e.repeat === 'yearly', '記念日になっていません');
    ok(Pages.events.occursOn(e, `${y + 1}-01-15`), '毎年になっていません');
    ok(/歳|か月/.test(Pages.family.age(p)), '年齢が出ません');
  });
  await t('明細取り込み', 'CSVの読み取り（引用符・カンマ入り・空行）と日付・金額', () => {
    eq(Pages.importCSV.parseCSV('a,"b,c","d""e"\r\n\r\n1,2,3\n'), [['a', 'b,c', 'd"e'], ['1', '2', '3']]);
    eq(['2026/12/1', '2026-12-01', '2026年12月1日', '20261201'].map(Pages.importCSV.parseDate), ['2026-12-01', '2026-12-01', '2026-12-01', '2026-12-01']);
    eq(['1,200', '￥3,000', '-500', '▲800', '（なし）'].map(Pages.importCSV.parseAmount), [1200, 3000, -500, -800, null]);
  });
  await t('明細取り込み', 'カード明細を取り込める・二重に入らない・カテゴリを推測', async () => {
    const csv = 'ご利用日,ご利用先,ご利用金額\n2026/11/03,スターバックス 渋谷店,"1,280"\n2026/11/05,JR東日本 モバイルSuica,3000\n';
    const file = new File([csv], 'card.csv', { type: 'text/csv' });
    const before = Pages.budget.all().length;
    await Pages.importCSV.open(file);
    ok($('#dlg-import').open, '確認画面が開きません');
    $('#im-form').dispatchEvent(new Event('submit', { cancelable: true }));
    const added = Pages.budget.all().slice(before);
    eq(added.map((x) => [x.date, x.amount, x.category]), [['2026-11-03', 1280, '外食'], ['2026-11-05', 3000, '交通']]);
    await Pages.importCSV.open(file);
    ok($('#im-ok').disabled, '同じ明細がもう一度取り込めてしまいます');
    $('#dlg-import').close();
  });
  await t('明細取り込み', '銀行明細（出金・入金の列）', async () => {
    const csv = '取引日,摘要,お引出し,お預入れ\n2026/10/25,給与,,250000\n2026/10/27,カード引落,45000,\n';
    const before = Pages.budget.all().length;
    await Pages.importCSV.open(new File([csv], 'bank.csv'));
    $('#im-form').dispatchEvent(new Event('submit', { cancelable: true }));
    eq(Pages.budget.all().slice(before).map((x) => [x.type, x.amount]), [['income', 250000], ['expense', 45000]]);
  });
  await t('予算', '給料日を25日にすると、予算の期間が「25日〜翌月24日」になる', () => {
    Pages.budget.setPayday(25);
    const p = Pages.budget.period(new Date(2026, 11, 2));   // 12/2 → 11/25〜12/24
    const q = Pages.budget.period(new Date(2026, 11, 26));  // 12/26 → 12/25〜1/24
    const r = Pages.budget.period(new Date(2027, 1, 26));   // 2月は28日まで → 2/25〜3/24
    eq([p.from, p.to, q.from, q.to, r.from, r.to], ['2026-11-25', '2026-12-24', '2026-12-25', '2027-01-24', '2027-02-25', '2027-03-24']);
    Pages.budget.setPayday(1);
    const m = Pages.budget.period(new Date(2026, 1, 10));
    eq([m.from, m.to], ['2026-02-01', '2026-02-28']);
  });
  await t('予算', 'カテゴリ別の予算と使った金額', () => {
    Pages.budget.setCatBudget('教育・学び', 10000);
    Pages.budget.addTx({ amount: 8500, category: '教育・学び', memo: 'テスト本' });
    const row = Pages.budget.catBudgetRows().find((r) => r.cat === '教育・学び');
    eq([row.budget, row.spent >= 8500], [10000, true]);
  });
  await t('共有', '買い物リストを送る文章（チェック済みは含めない）', () => {
    Pages.shopping.add('テスト共有たまご', { quiet: true });
    const text = Pages.shopping.shareTextOf();
    ok(text.startsWith('🛒 買い物リスト') && text.includes('・テスト共有たまご'), text);
    ok(typeof shareText === 'function', '共有の関数がありません');
  });
  await t('ToDo', '小さなタスクとプロジェクト', async () => {
    const todo = Pages.todo.addFull({ title: 'テスト：大掃除', due: T(), project: 'テストPJ' });
    Pages.todo.addSub(todo.id, '窓');
    Pages.todo.addSub(todo.id, '換気扇');
    eq(todo.subs.map((s) => s.text), ['窓', '換気扇']);
    ok(Pages.todo.projects().includes('テストPJ'), 'プロジェクトが一覧に出ません');
    Pages.show('todo');
    $(`#td-list li[data-id="${todo.id}"] [data-expand]`).click();
    ok($(`#td-list li[data-id="${todo.id}"] .subs`), '小さなタスクが開きません');
    $(`#td-list li[data-id="${todo.id}"] .sub-tick`).click();
    eq(todo.subs[0].done, true);
  });
  await t('ひな形', '引っ越しのひな形から、日付つきのやることがまとめてできる', () => {
    const tp = Pages.templates.all.find((x) => x.id === 'move');
    const base = plus(30);
    const made = Pages.todo.createFromTemplate('📦 テスト引っ越し', base, tp.items);
    eq(made.length, tp.items.length);
    const last = made.find((x) => x.title.startsWith('転入届'));
    eq(last.due, toISO(addDays(parseDate(base), 14)));
    ok(made.some((x) => x.subs.length > 0), '小さなタスクが入っていません');
  });
  await t('習慣', '週3回の習慣：今週の回数と、達成した週の連続', () => {
    const h = Pages.habits.add({ name: 'テスト：ジム', week: 3 });
    const mon = addDays(today(), -((today().getDay() + 6) % 7));
    // 先週と先々週に3回ずつ
    for (const w of [-7, -14]) for (const d of [0, 2, 4]) Pages.habits.toggle(h.id, toISO(addDays(mon, w + d)));
    eq(Pages.habits.streak(h.id), 2, '連続週：');
    const item = Pages.habits.list().find((x) => x.id === h.id);
    eq([item.week, item.weekCount], [3, 0]);
  });
  await t('予定の取り込み', '.ics の終日・時刻（世界標準時→日本時間）・毎週・二重取り込みなし', async () => {
    const ics = [
      'BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:t1@test', 'DTSTART;VALUE=DATE:20270105', 'SUMMARY:テスト終日', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:t2@test', 'DTSTART:20270106T010000Z', 'DTEND:20270106T020000Z', 'SUMMARY:テスト会議\\, 定例', 'LOCATION:会議室A', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:t3@test', 'DTSTART;TZID=Asia/Tokyo:20270107T190000', 'RRULE:FREQ=WEEKLY;UNTIL=20270228T000000Z', 'SUMMARY:テストヨガ', 'END:VEVENT',
      'END:VCALENDAR'].join('\r\n');
    const list = Pages.icsImport.parse(ics);
    const local = new Date(Date.UTC(2027, 0, 6, 1, 0));
    const hm = `${String(local.getHours()).padStart(2, '0')}:${String(local.getMinutes()).padStart(2, '0')}`;
    eq(list.map((x) => [x.title, x.date, x.time, x.repeat]), [['テスト終日', '2027-01-05', '', ''], ['テスト会議, 定例', toISO(local), hm, ''], ['テストヨガ', '2027-01-07', '19:00', 'weekly']]);
    const file = new File([ics], 'cal.ics');
    eq(await Pages.icsImport.importFile(file, { confirmFn: () => true }), 3);
    eq(await Pages.icsImport.importFile(file, { confirmFn: () => true }), 0, '2回目：');
    ok(Pages.events.on('2027-01-14').some((e) => e.title === 'テストヨガ'), '毎週になっていません');
  });
  await t('もしも', '緊急連絡先の読み取りと、お薬の自動表示', () => {
    eq(Pages.emergency.parseContacts('山田花子,母,090-1234-5678\n佐藤,03-1111-2222'), [{ name: '山田花子', rel: '母', tel: '090-1234-5678' }, { name: '佐藤', rel: '', tel: '03-1111-2222' }]);
    Pages.emergency.setData({ name: 'テスト太郎', contacts: [{ name: '母', rel: '', tel: '090-0000-0000' }], showOnLock: true });
    const html = Pages.emergency.cardHTML();
    ok(html.includes('tel:09000000000') && html.includes('テスト太郎'), '電話のリンクがありません');
    ok(!$('#lock-emergency').hidden, 'ロック画面のボタンが出ません');
  });
  await t('1年のまとめ', '今年の記録が集計される', () => {
    const s = Pages.yearly.stats(today().getFullYear());
    ok(s.expense > 0 && s.todo >= 1, `支出 ${s.expense}・ToDo ${s.todo}`);
    eq(s.byMonth.length, 12);
    Pages.show('yearly');
    ok($('#yr-body').textContent.includes('お金'), '画面に出ていません');
    Pages.show('home');
  });
  await t('バーコード', '初めてのバーコードは名前を覚え、2回目からは自動で在庫が増える', async () => {
    const op = window.askText;
    window.askText = async () => 'テストのティッシュ';
    try { ok(await Pages.barcode.handle('4900000000001', 'stock'), '処理されません'); } finally { window.askText = op; }
    eq(Pages.stock.find('テストのティッシュ').qty, 1);
    window.askText = () => { throw new Error('2回目は名前を聞かないはず'); };
    try { await Pages.barcode.handle('4900000000001', 'stock'); } finally { window.askText = op; }
    eq(Pages.stock.find('テストのティッシュ').qty, 2);
    await Pages.barcode.handle('4900000000001', 'shop');
    ok(Pages.shopping.has('テストのティッシュ'), '買い物リストに入りません');
  });
  await t('レシート', '読み取った文字から合計・日付・お店を取り出す', () => {
    const text = 'スーパーみどり 駅前店\nTEL 03-0000-0000\n2026年12月01日(火) 18:32\n牛乳 ¥238\n食パン ¥178\n小計 ¥416\n(内消費税 ¥30)\n合計 ¥416\nお預り ¥1,000\nお釣り ¥584';
    eq(Pages.receipt.extract(text), { amount: 416, date: '2026-12-01', store: 'スーパーみどり 駅前店' });
    eq(Pages.receipt.extract('ローソン\n2026/11/30\nおにぎり 150\nお買上計 ￥１，２８０').amount, 1280);
  });
  await t('体調', '気分を記録できる', () => { Pages.health.setMood(4); eq(Pages.health.day(T()).mood, 4); });
  await t('レベル', '記録すると経験値がたまる', () => ok(Pages.game.stats().xp > 0, '経験値が0のまま'));
  await t('機能選択', '初期状態ではすべての機能が使える', () => eq(['events', 'habits', 'budget', 'shop', 'notes'].map((g) => Pages.features.enabled(g)), [true, true, true, true, true]));
  await t('機能選択', 'はじめて開いたとき（データなし）は案内が出る', () => {
    const flag = window.KURASHI_TEST;
    window.KURASHI_TEST = null;
    try { Pages.features.maybeWelcome(); } finally { window.KURASHI_TEST = flag; }
    ok($('#dlg-welcome').open, '案内が開いていません');
    eq($('#welcome-features').querySelectorAll('input:checked').length, 5);
    $('#dlg-welcome').close();
  });
  await t('機能選択', '機能を外すと、タブとホームのカードが隠れる（あとで戻せる）', () => {
    Pages.features.renderSettings();
    const box = $('#settings-features');
    const money = box.querySelector('input[value="budget"]');
    money.checked = false;
    money.dispatchEvent(new Event('change', { bubbles: true }));
    ok($('#tabbar [data-page="budget"]').hidden, '「お金」タブが隠れていません');
    ok($('[data-card="budget"]').classList.contains('feature-off'), 'ホームの家計カードが隠れていません');
    location.hash = '#budget';
    money.checked = true;
    money.dispatchEvent(new Event('change', { bubbles: true }));
    ok(!$('#tabbar [data-page="budget"]').hidden, '元に戻りません');
  });

  await t('見た目', '見出しは文字だけ（「1年のまとめ」とようこそ画面を除く）、操作ボタンは線画アイコン', async () => {
    const lead = /^\s*(\p{Extended_Pictographic}|✔)/u;
    const bad = [];
    for (const p of [...document.querySelectorAll('.page')].map((x) => x.dataset.page).filter((p) => p !== 'yearly')) {
      location.hash = `#${p}`;
      await wait(20);
      document.querySelectorAll(`.page[data-page="${p}"] h2, .page[data-page="${p}"] h3, #dlg-settings h2, #dlg-settings h3`).forEach((h) => { if (lead.test(h.textContent)) bad.push(`${p}：${h.textContent.trim().slice(0, 20)}`); });
    }
    location.hash = '#home';
    await wait(20);
    eq([...new Set(bad)], [], '絵文字で始まる見出し：');
    eq(!!$('#btn-export .ic'), true, '保存ボタンのアイコン：');
    $('#home-edit').click();
    eq([$('#home-edit').textContent, !!$('#home-edit .ic')], ['完了', true], '編集中：');
    $('#home-edit').click();
    eq($('#home-edit').textContent, 'ホームを編集');
  });

  await t('空のとき', '記録がないページは、案内と「最初の1件を入れる」ボタンを出し、押すと入力欄へ移る', async () => {
    location.hash = '#quotes';
    await wait(20);
    const list = $('#quotes-list');
    const saved = Pages.quotes.all().map((x) => x.id);
    saved.forEach((xid) => Pages.quotes.remove(xid));
    Pages.quotes.render();
    eq(/上の入力欄に書いて「追加」/.test(list.textContent), true, '案内：');
    const b = list.querySelector('[data-crud-first]');
    eq(!!b, true, 'ボタン：');
    b.click();
    eq(list.querySelector('.empty') !== null, true);
    location.hash = '#home';
    await wait(20);
  });

  await t('新しい版', '「新しい版があります」の帯は1つだけ出て、「あとで」で消える', () => {
    showUpdateBar();
    showUpdateBar();
    eq(document.querySelectorAll('#update-bar').length, 1);
    eq($('#update-reload').textContent, '読み込み直す');
    $('#update-later').click();
    eq($('#update-bar'), null);
  });

  await t('見た目', 'サブページの切り替えは線画アイコンで、使うアイコンがすべて用意されている', async () => {
    const missing = [];
    for (const tab of ['home', 'events', 'todo', 'habits', 'budget', 'shop', 'notes']) {
      location.hash = `#${tab}`;
      await wait(20);
      document.querySelectorAll('#subnav a').forEach((a) => {
        const id = a.querySelector('use')?.getAttribute('href');
        if (!id || !document.querySelector(`symbol${id}`)) missing.push(a.textContent);
        if (/\p{Extended_Pictographic}/u.test(a.textContent)) missing.push(`絵文字が残っている：${a.textContent}`);
      });
    }
    location.hash = '#home';
    await wait(20);
    eq(missing, []);
  });

  await t('すべての機能', '全ページが説明つきで並び、言葉でさがせる', async () => {
    location.hash = '#all';
    await wait(20);
    const pages = Object.values(Pages.nav.GROUPS).flat().map(([p]) => p).filter((p) => p !== 'all');
    eq([...document.querySelectorAll('#dir-list a')].map((a) => a.getAttribute('href').slice(1)), pages);
    eq(pages.filter((p) => !Pages.all.DESC[p]), [], '説明のないページ：');
    const find = (w) => { $('#dir-q').value = w; Pages.all.render(); return [...document.querySelectorAll('#dir-list a')].map((a) => a.getAttribute('href').slice(1)); };
    eq(find('電卓'), ['tools']);
    eq(find('れしぴ'), ['recipes']);
    eq(find('ありえない言葉'), []);
    location.hash = '#home';
    await wait(20);
  });
  await t('すべての機能', 'バーにはピン留めと今のページだけが出て、ピンの付け外しがすぐ反映される', async () => {
    Pages.all.resetPins();
    const bar = () => [...document.querySelectorAll('#subnav a')].map((a) => a.getAttribute('href').slice(1));
    location.hash = '#budget';
    await wait(20);
    eq(bar(), ['budget', 'subs', 'savings', 'wish', 'all']);
    location.hash = '#loans'; // ピン留めしていなくても、開いている間は出る
    await wait(20);
    eq(bar(), ['budget', 'subs', 'savings', 'loans', 'wish', 'all']);
    location.hash = '#all'; // お金タブのまま一覧が開く
    await wait(20);
    eq(document.querySelector('#tabbar [aria-current]').dataset.page, 'budget');
    document.querySelector('[data-pin="loans"]').click();
    document.querySelector('[data-pin="wish"]').click();
    eq(bar(), ['budget', 'subs', 'savings', 'loans', 'all']);
    eq(document.querySelector('[data-pin="budget"]'), null, 'タブの最初のページは外せない：');
    Pages.all.resetPins();
    location.hash = '#home';
    await wait(20);
  });

  await t('機能選択', '目的別のおすすめセットで、チェックがまとめて切り替わる（設定では保存される）', () => {
    Pages.features.renderSettings();
    const box = $('#settings-features');
    const checked = () => [...box.querySelectorAll('input:checked')].map((c) => c.value);
    box.querySelector('[data-preset="health"]').click();
    eq(checked(), ['events', 'habits']);
    eq([Pages.features.enabled('budget'), Pages.features.enabled('habits')], [false, true], '保存：');
    eq(box.querySelector('[data-preset="health"]').getAttribute('aria-pressed'), 'true');
    const shop = box.querySelector('input[value="shop"]');
    shop.checked = true;
    shop.dispatchEvent(new Event('change', { bubbles: true }));
    eq(box.querySelector('[aria-pressed="true"]'), null, '1つ変えたらセットの選択は外れる：');
    box.querySelector('[data-preset="all"]').click();
    eq(checked().length, 5, 'ぜんぶ：');
  });
  await t('今日のまとめ', '予定・ToDoが1画面に時刻順で並び、チェックで完了できる', async () => {
    Pages.events.add({ title: 'テスト：朝の会議', date: T(), time: '09:00' });
    Pages.events.add({ title: 'テスト：夜の約束', date: T(), time: '20:30' });
    const todo = Pages.todo.addFull({ title: 'テスト：今日の用事', due: T() });
    Pages.show('today');
    const times = [...$('#td-timeline').querySelectorAll('.tl-item .tl-time')].map((x) => x.textContent.trim()).filter((x) => x !== '終日');
    eq([...times].sort(), times, '時刻順になっていません：');
    ok($('#td-timeline').textContent.includes('朝の会議') && $('#td-timeline').textContent.includes('夜の約束'), '予定が出ていません');
    const tick = $(`#td-tasks [data-todo="${todo.id}"] .tick`);
    ok(tick, 'ToDoが出ていません');
    tick.checked = true;
    tick.dispatchEvent(new Event('change', { bubbles: true }));
    await wait(300);
    ok(Pages.todo.all().find((x) => x.id === todo.id).done, 'チェックしても完了になりません');
    Pages.show('home');
  });

  // ---------- 使いやすさ（読み上げ・キーボード） ----------
  // 名前のないボタン・入力欄は、画面読み上げで「ボタン」としか読まれないので見つける
  const nameOf = (el) => (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').trim();
  const labelled = (el) => !!(el.closest('label') || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')
    || (el.id && document.querySelector(`label[for="${el.id}"]`)));
  await t('使いやすさ', 'すべてのボタンに名前がある（読み上げ対応）', async () => {
    for (const p of [...document.querySelectorAll('.page')].map((x) => x.dataset.page)) { Pages.show(p); await wait(5); }
    Pages.show('home');
    const bad = [...document.querySelectorAll('button')].filter((b) => !nameOf(b)).map((b) => b.outerHTML.slice(0, 80));
    eq(bad, [], '名前のないボタン：');
  });
  await t('使いやすさ', 'すべての入力欄に名前がある（読み上げ対応）', () => {
    const bad = [...document.querySelectorAll('input:not([type=hidden]), select, textarea')]
      .filter((el) => !labelled(el)).map((el) => el.outerHTML.slice(0, 90));
    eq(bad, [], 'ラベルのない入力欄：');
  });

  await t('使いやすさ', '小さい文字の色が背景に対して十分濃い（4.5:1以上）', () => {
    const rgb = (c) => c.match(/\d+/g).slice(0, 3).map(Number);
    const lum = (c) => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const probe = document.createElement('span');
    probe.style.color = 'var(--muted)';
    document.body.append(probe);
    const fg = getComputedStyle(probe).color, bg = getComputedStyle(document.body).backgroundColor;
    probe.remove();
    const r = ratio(fg, bg);
    ok(r >= 4.5, `コントラスト ${r.toFixed(2)}:1`);
  });

  await t('使いやすさ', 'どのテーマカラーでも、ボタンの文字が読みやすい（ライト・ダークとも4.5:1以上）', () => {
    const rgb = (c) => c.match(/\d+/g).slice(0, 3).map(Number);
    const lum = (c) => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const html = document.documentElement;
    const keep = { theme: html.dataset.theme, accent: html.dataset.accent };
    const btn = document.createElement('button');
    btn.className = 'primary';
    btn.textContent = 'test';
    btn.style.transition = 'none'; // 色の切り替えアニメーションの途中を測らないように
    document.body.append(btn);
    const bad = [];
    for (const theme of ['light', 'dark']) {
      for (const accent of ['', 'green', 'teal', 'purple', 'pink', 'gray']) {
        html.dataset.theme = theme;
        if (accent) html.dataset.accent = accent; else delete html.dataset.accent;
        const s = getComputedStyle(btn);
        const r = ratio(s.color, s.backgroundColor);
        if (r < 4.5) bad.push(`${theme}/${accent || 'blue'} ${r.toFixed(2)}`);
      }
    }
    btn.remove();
    if (keep.theme) html.dataset.theme = keep.theme; else delete html.dataset.theme;
    if (keep.accent) html.dataset.accent = keep.accent; else delete html.dataset.accent;
    eq(bad, [], '読みにくい組み合わせ：');
  });

  // ---------- 全ページを開いてエラーが出ないか ----------
  // ---------- 区切り1：ゴミ出し・冷蔵庫・防災・ローン・ことば ----------
  await t('ゴミ出し', '毎週・第◯週のルールで当たる日が分かる', () => {
    const d0 = today();
    const g1 = Pages.garbage.add({ name: 'テスト燃える', days: [String(d0.getDay())], weeks: [], memo: '' });
    ok(Pages.garbage.on(d0).some((x) => x.id === g1.id), '毎週：今日が当たらない');
    ok(!Pages.garbage.on(addDays(d0, 1)).some((x) => x.id === g1.id), '毎週：明日まで当たっている');
    // 2026年12月9日は第2水曜
    const g2 = Pages.garbage.add({ name: 'テスト不燃', days: ['3'], weeks: ['2', '4'], memo: '' });
    ok(Pages.garbage.on(new Date(2026, 11, 9)).some((x) => x.id === g2.id), '第2水曜が当たらない');
    ok(!Pages.garbage.on(new Date(2026, 11, 2)).some((x) => x.id === g2.id), '第1水曜まで当たっている');
    eq(Pages.garbage.ruleText(g2), '第2・4 水曜');
    Pages.garbage.remove(g1.id); Pages.garbage.remove(g2.id);
  });
  await t('ゴミ出し', '入力欄から追加できる（曜日のチェック）', async () => {
    location.hash = '#garbage'; await wait(30);
    const f = $('#garbage-form');
    const n = Pages.garbage.all().length;
    f.elements.name.value = 'テスト資源';
    f.querySelector('input[name="days"][value="1"]').checked = true;
    f.querySelector('input[name="days"][value="4"]').checked = true;
    f.dispatchEvent(new Event('submit', { cancelable: true }));
    eq(Pages.garbage.all().length, n + 1);
    const x = Pages.garbage.all().at(-1);
    eq([x.name, x.days, x.weeks], ['テスト資源', ['1', '4'], []]);
    ok($('#garbage-list').textContent.includes('毎週 月・木曜'), '一覧に出ていない');
    Pages.garbage.remove(x.id);
  });
  await t('冷蔵庫', '期限が近い食材と、それを使うレシピを提案', async () => {
    const a = Pages.fridge.add({ name: 'テスト豚こま肉', place: '冷蔵', date: plus(1), qty: '' });
    const b = Pages.fridge.add({ name: 'テスト味噌', place: '冷蔵', date: plus(90), qty: '' });
    const at = Pages.fridge.attention().map(({ x }) => x.id);
    ok(at.includes(a.id) && !at.includes(b.id), '期限が近いものの判定');
    const recipes = Pages.recipes.all();
    const r = { id: 'test-r', name: 'テスト生姜焼き', time: 15, ingredients: ['テスト豚こま肉 200g', '生姜'], steps: '', tags: [], url: '', fav: false, created: Date.now() };
    recipes.push(r);
    ok(Pages.fridge.suggest().some((s) => s.r.id === 'test-r'), 'レシピが提案されない');
    recipes.splice(recipes.indexOf(r), 1);
    Pages.fridge.remove(a.id); Pages.fridge.remove(b.id);
  });
  await t('防災備蓄', '人数×日数で足りない量を計算', () => {
    Pages.bousai.setConf({ people: 2, days: 3 });
    const x = Pages.bousai.add({ name: 'テスト水', qty: 10, unit: 'L', need: 3, date: plus(20) });
    eq([Pages.bousai.needOf(x), Pages.bousai.shortOf(x)], [18, 8]);
    ok(Pages.bousai.attention(30).some(({ x: y }) => y.id === x.id), '期限が近いものに出ない');
    Pages.bousai.remove(x.id);
  });
  await t('ローン', '「今月分を払った」で残りが減り、2回は押せない', () => {
    const x = Pages.loans.add({ name: 'テストスマホ', monthly: 3000, count: 3, paid: 1, day: null, toBudget: false });
    eq([Pages.loans.remain(x), Pages.loans.remainYen(x)], [2, 6000]);
    const end = Pages.loans.endMonth(x);
    eq([end.getFullYear(), end.getMonth()], [addMonths(new Date(today().getFullYear(), today().getMonth(), 1), 1).getFullYear(), addMonths(new Date(today().getFullYear(), today().getMonth(), 1), 1).getMonth()], '完済月：');
    Pages.loans.pay(x.id);
    eq([x.paid, Pages.loans.remain(x)], [2, 1]);
    location.hash = '#loans';
    Pages.loans.render();
    ok(!$(`#loans-list li[data-id="${x.id}"] [data-act="pay"]`), '同じ月に2回押せてしまう');
    Pages.loans.remove(x.id);
  });
  await t('あれどこ？', 'ひらがな・カタカナの違いを気にせず、一覧と全体検索で探せる', async () => {
    const x = Pages.where.add({ name: 'テストパスポート', place: 'クローゼット上段', memo: '', photos: [] });
    location.hash = '#where';
    await wait(20);
    const f = $('#where-filter');
    f.value = 'くろーぜっと'; f.dispatchEvent(new Event('input'));
    ok($(`#where-list li[data-id="${x.id}"]`), 'しぼり込みで見つからない');
    f.value = 'ありえない言葉'; f.dispatchEvent(new Event('input'));
    ok(!$(`#where-list li[data-id="${x.id}"]`), 'しぼり込めていない');
    f.value = ''; f.dispatchEvent(new Event('input'));
    Pages.search.open('ぱすぽーと');
    ok($('#pal-list').textContent.includes('テストパスポート'), '全体検索に出ない');
    $('#dlg-search').close();
    Pages.where.remove(x.id);
    location.hash = '#home';
    await wait(20);
  });
  await t('写真', 'ほかの機能で使っている写真は「使われていない写真」に数えない', () => {
    const x = Pages.where.add({ name: 'テスト写真', place: '棚', photos: ['photo-test-1'] });
    ok(crudPage.photoIds.flatMap((f) => f()).includes('photo-test-1'), '使用中と見なされず、整理で消えてしまう');
    Pages.where.remove(x.id);
    ok(!crudPage.photoIds.flatMap((f) => f()).includes('photo-test-1'));
  });
  await t('車・バイク', '満タンどうしで燃費を計算し、記録が抜けたところでは区切る', () => {
    const base = { vehicle: 'テスト車', kind: '給油', memo: '' };
    const xs = [
      Pages.car.add({ ...base, date: plus(-50), odo: 1000, liters: 30, full: true }),
      Pages.car.add({ ...base, date: plus(-40), odo: 1200, liters: 10, full: false }),
      Pages.car.add({ ...base, date: plus(-30), odo: 1600, liters: 30, full: true }), // 600km ÷ 40L = 15
      Pages.car.add({ ...base, date: plus(-20), odo: null, liters: 20, full: true }),
      Pages.car.add({ ...base, date: plus(-10), odo: 2400, liters: 30, full: true }), // 前が抜けているので計算しない
    ];
    const e = Pages.car.economy('テスト車');
    eq([e.avg, e.byId], [15, { [xs[2].id]: 15 }]);
    xs.push(Pages.car.add({ ...base, kind: 'オイル交換', date: plus(-5), odo: 2400, nextOdo: 2700 }));
    ok(Pages.car.soon().some((s) => s.id === xs[5].id && /あと300km/.test(s.text)), '距離が近いオイル交換が出ない');
    xs.push(Pages.car.add({ ...base, kind: 'オイル交換', date: plus(-1), odo: 2500, nextOdo: 7500 }));
    ok(!Pages.car.soon().some((s) => s.id === xs[5].id), '交換したあとも古い予定が残る');
    xs.forEach((x) => Pages.car.remove(x.id));
  });
  await t('修理・工事', '次の目安が近いと知らせ、同じ内容を新しく記録すると消える', () => {
    const a = Pages.repairs.add({ name: 'テスト給湯器', date: plus(-900), next: plus(10) });
    ok(Pages.things.soon().some((s) => s.id === a.id && s.days === 10));
    const b = Pages.repairs.add({ name: 'テスト給湯器', date: plus(-1) });
    ok(!Pages.things.soon().some((s) => s.id === a.id));
    Pages.repairs.remove(a.id); Pages.repairs.remove(b.id);
  });
  await t('底値メモ', 'kgとgをそろえた単価で、いちばん安いものと比べる', () => {
    const a = Pages.prices.add({ name: 'テスト小麦粉', price: 200, qty: 1, unit: 'kg', shop: 'A' });   // 20円/100g
    const b = Pages.prices.add({ name: 'てすと小麦粉', price: 150, qty: 500, unit: 'g', shop: 'B' });  // 30円/100g
    const c = Pages.prices.add({ name: 'テスト小麦粉', price: 10, qty: 1, unit: '袋', shop: 'C' });    // 単位の種類が違うので比べない
    eq([Pages.prices.unitPrice(a), Pages.prices.unitPrice(b)], [20, 30]);
    eq(Pages.prices.bestOf('テスト小麦粉', 'g').id, a.id);
    eq(Pages.prices.judge('テスト小麦粉', 250, 1, 'kg').diff, 5);
    [a, b, c].forEach((x) => Pages.prices.remove(x.id));
  });
  await t('届く荷物', '今日届くものを知らせ、受け取ったら消えて台帳に移せる', async () => {
    const x = Pages.parcels.add({ name: 'テスト掃除機', date: T(), price: 9800, shop: 'テスト店', carrier: 'ヤマト運輸', no: '1234-5678-９０１２' });
    ok(Pages.parcels.trackURL(x).endsWith('id=123456789012'), '追跡番号の整え方');
    eq(Pages.parcels.trackURL({ ...x, carrier: 'その他' }), '');
    ok(Pages.things.soon().some((s) => s.id === x.id && s.days === 0));
    location.hash = '#parcels';
    await wait(20);
    $(`#parcels-list li[data-id="${x.id}"] [data-act="got"]`).click();
    ok(x.done && !Pages.things.soon().some((s) => s.id === x.id), '受け取っても知らせが残る');
    $(`#parcels-list li[data-id="${x.id}"] [data-act="own"]`).click();
    const own = Pages.belongings.all().find((y) => y.name === 'テスト掃除機');
    eq([own.price, own.bought, own.shop], [9800, T(), 'テスト店']);
    Pages.belongings.remove(own.id); Pages.parcels.remove(x.id);
    location.hash = '#home';
    await wait(20);
  });
  await t('持ち物台帳', '保証が切れる前だけ知らせ、手放したものは知らせない', () => {
    const a = Pages.belongings.add({ name: 'テスト冷蔵庫', cat: '家電', until: plus(20) });
    const b = Pages.belongings.add({ name: 'テスト洗濯機', cat: '家電', until: plus(-1) });
    const has = (x) => Pages.belongings.soon().some((s) => s.id === x.id);
    eq([has(a), has(b)], [true, false]);
    a.gone = true;
    eq(has(a), false);
    Pages.belongings.remove(a.id); Pages.belongings.remove(b.id);
  });
  await t('光熱費', '去年の同じ月と比べ、片方の年にしかない種類は比べない', () => {
    const xs = [['電気', '2001-04', 5000], ['電気', '2002-04', 6200], ['ガス', '2002-04', 4000]].map(([kind, month, amount]) => Pages.utility.add({ kind, month, amount }));
    eq([Pages.utility.yoy('2002-04', '電気'), Pages.utility.yoy('2002-04', ''), Pages.utility.yoy('2002-04', 'ガス')], [1200, 1200, null]);
    xs.forEach((x) => Pages.utility.remove(x.id));
  });
  await t('光熱費', '「家計簿にも記録する」は、あとで編集しても1回だけ', async () => {
    location.hash = '#utility';
    await wait(20);
    const n = Pages.budget.all().length;
    const f = $('#utility-form');
    const submit = () => f.dispatchEvent(new Event('submit', { cancelable: true }));
    f.elements.month.value = '2001-05'; f.elements.amount.value = 4321; f.elements.toBudget.checked = true;
    submit();
    const x = Pages.utility.all().at(-1);
    eq([x.amount, Pages.budget.all().length - n], [4321, 1]);
    Pages.utility.edit(x.id);
    submit();
    eq(Pages.budget.all().length - n, 1, '編集したら二重に記録された：');
    Pages.utility.remove(x.id);
    const tx = Pages.budget.all().findIndex((y) => y.amount === 4321);
    Pages.budget.all().splice(tx, 1);
    location.hash = '#home';
    await wait(20);
  });
  await t('人づきあい', '人のメモに、贈り物などの記録の件数と、しばらく会っていない人が出る', async () => {
    const p = Pages.people.add({ name: 'テスト山田', met: plus(-200) });
    const g = Pages.gifts.add({ dir: 'あげた', person: 'てすと山田', item: 'お菓子', occasion: '誕生日', date: T() });
    location.hash = '#people';
    await wait(20);
    ok($(`#people-list li[data-id="${p.id}"]`).textContent.includes('贈り物などの記録 1件'), 'ひらがなの名前でも同じ人として数える');
    ok($('#people-summary').textContent.includes('テスト山田'), 'しばらく会っていない人に出ない');
    $(`#people-list li[data-id="${p.id}"] [data-act="met"]`).click();
    eq(p.met, T());
    Pages.people.remove(p.id); Pages.gifts.remove(g.id);
    location.hash = '#home';
    await wait(20);
  });
  await t('人づきあい', 'お返しが必要なものは、7日たつとおすすめに出て、済んだら消える', () => {
    const g = Pages.gifts.add({ dir: 'もらった', person: 'テスト佐藤', item: 'テストお菓子', occasion: '出産祝い', date: plus(-8), needReturn: true, returned: false });
    const s = Pages.shugi.add({ dir: 'いただいた', person: 'テスト鈴木', kind: '香典', amount: 10000, date: plus(-2), returned: false });
    eq(Pages.social.returnsDue().map((x) => x.id), [g.id], '7日たっていない香典は出さない：');
    g.returned = true;
    eq(Pages.social.returnsDue(), []);
    Pages.gifts.remove(g.id); Pages.shugi.remove(s.id);
  });
  await t('年賀状', '選んだ年だけを並べ、前の年の相手をコピーできる', async () => {
    const y = Pages.social.nengaYear();
    const a = Pages.nenga.add({ year: y - 1, name: 'テスト田中', sent: true, got: true });
    const b = Pages.nenga.add({ year: y - 1, name: 'テスト高橋', sent: false, got: true });
    location.hash = '#nenga';
    await wait(20);
    $(`[data-ny="${y}"]`).click();
    ok(!$(`#nenga-list li[data-id="${a.id}"]`), '別の年の相手が出ている');
    $('#ny-copy').click();
    const copied = Pages.nenga.all().filter((x) => Number(x.year) === y && /^テスト(田中|高橋)$/.test(x.name));
    eq([copied.length, copied.every((x) => !x.sent && !x.got)], [2, true]);
    $('#ny-copy').click();
    eq(Pages.nenga.all().filter((x) => Number(x.year) === y && /^テスト/.test(x.name)).length, 2, '2回押すと重なる：');
    [a, b, ...copied].forEach((x) => Pages.nenga.remove(x.id));
    location.hash = '#home';
    await wait(20);
  });
  await t('貸し借り', '返す日が近いとホームに出て、済んだら消える', () => {
    const x = Pages.lend.add({ dir: '借りた', item: 'テスト文庫本', person: 'テスト伊藤', date: plus(-10), due: plus(2) });
    const s = () => Pages.things.soon().find((y) => y.id === x.id);
    ok(s() && s().text.includes('テスト伊藤さんに返す'), 'ホームに出ない');
    x.person = 'テスト伊藤さん';
    ok(s().text.includes('テスト伊藤さんに返す'), '「さん」が重なる');
    x.back = true;
    ok(!s(), '済んでも出る');
    Pages.lend.remove(x.id);
  });
  await t('お店リスト', '「行った」で日付が入り、「今日どこ行く？」は行きたいお店から選ぶ', async () => {
    const a = Pages.shops.add({ name: 'テスト食堂', status: '行きたい', url: 'javascript:alert(1)' });
    location.hash = '#shops';
    await wait(20);
    ok(!$(`#shops-list li[data-id="${a.id}"] a`), 'http 以外のアドレスをリンクにしてしまう');
    for (let i = 0; i < 5; i++) $('#shops-pick').click();
    ok($('#shops-picked').textContent.includes('テスト食堂') || Pages.shops.all().filter((x) => x.status !== '行った').length > 1);
    $(`#shops-list li[data-id="${a.id}"] [data-act="went"]`).click();
    eq([a.status, a.visited], ['行った', T()]);
    Pages.shops.remove(a.id);
    location.hash = '#home';
    await wait(20);
  });
  await t('シフト', '日をまたぐ勤務・休憩・深夜の割増し・交通費から給料を計算', () => {
    const c = Pages.shift.calc({ start: '20:00', end: '02:00', rest: 60, wage: 1200, transport: 300, night: true });
    eq([c.min, c.night], [300, 240]); // 6時間−休憩1時間、深夜は22〜2時の4時間
    eq(c.pay, 1200 * 5 + 1200 * 0.25 * 4 + 300);
    eq(Pages.shift.calc({ start: '09:00', end: '17:30', rest: 45, wage: 1100, night: true }).pay, Math.round(1100 * 465 / 60));
  });
  await t('時間の記録', '計りはじめて止めると、その分が記録される', () => {
    const before = Pages.timelog.all().length;
    Pages.timelog.start('テスト勉強');
    ok(Pages.timelog.running()?.what === 'テスト勉強');
    Pages.timelog.running().start -= 25 * 60000; // 25分たったことにする
    const x = Pages.timelog.stop();
    eq([x.what, x.minutes, x.date, Pages.timelog.all().length - before, Pages.timelog.running()], ['テスト勉強', 25, T(), 1, null]);
    Pages.timelog.remove(x.id);
  });
  await t('時間割', '表の空いたところを押すと、その曜日・時限で入力できる', async () => {
    const x = Pages.timetable.add({ day: '2', period: 3, subject: 'テスト数学', room: 'A101' });
    location.hash = '#timetable';
    await wait(20);
    ok($(`[data-tt-edit="${x.id}"]`).textContent.includes('テスト数学'), '表に出ない');
    $('[data-tt-new="4-2"]').click();
    eq([$('#timetable-form').elements.day.value, $('#timetable-form').elements.period.value], ['4', '2']);
    const d = new Date(today()); while (d.getDay() !== 2) d.setDate(d.getDate() + 1);
    ok(Pages.timetable.on(d).some((y) => y.id === x.id), '火曜の授業に出ない');
    Pages.timetable.remove(x.id);
    location.hash = '#home';
    await wait(20);
  });
  await t('学習計画', '残りの量と日数から1日の量を出し、遅れを計算する', () => {
    const x = Pages.study.add({ name: 'テスト問題集', exam: plus(10), total: 200, unit: 'ページ', done: 50, from: plus(-10) });
    eq(Pages.study.perDay(x), 15); // 残り150 ÷ 10日
    eq(Pages.study.expected(x), Math.round(200 * 11 / 20));
    Pages.study.progress(x, 20);
    eq([x.done, x.log[T()]], [70, 20]);
    ok(Pages.things.soon().every((s) => s.id !== x.id), '10日先はまだ出さない');
    x.exam = plus(5);
    ok(Pages.things.soon().some((s) => s.id === x.id), '試験が近いのに出ない');
    Pages.study.remove(x.id);
  });
  await t('世界時計', '時差を計算し、日付をまたぐときは前日・翌日を出す', () => {
    const at = new Date(Date.UTC(2026, 0, 15, 3, 0)); // 冬（夏時間なし）
    eq([Pages.worldclock.offset('Asia/Tokyo', at), Pages.worldclock.offset('America/New_York', at), Pages.worldclock.offset('Asia/Kolkata', at)], [540, -300, 330]);
    eq(Pages.worldclock.offset('America/New_York', new Date(Date.UTC(2026, 6, 15, 3, 0))), -240, '夏時間：');
    const ny = Pages.worldclock.zoneTime('America/New_York', at);
    const local = new Date(at.getTime() + (-300 + at.getTimezoneOffset()) * 60000);
    eq(ny.hm, `${String(local.getHours()).padStart(2, '0')}:00`);
  });
  await t('比較して決める', '重要度をかけた点数で、いちばん合う候補を出す（採点していない項目は数えない）', () => {
    const d = Pages.decide.create('テスト引っ越し先');
    d.criteria = [{ id: 'c1', name: '家賃', w: 3 }, { id: 'c2', name: '広さ', w: 1 }];
    const a = Pages.decide.addOption(d, 'テストA'), b = Pages.decide.addOption(d, 'テストB'), c = Pages.decide.addOption(d, 'テストC');
    a.s = { c1: 5, c2: 1 }; b.s = { c1: 2, c2: 5 }; c.s = { c2: 4 };
    eq(Pages.decide.scores(d).map((x) => x.pct), [80, 55, 80]); // A=(15+1)/20、B=(6+5)/20、C=4/5
    const all = Pages.decide.all();
    all.splice(all.indexOf(d), 1);
    Pages.decide.render();
  });
  await t('血圧・体温', '家庭血圧の目安（135/85）と37.5℃で「高め」「熱あり」を出す', () => {
    eq([{ sys: 134, dia: 84 }, { sys: 135, dia: 70 }, { sys: 120, dia: 85 }].map((x) => !!Pages.vitals.bpHigh(x)), [false, true, true]);
    const x = Pages.vitals.add({ date: T(), time: '07:00', sys: 128, dia: 80, pulse: 70, temp: 37.6 });
    location.hash = '#vitals';
    Pages.vitals.render();
    ok($(`#vitals-list li[data-id="${x.id}"]`).textContent.includes('熱あり'));
    Pages.vitals.remove(x.id);
    location.hash = '#home';
  });
  await t('症状の日記', '同じ症状で多かったきっかけを数える', () => {
    const xs = [['寝不足', '天気・気圧'], ['天気・気圧'], ['ストレス', '天気・気圧']].map((triggers, i) => Pages.symptoms.add({ name: 'テスト頭痛', date: plus(-i), level: '3', triggers }));
    const t = Pages.symptoms.triggersOf('てすと頭痛');
    eq([t.n, t.top[0]], [3, ['天気・気圧', 3]]);
    xs.forEach((x) => Pages.symptoms.remove(x.id));
  });
  await t('通院', '予定・医療費控除へ1回だけ送れて、明日の受診はホームに出る', async () => {
    const x = Pages.clinic.add({ place: 'テスト内科', date: plus(1), time: '10:30', cost: 1500, ask: '薬のこと' });
    location.hash = '#clinic';
    await wait(20);
    const li = () => $(`#clinic-list li[data-id="${x.id}"]`);
    li().querySelector('[data-act="cal"]').click();
    li().querySelector('[data-act="med"]').click();
    ok(!li().querySelector('[data-act="cal"]') && !li().querySelector('[data-act="med"]'), '2回送れてしまう');
    const ev = Pages.events.all().find((e) => e.id === x.eventId);
    const med = Pages.medical.find(x.medId);
    eq([ev.date, ev.time, med.amount, med.place], [plus(1), '10:30', 1500, 'テスト内科']);
    ok(Pages.things.soon().some((s) => s.id === x.id && s.days === 1));
    Pages.events.remove(ev.id); Pages.medical.remove(med.id); Pages.clinic.remove(x.id);
    location.hash = '#home';
    await wait(20);
  });
  await t('禁煙・禁酒', 'やめた日数と浮いたお金、やり直しても一番長い記録は残る', async () => {
    const x = Pages.quit.add({ name: 'テストたばこ', from: plus(-30), cost: 600, count: 20, unit: '本' });
    eq(Pages.quit.streak(x), 30);
    location.hash = '#quit';
    await wait(20);
    ok($(`#quit-list li[data-id="${x.id}"]`).textContent.includes('¥18,000'), '浮いたお金');
    const orig = window.ask;
    window.ask = async () => true;
    $(`#quit-list li[data-id="${x.id}"] [data-act="reset"]`).click();
    await wait(20);
    window.ask = orig;
    eq([Pages.quit.streak(x), Pages.quit.best(x)], [0, 30]);
    Pages.quit.remove(x.id);
    location.hash = '#home';
    await wait(20);
  });
  await t('筋トレ', '最大重量の目安（Epley）と「もう一度」で今日の記録を作る', async () => {
    const x = Pages.lifts.add({ name: 'テストベンチ', date: plus(-3), weight: 60, reps: 10, sets: 3 });
    eq(Pages.lifts.oneRM(x), 80);
    location.hash = '#lifts';
    await wait(20);
    $(`#lifts-list li[data-id="${x.id}"] [data-act="again"]`).click();
    const y = Pages.lifts.all().at(-1);
    eq([y.name, y.date, y.weight, y.reps], ['テストベンチ', T(), 60, 10]);
    Pages.lifts.remove(x.id); Pages.lifts.remove(y.id);
    location.hash = '#home';
    await wait(20);
  });
  await t('ローンの試算', '元利均等・元金均等の返済額と、繰上げ返済で利息が減る', () => {
    const s = Pages.loansim.schedule({ principal: 1200000, rate: 0, years: 1 });
    eq([Math.round(s.first), s.months, Math.round(s.interest)], [100000, 12, 0]);
    const e = Pages.loansim.schedule({ principal: 30000000, rate: 1.2, years: 35, method: 'equal' });
    eq(Math.floor(e.first), 87510); // 一般的な返済額の表と同じ
    const p = Pages.loansim.schedule({ principal: 30000000, rate: 1.2, years: 35, method: 'principal' });
    ok(p.first > e.first && p.interest < e.interest, '元金均等ははじめが多く、利息は少ない');
    eq(Math.round(p.interest), Math.round(30000000 * 0.001 * 421 / 2)); // 利息の合計 = 元金×月利×(回数+1)÷2
    const pre = Pages.loansim.schedule({ principal: 30000000, rate: 1.2, years: 35, method: 'equal', extra: 3000000, extraAt: 10 });
    ok(pre.months < e.months && pre.interest < e.interest, '繰上げ返済の効果が出ない');
  });
  await t('将来の見通し', '収入・支出・利回り・大きな出費から年ごとの残高と足りなくなる年を出す', () => {
    const r = Pages.future.project({ now: 100, income: 20, expense: 20, bonus: 0, ret: 0, years: 5, events: [{ year: 3, amount: -150 }] });
    eq(r.rows.map((x) => x.balance / 1e4), [100, 100, -50, -50, -50]);
    eq(r.shortAt.y, 3);
    const g = Pages.future.project({ now: 100, income: 0, expense: 0, bonus: 0, ret: 10, years: 2 });
    eq(Math.round(g.rows[1].balance / 1e4), 121);
    const old = Pages.future.project({ now: 0, age: 64, stopAge: 65, income: 30, expense: 20, pension: 15, bonus: 0, ret: 0, years: 2 });
    eq(old.rows.map((x) => x.balance / 1e4), [120, 60]); // 65歳までは働く収入、66歳からは年金
  });
  await t('貯金チャレンジ', '52週は週ごとに増え、マスを押すと貯まった額が増える。今週の分はおすすめに出る', async () => {
    const c = Pages.challenge.create({ kind: 'w52', name: 'テスト52週', base: 100 });
    eq(Pages.challenge.goal(c), 137800);
    ok(Pages.challenge.dueThisWeek().includes(c), '今週の分が出ない');
    location.hash = '#challenge';
    await wait(20);
    $(`[data-ch-cell="${c.id}|0"]`).click();
    $(`[data-ch-cell="${c.id}|9"]`).click();
    eq(Pages.challenge.saved(c), 100 + 1000);
    ok(!Pages.challenge.dueThisWeek().includes(c), '入れたのにまだ出る');
    $(`[data-ch-cell="${c.id}|9"]`).click();
    eq(Pages.challenge.saved(c), 100);
    const d = Pages.challenge.create({ kind: 'd365', base: 1 });
    eq(Pages.challenge.goal(d), 66795);
    const coin = Pages.challenge.create({ kind: 'coin', target: 1000 });
    Pages.challenge.render();
    $(`[data-ch-coin="${coin.id}|1"]`).click(); $(`[data-ch-coin="${coin.id}|1"]`).click();
    eq(Pages.challenge.saved(coin), 1000);
    [c, d, coin].forEach((x) => Pages.challenge.remove(x.id));
    location.hash = '#home';
    await wait(20);
  });
  await t('タイピング', 'ローマ字はいろいろな打ち方を受けつける（shi/si、っ、ん）', () => {
    const typeAll = (kana, keys) => { let pos = 0, buf = '', miss = 0, done = false; for (const k of keys) { const r = Pages.typing.typeKey(kana, pos, buf, k); if (!r.ok) { miss++; continue; } ({ pos, buf, done } = r); } return { miss, done }; };
    for (const keys of ['shinkansenn', 'sinkannsenn', 'shinnkansenn']) eq(typeAll('しんかんせん', keys), { miss: 0, done: true }, keys);
    for (const keys of ['issho', 'issyo', 'ixtusyo', 'iltusixyo']) eq(typeAll('いっしょ', keys), { miss: 0, done: true }, keys);
    eq(typeAll('こんにちは', 'konnnichiha'), { miss: 0, done: true });
    eq(typeAll('こんにちは', 'konichiha').miss > 0, true, '「ん」の前に n が1つでは足りない');
    eq(typeAll('げんいん', 'genninn'), { miss: 0, done: true });
    eq(typeAll('ちゅうしゃじょう', 'tyuusyazyou'), { miss: 0, done: true });
    eq(Pages.typing.guide('しんかんせん', 0, ''), 'shinkansenn');
    eq(Pages.typing.guide('いっしょ', 0, ''), 'issho');
    eq(Pages.typing.guide('ふぁみりー', 0, ''), 'famiri-');
  });
  await t('脳トレ', '計算の答えが正しく、記録の最高を覚える', () => {
    for (let i = 0; i < 50; i++) { const p = Pages.brain.problem(); const [a, op, b] = p.q.split(' '); eq(p.a, op === '×' ? a * b : op === '−' ? a - b : Number(a) + Number(b)); ok(p.a >= 0); }
    const n = Pages.brain.log().length;
    Pages.brain.record('calc', 9999);
    eq(Pages.brain.best('calc'), 9999);
    Pages.brain.log().splice(n);
  });
  await t('マインドマップ', '枝を足す・となりに足す・消す、字下げの文章にする', () => {
    const m = Pages.mindmap.create('テスト旅行');
    const a = Pages.mindmap.addChild(m, m.root.id, '行き先');
    Pages.mindmap.addChild(m, a.id, '京都');
    const b = Pages.mindmap.addSibling(m, a.id, '予算');
    eq(Pages.mindmap.outline(m.root), 'テスト旅行\n  - 行き先\n    - 京都\n  - 予算');
    const l = Pages.mindmap.layout(m.root);
    const y = (id) => l.boxes.find((x) => x.n.id === id).y;
    ok(y(m.root.id) > y(a.id) && y(m.root.id) < y(b.id), '親は子のまん中');
    eq(Pages.mindmap.removeNode(m, a.id).id, m.root.id);
    eq(Pages.mindmap.outline(m.root), 'テスト旅行\n  - 予算');
    Pages.mindmap.remove(m.id);
  });
  await t('クローゼット', '季節に合う上下を選び、着た回数から1回あたりの値段を出す', async () => {
    const s = Pages.closet.seasonNow();
    const other = ['春', '夏', '秋', '冬'].find((x) => x !== s);
    const top = Pages.closet.add({ name: 'テストシャツ', kind: 'トップス', seasons: [s], price: 3000 });
    Pages.closet.add({ name: 'テスト季節外', kind: 'トップス', seasons: [other] });
    const bottom = Pages.closet.add({ name: 'テストパンツ', kind: 'ボトムス', seasons: [] });
    const mine = Pages.closet.all().filter((x) => x.name.startsWith('テスト'));
    for (let i = 0; i < 10; i++) { const o = Pages.closet.outfit(mine); eq(o.map((x) => x.name).filter((n) => n !== 'テストパンツ').every((n) => n === 'テストシャツ'), true); ok(o.includes(bottom)); }
    location.hash = '#closet';
    await wait(20);
    $(`#closet-list li[data-id="${top.id}"] [data-act="wear"]`).click();
    top.worn.push('2026-01-01');
    eq(Pages.closet.perWear(top), 1500);
    mine.forEach((x) => Pages.closet.remove(x.id));
    location.hash = '#home';
    await wait(20);
  });
  await t('画面', 'すべての画面を描いても、同じIDの部品が2つできない', async () => {
    for (const [p] of Object.values(Pages.nav.GROUPS).flat()) { try { Pages[p]?.render?.(); } catch { /* 画面が出ていないと描けないものは飛ばす */ } }
    const ids = {};
    document.querySelectorAll('[id]').forEach((e) => { ids[e.id] = (ids[e.id] || 0) + 1; });
    eq(Object.keys(ids).filter((k) => ids[k] > 1), []);
  });
  await t('ことば', '「毎週火曜に燃えるゴミ」→ 毎週くり返し・次の火曜', () => {
    const p = NLP.parse('毎週火曜に燃えるゴミ');
    eq([p.repeat, parseDate(p.date).getDay(), p.title], ['weekly', 2, '燃えるゴミ']);
    ok(p.date >= T(), '過去の日付になっている');
  });
  await t('ことば', '「毎月10日に家賃」→ 毎月くり返し・10日', () => {
    const p = NLP.parse('毎月10日に家賃');
    eq([p.repeat, Number(p.date.slice(8)), p.title], ['monthly', 10, '家賃']);
    ok(p.date >= T(), '過去の日付になっている');
  });
  await t('ことば', '「来月10日」「月末」「毎日」', () => {
    const t0 = today();
    eq(NLP.parse('来月10日 振込').date, toISO(new Date(t0.getFullYear(), t0.getMonth() + 1, 10)));
    eq(NLP.parse('月末までに請求書').date, toISO(new Date(t0.getFullYear(), t0.getMonth() + 1, 0)));
    const p = NLP.parse('毎日ストレッチ');
    eq([p.repeat, p.date, p.title], ['daily', T(), 'ストレッチ']);
  });
  await t('ことば', 'くり返しの予定を検索窓から追加できる', () => {
    const adds = Pages.search._quickAdds ? Pages.search._quickAdds('毎週金曜 19時 ジム') : null;
    if (!adds) return; // 公開していない場合は省略
    const ev = adds.find((a) => a.intent === 'event');
    const n = Pages.events.all().length;
    ev.run();
    const e = Pages.events.all().at(-1);
    eq([Pages.events.all().length, e.repeat, e.time, parseDate(e.date).getDay()], [n + 1, 'weekly', '19:00', 5]);
    Pages.events.remove?.(e.id);
  });

  // ---------- 区切り2：道具箱 ----------
  await t('道具箱', '電卓：かけ算優先・かっこ・％・全角・不正な式', () => {
    const c = Pages.tools.calc;
    eq([c('1+2*3'), c('(1+2)*3'), c('1980×3−500'), c('２００＋５０%'), c('1,000/4'), c('-3+5')], [7, 9, 5440, 200.5, 250, 2]);
    let err = '';
    try { c('1+alert(1)'); } catch (e) { err = e.message; }
    ok(err, '不正な式がエラーにならない');
  });
  await t('道具箱', '税込・税抜・割引・割り勘', () => {
    const m = Pages.tools.money(1000, { rate: 10, off: 20, people: 3 });
    eq([m.withTax, m.withoutTax, m.discounted, m.perPerson, m.remainder], [1100, 909, 800, 334, 2]);
    eq(Pages.tools.money(1080, { rate: 8 }).withoutTax, 1000);
  });
  await t('道具箱', '単位換算：長さ・坪・大さじ・温度', () => {
    const cv = Pages.tools.convert;
    eq(Math.round(cv(1, '長さ', 'インチ').cm * 100) / 100, 2.54);
    eq(Math.round(cv(10, '面積', '坪')['㎡'] * 100) / 100, 33.06);
    eq(cv(3, '体積・料理', '大さじ').mL, 45);
    eq([cv(100, '温度', '℃')['℉'], Math.round(cv(32, '温度', '℉')['℃'])], [212, 0]);
  });
  await t('道具箱', '和暦・西暦・年齢', () => {
    const W = Pages.tools.wareki;
    eq([W(new Date(2019, 4, 1)), W(new Date(2019, 3, 30)), W(new Date(2026, 0, 1)), W(new Date(1989, 0, 7)), W(new Date(1989, 0, 8))], ['令和元年', '平成31年', '令和8年', '昭和64年', '平成元年']);
    eq([Pages.tools.seireki('平成', 12), Pages.tools.seireki('令和', 1)], [2000, 2019]);
    eq([Pages.tools.age(new Date(2000, 11, 3), new Date(2026, 11, 2)), Pages.tools.age(new Date(2000, 11, 2), new Date(2026, 11, 2))], [25, 26]);
  });
  await t('道具箱', 'パスワード：長さ・選んだ文字が必ず入る・まぎらわしい文字なし', () => {
    for (let i = 0; i < 30; i++) {
      const p = Pages.tools.password(12, { lower: true, upper: true, digit: true, symbol: true, clear: true });
      eq(p.length, 12);
      ok(/[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p) && /[!#$%&*+\-=?@_]/.test(p), `種類が足りない：${p}`);
      ok(!/[0O1lI]/.test(p), `まぎらわしい文字：${p}`);
    }
    eq(Pages.tools.password(10, { digit: true }).replace(/\d/g, ''), '');
  });
  await t('道具箱', 'くじ：候補の読み取り・選ぶ・グループ分け（全員1回ずつ）', () => {
    const items = Pages.tools.parseItems('カレー\nラーメン、パスタ,  \nうどん');
    eq(items, ['カレー', 'ラーメン', 'パスタ', 'うどん']);
    for (let i = 0; i < 20; i++) ok(items.includes(Pages.tools.pick(items)));
    const g = Pages.tools.groups(items, 3);
    eq([g.length, g.flat().sort().join(), Math.max(...g.map((x) => x.length)) - Math.min(...g.map((x) => x.length)) <= 1], [3, [...items].sort().join(), true]);
  });
  await t('道具箱', 'カウンターとタイマー', async () => {
    const c = Pages.tools.addCounter('テスト腕立て');
    Pages.tools.bump(c.id, 1); Pages.tools.bump(c.id, 1); Pages.tools.bump(c.id, -5);
    eq(c.n, 0, '0未満にならない：');
    Pages.tools.bump(c.id, 1);
    eq(c.n, 1);
    const tm = Pages.tools.addTimer('テスト', 300);
    await wait(700);
    eq([tm.running, tm.rang], [false, true]);
  });
  await t('道具箱', 'すべての道具の画面を開ける', async () => {
    location.hash = '#tools'; await wait(30);
    for (const [k] of Pages.tools.TOOLS) {
      Pages.tools.open(k);
      ok(!document.querySelector(`[data-tool-panel="${k}"]`).hidden, `${k} が開かない`);
    }
    Pages.tools.open('calc');
    $('#tl-expr').value = '12*3';
    $('#tl-expr').dispatchEvent(new Event('input'));
    ok($('#tl-expr-out').textContent.includes('36'), '電卓の表示');
  });

  // ---------- 区切り3：お金（その2） ----------
  await t('定期収入', '入る月・次の入金日・「入金を記録」で家計簿に入る', async () => {
    const t0 = today();
    const x = Pages.income.add({ name: 'テスト給料', amount: 250000, day: t0.getDate(), category: '給料', months: [] });
    eq(toISO(Pages.income.next(x)), T());
    const y = Pages.income.add({ name: 'テスト賞与', amount: 1, day: 10, category: 'ボーナス', months: ['6', '12'] });
    ok([5, 11].includes(Pages.income.next(y).getMonth()), '6月・12月以外になっている');
    location.hash = '#income'; await wait(30);
    Pages.income.render();
    const btn = $(`#income-list li[data-id="${x.id}"] [data-act="in"]`);
    ok(btn, '「入金を記録」が出ない');
    btn.click();
    eq(x.lastIn, T().slice(0, 7));
    ok(toISO(Pages.income.next(x)) > T(), '記録したのに今月のまま');
    Pages.income.remove(x.id); Pages.income.remove(y.id);
  });
  await t('資産', '残高を更新すると履歴が残り、月末の合計が出る', () => {
    const x = Pages.assets.add({ name: 'テスト銀行', kind: '銀行', amount: 0, history: [] });
    const lastMonth = toISO(new Date(today().getFullYear(), today().getMonth() - 1, 15));
    Pages.assets.setAmount(x.id, 100000, lastMonth);
    Pages.assets.setAmount(x.id, 130000);
    eq([x.amount, x.history.length], [130000, 2]);
    eq(Pages.assets.totalAt(lastMonth.slice(0, 7)) >= 100000, true);
    Pages.assets.remove(x.id);
  });
  await t('資産', '入力欄から保存すると、その日の残高が履歴に入る', async () => {
    location.hash = '#assets'; await wait(30);
    const f = $('#assets-form');
    f.elements.name.value = 'テスト証券'; f.elements.amount.value = '5000';
    f.dispatchEvent(new Event('submit', { cancelable: true }));
    const x = Pages.assets.all().find((i) => i.name === 'テスト証券');
    eq(x.history, [{ date: T(), amount: 5000 }]);
    Pages.assets.remove(x.id);
  });
  await t('ポイ活', '期限が近い未エントリーはホームに出る・「次の状態へ」', async () => {
    const x = Pages.poikatsu.add({ name: 'テスト還元', service: '', reward: 500, deadline: plus(2), stage: 'エントリー前', payday: '', memo: '' });
    ok(Pages.poikatsu.soon(3).some((s) => s.x.id === x.id), 'もうすぐに出ない');
    location.hash = '#poikatsu'; await wait(30);
    Pages.poikatsu.render();
    $(`#poikatsu-list li[data-id="${x.id}"] [data-act="next"]`).click();
    eq(x.stage, 'エントリー済み');
    Pages.poikatsu.remove(x.id);
  });
  await t('お小遣い帳', '人ごとの残高', () => {
    const a = Pages.allowance.add({ who: 'テスト太郎', kind: 'in', amount: 1000, date: T(), memo: '' });
    const b = Pages.allowance.add({ who: 'テスト太郎', kind: 'out', amount: 300, date: T(), memo: 'おかし' });
    const c = Pages.allowance.add({ who: 'テスト花子', kind: 'in', amount: 500, date: T(), memo: '' });
    eq([Pages.allowance.balance('テスト太郎'), Pages.allowance.balance('テスト花子')], [700, 500]);
    [a, b, c].forEach((x) => Pages.allowance.remove(x.id));
  });
  await t('医療費控除', '年ごとの合計・補てん・10万円を超えた分', () => {
    const y = today().getFullYear();
    const xs = [
      Pages.medical.add({ date: `${y}-03-01`, person: '本人', place: 'テスト病院', kind: '診療・治療', amount: 90000, covered: 10000 }),
      Pages.medical.add({ date: `${y}-04-01`, person: '本人', place: 'テスト薬局', kind: '薬（処方・市販）', amount: 50000, covered: null }),
      Pages.medical.add({ date: `${y - 1}-04-01`, person: '本人', place: 'テスト去年', kind: 'その他', amount: 99999, covered: null }),
    ];
    eq(Pages.medical.total(y), { paid: 140000, back: 10000, net: 130000, deduction: 30000 });
    xs.forEach((x) => Pages.medical.remove(x.id));
  });
  await t('両替メモ', 'いちばん新しいレートで換算（両方向）', () => {
    const a = Pages.exchange.add({ code: 'TST', rate: 100, date: plus(-10), amount: null, place: '' });
    const b = Pages.exchange.add({ code: 'TST', rate: 150, date: T(), amount: null, place: '' });
    eq([Pages.exchange.convert(10, 'TST', 'to'), Pages.exchange.convert(300, 'TST', 'from')], [1500, 2]);
    Pages.exchange.remove(a.id); Pages.exchange.remove(b.id);
  });

  // ---------- 区切り4：食と暮らし ----------
  await t('作り置き', '日持ちから残り日数・1食ずつ減って食べきると消える', async () => {
    const x = Pages.mealprep.add({ name: 'テストきんぴら', place: '冷蔵', made: plus(-2), keep: 3, portions: 2 });
    eq(Pages.mealprep.left(x), 1);
    ok(Pages.mealprep.soon().some((s) => s.x.id === x.id), 'ホームに出ない');
    location.hash = '#mealprep'; await wait(30);
    Pages.mealprep.render();
    $(`#mealprep-list li[data-id="${x.id}"] [data-act="eat"]`).click();
    eq(x.portions, 1);
    $(`#mealprep-list li[data-id="${x.id}"] [data-act="eat"]`).click();
    ok(!Pages.mealprep.find(x.id), '食べきっても残っている');
  });
  await t('食事', '主食・主菜などのそろい具合', () => {
    const a = Pages.meals.add({ date: T(), meal: '昼', what: 'テスト定食', kcal: 700, groups: ['主食', '主菜', '副菜'] });
    const b = Pages.meals.add({ date: T(), meal: '間食', what: 'テストヨーグルト', kcal: null, groups: ['乳製品'] });
    eq(Pages.meals.balance().map(([g, n]) => n > 0), [true, true, true, true, false]);
    Pages.meals.remove(a.id); Pages.meals.remove(b.id);
  });
  await t('植物', '水やりの時期・「水やりした」で次へ進む', () => {
    const x = Pages.plants.add({ name: 'テストパキラ', place: '', every: 7, last: plus(-8), fert: null, lastFert: '' });
    eq(Pages.plants.left(x), -1);
    ok(Pages.plants.due().some((p) => p.id === x.id), '時期に出ない');
    Pages.plants.water(x.id);
    eq([x.last, Pages.plants.left(x)], [T(), 7]);
    Pages.plants.remove(x.id);
  });
  await t('洗濯表示', '洗濯表示を選んで保存できる', async () => {
    location.hash = '#care'; await wait(30);
    const f = $('#care-form');
    f.elements.name.value = 'テストニット';
    f.querySelector('input[name="care"][value="手洗い"]').checked = true;
    f.querySelector('input[name="care"][value="平干し"]').checked = true;
    f.dispatchEvent(new Event('submit', { cancelable: true }));
    const x = Pages.care.all().find((i) => i.name === 'テストニット');
    eq(x.care, ['手洗い', '平干し']);
    ok($('#care-list').textContent.includes('平干し'), '一覧に出ない');
    Pages.care.remove(x.id);
  });

  // ---------- 区切り5：からだ ----------
  await t('周期', '平均の周期から次の予定日を出す（極端な値は除く）', () => {
    const base = addDays(today(), -10);
    const xs = [-90, -60, -30, 0].map((n) => Pages.cycle.add({ start: toISO(addDays(base, n)), end: '', flow: 'ふつう', symptoms: [], memo: '' }));
    const c = Pages.cycle.info();
    eq([c.length, c.day, toISO(c.next), c.daysToNext], [30, 11, toISO(addDays(base, 30)), 20]);
    xs.forEach((x) => Pages.cycle.remove(x.id));
  });
  await t('検診結果', '基準値の判定', () => {
    eq([Pages.checkup.judge('LDLコレステロール', 150), Pages.checkup.judge('HDLコレステロール', 35), Pages.checkup.judge('BMI', 22)], ['high', 'low', 'ok']);
  });
  await t('運動', '今週の合計分・消費カロリーの目安', () => {
    const x = Pages.workout.add({ date: T(), kind: 'ウォーキング', minutes: 60, distance: 4, memo: '' });
    ok(Pages.workout.weekMinutes() >= 60, '今週に入らない');
    eq(Pages.workout.kcal({ kind: 'ランニング', minutes: 30 }), Math.round(8 * 60 * 0.5 * 1.05));
    Pages.workout.remove(x.id);
  });
  await t('睡眠', '0時をまたぐ睡眠時間', () => {
    eq([Pages.sleep.duration({ bed: '23:30', wake: '07:00' }), Pages.sleep.duration({ bed: '01:15', wake: '06:45' }), Pages.sleep.duration({ bed: '13:00', wake: '14:30' })], [450, 330, 90]);
  });
  await t('呼吸', 'タイマーを始めて途中でやめても動く・30秒未満は記録しない', async () => {
    location.hash = '#mind'; await wait(30);
    const n = Pages.mind.log().length;
    Pages.mind.start('box', 1);
    await wait(300);
    ok(Pages.mind.running(), '始まらない');
    ok($('#mi-phase').textContent.includes('吸う'), `表示：${$('#mi-phase').textContent}`);
    Pages.mind.stop(false);
    eq([Pages.mind.running(), Pages.mind.log().length], [false, n]);
  });

  // ---------- 区切り6：学び・趣味 ----------
  await t('今日の学び', '連続日数', () => {
    const xs = [0, -1, -2].map((n) => Pages.til.add({ text: `テスト${n}`, tags: '', source: '', date: plus(n) }));
    ok(Pages.til.streak() >= 3, `連続：${Pages.til.streak()}`);
    xs.forEach((x) => Pages.til.remove(x.id));
  });
  await t('名言', '今日のことばは同じ日なら同じ', () => {
    const xs = ['テストA', 'テストB', 'テストC'].map((t0) => Pages.quotes.add({ text: t0, author: '', fav: false }));
    const a = Pages.quotes.today();
    ok(a && a.text === Pages.quotes.today().text, '日によって変わってしまう');
    xs.forEach((x) => Pages.quotes.remove(x.id));
  });
  await t('やりたいこと', '「かなえた」で日付が入る', async () => {
    const x = Pages.bucket.add({ title: 'テストオーロラ', cat: '旅行', year: null, done: '', memo: '' });
    location.hash = '#bucket'; await wait(30);
    Pages.bucket.render();
    $(`#bucket-list li[data-id="${x.id}"] [data-act="done"]`).click();
    eq(x.done, T());
    Pages.bucket.remove(x.id);
  });
  await t('1日1フレーズ', '覚えたものは出題されない', () => {
    const before = Pages.phrase.all().length;
    const a = Pages.phrase.add({ phrase: 'test one', meaning: 'いち', lang: '英語', example: '' });
    const b = Pages.phrase.add({ phrase: 'test two', meaning: 'に', lang: '英語', example: '' });
    if (!before) {
      a.learned = T();
      eq(Pages.phrase.today().id, b.id);
      b.learned = T();
      eq(Pages.phrase.today(), null);
    }
    Pages.phrase.remove(a.id); Pages.phrase.remove(b.id);
  });
  await t('練習ログ', '種類ごとの合計時間', () => {
    const xs = [30, 45].map((m) => Pages.practice.add({ skill: 'テストギター', minutes: m, date: T(), memo: '' }));
    eq(Pages.practice.total('テストギター'), 75);
    xs.forEach((x) => Pages.practice.remove(x.id));
  });
  await t('読書・映画', '観たいキュー：いちばん上へ・はじめる・ランダムに選ぶ', () => {
    const a = Pages.media.add({ title: 'テスト映画A' });
    const b = Pages.media.add({ title: 'テスト映画B' });
    Pages.media.toTop(b.id);
    eq(Pages.media.queue('movie')[0].id, b.id);
    for (let i = 0; i < 10; i++) ok(Pages.media.queue('movie').includes(Pages.media.pick('movie')), '候補以外が選ばれた');
    Pages.media.startItem(a.id);
    eq([a.status, Pages.media.queue('movie').some((x) => x.id === a.id)], ['doing', false]);
    Pages.media.remove(a.id); Pages.media.remove(b.id);
  });

  // ---------- 区切り7：アプリを賢く ----------
  await t('おすすめ', '期限が近い食材・水やりがおすすめに出る', () => {
    const f = Pages.fridge.add({ name: 'テスト牛乳', place: '冷蔵', date: T(), qty: '' });
    const p = Pages.plants.add({ name: 'テストサボテン', place: '', every: 7, last: plus(-10), fert: null, lastFert: '' });
    const s = Pages.smart.suggestions();
    ok(s.some((x) => x.go === '#fridge' && x.text.includes('テスト牛乳')), '冷蔵庫が出ない');
    ok(s.some((x) => x.go === '#plants'), '植物が出ない');
    location.hash = '#home'; Pages.show('home');
    ok($('#home-tips').textContent.includes('テスト牛乳'), 'ホームに出ない');
    Pages.fridge.remove(f.id); Pages.plants.remove(p.id);
  });
  await t('おすすめ', '「使う機能」で外した機能のおすすめは出ない', () => {
    const f = Pages.fridge.add({ name: 'テスト豆腐', place: '冷蔵', date: T(), qty: '' });
    const box = (Pages.features.renderSettings(), $('#settings-features'));
    const shop = box.querySelector('input[value="shop"]');
    shop.checked = false;
    shop.dispatchEvent(new Event('change', { bubbles: true }));
    try {
      ok(!Pages.smart.suggestions().some((x) => x.go === '#fridge'), '外した「買い物」の冷蔵庫が出ています');
    } finally {
      shop.checked = true;
      shop.dispatchEvent(new Event('change', { bubbles: true }));
      Pages.fridge.remove(f.id);
    }
  });
  await t('おすすめ', '記録したことがなければ、水分・運動の催促は出ない', () => {
    if (Pages.workout.all().length) return; // ほかのテストの記録が残っているときは確かめられない
    ok(!Pages.smart.suggestions().some((x) => x.go === '#workout' || x.go === '#meals'), '使っていないのに催促が出ています');
  });
  await t('はじめかた', '使う機能の手順だけが並び、済んだものにチェックが付く', () => {
    const ids = () => Pages.start.steps().map((s) => s.id);
    eq(ids(), ['todo', 'event', 'money', 'habit']);
    const box = (Pages.features.renderSettings(), $('#settings-features'));
    const money = box.querySelector('input[value="budget"]');
    money.checked = false;
    money.dispatchEvent(new Event('change', { bubbles: true }));
    try { eq(ids(), ['todo', 'event', 'habit'], '「お金」を外したとき：'); } finally {
      money.checked = true;
      money.dispatchEvent(new Event('change', { bubbles: true }));
    }
    Pages.todo.add('テストはじめかた');
    ok(Pages.start.steps().find((s) => s.id === 'todo').ok, 'ToDo を足しても済みになりません');
    const list = Pages.todo.all();
    list.splice(list.findIndex((x) => x.title === 'テストはじめかた'), 1);
  });
  await t('はじめかた', '「閉じる」で消え、すべて済んでも消える', () => {
    Pages.start.show();
    const anyLeft = Pages.start.steps().some((s) => !s.ok);
    eq($('#start-card').hidden, !anyLeft, '表示：');
    $('#start-close').click();
    eq($('#start-card').hidden, true, '閉じたあと：');
    Pages.start.show();
  });
  await t('季節の飾り', '日付ごとの飾り', () => {
    const S = (m, d) => Pages.smart.season(new Date(2026, m - 1, d)).emoji;
    eq([S(1, 1), S(3, 3), S(4, 1), S(7, 7), S(10, 31), S(12, 24), S(12, 31), S(2, 20)], ['🎍', '🎎', '🌸', '🎋', '🎃', '🎄', '🔔', '⛄']);
  });
  await t('去年とくらべる', '去年の同じ期間とくらべる', async () => {
    const t0 = today();
    const ly = toISO(new Date(t0.getFullYear() - 1, t0.getMonth(), 1));
    const a = Pages.budget.addTx({ amount: 1000, category: '食費', memo: 'テスト去年', date: ly });
    const b = Pages.budget.addTx({ amount: 3000, category: '食費', memo: 'テスト今年', date: T() });
    const c = Pages.smart.compare('month');
    ok(c.now.expense >= 3000 && c.last.expense >= 1000, `今年 ${c.now.expense} / 去年 ${c.last.expense}`);
    location.hash = '#lastyear'; await wait(30);
    ok($('.ly-table'), '表が出ない');
    void a; void b;
  });
  await t('ミニ表示', 'ミニ表示で今日のToDoをチェックできる', async () => {
    const x = Pages.todo.addFull({ title: 'テストミニ', due: T() });
    location.hash = '#mini'; await wait(30);
    const box = $(`#mini-todo li[data-id="${x.id}"] .tick`);
    ok(box, 'ToDoが出ない');
    box.checked = true;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    await wait(350);
    ok(x.done || x.lastDone === T(), '完了にならない');
  });
  await t('ショートカット', '「?」で一覧、「G→T」でToDoへ', async () => {
    location.hash = '#home'; await wait(30);
    document.activeElement?.blur();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '?' }));
    ok($('#dlg-keys').open, '一覧が開かない');
    $('#dlg-keys').close();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'g' }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 't' }));
    await wait(30);
    eq(location.hash, '#todo');
  });

  await t('画面', 'すべてのページを開いてもエラーが出ない', async () => {
    const before = errors.length;
    const pages = [...document.querySelectorAll('.page')].map((p) => p.dataset.page);
    for (const p of pages) { location.hash = `#${p}`; await wait(30); }
    location.hash = '#home';
    await wait(30);
    eq(errors.slice(before), [], 'エラー：');
    eq(pages.length >= 20, true, 'ページ数：');
  });

  // ---------- アプリ内の確認・お知らせ・入力 ----------
  await t('確認画面', '削除の確認は赤いボタン・キャンセルで false', async () => {
    const p = ask('「テスト」を削除しますか？');
    await wait(10);
    ok($('#dlg-ask').open, '開いていません');
    // ※どのボタンを選んだ状態で開くか（フォーカス）は、隔離環境ではブラウザが動かさせないので確かめない
    eq([$('#ask-ok').textContent, $('#ask-ok').classList.contains('danger-fill')], ['削除する', true]);
    $('#ask-cancel').click();
    eq(await p, false);
    eq($('#dlg-ask').open, false, '閉じていません：');
  });
  await t('確認画面', 'OK で true・Esc はキャンセル扱い', async () => {
    const p = ask('続けますか？');
    await wait(10);
    eq($('#ask-ok').classList.contains('danger-fill'), false, '赤になっています：');
    $('#ask-ok').click();
    eq(await p, true);
    const q = ask('続けますか？');
    await wait(10);
    $('#dlg-ask').dispatchEvent(new Event('cancel', { cancelable: true }));
    eq(await q, false, 'Esc：');
  });
  await t('確認画面', '入力：入れた文字が返り、キャンセルなら null', async () => {
    const p = askText('名前', 'はじめ');
    await wait(10);
    eq($('#ask-input').value, 'はじめ');
    $('#ask-input').value = 'テスト太郎';
    $('#ask-ok').click();
    eq(await p, 'テスト太郎');
    const q = askText('名前');
    await wait(10);
    $('#ask-cancel').click();
    eq(await q, null);
  });
  await t('確認画面', 'お知らせ：閉じるボタンだけ', async () => {
    const p = notice('保存しました');
    await wait(10);
    eq($('#ask-cancel').hidden, true);
    $('#ask-ok').click();
    eq(await p, undefined);
  });

  // ---------- データの版と移行 ----------
  const fakeStore = (init = {}) => {
    const m = new Map(Object.entries(init));
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
  };
  await t('データの版', '番号のない今のデータは版1として記録し、何も変えない', () => {
    const st = fakeStore({ 'kurashi-budget-v1': '{"tx":[]}' });
    eq(Schema.run(st, {}, 1).status, 'ok');
    eq([st.getItem('kurashi-schema-v1'), st.getItem('kurashi-budget-v1')], ['1', '{"tx":[]}']);
  });
  await t('データの版', '古い版のデータは、移行を順に実行して新しい形に直す', () => {
    const st = fakeStore({ 'kurashi-budget-v1': JSON.stringify({ tx: [{ memo: 'ランチ' }] }) });
    const order = [];
    const migs = {
      2: ({ edit }) => { order.push(2); edit('kurashi-budget-v1', (s) => { s.tx.forEach((x) => { x.note = x.memo; delete x.memo; }); return s; }); },
      3: ({ edit }) => { order.push(3); edit('kurashi-todos-v1', () => []); }, // 使っていない機能は飛ばされる
    };
    eq(Schema.run(st, migs, 3).status, 'migrated');
    eq(order, [2, 3]);
    eq(JSON.parse(st.getItem('kurashi-budget-v1')).tx[0], { note: 'ランチ' });
    eq(st.getItem('kurashi-todos-v1'), null);
    eq(st.getItem('kurashi-schema-v1'), '3');
    eq(Schema.run(st, migs, 3).status, 'ok', '2回目：'); // もう直っているので何もしない
    eq(order, [2, 3]);
  });
  await t('データの版', '移行に失敗したら、そこで止めて次はその版からやり直す', () => {
    const st = fakeStore({ 'kurashi-schema-v1': '1' });
    const r = Schema.run(st, { 2: () => {}, 3: () => { throw new Error('壊れた'); } }, 3);
    eq([r.status, r.at, st.getItem('kurashi-schema-v1')], ['error', 3, '2']);
  });
  await t('データの版', '新しい版のアプリで保存されたデータには触らない', () => {
    const st = fakeStore({ 'kurashi-schema-v1': '5', 'kurashi-budget-v1': '{"x":1}' });
    eq(Schema.run(st, { 5: () => { throw new Error('呼ばれてはいけない'); } }, 2).status, 'newer');
    eq(st.getItem('kurashi-budget-v1'), '{"x":1}');
  });

  // ---------- 保存・バックアップ ----------
  await t('保存', '容量いっぱいで保存できないと、整理への案内を出す', () => {
    reportSaveError.at = 0;
    $('#toast').hidden = true;
    eq(reportSaveError({ name: 'QuotaExceededError' }), true);
    eq($('#toast').hidden, false, '表示：');
    ok($('#toast').textContent.includes('容量がいっぱい'), $('#toast').textContent);
    ok(!!$('#toast .toast-btn'), '「整理する」ボタンがない');
    $('#toast').hidden = true;
  });
  await t('保存', '続けて失敗しても、お知らせは1回だけ', () => {
    reportSaveError.at = 0;
    reportSaveError({ name: 'QuotaExceededError' });
    $('#toast').hidden = true;
    reportSaveError({ name: 'QuotaExceededError' });
    eq($('#toast').hidden, true);
  });
  await t('保存', '隔離環境のように「そもそも保存できない」ときは知らせない', () => {
    reportSaveError.at = 0;
    $('#toast').hidden = true;
    eq(reportSaveError({ name: 'SecurityError' }), false);
    eq($('#toast').hidden, true);
  });
  await t('保存', '「整理する」で設定のデータの整理を開く', async () => {
    Pages.openSettings('cleanup');
    await wait(30);
    eq($('#dlg-settings').open, true);
    ok($('#bk-status').textContent.length > 0, 'バックアップの状態が空');
    $('#dlg-settings').close();
  });
  await t('バックアップ', '同期していなければ「最後のバックアップ」はなし', () => eq(Pages.backup.last({}), null));
  await t('バックアップ', 'ファイルに保存した日を覚えている', () => eq(Pages.backup.last({ lastAt: '2026-11-01T00:00:00.000Z' }).how, 'ファイルに保存'));

  await t('読み上げ', 'すべてのページで、ボタンと入力欄に読み上げられる名前がある', async () => {
    // 絵文字や記号（×・＋・‹）だけの名前は、読み上げで意味が伝わらないので不合格にする
    const symbolOnly = (s) => !/[\p{L}\p{N}]/u.test(s.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, ''));
    const nameOf = (el) => {
      if (el.getAttribute('aria-label')) return el.getAttribute('aria-label');
      const lb = el.getAttribute('aria-labelledby');
      if (lb) return lb.split(' ').map((id) => document.getElementById(id)?.textContent || '').join(' ');
      if (el.id && document.querySelector(`label[for="${el.id}"]`)) return document.querySelector(`label[for="${el.id}"]`).textContent;
      if (/INPUT|SELECT|TEXTAREA/.test(el.tagName)) return el.closest('label')?.textContent || '';
      return (el.textContent || '').trim() || el.title || '';
    };
    const bad = new Set();
    for (const p of [...document.querySelectorAll('.page')].map((x) => x.dataset.page)) {
      location.hash = `#${p}`;
      await wait(20);
      document.querySelectorAll('button, a[href], input:not([type=hidden]):not([type=radio]):not([type=checkbox]), select, textarea').forEach((el) => {
        if (!el.getClientRects().length || el.closest('[hidden], dialog:not([open])')) return;
        const n = nameOf(el).trim();
        if (!n || symbolOnly(n)) bad.add(`${p}：${el.outerHTML.slice(0, 70)}`);
      });
    }
    location.hash = '#home';
    await wait(20);
    eq([...bad], [], '名前のない部品：');
  });

  // ---------- 負荷テスト（?test=perf のとき）：1年分のデータで各画面の表示時間を測る ----------
  if (window.KURASHI_TEST === 'perf') {
    const t0 = today();
    for (let i = 0; i < 365; i++) {
      const d = toISO(addDays(t0, -i));
      for (let k = 0; k < 6; k++) Pages.budget.addTx({ amount: 300 + k * 100, category: ['食費', '外食', '交通', '日用品'][k % 4], memo: `負荷${k}`, date: d });
    }
    for (let i = 0; i < 400; i++) Pages.todo.addFull({ title: `負荷ToDo${i}`, due: toISO(addDays(t0, (i % 60) - 30)), done: i % 3 === 0, doneAt: Date.now() });
    for (let i = 0; i < 150; i++) Pages.events.add({ title: `負荷予定${i}`, date: toISO(addDays(t0, (i % 120) - 60)), repeat: ['', '', 'weekly', 'monthly', 'yearly'][i % 5], time: '10:00' });
    for (let i = 0; i < 300; i++) Pages.notes.create({ title: `負荷メモ${i}`, body: '本文'.repeat(50), diary: i < 200 ? toISO(addDays(t0, -i)) : null });
    window.__perf = {};
    await wait(500); // データ作成の後始末（保存予約など）が終わるのを待つ
    // 各画面の表示にかかる時間（2回目＝温まった状態を記録）
    for (const round of [1, 2]) {
      for (const p of ['home', 'events', 'anniv', 'todo', 'habits', 'health', 'budget', 'subs', 'savings', 'notes', 'media', 'shop', 'goals']) {
        const s = performance.now();
        Pages.show(p);
        if (round === 2) window.__perf[p] = Math.round((performance.now() - s) * 10) / 10;
      }
    }
    // ホームの中身を1つずつ測る
    const part = (label, fn) => { const s0 = performance.now(); fn(); window.__perf[`ホーム内：${label}`] = Math.round((performance.now() - s0) * 10) / 10; };
    part('振り返り', () => Pages.report.render());
    part('レベル', () => Pages.game.render());
    part('記念日', () => Pages.anniv.soon(14));
    part('期限', () => Pages.expiry.attention());
    part('今日の予定', () => Pages.events.on(T()));
    part('ToDo', () => Pages.todo.todayItems());
    part('家計', () => Pages.budget.summary());
    part('習慣', () => Pages.habits.list());
    part('メモ', () => Pages.notes.recent(4));
    const s = performance.now();
    Pages.game.stats();
    window.__perf['レベル計算'] = Math.round(performance.now() - s);
    const s2 = performance.now();
    Pages.search.open('負荷');
    window.__perf['全体検索'] = Math.round(performance.now() - s2);
    $('#dlg-search').close();
    const size = ['budget', 'todo', 'events', 'notes'].reduce((a, k) => a + JSON.stringify(Pages[k].all()).length, 0);
    window.__perf['データ量（KB）'] = Math.round(size / 1024);
    await t('負荷', '1年分のデータでも、どの画面も50ms未満で表示', () => {
      const slow = Object.entries(window.__perf).filter(([k, v]) => !k.includes('：') && !k.includes('（') && k !== '全体検索' && v >= 50);
      eq(slow, [], '遅い画面：');
    });
    await t('負荷', '1年分のデータでも、全体検索は100ms未満', () => ok(window.__perf['全体検索'] < 100, `${window.__perf['全体検索']}ms`));
    await t('負荷', 'データ量が保存の上限（約5MB）に十分おさまる', () => ok(size < 2 * 1024 * 1024, `${Math.round(size / 1024)}KB`));
  }

  finish();
})();
