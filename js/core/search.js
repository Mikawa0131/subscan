'use strict';

// ===================== 全体検索・コマンドパレット・音声入力 =====================
// Ctrl+K（Macは⌘K）か「/」、または上の🔍で開く。
// 文字を入れると ①その言葉から推測した「追加」 ②全機能のデータの検索結果 ③画面の移動 を並べる。
(() => {
  const dlg = $('#dlg-search');
  const input = $('#pal-input');
  const list = $('#pal-list');
  let items = [];
  let active = 0;

  const go = (hash) => { if (location.hash === hash) Pages.refresh(); else location.hash = hash; };
  const low = (s) => String(s || '').toLowerCase();
  const short = (s, n = 40) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
  const dLabel = (iso) => (iso ? fmtDate(parseDate(iso)) : '');

  // ---------- 画面移動・操作 ----------
  const NAV = [
    ['🏠', 'ホーム', () => go('#home')],
    ['🗂️', 'すべての機能（一覧・ピン留め）', () => go('#all')],
    ['📅', '予定', () => go('#events')],
    ['🎂', '記念日・誕生日', () => go('#anniv')],
    ['⏳', '期限（保証・書類など）', () => go('#expiry')],
    ['🎯', '貯金目標', () => go('#savings')],
    ['🛍️', '欲しいものリスト', () => go('#wish')],
    ['🧮', '割り勘・立て替え', () => go('#split')],
    ['🎁', 'ふるさと納税・ポイント', () => go('#points')],
    ['🩺', '体調・気分を記録', () => go('#health')],
    ['💊', 'お薬', () => go('#meds')],
    ['📚', '読書・映画ログ', () => go('#media')],
    ['🃏', '単語帳で復習', () => go('#cards')],
    ['🏁', '目標', () => go('#goals')],
    ['🧹', '家事・お手入れ', () => go('#chores')],
    ['🧳', '旅行・お出かけ', () => go('#trips')],
    ['👪', '家族・ペット', () => go('#family')],
    ['📋', '今日のまとめ', () => go('#today')],
    ['📖', '1年のまとめ', () => go('#yearly')],
    ['🆘', 'もしものときのカード', () => go('#emergency')],
    ['🗑️', 'ゴミ出しカレンダー', () => go('#garbage')],
    ['🧊', '冷蔵庫の中身・賞味期限', () => go('#fridge')],
    ['⛑️', '防災備蓄', () => go('#bousai')],
    ['🏦', 'ローン・分割払い', () => go('#loans')],
    ['🔎', 'あれどこ？（しまった場所）', () => go('#where')],
    ['🚗', '車・バイク（給油・燃費・車検）', () => go('#car')],
    ['🔧', '修理・工事の履歴', () => go('#repairs')],
    ['🏷️', '底値メモ（最安値・単価の比較）', () => go('#prices')],
    ['🚚', '届く荷物（到着予定・追跡）', () => go('#parcels')],
    ['📺', '持ち物台帳（型番・保証）', () => go('#belongings')],
    ['⚡', '光熱費（電気・ガス・水道）', () => go('#utility')],
    ['🙂', '人のメモ（好きなもの・前に話したこと）', () => go('#people')],
    ['🎁', '贈り物の記録（お返し）', () => go('#gifts')],
    ['💌', 'ご祝儀・香典帳', () => go('#shugi')],
    ['📮', '年賀状', () => go('#nenga')],
    ['🤝', '貸し借りメモ', () => go('#lend')],
    ['🍽️', 'お店リスト（行きたい・行った）', () => go('#shops')],
    ['💼', 'シフト・バイト代', () => go('#shift')],
    ['🏦', 'ローン返済の試算（繰上げ返済）', () => go('#loansim')],
    ['✏️', '手書きメモ', () => go('#sketch')],
    ['🎙️', '録音メモ（ボイスメモ）', () => go('#voice')],
    ['🧠', 'マインドマップ', () => go('#mindmap')],
    ['👕', 'クローゼット（服・コーデ）', () => go('#closet')],
    ['🧩', '脳トレ', () => go('#brain')],
    ['⌨️', 'タイピング練習', () => go('#typing')],
    ['🔭', '将来のお金の見通し', () => go('#future')],
    ['🐷', '貯金チャレンジ（52週・365日・500円玉）', () => go('#challenge')],
    ['🩺', '血圧・体温を記録', () => go('#vitals')],
    ['🤕', '症状の日記（頭痛・花粉症など）', () => go('#symptoms')],
    ['🏥', '通院の記録（聞きたいこと）', () => go('#clinic')],
    ['🚭', '禁煙・禁酒カウンター', () => go('#quit')],
    ['🏋️', '筋トレメニュー', () => go('#lifts')],
    ['⏱️', '時間の記録（何に何時間）', () => go('#timelog')],
    ['🗓️', '時間割', () => go('#timetable')],
    ['📚', '試験の学習計画', () => go('#study')],
    ['🌐', '世界時計・時差', () => go('#worldclock')],
    ['⚖️', '比較して決める表', () => go('#decide')],
    ['💴', '定期収入（給料・年金・手当）', () => go('#income')],
    ['📈', '資産の記録（口座・証券の残高と推移）', () => go('#assets')],
    ['🪙', 'ポイ活・キャンペーン管理', () => go('#poikatsu')],
    ['👛', 'お小遣い帳', () => go('#allowance')],
    ['🏥', '医療費控除の記録', () => go('#medical')],
    ['💱', '両替・為替レートのメモと換算', () => go('#exchange')],
    ['🍱', '作り置き（日持ち・食べきる順）', () => go('#mealprep')],
    ['🥗', '食事と水分の記録（栄養バランス）', () => go('#meals')],
    ['🪴', '植物の水やり・肥料', () => go('#plants')],
    ['👕', '洗濯表示・お手入れのメモ', () => go('#care')],
    ['🌸', '周期の記録（次の予定日）', () => go('#cycle')],
    ['🩺', '健康診断の結果', () => go('#checkup')],
    ['🏃', '運動ログ', () => go('#workout')],
    ['😴', '睡眠リズム', () => go('#sleep')],
    ['🧘', '呼吸・瞑想タイマーと目の休憩', () => go('#mind')],
    ['💡', '今日の学び（TIL）', () => go('#til')],
    ['💬', '名言・好きな言葉', () => go('#quotes')],
    ['🌈', 'いつかやりたいこと（体験リスト）', () => go('#bucket')],
    ['🗣️', '1日1フレーズ（語学）', () => go('#phrase')],
    ['🎸', '練習ログ（楽器・語学・資格）', () => go('#practice')],
    ['📊', '去年とくらべる', () => go('#lastyear')],
    ['📱', 'ミニ表示（今日だけをコンパクトに）', () => go('#mini')],
    ['⌨️', 'キーボードショートカット一覧', () => setTimeout(() => $('#dlg-keys').showModal(), 60)],
    ['🧮', '電卓・消費税・割引・割り勘の計算', () => { go('#tools'); Pages.tools.open('calc'); }],
    ['📏', '単位換算（長さ・重さ・坪・畳・大さじ・温度）', () => { go('#tools'); Pages.tools.open('unit'); }],
    ['⏱️', 'タイマー・ストップウォッチ', () => { go('#tools'); Pages.tools.open('timer'); }],
    ['🎲', 'くじ・ルーレット・サイコロ・グループ分け', () => { go('#tools'); Pages.tools.open('lotto'); }],
    ['🔢', 'カウンター', () => { go('#tools'); Pages.tools.open('counter'); }],
    ['🔳', 'QRコードを作る（Wi-Fi）', () => { go('#tools'); Pages.tools.open('qr'); }],
    ['🔑', 'パスワードを作る', () => { go('#tools'); Pages.tools.open('pass'); }],
    ['📆', '年齢・和暦・日数の計算', () => { go('#tools'); Pages.tools.open('date'); }],
    ['✅', 'ToDo', () => go('#todo')],
    ['🔥', '習慣', () => go('#habits')],
    ['📒', '家計簿', () => go('#budget')],
    ['💳', '支払い（サブスク・固定費）', () => go('#subs')],
    ['📝', 'メモ', () => go('#notes')],
    ['🛒', '買い物リスト', () => go('#shop')],
    ['📦', '在庫', () => go('#stock')],
    ['🍳', 'レシピ・献立', () => go('#recipes')],
    ['📔', '今日の日記を書く', () => { go('#notes'); Pages.notes.openDiary(); }],
    ['⚙️', '設定（テーマ・同期・バックアップ）', () => $('#btn-settings').click()],
    ['☁️', '今すぐ同期', () => Pages.sync.sync({ manual: true })],
    ['🔒', '今すぐロック', () => (Pages.lock.isOn() ? Pages.lock.lock() : toast('ロックは設定されていません（⚙️ 設定から設定できます）'))],
    ['💳', '支払いを追加', () => { go('#subs'); setTimeout(() => $('#btn-add').click(), 50); }],
  ].map(([icon, title, run]) => ({ icon, title, sub: '移動・操作', run, kind: 'nav' }));

  // ---------- 言葉から推測した「追加」 ----------
  function quickAdds(q) {
    const p = NLP.parse(q);
    const d = dLabel(p.date);
    const res = [];
    if (p.amount) {
      const cat = NLP.guessCategory(p.text);
      res.push({
        intent: 'expense', icon: '📒', title: `支出を記録：${p.title} ${yen(p.amount)}`, sub: `${cat}・${d || '今日'}`,
        run: () => {
          Pages.budget.addTx({ amount: p.amount, category: cat, memo: p.title, date: p.date || toISO(today()) });
          toast(`📒 ${p.title} ${yen(p.amount)} を記録しました`);
        },
      });
    }
    const RP = { daily: '毎日', weekly: '毎週', biweekly: '隔週', monthly: '毎月', yearly: '毎年' };
    const rp = p.repeat ? `🔁${RP[p.repeat]}・` : '';
    if (p.date || p.time || p.repeat) {
      res.push({
        intent: 'event', icon: '📅', title: `予定に追加：${p.title}`, sub: `${rp}${d || '今日'} ${p.time || '終日'}`,
        run: () => {
          const e = Pages.events.add({ title: p.title, date: p.date || toISO(today()), time: p.time, repeat: p.repeat });
          toast(`📅 ${dLabel(e.date)} ${p.time || ''} 「${p.title}」を追加しました${p.repeat ? `（${RP[p.repeat]}）` : ''}`);
        },
      });
    }
    // ToDoのくり返しは 毎日・毎週・毎月 のみ
    const todoRepeat = ['daily', 'weekly', 'monthly'].includes(p.repeat) ? p.repeat : '';
    res.push({
      intent: 'todo', icon: '✅', title: `ToDoに追加：${p.title}`, sub: `${todoRepeat ? rp : ''}${p.date ? `期限 ${d}` : '期限なし'}`,
      run: () => { Pages.todo.addFull({ title: p.title, due: p.date || (todoRepeat ? toISO(today()) : ''), repeat: todoRepeat }); toast(`✅ 「${p.title}」をToDoに追加しました${todoRepeat ? `（${RP[todoRepeat]}）` : ''}`); },
    });
    res.push({
      intent: 'shop', icon: '🛒', title: `買い物リストに追加：${p.title}`, sub: '「、」で区切ると複数まとめて追加',
      run: () => { p.title.split(/[、,，]/).forEach((x) => Pages.shopping.add(x)); toast(`🛒 「${p.title}」を買い物リストに追加しました`); },
    });
    res.push({
      intent: 'note', icon: '📝', title: `メモを作成：${p.title}`, sub: '',
      run: () => { go('#notes'); Pages.notes.create({ title: p.title }); },
    });
    // 推測した行き先をいちばん上に
    res.sort((a, b) => (b.intent === p.intent) - (a.intent === p.intent));
    // 日付・時刻・金額・「買う」などの手がかりがあるときだけ「追加」を最優先にする
    res.strong = !!(p.amount || p.date || p.time || p.repeat || p.intent === 'shop');
    return res;
  }

  // ---------- データの検索 ----------
  function searchData(q) {
    const words = low(q).split(/\s+/).filter(Boolean);
    const hit = (...fields) => { const h = low(fields.join(' ')); return words.every((w) => h.includes(w)); };
    const out = [];
    const push = (arr, n) => out.push(...arr.slice(0, n));

    push(Pages.todo.all().filter((t) => hit(t.title)).map((t) => ({
      icon: t.done ? '☑️' : '✅', title: t.title, sub: `ToDo${t.due ? `・期限 ${dLabel(t.due)}` : ''}${t.done ? '・完了' : ''}`,
      run: () => { Pages.todo.showAll(); go('#todo'); },
    })), 5);
    push(Pages.events.all().filter((e) => hit(e.title, e.place, e.memo)).sort((a, b) => b.date.localeCompare(a.date)).map((e) => {
      const next = Pages.events.nextOccurrence(e) || e.date;
      return {
        icon: e.kind === 'anniv' ? '🎂' : '📅', title: e.title,
        sub: `${e.kind === 'anniv' ? '記念日' : '予定'}・${e.repeat ? '次回 ' : ''}${dLabel(next)} ${Pages.events.timeText(e)}${e.repeat && e.kind !== 'anniv' ? `・🔁${Pages.events.REPEAT_LABEL[e.repeat]}` : ''}${e.place ? `・${e.place}` : ''}`,
        run: () => { go(e.kind === 'anniv' ? '#anniv' : '#events'); Pages.events.edit(e.id); },
      };
    }), 5);
    push(Pages.notes.all().filter((n) => hit(n.title, n.body, n.tags.join(' '))).sort((a, b) => b.updated - a.updated).map((n) => {
      const firstHit = n.body.split('\n').find((l) => low(l).includes(words[0])) || '';
      return {
        icon: n.diary ? '📔' : '📝', title: n.title || short(n.body, 30) || '無題', sub: `メモ・${short(firstHit)}`,
        run: () => { Pages.notes.open(n.id); go('#notes'); },
      };
    }), 5);
    push(Pages.budget.all().filter((t) => hit(t.memo, t.category)).sort((a, b) => b.date.localeCompare(a.date)).map((t) => ({
      icon: t.type === 'income' ? '💰' : '📒', title: `${t.memo || t.category} ${t.type === 'income' ? '+' : '−'}${yen(t.amount)}`,
      sub: `家計簿・${dLabel(t.date)}・${t.category}`,
      run: () => { Pages.budget.goto(t.date); go('#budget'); },
    })), 5);
    push(subs.filter((s) => hit(s.name, s.category, s.memo, s.payment)).map((s) => ({
      icon: '💳', title: s.name, sub: `支払い・${amt(s)}/${CYCLE_LABEL[s.cycle]}${s.active ? '' : '・停止中'}`,
      run: () => { go('#subs'); setTimeout(() => openEditor(s), 50); },
    })), 5);
    push(Pages.expiry.all().filter((x) => hit(x.name, x.cat, x.memo)).map((x) => ({
      icon: '⏳', title: x.name, sub: `期限・${dLabel(x.date)}・${x.cat}${x.done ? '・済み' : ''}`,
      run: () => { go('#expiry'); setTimeout(() => Pages.expiry.edit(x.id), 50); },
    })), 3);
    push(Pages.savings.all().filter((g) => hit(g.name)).map((g) => ({
      icon: g.emoji || '🎯', title: g.name, sub: `貯金目標・${yen(g.saved)} / ${yen(g.target)}`, run: () => go('#savings'),
    })), 3);
    push(Pages.media.all().filter((x) => hit(x.title, x.creator, x.review)).map((x) => ({
      icon: Pages.media.TYPES[x.type][0], title: x.title, sub: `読書・映画ログ${x.creator ? `・${x.creator}` : ''}${x.rating ? `・${'★'.repeat(x.rating)}` : ''}`,
      run: () => { go('#media'); setTimeout(() => Pages.media.edit(x.id), 50); },
    })), 4);
    push(Pages.trips.all().filter((x) => hit(x.title, x.place, x.memo)).map((x) => ({
      icon: '🧳', title: x.title, sub: `旅行・${dLabel(x.start)}〜${dLabel(x.end)}${x.place ? `・${x.place}` : ''}`, run: () => go('#trips'),
    })), 3);
    push(Pages.family.all().filter((p) => hit(p.name, p.allergy, p.memo, p.clinic, (p.records || []).map((r) => r.text).join(' '))).map((p) => ({
      icon: p.kind === 'pet' ? '🐾' : '🙂', title: p.name, sub: `家族・ペット${Pages.family.age(p) ? `・${Pages.family.age(p)}` : ''}${p.allergy ? `・⚠️${p.allergy}` : ''}`, run: () => go('#family'),
    })), 3);
    push(Pages.chores.all().filter((x) => hit(x.name)).map((x) => ({
      icon: '🧹', title: x.name, sub: `家事・${x.every}日ごと・${Pages.chores.left(x) <= 0 ? 'いまやると良い' : `あと${Pages.chores.left(x)}日`}`, run: () => go('#chores'),
    })), 3);
    push(Pages.goals.all().filter((g) => hit(g.title, g.why, g.krs.map((k) => k.title).join(' '))).map((g) => ({
      icon: '🏁', title: g.title, sub: `目標${g.done ? '・達成' : ''}`, run: () => go('#goals'),
    })), 3);
    push(Pages.habits.all().filter((h) => hit(h.name)).map((h) => ({
      icon: h.emoji || '🔥', title: h.name, sub: '習慣', run: () => go('#habits'),
    })), 3);
    push(Pages.shopping.items().filter((x) => hit(x.name)).map((x) => ({
      icon: '🛒', title: x.name, sub: `買い物リスト${x.done ? '・チェック済み' : ''}`,
      run: () => go('#shop'),
    })), 3);
    push(Pages.stock.all().filter((x) => hit(x.name, x.place)).map((x) => ({
      icon: '📦', title: x.name, sub: `在庫・残り ${x.qty}${x.unit || ''}${x.place ? `・${x.place}` : ''}`,
      run: () => go('#stock'),
    })), 3);
    push(Pages.recipes.all().filter((r) => hit(r.name, r.ingredients.join(' '), r.tags.join(' '))).map((r) => ({
      icon: '🍳', title: r.name, sub: `レシピ・${short(r.ingredients.join('、'))}`,
      run: () => { go('#recipes'); setTimeout(() => Pages.recipes.open(r.id), 50); },
    })), 5);
    // crudPage で find を書いた機能（あれどこ？・持ち物台帳など）
    const fw = foldText(q).split(/\s+/).filter(Boolean);
    for (const s of crudPage.searchables) {
      push(s.all().filter((x) => { const h = foldText(s.text(x)); return fw.every((w) => h.includes(w)); }).map((x) => ({
        icon: s.icon, title: s.title(x), sub: `${s.label}${s.sub(x) ? `・${short(s.sub(x))}` : ''}`,
        run: () => { go(`#${s.page}`); setTimeout(() => s.edit(x.id), 50); },
      })), 4);
    }
    return out;
  }

  // ---------- 表示 ----------
  function build() {
    const q = input.value.trim();
    if (!q) {
      items = NAV;
      items.forEach((it) => { it.best = false; it.firstData = false; });
    } else {
      const adds = quickAdds(q);
      const data = searchData(q);
      const nav = NAV.filter((n) => low(n.title).includes(low(q)));
      // 手がかりがあれば「推測した追加 → 検索結果 → …」、ただの言葉なら「検索結果 → 追加 …」
      items = adds.strong || !data.length
        ? [adds[0], ...data, ...nav, ...adds.slice(1)]
        : [...data, ...nav, ...adds];
      items.forEach((it) => { it.best = false; it.firstData = false; });
      items[0].best = true;
      if (data.length && items[0] !== data[0]) data[0].firstData = true;
    }
    active = 0;
    list.innerHTML = items.map((it, i) => `
      ${it.firstData ? '<li class="pal-sep">検索結果</li>' : ''}
      <li role="option" class="pal-item ${i === active ? 'active' : ''} ${it.best ? 'best' : ''}" data-i="${i}" aria-selected="${i === active}">
        <span class="pal-icon">${esc(it.icon)}</span>
        <span class="pal-text"><span class="pal-title">${esc(it.title)}</span>${it.sub ? `<span class="pal-sub">${esc(it.sub)}</span>` : ''}</span>
        ${it.best ? '<span class="pal-key">Enter</span>' : ''}
      </li>`).join('');
  }
  function setActive(i) {
    active = (i + items.length) % items.length;
    list.querySelectorAll('.pal-item').forEach((el) => {
      const on = Number(el.dataset.i) === active;
      el.classList.toggle('active', on);
      el.setAttribute('aria-selected', String(on));
      if (on) el.scrollIntoView({ block: 'nearest' });
    });
  }
  function runItem(i) {
    const it = items[i];
    if (!it) return;
    dlg.close();
    it.run();
    if (!it.kind) Pages.refresh();
  }

  function open(text = '') {
    input.value = text;
    build();
    if (!dlg.open) dlg.showModal();
    input.focus();
  }

  input.addEventListener('input', build);
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return; // 日本語変換中の Enter は無視
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); runItem(active); }
  });
  list.addEventListener('click', (e) => {
    const li = e.target.closest('.pal-item');
    if (li) runItem(Number(li.dataset.i));
  });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // 外側をクリックで閉じる
  $('#btn-search').addEventListener('click', () => open());

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); open(); return; }
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
    if (e.key === '/' && !typing && !document.querySelector('dialog[open]')) { e.preventDefault(); open(); }
  });

  // ---------- 音声入力 ----------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  function listen() {
    if (!SR) { toast('このブラウザは音声入力に対応していません'); return; }
    if (rec) { rec.stop(); return; }
    open();
    rec = new SR();
    rec.lang = 'ja-JP';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    $('#pal-mic').classList.add('listening');
    input.placeholder = '🎤 話してください…（例：明日10時に歯医者）';
    rec.onresult = (e) => {
      input.value = Array.from(e.results).map((r) => r[0].transcript).join('');
      build();
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('マイクの使用が許可されていません');
      else if (e.error !== 'no-speech' && e.error !== 'aborted') toast('音声を聞き取れませんでした');
    };
    rec.onend = () => {
      rec = null;
      $('#pal-mic').classList.remove('listening');
      input.placeholder = '検索・追加（例：明日10時 歯医者 / ランチ 1200円 / 牛乳買う）';
      input.focus();
    };
    rec.start();
  }
  $('#pal-mic').addEventListener('click', listen);
  $('#btn-voice').addEventListener('click', listen);
  if (!SR) { $('#pal-mic').hidden = true; $('#btn-voice').hidden = true; }

  Pages.search = { open, _parse: NLP.parse, _quickAdds: quickAdds };
})();
