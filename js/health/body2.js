'use strict';

// ===================== からだ2：血圧・体温・症状の日記・通院の記録・禁煙と禁酒・筋トレメニュー =====================
// 数字の「高め」などは、家庭で測るときの一般的な目安を示すだけ。診断はしない（説明にもそう書く）。
(() => {
  const isoNow = () => toISO(today());
  const left = (iso) => daysBetween(today(), parseDate(iso));
  const nowHM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const avg = (ns) => (ns.length ? Math.round(ns.reduce((a, b) => a + b, 0) / ns.length) : null);

  // ---------------- 血圧・体温 ----------------
  // 家庭血圧の目安（日本高血圧学会のガイドラインの家庭血圧の基準：135/85 以上を高めとする）
  const BP_HIGH = [135, 85];
  const FEVER = 37.5;
  const bpHigh = (x) => (x.sys && x.sys >= BP_HIGH[0]) || (x.dia && x.dia >= BP_HIGH[1]);
  crudPage({
    key: 'kurashi-vitals-v1',
    page: 'vitals',
    title: '血圧・体温',
    intro: '毎日同じころ（朝なら起きて1時間以内）に測ると比べやすくなります。「高め」は家庭で測るときの一般的な目安で、診断ではありません。気になるときは医師に相談してください。',
    fields: [
      { name: 'date', label: '日付', type: 'date', required: true },
      { name: 'time', label: '時刻', type: 'time' },
      { name: 'sys', label: '最高血圧（上）', type: 'number', min: 40, step: 1 },
      { name: 'dia', label: '最低血圧（下）', type: 'number', min: 20, step: 1 },
      { name: 'pulse', label: '脈拍', type: 'number', min: 20, step: 1 },
      { name: 'temp', label: '体温（℃）', type: 'number', min: 30, step: 0.1 },
      { name: 'memo', label: 'メモ（任意）', placeholder: '例：寝不足' },
    ],
    defaults: () => ({ date: isoNow(), time: nowHM() }),
    sort: (a, b) => b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || ''),
    row: (x) => ({
      main: `<b>${[x.sys && x.dia ? `${x.sys}/${x.dia}` : '', x.temp ? `${x.temp}℃` : ''].filter(Boolean).join('　') || '—'}</b>`,
      sub: [x.pulse ? `脈拍 ${x.pulse}` : '', bpHigh(x) ? '<span class="up">血圧が高め</span>' : '', x.temp >= FEVER ? '<span class="up">熱あり</span>' : '', esc(x.memo || '')].filter(Boolean).join('・'),
      right: `${fmtDate(parseDate(x.date))}<small>${esc(x.time || '')}</small>`,
      cls: bpHigh(x) || x.temp >= FEVER ? 'soon' : '',
    }),
    summary: (items) => {
      const week = items.filter((x) => left(x.date) > -7);
      const bp = week.filter((x) => x.sys && x.dia);
      if (!items.length) return '';
      const recent = [...items].filter((x) => x.sys).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).slice(-14);
      const max = Math.max(160, ...recent.map((x) => x.sys));
      return `<div class="stats-row">
          <div><small>この7日の血圧の平均</small><b>${bp.length ? `${avg(bp.map((x) => x.sys))}/${avg(bp.map((x) => x.dia))}` : '—'}</b><small>${bp.length}回</small></div>
          <div><small>最新の体温</small><b>${items.find((x) => x.temp) ? `${[...items].sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || ''))).find((x) => x.temp).temp}℃` : '—'}</b></div>
        </div>
        ${recent.length > 1 ? `<div class="vt-chart" role="img" aria-label="最近の血圧の推移">${recent.map((x) => `<span title="${fmtDate(parseDate(x.date))} ${x.sys}/${x.dia || ''}"><i class="${bpHigh(x) ? 'hi' : ''}" style="height:${(x.sys / max) * 100}%"></i><i class="lo" style="height:${((x.dia || 0) / max) * 100}%"></i></span>`).join('')}</div><p class="note">最近${recent.length}回の血圧（濃い棒が上、薄い棒が下）</p>` : ''}
        <p><button type="button" class="ghost mini" id="vt-csv">CSVで保存（受診のときに）</button></p>`;
    },
    listTitle: '記録',
    addLabel: '記録する',
  });
  document.querySelector('.page[data-page="vitals"]').addEventListener('click', (e) => {
    if (!e.target.closest('#vt-csv')) return;
    const xs = [...Pages.vitals.all()].sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    downloadCSV('血圧・体温.csv', [['日付', '時刻', '最高血圧', '最低血圧', '脈拍', '体温', 'メモ'], ...xs.map((x) => [x.date, x.time, x.sys, x.dia, x.pulse, x.temp, x.memo])]);
  });

  // ---------------- 症状の日記 ----------------
  const TRIGGERS = ['寝不足', '天気・気圧', 'ストレス', '疲れ', '食べ物', 'お酒', '生理', '花粉・ほこり', '運動', '画面の見すぎ'];
  const LEVELS = [['1', '1 軽い'], ['2', '2'], ['3', '3 ふつう'], ['4', '4'], ['5', '5 ひどい']];
  // その症状が出たときに、多かったきっかけ（直近90日）
  function triggersOf(name) {
    const xs = Pages.symptoms.all().filter((x) => foldText(x.name) === foldText(name) && left(x.date) > -90);
    const count = {};
    xs.forEach((x) => (x.triggers || []).forEach((t) => { count[t] = (count[t] || 0) + 1; }));
    return { n: xs.length, top: Object.entries(count).sort((a, b) => b[1] - a[1]) };
  }
  crudPage({
    key: 'kurashi-symptoms-v1',
    page: 'symptoms',
    title: '症状の日記',
    intro: '頭痛や花粉症などを、強さと思い当たるきっかけといっしょに記録します。続けると、どんなときに出やすいかが見えてきます。',
    fields: [
      { name: 'name', label: '症状', required: true, placeholder: '例：頭痛', suggest: (xs) => xs.map((x) => x.name) },
      { name: 'date', label: '日付', type: 'date', required: true },
      { name: 'level', label: '強さ', type: 'select', options: LEVELS, value: '3' },
      { name: 'med', label: '飲んだ薬（任意）', suggest: (xs) => xs.map((x) => x.med) },
      { name: 'triggers', label: '思い当たるきっかけ', type: 'checks', options: TRIGGERS, wide: true },
      { name: 'memo', label: 'メモ（任意）', placeholder: '例：夕方から。薬で2時間後に楽に' },
    ],
    defaults: () => ({ date: isoNow() }),
    find: { icon: '🤕', label: '症状の日記', text: (x) => `${x.name} ${x.med || ''} ${(x.triggers || []).join(' ')} ${x.memo || ''}`, title: (x) => x.name, sub: (x) => fmtDate(parseDate(x.date)) },
    sort: (a, b) => b.date.localeCompare(a.date) || b.created - a.created,
    row: (x) => ({
      main: `<b>${esc(x.name)}</b> <span class="lv lv${x.level}" aria-label="強さ${x.level}">${'●'.repeat(Number(x.level) || 0)}</span>`,
      sub: [(x.triggers || []).map(esc).join('・'), x.med ? `薬：${esc(x.med)}` : '', esc(x.memo || '')].filter(Boolean).join('　'),
      right: fmtDate(parseDate(x.date)),
    }),
    summary: (items) => {
      const names = [...new Set(items.filter((x) => left(x.date) > -30).map((x) => x.name))];
      return names.map((n) => {
        const t = triggersOf(n);
        const month = items.filter((x) => x.name === n && left(x.date) > -30).length;
        return `<p><b>${esc(n)}</b>：この30日で${month}回${t.top.length ? `・多いきっかけ <b>${t.top.slice(0, 3).map(([k, c]) => `${esc(k)}（${c}回）`).join('、')}</b>` : ''}</p>`;
      }).join('');
    },
    listTitle: '記録',
    addLabel: '記録する',
  });

  // ---------------- 通院の記録 ----------------
  crudPage({
    key: 'kurashi-clinic-v1',
    page: 'clinic',
    title: '通院の記録',
    intro: '受診の前に「聞きたいこと」をメモしておくと、診察室で聞き忘れません。言われたことと費用も残せます。',
    fields: [
      { name: 'place', label: '病院・クリニック', required: true, suggest: (xs) => xs.map((x) => x.place) },
      { name: 'dept', label: '科・先生（任意）', placeholder: '例：内科・〇〇先生', suggest: (xs) => xs.map((x) => x.dept) },
      { name: 'date', label: '日付', type: 'date', required: true },
      { name: 'time', label: '時刻（任意）', type: 'time' },
      { name: 'person', label: '受ける人（任意）', placeholder: '例：本人・長男' },
      { name: 'cost', label: '支払った金額（円）', type: 'number', min: 0, step: 1 },
      { name: 'ask', label: '聞きたいこと', type: 'textarea', rows: 3, placeholder: '例：薬を減らせるか・検査の結果' },
      { name: 'said', label: '言われたこと', type: 'textarea', rows: 3, placeholder: '例：1か月後にまた来る・塩分を控える' },
      { name: 'next', label: '次に行く日（任意）', type: 'date' },
    ],
    defaults: () => ({ date: isoNow() }),
    find: { icon: '🏥', label: '通院', text: (x) => `${x.place} ${x.dept || ''} ${x.ask || ''} ${x.said || ''}`, title: (x) => `${x.place}${x.dept ? `（${x.dept}）` : ''}`, sub: (x) => fmtDate(parseDate(x.date)) },
    sort: (a, b) => (b.date >= isoNow()) - (a.date >= isoNow()) || (a.date >= isoNow() ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)),
    row: (x) => {
      const d = left(x.date);
      return {
        main: `<b>${esc(x.place)}</b>${x.dept ? ` <span class="note">${esc(x.dept)}</span>` : ''}`,
        sub: [x.person ? esc(x.person) : '', x.ask ? `聞きたいこと：${esc(x.ask)}` : '', x.said ? `言われたこと：${esc(x.said)}` : '', x.next ? `次は ${fmtDate(parseDate(x.next))}` : ''].filter(Boolean).join('<br>'),
        right: `${fmtDate(parseDate(x.date))}<small>${[x.time ? esc(x.time) : '', d > 0 ? `あと${d}日` : d === 0 ? '今日' : '', x.cost ? yen(x.cost) : ''].filter(Boolean).join('<br>')}</small>`,
        cls: d >= 0 && d <= 1 ? 'soon' : '',
      };
    },
    actions: [
      { id: 'cal', label: '予定に入れる', show: (x) => x.date >= isoNow() && !x.eventId, run: (x) => {
        x.eventId = Pages.events.add({ title: `🏥 ${x.place}${x.dept ? `（${x.dept}）` : ''}`, date: x.date, time: x.time || '' }).id;
        toast('予定に入れました');
      } },
      { id: 'med', label: '医療費控除へ', show: (x) => x.cost > 0 && !x.medId, run: (x) => {
        x.medId = Pages.medical.add({ date: x.date, person: x.person || '', place: x.place, kind: '診療・治療', amount: x.cost, covered: null }).id;
        toast('医療費控除の記録に入れました');
      } },
      { id: 'again', label: '次の受診を作る', show: (x) => !!x.next && x.date < isoNow() && !Pages.clinic.all().some((y) => y.place === x.place && y.date === x.next), run: (x) => {
        Pages.clinic.add({ place: x.place, dept: x.dept || '', person: x.person || '', date: x.next, time: '', cost: null, ask: '', said: '', next: '' });
        toast(`${fmtDate(parseDate(x.next))}の受診を作りました。聞きたいことをメモしておきましょう`);
      } },
    ],
    listTitle: '受診',
    addLabel: '記録する',
  });

  // ---------------- 禁煙・禁酒カウンター ----------------
  const MILESTONES = [1, 3, 7, 14, 30, 60, 90, 180, 365, 730, 1095];
  const streak = (x) => Math.max(0, daysBetween(parseDate(x.from), today()));
  const best = (x) => Math.max(streak(x), ...(x.history || []).map((h) => daysBetween(parseDate(h.from), parseDate(h.to))));
  crudPage({
    key: 'kurashi-quit-v1',
    page: 'quit',
    title: '禁煙・禁酒カウンター',
    intro: 'やめた日から何日たったか、浮いたお金と、しなかった回数を数えます。お菓子やゲームの課金など、やめたいことなら何でも。',
    fields: [
      { name: 'name', label: 'やめること', required: true, placeholder: '例：たばこ・お酒' },
      { name: 'from', label: 'やめた日', type: 'date', required: true },
      { name: 'cost', label: '1日あたりのお金（円）', type: 'number', min: 0, step: 1, placeholder: '例：600' },
      { name: 'count', label: '1日あたりの数', type: 'number', min: 0, step: 'any', placeholder: '例：20' },
      { name: 'unit', label: '数の単位', placeholder: '例：本・杯', value: '本' },
    ],
    defaults: () => ({ from: isoNow() }),
    sort: (a, b) => streak(b) - streak(a),
    row: (x) => {
      const n = streak(x);
      const next = MILESTONES.find((m) => m > n);
      return {
        main: `<b>${esc(x.name)}</b>`,
        sub: [x.cost ? `浮いたお金 <b>${yen(Math.round(n * x.cost))}</b>` : '', x.count ? `しなかった ${Math.round(n * x.count).toLocaleString()}${esc(x.unit || '')}` : '', next ? `${next}日まであと${next - n}日` : '', best(x) > n ? `いちばん長く続いたのは${best(x)}日` : ''].filter(Boolean).join('・'),
        right: `<span class="qt-days">${n}</span><small>日目${MILESTONES.includes(n) ? '<br>🎉 達成' : ''}</small>`,
      };
    },
    actions: [{ id: 'reset', label: 'やり直す', run: async (x) => {
      if (!(await ask(`「${x.name}」を今日からやり直しますか？（今までの${streak(x)}日は記録に残ります）`))) return;
      x.history = [...(x.history || []), { from: x.from, to: isoNow() }];
      x.from = isoNow();
      Pages.quit.save();
      Pages.quit.render();
      toast('今日からまた数えます。何度でもやり直せます');
    } }],
    listTitle: '続いていること',
    addLabel: '数えはじめる',
  });

  // ---------------- 筋トレメニュー ----------------
  // 推定の最大重量（Epley の式：重さ ×（1 + 回数 ÷ 30））。重さを比べる目安
  const oneRM = (x) => (x.weight && x.reps ? Math.round(x.weight * (1 + x.reps / 30) * 10) / 10 : 0);
  let liftView = '';
  crudPage({
    key: 'kurashi-lifts-v1',
    page: 'lifts',
    title: '筋トレメニュー',
    intro: '種目ごとに重さと回数を記録すると、伸びが分かります。前回と同じメニューは「もう一度」で今日の分を作れます。',
    fields: [
      { name: 'name', label: '種目', required: true, placeholder: '例：ベンチプレス・スクワット', suggest: (xs) => xs.map((x) => x.name) },
      { name: 'date', label: '日付', type: 'date', required: true },
      { name: 'weight', label: '重さ（kg・自重なら空）', type: 'number', min: 0, step: 0.5 },
      { name: 'reps', label: '回数', type: 'number', min: 1, step: 1, required: true },
      { name: 'sets', label: 'セット数', type: 'number', min: 1, step: 1, value: 3 },
      { name: 'memo', label: 'メモ（任意）', placeholder: '例：最後の1回がきつい' },
    ],
    defaults: () => ({ date: isoNow() }),
    find: { icon: '🏋️', label: '筋トレ', text: (x) => `${x.name} ${x.memo || ''}`, title: (x) => x.name, sub: (x) => `${fmtDate(parseDate(x.date))}・${x.weight ? `${x.weight}kg×` : ''}${x.reps}回` },
    visible: (x) => !liftView || x.name === liftView,
    sort: (a, b) => b.date.localeCompare(a.date) || b.created - a.created,
    row: (x) => ({
      main: `<b>${esc(x.name)}</b>`,
      sub: [`${x.weight ? `${x.weight}kg × ` : ''}${x.reps}回 × ${x.sets || 1}セット`, esc(x.memo || '')].filter(Boolean).join('・'),
      right: `${fmtDate(parseDate(x.date))}<small>${oneRM(x) ? `最大の目安 ${oneRM(x)}kg` : ''}</small>`,
    }),
    actions: [{ id: 'again', label: 'もう一度', show: (x) => x.date !== isoNow(), run: (x) => {
      Pages.lifts.add({ name: x.name, date: isoNow(), weight: x.weight, reps: x.reps, sets: x.sets, memo: '' });
      toast(`今日の「${x.name}」を記録しました。違ったら押して直せます`);
    } }],
    summary: (items) => {
      const names = [...new Set(items.map((x) => x.name))];
      if (!names.length) return '';
      if (liftView && !names.includes(liftView)) liftView = '';
      const rows = names.map((n) => {
        const xs = items.filter((x) => x.name === n).sort((a, b) => a.date.localeCompare(b.date));
        const top = Math.max(...xs.map(oneRM));
        const first = oneRM(xs[0]);
        return { n, last: xs.at(-1), top, grow: first && top > first ? Math.round(((top - first) / first) * 100) : 0, times: new Set(xs.map((x) => x.date)).size };
      });
      const week = new Set(items.filter((x) => left(x.date) > -7).map((x) => x.date)).size;
      return `<p>この7日でトレーニングした日：<b>${week}日</b></p>
        <p class="chips" role="group" aria-label="種目でしぼる">${['', ...names].map((n) => `<button type="button" class="chip mini-chip ${n === liftView ? 'on' : ''}" data-lift-view="${esc(n)}" aria-pressed="${n === liftView}">${n ? esc(n) : 'すべて'}</button>`).join('')}</p>
        <ul class="date-list compact">${rows.filter((r) => !liftView || r.n === liftView).map((r) => `<li><span class="dl-main"><b>${esc(r.n)}</b><span class="note">前回 ${fmtDate(parseDate(r.last.date))}：${r.last.weight ? `${r.last.weight}kg×` : ''}${r.last.reps}回・${r.times}日分</span></span><span class="dl-when">${r.top ? `${r.top}kg` : ''}<small>${r.top ? '最大の目安' : ''}${r.grow ? `<br><span class="good-text">最初より+${r.grow}%</span>` : ''}</small></span></li>`).join('')}</ul>`;
    },
    listTitle: '記録',
    addLabel: '記録する',
  });
  document.querySelector('.page[data-page="lifts"]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-lift-view]');
    if (!b) return;
    liftView = b.dataset.liftView;
    Pages.lifts.render();
    document.querySelector(`[data-lift-view="${CSS.escape(liftView)}"]`)?.focus({ preventScroll: true });
  });

  Object.assign(Pages.vitals, { bpHigh });
  Object.assign(Pages.symptoms, { triggersOf });
  Object.assign(Pages.clinic, {
    soon: (within = 3) => Pages.clinic.all().filter((x) => x.date >= isoNow() && left(x.date) <= within).map((x) => ({ id: x.id, icon: '🏥', name: x.place, text: `${x.place}の受診${x.time ? ` ${x.time}` : ''}${x.ask ? '（聞きたいことあり）' : ''}`, date: x.date, days: left(x.date), go: '#clinic' })),
  });
  Object.assign(Pages.quit, { streak, best, MILESTONES });
  Object.assign(Pages.lifts, { oneRM });
})();
