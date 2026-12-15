'use strict';

// ===================== 人づきあい：人のメモ・贈り物・ご祝儀と香典・年賀状・貸し借り・お店リスト =====================
(() => {
  const isoNow = () => toISO(today());
  const dateText = (iso) => { const d = parseDate(iso); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };
  const left = (iso) => daysBetween(today(), parseDate(iso));
  // 「佐藤さん」と登録した人に「さん」を重ねない
  const san = (name) => (/(さん|様|さま|くん|君|ちゃん|先生|氏)$/.test(String(name).trim()) ? name : `${name}さん`);
  const same = (a, b) => foldText(a).trim() === foldText(b).trim();
  // 名前の入力候補：人のメモ・贈り物・ご祝儀・貸し借りに出てくる人をまとめて出す
  const peopleNames = () => ['people', 'gifts', 'shugi', 'lend', 'nenga'].flatMap((p) => (Pages[p]?.all() || []).map((x) => x.name || x.person));
  const personField = (label = '相手') => ({ name: 'person', label, required: true, suggest: () => peopleNames() });

  // ---------------- 人のメモ ----------------
  const ago = (iso) => { const d = -left(iso); return d <= 0 ? '今日' : d < 31 ? `${d}日前` : d < 365 ? `${Math.floor(d / 30)}か月前` : `${Math.floor(d / 365)}年前`; };
  const historyOf = (name) => ['gifts', 'shugi', 'lend'].reduce((n, p) => n + Pages[p].all().filter((x) => same(x.person, name)).length, 0);
  const LONG = 180; // これより長く会っていない人を「しばらく会っていない」とする
  crudPage({
    key: 'kurashi-people-v1',
    page: 'people',
    title: '人のメモ',
    intro: '好きなもの・苦手なもの・前に話したことを残しておくと、次に会うときや贈り物を選ぶときに役立ちます。',
    fields: [
      { name: 'name', label: '名前', required: true, placeholder: '例：山田さん' },
      { name: 'relation', label: '間柄（任意）', placeholder: '例：会社・大学の友だち', suggest: (xs) => xs.map((x) => x.relation) },
      { name: 'likes', label: '好きなもの（任意）', placeholder: '例：甘いもの・コーヒー' },
      { name: 'dislikes', label: '苦手・アレルギー（任意）', placeholder: '例：お酒は飲まない' },
      { name: 'met', label: '最後に会った日（任意）', type: 'date' },
      { name: 'talk', label: '前に話したこと（任意）', type: 'textarea', rows: 3, placeholder: '例：春に引っ越す予定・お子さんが受験' },
    ],
    find: { icon: '🙂', label: '人のメモ', text: (x) => `${x.name} ${x.relation || ''} ${x.likes || ''} ${x.dislikes || ''} ${x.talk || ''}`, title: (x) => x.name, sub: (x) => [x.relation, x.likes].filter(Boolean).join('・') },
    sort: (a, b) => a.name.localeCompare(b.name, 'ja'),
    row: (x) => {
      const n = historyOf(x.name);
      return {
        main: `<b>${esc(x.name)}</b>`,
        sub: [esc(x.relation || ''), x.likes ? `好き：${esc(x.likes)}` : '', x.dislikes ? `苦手：${esc(x.dislikes)}` : '', n ? `贈り物などの記録 ${n}件` : ''].filter(Boolean).join('・') + (x.talk ? `<br>${esc(x.talk)}` : ''),
        right: x.met ? `<small>会ったのは<br>${ago(x.met)}</small>` : '',
      };
    },
    actions: [{ id: 'met', label: '今日会った', show: (x) => x.met !== isoNow(), run: (x) => { x.met = isoNow(); toast(`${san(x.name)}と会った日を今日にしました`); } }],
    summary: (items) => {
      const long = items.filter((x) => x.met && -left(x.met) >= LONG);
      return long.length ? `<p>しばらく会っていない人：${long.map((x) => esc(x.name)).join('、')}</p>` : '';
    },
    listTitle: '人',
  });

  // ---------------- 贈り物の記録 ----------------
  const OCCASIONS = ['誕生日', 'お中元', 'お歳暮', '結婚祝い', '出産祝い', '入学・就職祝い', 'お見舞い', '手土産', 'お土産', 'クリスマス', 'その他'];
  const RETURN_AFTER = 7; // もらってから何日たったら「お返しがまだ」と出すか
  const needsReturn = (x) => x.dir === 'もらった' && x.needReturn && !x.returned;
  crudPage({
    key: 'kurashi-gifts-v1',
    page: 'gifts',
    title: '贈り物の記録',
    intro: 'あげたもの・もらったものを残しておくと、同じものを贈るのを防げます。お返しが必要なものは、済むまで知らせます。',
    fields: [
      { name: 'dir', label: 'あげた・もらった', type: 'select', options: ['あげた', 'もらった'] },
      personField(),
      { name: 'item', label: '品物', required: true, placeholder: '例：焼き菓子' },
      { name: 'occasion', label: 'きっかけ', type: 'select', options: OCCASIONS },
      { name: 'date', label: '日付', type: 'date', required: true },
      { name: 'amount', label: '金額（円・任意）', type: 'number', min: 0, step: 1 },
      { name: 'memo', label: 'メモ（任意）', placeholder: '例：とても喜んでくれた' },
      { name: 'needReturn', label: 'お返しが必要（もらったとき）', type: 'checkbox' },
      { name: 'returned', label: 'お返し済み', type: 'checkbox' },
    ],
    defaults: () => ({ date: isoNow() }),
    find: { icon: '🎁', label: '贈り物', text: (x) => `${x.person} ${x.item} ${x.occasion} ${x.memo || ''}`, title: (x) => `${x.item}（${x.person}）`, sub: (x) => `${x.dir}・${dateText(x.date)}` },
    sort: (a, b) => needsReturn(b) - needsReturn(a) || b.date.localeCompare(a.date),
    row: (x) => ({
      main: `<b>${esc(x.item)}</b>`,
      sub: [`${esc(x.person)}${x.dir === 'あげた' ? 'に' : 'から'}${x.dir}`, esc(x.occasion), x.amount ? yen(x.amount) : '', needsReturn(x) ? '<b class="up">お返しがまだ</b>' : x.returned ? 'お返し済み' : '', esc(x.memo || '')].filter(Boolean).join('・'),
      right: dateText(x.date),
      cls: needsReturn(x) && -left(x.date) >= RETURN_AFTER ? 'soon' : '',
    }),
    actions: [{ id: 'ret', label: `${lineIcon('check')}お返しした`, show: needsReturn, run: (x) => { x.returned = true; toast('お返し済みにしました'); } }],
    summary: (items) => {
      const n = items.filter(needsReturn).length;
      return n ? `<p><b class="up">お返しがまだ ${n}件</b></p>` : '';
    },
    listTitle: '記録',
  });

  // ---------------- ご祝儀・香典帳 ----------------
  const SHUGI_KINDS = ['結婚式', '出産', '香典', 'お見舞い', '入学・就職', '新築・引っ越し', 'その他'];
  const shugiReturn = (x) => x.dir === 'いただいた' && !x.returned;
  crudPage({
    key: 'kurashi-shugi-v1',
    page: 'shugi',
    title: 'ご祝儀・香典帳',
    intro: '包んだ金額・いただいた金額を残しておくと、次に包むときの目安や、お返しの準備に役立ちます。',
    fields: [
      { name: 'dir', label: '包んだ・いただいた', type: 'select', options: ['包んだ', 'いただいた'] },
      personField('相手（お名前）'),
      { name: 'kind', label: '種類', type: 'select', options: SHUGI_KINDS },
      { name: 'date', label: '日付', type: 'date', required: true },
      { name: 'amount', label: '金額（円）', type: 'number', min: 0, step: 1000, required: true },
      { name: 'memo', label: 'メモ（任意）', placeholder: '例：連名・品物も添えた' },
      { name: 'returned', label: 'お返し済み（いただいたとき）', type: 'checkbox' },
    ],
    defaults: () => ({ date: isoNow() }),
    find: { icon: '💌', label: 'ご祝儀・香典', text: (x) => `${x.person} ${x.kind} ${x.memo || ''}`, title: (x) => `${x.kind}（${x.person}）`, sub: (x) => `${x.dir}・${yen(x.amount)}` },
    sort: (a, b) => shugiReturn(b) - shugiReturn(a) || b.date.localeCompare(a.date),
    row: (x) => ({
      main: `<b>${esc(x.person)}</b>`,
      sub: [esc(x.kind), x.dir, shugiReturn(x) ? `<b class="up">お返しがまだ</b>（半返しなら ${yen(Math.round(x.amount / 2))}）` : x.dir === 'いただいた' ? 'お返し済み' : '', esc(x.memo || '')].filter(Boolean).join('・'),
      right: `${yen(x.amount)}<small>${dateText(x.date)}</small>`,
    }),
    actions: [{ id: 'ret', label: `${lineIcon('check')}お返しした`, show: shugiReturn, run: (x) => { x.returned = true; toast('お返し済みにしました'); } }],
    summary: (items) => {
      if (!items.length) return '';
      const year = isoNow().slice(0, 4);
      const sum = (d) => yen(items.filter((x) => x.dir === d && x.date.startsWith(year)).reduce((s, x) => s + (x.amount || 0), 0));
      return `<div class="stats-row"><div><small>今年 包んだ</small><b>${sum('包んだ')}</b></div><div><small>今年 いただいた</small><b>${sum('いただいた')}</b></div></div>`;
    },
    listTitle: '記録',
  });

  // ---------------- 年賀状 ----------------
  // 10月からは来年の年賀状として扱う
  const nengaYear = () => { const t = today(); return t.getFullYear() + (t.getMonth() >= 9 ? 1 : 0); };
  let shownYear = null;
  const yearsOf = () => [...new Set([nengaYear(), ...Pages.nenga.all().map((x) => Number(x.year))])].sort((a, b) => b - a);
  const ofYear = (y) => Pages.nenga.all().filter((x) => Number(x.year) === y);
  const nengaState = (x) => (x.mochu ? '喪中' : x.sent && x.got ? 'やりとり済み' : x.sent ? '出した' : x.got ? '届いた・まだ出していない' : 'まだ');
  crudPage({
    key: 'kurashi-nenga-v1',
    page: 'nenga',
    title: '年賀状',
    intro: '出す相手と、届いた人を年ごとに記録します。「去年の相手をコピー」で、毎年の名簿づくりが楽になります。',
    fields: [
      { name: 'year', label: '何年の年賀状', type: 'number', min: 2000, step: 1, required: true },
      { name: 'name', label: '相手', required: true, suggest: () => peopleNames() },
      { name: 'memo', label: 'メモ（任意）', placeholder: '例：住所が変わった' },
      { name: 'sent', label: '出した', type: 'checkbox' },
      { name: 'got', label: '届いた', type: 'checkbox' },
      { name: 'mochu', label: '喪中（今年は出さない）', type: 'checkbox' },
    ],
    defaults: () => ({ year: shownYear || nengaYear() }),
    find: { icon: '📮', label: '年賀状', text: (x) => `${x.name} ${x.year} ${x.memo || ''}`, title: (x) => `${x.name}（${x.year}年）`, sub: (x) => nengaState(x) },
    sort: (a, b) => Number(b.year) - Number(a.year) || a.name.localeCompare(b.name, 'ja'),
    row: (x) => ({
      main: `<b>${esc(x.name)}</b>`,
      sub: [`${x.year}年`, nengaState(x), esc(x.memo || '')].filter(Boolean).join('・'),
      right: '',
      cls: !x.sent && x.got && !x.mochu ? 'soon' : x.sent || x.mochu ? 'done-ok' : '',
    }),
    actions: [
      { id: 'sent', label: '出した', show: (x) => !x.sent && !x.mochu, run: (x) => { x.sent = true; } },
      { id: 'got', label: '届いた', show: (x) => !x.got, run: (x) => { x.got = true; } },
    ],
    summary: () => {
      const years = yearsOf();
      if (!years.includes(shownYear)) shownYear = years[0];
      const xs = ofYear(shownYear);
      const prev = ofYear(shownYear - 1);
      const reply = xs.filter((x) => x.got && !x.sent && !x.mochu);
      return `<p class="chips" role="group" aria-label="年を選ぶ">${years.map((y) => `<button type="button" class="chip mini-chip ${y === shownYear ? 'on' : ''}" data-ny="${y}" aria-pressed="${y === shownYear}">${y}年</button>`).join('')}</p>
        ${xs.length ? `<div class="stats-row"><div><small>${shownYear}年 出した</small><b>${xs.filter((x) => x.sent).length} / ${xs.filter((x) => !x.mochu).length}人</b></div><div><small>届いた</small><b>${xs.filter((x) => x.got).length}人</b></div></div>` : ''}
        ${reply.length ? `<p><b class="up">届いたけれど、まだ出していない人</b>：${reply.map((x) => esc(x.name)).join('、')}</p>` : ''}
        ${prev.length ? `<p><button type="button" class="ghost mini" id="ny-copy">${shownYear - 1}年の相手を${shownYear}年にコピー</button></p>` : ''}`;
    },
    visible: (x) => Number(x.year) === shownYear, // 一覧は選んだ年だけ
    emptyText: 'この年の相手はまだいません。上で追加するか、前の年からコピーしてください。',
    listTitle: '相手',
  });
  const nengaRoot = document.querySelector('.page[data-page="nenga"]');
  nengaRoot.addEventListener('click', (e) => {
    const y = e.target.closest('[data-ny]');
    if (y) { shownYear = Number(y.dataset.ny); Pages.nenga.render(); $(`[data-ny="${shownYear}"]`)?.focus({ preventScroll: true }); return; }
    if (e.target.closest('#ny-copy')) {
      const have = new Set(ofYear(shownYear).map((x) => foldText(x.name)));
      const add = ofYear(shownYear - 1).filter((x) => !have.has(foldText(x.name)));
      add.forEach((x) => Pages.nenga.add({ year: shownYear, name: x.name, memo: x.memo || '', sent: false, got: false, mochu: false }));
      toast(add.length ? `${add.length}人を${shownYear}年にコピーしました` : 'もう全員そろっています');
      Pages.nenga.render();
    }
  });

  // ---------------- 貸し借りメモ ----------------
  const lend = crudPage({
    key: 'kurashi-lend-v1',
    page: 'lend',
    title: '貸し借りメモ',
    intro: '本や道具など、貸したもの・借りたものを忘れないように。返す日を入れると、近づいたら知らせます。お金の立て替えは「割り勘」へ。',
    fields: [
      { name: 'dir', label: '貸した・借りた', type: 'select', options: ['貸した', '借りた'] },
      { name: 'item', label: 'もの', required: true, placeholder: '例：文庫本「〇〇」' },
      personField(),
      { name: 'date', label: '日付', type: 'date', required: true },
      { name: 'due', label: '返す日（任意）', type: 'date' },
      { name: 'memo', label: 'メモ（任意）' },
    ],
    defaults: () => ({ date: isoNow() }),
    find: { icon: '🤝', label: '貸し借り', text: (x) => `${x.item} ${x.person} ${x.memo || ''}`, title: (x) => x.item, sub: (x) => `${x.person}${x.dir === '貸した' ? 'に貸した' : 'から借りた'}` },
    sort: (a, b) => !!a.back - !!b.back || (a.due || '9999').localeCompare(b.due || '9999') || b.date.localeCompare(a.date),
    row: (x) => {
      const d = x.due && !x.back ? left(x.due) : null;
      return {
        main: `<b>${esc(x.item)}</b>`,
        sub: [`${esc(x.person)}${x.dir === '貸した' ? 'に貸した' : 'から借りた'}（${dateText(x.date)}）`, esc(x.memo || '')].filter(Boolean).join('・'),
        right: x.back ? `<small>${x.backAt ? `${dateText(x.backAt)} ` : ''}${x.dir === '貸した' ? '返ってきた' : '返した'}</small>` : d == null ? `<small>${ago(x.date)}から</small>` : `${fmtDate(parseDate(x.due))}<small>${d < 0 ? `${-d}日過ぎ` : d === 0 ? '今日まで' : `あと${d}日`}</small>`,
        cls: x.back ? 'done' : d != null && d < 0 ? 'over' : d != null && d <= 3 ? 'soon' : '',
      };
    },
    actions: [
      { id: 'back', label: `${lineIcon('check')}済んだ`, show: (x) => !x.back, run: (x) => { x.back = true; x.backAt = isoNow(); toast(x.dir === '貸した' ? '返ってきたことにしました' : '返したことにしました'); } },
      { id: 'undo', label: 'まだに戻す', show: (x) => x.back, run: (x) => { x.back = false; delete x.backAt; } },
    ],
    summary: (items) => {
      const open = items.filter((x) => !x.back);
      return items.length ? `<p>貸している ${open.filter((x) => x.dir === '貸した').length}件・借りている ${open.filter((x) => x.dir === '借りた').length}件</p>` : '';
    },
    listTitle: '記録',
  });

  // ---------------- お店リスト ----------------
  const shops = crudPage({
    key: 'kurashi-shops-v1',
    page: 'shops',
    title: 'お店リスト',
    intro: '行きたいお店と、行ったお店の感想を残します。迷ったら「今日どこ行く？」でおまかせ。',
    fields: [
      { name: 'name', label: 'お店の名前', required: true },
      { name: 'status', label: '状態', type: 'select', options: ['行きたい', '行った'] },
      { name: 'genre', label: 'ジャンル（任意）', placeholder: '例：ラーメン・カフェ', suggest: (xs) => xs.map((x) => x.genre) },
      { name: 'area', label: '場所（任意）', placeholder: '例：駅前', suggest: (xs) => xs.map((x) => x.area) },
      { name: 'rating', label: '評価（行ったとき）', type: 'select', options: [['', '—'], ['5', '★★★★★'], ['4', '★★★★'], ['3', '★★★'], ['2', '★★'], ['1', '★']] },
      { name: 'visited', label: '行った日（任意）', type: 'date' },
      { name: 'url', label: 'ページのアドレス（任意）', type: 'url', placeholder: 'https://', maxlength: 500 },
      { name: 'memo', label: '感想・メモ（任意）', type: 'textarea', rows: 2, placeholder: '例：カウンター席あり・〇〇がおいしかった' },
      { name: 'photos', label: '写真を追加', type: 'photos' },
    ],
    find: { icon: '🍽️', label: 'お店リスト', text: (x) => `${x.name} ${x.genre || ''} ${x.area || ''} ${x.memo || ''} ${x.status}`, title: (x) => x.name, sub: (x) => [x.status, x.genre, x.area].filter(Boolean).join('・') },
    sort: (a, b) => (a.status === '行った') - (b.status === '行った') || Number(b.rating || 0) - Number(a.rating || 0) || a.name.localeCompare(b.name, 'ja'),
    row: (x) => ({
      main: `<b>${esc(x.name)}</b>`,
      sub: [esc(x.genre || ''), esc(x.area || ''), /^https?:\/\//.test(x.url || '') ? `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">ページを開く</a>` : ''].filter(Boolean).join('・') + (x.memo ? `<br>${esc(x.memo)}` : ''),
      right: x.status === '行った' ? `${x.rating ? `<span aria-label="評価${x.rating}">${'★'.repeat(Number(x.rating))}</span>` : ''}<small>${x.visited ? dateText(x.visited) : '行った'}</small>` : '<small>行きたい</small>',
    }),
    actions: [{ id: 'went', label: '行った', show: (x) => x.status !== '行った', run: (x) => { x.status = '行った'; x.visited = isoNow(); toast('「行った」にしました。押すと評価と感想を書けます'); } }],
    summary: (items) => {
      const want = items.filter((x) => x.status !== '行った');
      return items.length ? `<p>行きたい ${want.length}軒・行った ${items.length - want.length}軒 ${want.length ? '<button type="button" class="ghost mini" id="shops-pick">今日どこ行く？</button>' : ''}</p><p id="shops-picked" role="status"></p>` : '';
    },
    listTitle: 'お店',
  });
  document.querySelector('.page[data-page="shops"]').addEventListener('click', (e) => {
    if (!e.target.closest('#shops-pick')) return;
    const want = shops.all().filter((x) => x.status !== '行った');
    const x = want[Math.floor(Math.random() * want.length)];
    $('#shops-picked').innerHTML = `今日は <b>${esc(x.name)}</b>${x.area ? `（${esc(x.area)}）` : ''} はどうですか？`;
  });

  // ---------------- ホームの「もうすぐ」・おすすめに出すもの ----------------
  Object.assign(Pages.lend, {
    soon: (within = 3) => lend.all().filter((x) => !x.back && x.due && left(x.due) <= within).map((x) => ({ id: x.id, icon: '🤝', name: x.item, text: `${x.item}を${x.dir === '貸した' ? `${san(x.person)}から返してもらう` : `${san(x.person)}に返す`}`, date: x.due, days: left(x.due), go: '#lend' })),
  });
  Pages.social = {
    nengaYear,
    // お返しがまだのもの（もらってから RETURN_AFTER 日たったもの）
    returnsDue: () => [...Pages.gifts.all().filter((x) => needsReturn(x) && -left(x.date) >= RETURN_AFTER), ...Pages.shugi.all().filter((x) => shugiReturn(x) && -left(x.date) >= RETURN_AFTER)],
    // 年賀状：12月は出していない人、1月前半は届いたのに出していない人
    nengaTodo: () => {
      const t = today();
      if (t.getMonth() === 11) return ofYear(t.getFullYear() + 1).filter((x) => !x.sent && !x.mochu);
      if (t.getMonth() === 0 && t.getDate() <= 15) return ofYear(t.getFullYear()).filter((x) => x.got && !x.sent && !x.mochu);
      return [];
    },
  };
})();
