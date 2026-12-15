'use strict';

// ===================== すべての機能（一覧・検索・ピン留め） =====================
// タブごとの切り替えバーには「ピン留めしたもの」と「いま開いているもの」だけを出し、残りはこの一覧から開く。
// ページの一覧そのものは shell.js の GROUPS。ここには説明（探すときの手がかりにもなる）と、最初のピンを書く。
(() => {
  const root = document.querySelector('.page[data-page="all"]');
  const GROUP_NAMES = { home: 'ホーム', events: '予定', todo: 'ToDo', habits: '習慣・からだ', budget: 'お金', shop: '買い物', notes: 'メモ・学び' };
  const DESC = {
    home: '今日の予定・ToDo・家計をまとめて見る', today: '予定とToDoを時刻順に', yearly: '1年の記録をふり返る', tools: '電卓・単位換算・タイマー・くじ・カウンター・QRコード・パスワード・年齢と和暦', lastyear: '去年の同じころとくらべる', mini: '今日のことだけをコンパクトに',
    events: '予定とくり返しの予定', anniv: '誕生日・記念日まであと何日', expiry: '保証書・書類などの期限', trips: '持ち物・予算・割り勘', timetable: '学校や習いごとの週の時間割', worldclock: '海外の時刻・時差と会議の時刻合わせ',
    todo: 'やること・プロジェクト・集中タイマー', chores: '掃除などを最後にやった日から数える', garbage: '曜日ごとのゴミの日', plants: '水やり・肥料', care: '服の洗い方のメモ', where: 'しまった場所を写真つきで・探しもの', car: '給油と燃費・車検・オイル交換', repairs: '業者・費用・連絡先と保証', timelog: '何に何時間使ったかを計る', decide: '候補を点数で比べて決める',
    habits: '続いた日数と週の目標', health: '体重・睡眠・歩数・水・気分', meds: '飲み忘れの防止と残りの数', meals: '栄養のバランス', cycle: '生理などの次の予定日', checkup: '健康診断の数値を前回とくらべる', workout: '週150分の運動の目標', sleep: '寝た時刻・起きた時刻', mind: '呼吸ガイド・瞑想・目の休憩', vitals: '血圧・脈拍・体温の推移とCSV', symptoms: '頭痛などの強さと、出やすいきっかけ', clinic: '聞きたいこと・言われたこと・次の受診', quit: 'やめた日数・浮いたお金', lifts: '種目ごとの重さと回数の伸び',
    budget: '収入と支出・カテゴリ別の予算', subs: 'サブスク・固定費', income: '給料・年金・手当', assets: '口座・証券の残高の推移', savings: '目標までのペース', loans: '分割払いの残り回数', wish: '買う前に考える期間つき', split: '立て替えの精算', points: '寄付の上限とポイントの期限', poikatsu: 'キャンペーンの管理', allowance: '人ごとの残高', medical: '病院代・薬代を年ごとに集計', exchange: '外貨と円の換算', utility: '電気・ガス・水道の使用量と去年との差', shift: '勤務時間と時給から給料の見込み', loansim: '毎月の返済額・利息・繰上げ返済の効果', future: '何年後にいくらあるか、足りなくなる年', challenge: '52週・365日・500円玉貯金',
    shop: '買うもののチェックリスト', stock: '日用品の残り・バーコード', fridge: '賞味期限と使い切り', mealprep: '食べきる順に並ぶ', recipes: '作り方と1週間の献立', bousai: '水・食料の必要量と期限', prices: '最安値とお店・100gあたりで比較', parcels: '注文したものの到着予定と追跡', belongings: '家電などの型番・購入日・保証書の期限', shops: '行きたいお店・行ったお店の感想', closet: '服の写真・着た回数・今日のコーデ',
    notes: 'メモと日記・写真', media: '感想と「観たい」のリスト', cards: '忘れかけたころに出題', til: '学んだことを1行で', quotes: '好きな言葉', bucket: 'いつか体験したいこと', phrase: '語学・読み上げつき', practice: '楽器・語学・資格の練習時間', goals: '数字で進み具合を見る', family: 'サイズ・アレルギー・予防接種', emergency: '緊急連絡先・持病・血液型', people: '好きなもの・前に話したこと・最後に会った日', gifts: 'あげたもの・もらったもの・お返し', shugi: '包んだ金額・いただいた金額・半返しの目安', nenga: '出した人・届いた人を年ごとに', lend: '本や道具を貸した・借りた', study: '試験までの1日の量と遅れ', sketch: '指やペンで描く図・地図・絵', voice: 'その場で録音して残す', mindmap: '考えを枝分かれさせて整理', brain: '計算・数字の記憶・色と文字', typing: 'ローマ字・英語を60秒で',
  };
  // 何も選んでいないときのピン。新しい機能はここに足さなければ、一覧にだけ出る
  const DEFAULT_PINS = ['today', 'tools', 'anniv', 'expiry', 'trips', 'chores', 'garbage', 'health', 'meds', 'sleep', 'subs', 'savings', 'wish', 'stock', 'fridge', 'recipes', 'media', 'cards', 'goals'];

  let mem = null; // 保存できない環境でも、この画面の間は効くように
  const pins = () => { const p = mem || (readStore(UI_KEY, {}) || {}).pins; return Array.isArray(p) ? p : DEFAULT_PINS; };
  const isMain = (page) => Pages.groupOf(page) === page; // 各タブの最初のページ（いつもバーに出す）
  const isPinned = (page) => isMain(page) || pins().includes(page);
  function save(next) {
    mem = next;
    const ui = { ...(readStore(UI_KEY, {}) || {}) };
    if (next) ui.pins = next; else delete ui.pins;
    writeStore(UI_KEY, ui);
  }
  function toggle(page) {
    if (isMain(page)) return;
    save(isPinned(page) ? pins().filter((p) => p !== page) : [...pins(), page]);
  }

  const norm = foldText; // ひらがな・カタカナなどの違いを気にしない（crud.js）

  root.innerHTML = `
    <div class="list-head"><h2>すべての機能</h2><button type="button" class="ghost mini" id="dir-reset">ピンを最初の状態に戻す</button></div>
    <input type="search" id="dir-q" placeholder="機能をさがす（例：電卓、誕生日）" aria-label="機能をさがす" autocomplete="off" />
    <p class="note">ピンを押したものだけが、各タブの切り替えバーに出ます。外しても記録は消えず、ここからいつでも開けます。</p>
    <div id="dir-list"></div>`;
  const q = $('#dir-q');

  function render() {
    const words = norm(q.value).split(/\s+/).filter(Boolean);
    const hit = (g, [p, label]) => { const s = norm(`${GROUP_NAMES[g]} ${label} ${DESC[p] || ''}`); return words.every((w) => s.includes(w)); };
    const groups = Object.entries(Pages.nav.GROUPS).filter(([g]) => Pages.features.enabled(g));
    const off = Object.keys(Pages.nav.GROUPS).filter((g) => !Pages.features.enabled(g));
    const html = groups.map(([g, ps]) => {
      const list = ps.filter((x) => x[0] !== 'all' && hit(g, x));
      return list.length ? `<section class="dir-group" data-group="${g}" aria-labelledby="dir-h-${g}"><h3 id="dir-h-${g}">${GROUP_NAMES[g]}</h3><ul class="dir-items">${list.map(([p, label, icon]) => `<li>
          <a href="#${p}">${lineIcon(icon)}<span><b>${label}</b><small>${DESC[p] || ''}</small></span></a>
          ${isMain(p) ? '<span class="dir-fixed">いつも表示</span>' : `<button type="button" class="dir-pin" data-pin="${p}" aria-pressed="${isPinned(p)}" aria-label="${label}をピン留め" title="${isPinned(p) ? 'ピンを外す' : 'ピン留めする'}">${lineIcon('pushpin')}</button>`}</li>`).join('')}</ul></section>` : '';
    }).join('');
    $('#dir-list').innerHTML = (html || '<p class="empty">見つかりませんでした。記録の中身は、上の「検索・追加」でさがせます。</p>')
      + (off.length ? `<p class="note">${off.map((g) => GROUP_NAMES[g]).join('・')}は「使う機能」でオフになっています（設定で変えられます）。</p>` : '');
    $('#dir-reset').hidden = pins() === DEFAULT_PINS;
  }
  q.addEventListener('input', render);
  $('#dir-list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pin]');
    if (!b) return;
    const page = b.dataset.pin;
    toggle(page);
    render();
    Pages.nav.renderBar();
    document.querySelector(`[data-pin="${page}"]`)?.focus({ preventScroll: true }); // 描き直してもキーボードの位置を保つ
  });
  $('#dir-reset').addEventListener('click', () => {
    const before = pins();
    save(null);
    render();
    Pages.nav.renderBar();
    toast('ピンを最初の状態に戻しました', { label: '元に戻す', run: () => { save(before); render(); Pages.nav.renderBar(); } });
  });

  Pages.all = {
    render, isPinned, toggle, DESC,
    resetPins: () => save(null),
    // 開くたびに検索を空にする。ほかのタブから来たときは、そのタブの機能が見える位置へ
    enter: (group) => {
      q.value = '';
      render();
      const sec = group && group !== 'home' && document.querySelector(`.dir-group[data-group="${group}"]`);
      if (sec) sec.scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0);
    },
  };
})();
