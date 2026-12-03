'use strict';

// ===================== 食と暮らし：作り置き・食事と水分・植物の水やり・洗濯表示とお手入れ =====================
(() => {
  const sum = (xs, f) => xs.reduce((a, x) => a + (Number(f(x)) || 0), 0);
  const stats = (cells) => `<div class="stats-row">${cells.map(([l, v, sub]) => `<div><small>${l}</small><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`).join('')}</div>`;
  const leftLabel = (n) => (n < 0 ? `<b class="up">${-n}日過ぎ</b>` : n === 0 ? '<b class="up">今日まで</b>' : n === 1 ? '<b class="up">明日まで</b>' : `あと${n}日`);

  // ---------------- 🍱 作り置き ----------------
  // { name, made, keep(日), portions, place }
  const KEEP = { 冷蔵: 3, 冷凍: 30 };
  const prepLeft = (x) => daysBetween(today(), addDays(parseDate(x.made || toISO(today())), Number(x.keep) || KEEP[x.place] || 3));
  const prep = crudPage({
    key: 'kurashi-mealprep-v1',
    page: 'mealprep',
    title: '🍱 作り置き',
    intro: '作った日と日持ちを入れておくと、食べきる順番が分かります。1食ずつ減らせます。',
    fields: [
      { name: 'name', label: '料理', required: true, placeholder: '例：きんぴらごぼう' },
      { name: 'place', label: '保存', type: 'select', options: ['冷蔵', '冷凍'] },
      { name: 'made', label: '作った日', type: 'date', value: () => toISO(today()) },
      { name: 'keep', label: '日持ち（日）', type: 'number', min: 1, step: 1, value: 3 },
      { name: 'portions', label: '何食分', type: 'number', min: 1, step: 1, value: 4 },
    ],
    sort: (a, b) => prepLeft(a) - prepLeft(b),
    row: (x) => {
      const n = prepLeft(x);
      return { main: `<b>${esc(x.name)}</b>`, sub: `${esc(x.place || '')}・残り${x.portions ?? '?'}食・${x.made ? `${fmtDate(parseDate(x.made))}に作った` : ''}`, right: `<small>${leftLabel(n)}</small>`, cls: n < 0 ? 'over' : n <= 1 ? 'soon' : '' };
    },
    actions: [
      { id: 'eat', label: '🍽️ 1食たべた', run: (x, a) => { x.portions = Math.max(0, (Number(x.portions) || 1) - 1); if (!x.portions) { a.remove(x.id); toast(`「${x.name}」を食べきりました 🎉`); } } },
      { id: 'done', label: '✔ 食べきった', run: (x, a) => { a.remove(x.id); toast(`「${x.name}」を食べきりました`); } },
    ],
    summary: (items) => (items.length ? stats([['作り置き', `${items.length}品`], ['残り', `${sum(items, (x) => x.portions)}食`], ['早めに食べたい', `${items.filter((x) => prepLeft(x) <= 1).length}品`]]) : ''),
    addLabel: '入れる',
    listTitle: '食べきる順',
    emptyText: 'まだありません。週末にまとめて作ったら、ここに入れておきましょう。',
    defaults: () => ({ place: '冷蔵', made: toISO(today()), keep: 3, portions: 4 }),
  });
  // 保存場所を変えたら日持ちの目安も変える
  document.querySelector('#mealprep-form').elements.place.addEventListener('change', (e) => { e.target.form.elements.keep.value = KEEP[e.target.value]; });
  const prepSoon = () => prep.all().map((x) => ({ x, days: prepLeft(x) })).filter(({ days }) => days <= 1).sort((a, b) => a.days - b.days);
  Object.assign(Pages.mealprep, { left: prepLeft, soon: prepSoon });

  // ---------------- 🥗 食事と水分 ----------------
  // { date, meal, what, groups: ['主食','主菜',...], kcal }
  const GROUPS = [['主食', '🍚'], ['主菜', '🍖'], ['副菜', '🥦'], ['乳製品', '🥛'], ['果物', '🍎']];
  const MEALS = ['朝', '昼', '夜', '間食'];
  const WATER_GOAL = 8; // コップ8杯（約1.5〜2L）
  const dayMeals = (items, iso) => items.filter((x) => x.date === iso);
  const balance = (items, iso) => GROUPS.map(([g]) => [g, dayMeals(items, iso).filter((x) => (x.groups || []).includes(g)).length]);
  const meals = crudPage({
    key: 'kurashi-meals-v1',
    page: 'meals',
    title: '🥗 食事と水分',
    intro: '食べたものを、ざっくり記録。主食・主菜・副菜などがそろっているか、水分が足りているかが一目で分かります。',
    fields: [
      { name: 'date', label: '日付', type: 'date', value: () => toISO(today()) },
      { name: 'meal', label: 'いつ', type: 'select', options: MEALS },
      { name: 'what', label: '食べたもの', required: true, placeholder: '例：焼き魚定食' },
      { name: 'kcal', label: 'カロリー（任意）', type: 'number', min: 0, step: 1 },
      { name: 'groups', label: '入っていたもの', type: 'checks', options: GROUPS.map(([g, i]) => [g, `${i} ${g}`]), wide: true },
    ],
    sort: (a, b) => (b.date || '').localeCompare(a.date || '') || MEALS.indexOf(b.meal) - MEALS.indexOf(a.meal),
    row: (x) => ({
      main: `<b>${esc(x.what)}</b>`,
      sub: `${x.date ? fmtDate(parseDate(x.date)) : ''} ${esc(x.meal || '')}・${(x.groups || []).map((g) => (GROUPS.find(([n]) => n === g) || [, ''])[1]).join('') || '—'}`,
      right: x.kcal ? `<small>${Number(x.kcal).toLocaleString()}kcal</small>` : '',
    }),
    summary: (items) => {
      const t = toISO(today());
      const bal = balance(items, t);
      const water = Pages.health.day(t).water || 0;
      const kcal = sum(dayMeals(items, t), (x) => x.kcal);
      const lack = bal.filter(([, n]) => !n).map(([g]) => g);
      return `<div class="bal-row">${bal.map(([g, n]) => `<span class="bal ${n ? 'on' : ''}" title="${g}：${n}回">${GROUPS.find(([x]) => x === g)[1]}<small>${g}</small></span>`).join('')}</div>
        <p>${dayMeals(items, t).length ? (lack.length ? `今日まだ：${lack.join('・')}` : '✨ 今日はバランスよく食べられています') : '今日の食事はまだ記録がありません'}${kcal ? `　合計 約${kcal.toLocaleString()}kcal` : ''}</p>
        <div class="inline-add"><span>💧 水分 <b>${water}</b> / ${WATER_GOAL}杯</span><span class="meter thin" style="flex:1"><span style="width:${Math.min(100, (water / WATER_GOAL) * 100)}%"></span></span><button type="button" class="primary" data-water="1">＋1杯</button><button type="button" class="ghost" data-water="-1" aria-label="水を1杯減らす">−</button></div>`;
    },
    addLabel: '記録',
    listTitle: '記録',
    emptyText: 'まだありません。',
    defaults: () => {
      const h = new Date().getHours();
      return { date: toISO(today()), meal: h < 10 ? '朝' : h < 15 ? '昼' : h < 17 ? '間食' : '夜' };
    },
  });
  document.querySelector('.page[data-page="meals"]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-water]');
    if (!b) return;
    Pages.health.addWater(Number(b.dataset.water));
    meals.render();
  });
  Object.assign(Pages.meals, { balance: (iso = toISO(today())) => balance(meals.all(), iso), GROUPS });

  // ---------------- 🪴 植物の水やり ----------------
  // { name, place, every(日), last, fert(日・任意), lastFert }
  const waterLeft = (x) => (x.last ? (Number(x.every) || 7) - daysBetween(parseDate(x.last), today()) : 0);
  const fertLeft = (x) => (x.fert ? (x.lastFert ? Number(x.fert) - daysBetween(parseDate(x.lastFert), today()) : 0) : null);
  const plants = crudPage({
    key: 'kurashi-plants-v1',
    page: 'plants',
    title: '🪴 植物の水やり',
    intro: '水やりの間かくを入れておくと、そろそろの植物を教えてくれます。肥料の間かくも入れられます。',
    fields: [
      { name: 'name', label: '植物', required: true, placeholder: '例：パキラ' },
      { name: 'place', label: '置き場所', placeholder: '例：リビングの窓ぎわ' },
      { name: 'every', label: '水やり（◯日ごと）', type: 'number', min: 1, step: 1, value: 7 },
      { name: 'last', label: '前回の水やり', type: 'date' },
      { name: 'fert', label: '肥料（◯日ごと・任意）', type: 'number', min: 1, step: 1 },
      { name: 'lastFert', label: '前回の肥料', type: 'date' },
    ],
    sort: (a, b) => waterLeft(a) - waterLeft(b),
    row: (x) => {
      const n = waterLeft(x);
      const f = fertLeft(x);
      return {
        main: `<b>${esc(x.name)}</b>`,
        sub: `${x.every}日ごと${x.place ? `・${esc(x.place)}` : ''}${x.last ? `・前回 ${fmtDate(parseDate(x.last))}` : ''}${f != null && f <= 0 ? '・<b class="up">肥料の時期</b>' : ''}`,
        right: `<small>${!x.last ? '<b class="up">記録なし</b>' : n < 0 ? `<b class="up">${-n}日遅れ</b>` : n === 0 ? '<b class="up">今日</b>' : `あと${n}日`}</small>`,
        cls: n < 0 ? 'over' : n === 0 ? 'soon' : '',
      };
    },
    actions: [
      { id: 'water', label: '💧 水やりした', run: (x) => { x.last = toISO(today()); toast(`💧 「${x.name}」に水やりしました。次は ${fmtDate(addDays(today(), Number(x.every) || 7))}ごろ`); } },
      { id: 'fert', label: '🌱 肥料', show: (x) => fertLeft(x) != null && fertLeft(x) <= 0, run: (x) => { x.lastFert = toISO(today()); toast(`🌱 「${x.name}」に肥料をあげました`); } },
    ],
    summary: (items) => {
      const due = items.filter((x) => waterLeft(x) <= 0);
      return items.length ? `<p>${due.length ? `<b class="up">水やりの時期 ${due.length}鉢</b>：${due.map((x) => esc(x.name)).join('、')}　<button type="button" class="mini primary" data-water-all>まとめて水やりした</button>` : '✨ 水やりが必要な植物はありません'}</p>` : '';
    },
    addLabel: '追加',
    listTitle: '植物',
    emptyText: 'まだありません。',
  });
  document.querySelector('.page[data-page="plants"]').addEventListener('click', (e) => {
    if (!e.target.closest('[data-water-all]')) return;
    const due = plants.all().filter((x) => waterLeft(x) <= 0);
    due.forEach((x) => { x.last = toISO(today()); });
    plants.save();
    toast(`💧 ${due.length}鉢に水やりしました`);
    plants.render();
  });
  const plantsDue = () => plants.all().filter((x) => waterLeft(x) <= 0);
  function notifyPlants() {
    const list = plantsDue();
    if (list.length) notifyOnce(`plants|${toISO(today())}`, `🪴 水やりの時期 ${list.length}鉢`, list.slice(0, 5).map((x) => `・${x.name}`).join('\n'));
  }
  Object.assign(Pages.plants, {
    due: plantsDue,
    left: waterLeft,
    notify: notifyPlants,
    water: (id) => { const x = plants.find(id); if (x) { x.last = toISO(today()); plants.save(); } },
  });

  // ---------------- 👕 洗濯表示とお手入れ ----------------
  const CARE = [
    ['洗濯機OK', '🫧'], ['弱い洗濯機（ネット）', '🫧'], ['手洗い', '🤲'], ['家で洗えない', '🚫'], ['漂白剤NG', '⛔'], ['酸素系漂白剤のみ', '🟡'],
    ['乾燥機NG', '♨️'], ['つり干し', '👕'], ['平干し', '➖'], ['陰干し', '🌥️'], ['アイロン低温', '🔥'], ['アイロン中温', '🔥'], ['アイロンNG', '🚫'],
    ['ドライクリーニング', '🧥'], ['ウェットクリーニング', '💧'],
  ];
  const care = crudPage({
    key: 'kurashi-care-v1',
    page: 'care',
    title: '👕 洗濯表示・お手入れ',
    intro: 'タグを切ってしまっても大丈夫。服・靴・バッグ・家電などの洗い方やお手入れ方法をメモしておけます。',
    fields: [
      { name: 'name', label: 'もの', required: true, placeholder: '例：白いニット' },
      { name: 'kind', label: '種類', type: 'select', options: ['服', '下着・肌着', '靴', 'バッグ・小物', '寝具', '家電', 'その他'] },
      { name: 'material', label: '素材（任意）', placeholder: '例：ウール100%' },
      { name: 'care', label: '洗濯表示', type: 'checks', options: CARE.map(([c, i]) => [c, `${i} ${c}`]), wide: true },
      { name: 'memo', label: 'メモ（洗剤・注意など）', type: 'textarea', rows: 2 },
    ],
    sort: (a, b) => (a.kind || '').localeCompare(b.kind || '', 'ja') || a.name.localeCompare(b.name, 'ja'),
    row: (x) => ({
      main: `<b>${esc(x.name)}</b> <span class="note">${esc(x.kind || '')}${x.material ? `・${esc(x.material)}` : ''}</span>`,
      sub: `${(x.care || []).map((c) => `${(CARE.find(([n]) => n === c) || [, ''])[1]}${esc(c)}`).join('　') || '洗濯表示の登録なし'}${x.memo ? `<br>${esc(x.memo)}` : ''}`,
    }),
    summary: (items) => `<details class="care-guide"><summary>📖 洗濯表示の早見表</summary>
      <ul class="note">
        <li><b>洗濯おけの記号</b>：数字は水温の上限（40なら40℃まで）。下の線1本＝弱く、2本＝とても弱く。手のマーク＝手洗い。×＝家で洗えない。</li>
        <li><b>三角の記号</b>：漂白剤。斜線2本＝酸素系のみOK。×＝漂白剤NG。</li>
        <li><b>四角に丸</b>：タンブル乾燥（乾燥機）。点の数は温度。×＝乾燥機NG。</li>
        <li><b>四角に線</b>：たて線＝つり干し、横線＝平干し、左上の斜線＝陰干し。</li>
        <li><b>アイロンの記号</b>：点1つ＝低温（110℃）、2つ＝中温（150℃）、3つ＝高温（200℃）。</li>
        <li><b>丸の記号</b>：クリーニング。P・F＝ドライ、W＝ウェットクリーニング。</li>
      </ul></details>${items.length ? `<p class="note">${items.length}件 登録</p>` : ''}`,
    addLabel: '追加',
    listTitle: 'お手入れメモ',
    emptyText: 'まだありません。',
    defaults: () => ({ kind: '服' }),
  });
  Object.assign(Pages.care, { CARE });
})();
