'use strict';

// ===================== 学び・趣味：今日の学び・名言・体験リスト・1日1フレーズ・練習ログ =====================
(() => {
  const sum = (xs, f) => xs.reduce((a, x) => a + (Number(f(x)) || 0), 0);
  const stats = (cells) => `<div class="stats-row">${cells.map(([l, v, sub]) => `<div><small>${l}</small><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`).join('')}</div>`;
  // 日付から毎日変わる番号（同じ日は同じものが出る）
  const dayIndex = (n, salt = 0) => (n ? (Math.floor(today().getTime() / 86400000) + salt) % n : 0);
  const streakOf = (dates) => {
    const set = new Set(dates);
    let n = 0;
    for (let d = set.has(toISO(today())) ? today() : addDays(today(), -1); set.has(toISO(d)); d = addDays(d, -1)) n++;
    return n;
  };

  // ---------------- 💡 今日の学び（TIL） ----------------
  const til = crudPage({
    key: 'kurashi-til-v1',
    page: 'til',
    title: '今日の学び（TIL）',
    intro: '「今日知ったこと」を1行で。続けると、自分だけの小さな百科事典になります。',
    fields: [
      { name: 'text', label: '今日知ったこと', type: 'textarea', rows: 2, required: true, placeholder: '例：ジャガイモは水から茹でると煮崩れしにくい' },
      { name: 'tags', label: 'タグ（任意・空白区切り）', placeholder: '例：料理 科学' },
      { name: 'source', label: 'どこで知った（任意）', placeholder: '例：本・ニュース・友だち' },
      { name: 'date', label: '日付', type: 'date', value: () => toISO(today()) },
    ],
    sort: (a, b) => (b.date || '').localeCompare(a.date || '') || b.created - a.created,
    row: (x) => ({
      main: esc(x.text),
      sub: `${fmtDate(parseDate(x.date))}${x.tags ? `・${x.tags.split(/\s+/).filter(Boolean).map((t) => `#${esc(t)}`).join(' ')}` : ''}${x.source ? `・${esc(x.source)}` : ''}`,
    }),
    summary: (items) => {
      if (!items.length) return '';
      const m = toISO(today()).slice(0, 7);
      const old = items.filter((x) => x.date <= toISO(addDays(today(), -30)));
      const back = old.length ? old[dayIndex(old.length, 7)] : null;
      return stats([['これまで', `${items.length}個`], ['今月', `${items.filter((x) => (x.date || '').startsWith(m)).length}個`], ['連続', `${streakOf(items.map((x) => x.date))}日`]])
        + (back ? `<p class="til-back">🔁 <b>${fmtDate(parseDate(back.date))}に学んだこと</b>：${esc(back.text)}</p>` : '');
    },
    addLabel: '記録',
    listTitle: '学んだこと',
    emptyText: 'まだありません。',
  });
  Object.assign(Pages.til, { streak: () => streakOf(til.all().map((x) => x.date)) });

  // ---------------- 💬 名言・好きな言葉 ----------------
  const PROVERBS = [
    ['継続は力なり', 'ことわざ'], ['千里の道も一歩から', 'ことわざ'], ['急がば回れ', 'ことわざ'], ['七転び八起き', 'ことわざ'],
    ['笑う門には福来る', 'ことわざ'], ['塵も積もれば山となる', 'ことわざ'], ['石の上にも三年', 'ことわざ'], ['明日は明日の風が吹く', 'ことわざ'],
  ];
  const quotes = crudPage({
    key: 'kurashi-quotes-v1',
    page: 'quotes',
    title: '名言・好きな言葉',
    intro: '心に残った言葉を集めておくと、毎日ひとつずつ「今日のことば」として表示します。',
    fields: [
      { name: 'text', label: 'ことば', type: 'textarea', rows: 2, required: true },
      { name: 'author', label: 'だれの（任意）', placeholder: '例：祖母・本の題名' },
      { name: 'fav', label: 'お気に入り（よく出す）', type: 'checkbox' },
    ],
    sort: (a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || b.created - a.created,
    row: (x) => ({ main: `${x.fav ? '⭐ ' : ''}「${esc(x.text)}」`, sub: x.author ? `— ${esc(x.author)}` : '' }),
    summary: (items) => {
      const q = todayQuote(items);
      const have = new Set(items.map((x) => x.text));
      const left = PROVERBS.filter(([t]) => !have.has(t));
      return (q ? `<blockquote class="quote-card">「${esc(q.text)}」${q.author ? `<cite>— ${esc(q.author)}</cite>` : ''}</blockquote>` : '')
        + (left.length && items.length < 5 ? `<p class="chips"><span class="quick-title">ことわざから追加：</span>${left.slice(0, 4).map(([t]) => `<button type="button" class="chip mini-chip" data-proverb="${esc(t)}">${esc(t)}</button>`).join('')}</p>` : '');
    },
    addLabel: '追加',
    listTitle: '集めたことば',
    emptyText: 'まだありません。',
  });
  // お気に入りは2回分の重みで選ぶ
  function todayQuote(items = quotes.all()) {
    const pool = items.flatMap((x) => (x.fav ? [x, x] : [x]));
    return pool.length ? pool[dayIndex(pool.length, 3)] : null;
  }
  document.querySelector('.page[data-page="quotes"]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-proverb]');
    if (!b) return;
    quotes.add({ text: b.dataset.proverb, author: 'ことわざ', fav: false });
    quotes.render();
  });
  Object.assign(Pages.quotes, { today: () => todayQuote() });

  // ---------------- 🌈 体験ウィッシュリスト ----------------
  const CATS = ['旅行', '食べる', '学ぶ', '挑戦', '人と', '見る・聴く', 'つくる', 'その他'];
  const bucket = crudPage({
    key: 'kurashi-bucket-v1',
    page: 'bucket',
    title: 'いつかやりたいこと',
    intro: '「いつか行きたい・やってみたい」体験のリスト。かなえたら、思い出として残ります。',
    fields: [
      { name: 'title', label: 'やりたいこと', required: true, placeholder: '例：オーロラを見る' },
      { name: 'cat', label: '種類', type: 'select', options: CATS },
      { name: 'year', label: 'いつまでに（年・任意）', type: 'number', min: 2000, step: 1 },
      { name: 'done', label: 'かなえた日', type: 'date' },
      { name: 'memo', label: 'メモ・思い出', type: 'textarea', rows: 2 },
    ],
    sort: (a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (a.year || 9999) - (b.year || 9999) || (b.done || '').localeCompare(a.done || ''),
    row: (x) => ({
      main: `${x.done ? '✅' : '⬜'} <b>${esc(x.title)}</b>`,
      sub: `${esc(x.cat || '')}${x.year && !x.done ? `・${x.year}年までに` : ''}${x.done ? `・${fmtDate(parseDate(x.done))} にかなえた` : ''}${x.memo ? `・${esc(x.memo)}` : ''}`,
      cls: x.done ? 'done-ok' : x.year && x.year < today().getFullYear() ? 'soon' : '',
    }),
    actions: [{ id: 'done', label: '🎉 かなえた', show: (x) => !x.done, run: (x) => { x.done = toISO(today()); toast(`🎉 「${x.title}」をかなえました！ メモに思い出を残しておきましょう`); } }],
    summary: (items) => {
      if (!items.length) return '';
      const done = items.filter((x) => x.done);
      const y = String(today().getFullYear());
      return stats([['かなえた', `${done.length} / ${items.length}`], [`${y}年にかなえた`, `${done.filter((x) => x.done.startsWith(y)).length}個`], ['今年までの目標', `${items.filter((x) => !x.done && x.year && x.year <= Number(y)).length}個`]])
        + `<span class="meter"><span style="width:${Math.round((done.length / items.length) * 100)}%"></span></span>`;
    },
    addLabel: '追加',
    listTitle: 'リスト',
    emptyText: 'まだありません。',
    defaults: () => ({ cat: '旅行' }),
  });
  Object.assign(Pages.bucket, { doneCount: () => bucket.all().filter((x) => x.done).length });

  // ---------------- 🗣️ 1日1フレーズ ----------------
  const phrase = crudPage({
    key: 'kurashi-phrase-v1',
    page: 'phrase',
    title: '1日1フレーズ',
    intro: '覚えたい外国語のフレーズを登録すると、毎日ひとつ出題します。「覚えた」にしたものは出なくなります。',
    fields: [
      { name: 'phrase', label: 'フレーズ', required: true, placeholder: "例：It's up to you." },
      { name: 'meaning', label: '意味', required: true, placeholder: '例：あなたしだいです' },
      { name: 'lang', label: '言語', type: 'select', options: ['英語', '中国語', '韓国語', 'スペイン語', 'フランス語', 'その他'] },
      { name: 'example', label: '例文・メモ（任意）', wide: true },
    ],
    sort: (a, b) => (a.learned ? 1 : 0) - (b.learned ? 1 : 0) || b.created - a.created,
    row: (x) => ({ main: `${x.learned ? '✅ ' : ''}<b lang="${x.lang === '英語' ? 'en' : ''}">${esc(x.phrase)}</b>`, sub: `${esc(x.meaning)}・${esc(x.lang || '')}${x.example ? `・${esc(x.example)}` : ''}`, cls: x.learned ? 'done-ok' : '' }),
    actions: [
      { id: 'learned', label: '✔ 覚えた', show: (x) => !x.learned, run: (x) => { x.learned = toISO(today()); } },
      { id: 'again', label: 'もう一度', show: (x) => !!x.learned, run: (x) => { x.learned = ''; } },
      { id: 'say', label: '🔊 聞く', show: () => 'speechSynthesis' in window, run: (x) => speak(x) },
    ],
    summary: (items) => {
      const p = todayPhrase(items);
      if (!p) return items.length ? '<p>🎉 登録したフレーズはすべて覚えました</p>' : '';
      return `<div class="phrase-card"><small>今日のフレーズ</small><b>${esc(p.phrase)}</b>
        <details><summary>意味を見る</summary><p>${esc(p.meaning)}${p.example ? `<br><span class="note">${esc(p.example)}</span>` : ''}</p></details>
        <div class="dlg-actions">${'speechSynthesis' in window ? `<button type="button" class="ghost" data-say="${p.id}">${lineIcon('speaker')}聞く</button>` : ''}<button type="button" class="ghost" data-learned="${p.id}">${lineIcon('check')}覚えた</button></div></div>
        <p class="note">覚えた ${items.filter((x) => x.learned).length} / ${items.length}</p>`;
    },
    addLabel: '追加',
    listTitle: 'フレーズ',
    emptyText: 'まだありません。',
    defaults: () => ({ lang: '英語' }),
  });
  const LANGS = { 英語: 'en-US', 中国語: 'zh-CN', 韓国語: 'ko-KR', スペイン語: 'es-ES', フランス語: 'fr-FR' };
  function speak(x) {
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(x.phrase);
      if (LANGS[x.lang]) u.lang = LANGS[x.lang];
      u.rate = 0.9;
      speechSynthesis.speak(u);
    } catch { toast('読み上げできませんでした'); }
  }
  function todayPhrase(items = phrase.all()) {
    const pool = items.filter((x) => !x.learned).sort((a, b) => a.created - b.created);
    return pool.length ? pool[dayIndex(pool.length, 11)] : null;
  }
  document.querySelector('.page[data-page="phrase"]').addEventListener('click', (e) => {
    const s = e.target.closest('[data-say]');
    if (s) { const x = phrase.find(s.dataset.say); if (x) speak(x); return; }
    const l = e.target.closest('[data-learned]');
    if (l) { const x = phrase.find(l.dataset.learned); if (x) { x.learned = toISO(today()); phrase.save(); toast(`✔ 「${x.phrase}」を覚えました`); phrase.render(); } }
  });
  Object.assign(Pages.phrase, { today: () => todayPhrase() });

  // ---------------- 🎸 練習ログ ----------------
  const practice = crudPage({
    key: 'kurashi-practice-v1',
    page: 'practice',
    title: '練習ログ',
    intro: '楽器・スポーツ・語学・資格など、練習した時間を記録。積み上がった時間が自信になります。',
    fields: [
      { name: 'skill', label: 'なにを', required: true, placeholder: '例：ギター・英会話・簿記' },
      { name: 'minutes', label: '時間（分）', type: 'number', min: 1, step: 1, required: true, value: 30 },
      { name: 'date', label: '日付', type: 'date', value: () => toISO(today()) },
      { name: 'memo', label: 'やったこと（任意）', placeholder: '例：Fコードの練習', wide: true },
    ],
    sort: (a, b) => (b.date || '').localeCompare(a.date || '') || b.created - a.created,
    row: (x) => ({ main: `<b>${esc(x.skill)}</b> ${x.minutes}分`, sub: `${fmtDate(parseDate(x.date))}${x.memo ? `・${esc(x.memo)}` : ''}` }),
    summary: (items) => {
      if (!items.length) return '';
      const skills = [...new Set(items.map((x) => x.skill))];
      const from = toISO(addDays(today(), -6));
      return `<div class="kind-bars list">${skills.map((s) => {
        const mine = items.filter((x) => x.skill === s);
        const total = sum(mine, (x) => x.minutes);
        const week = sum(mine.filter((x) => x.date >= from), (x) => x.minutes);
        return `<div><span>${esc(s)}</span><span class="note">合計 <b>${Math.floor(total / 60)}時間${total % 60 ? `${total % 60}分` : ''}</b>・この7日 ${week}分・連続${streakOf(mine.map((x) => x.date))}日</span></div>`;
      }).join('')}</div>`;
    },
    addLabel: '記録',
    listTitle: '記録',
    emptyText: 'まだありません。',
    defaults: () => { const last = (readStore('kurashi-practice-v1', []) || []).at?.(-1); return { date: toISO(today()), skill: last?.skill || '', minutes: last?.minutes || 30 }; },
  });
  Object.assign(Pages.practice, { total: (skill) => sum(practice.all().filter((x) => !skill || x.skill === skill), (x) => x.minutes) });
})();
