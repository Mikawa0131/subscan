'use strict';

// ===================== ライフイベントのひな形（やることリスト） =====================
// [基準日からの日数, やること, [小さなタスク]]。日数が null なら期限なし。
// 手続きの期限は一般的な目安です。お住まいの自治体や勤務先の案内も確認してください。
(() => {
  const TEMPLATES = [
    { id: 'move', icon: '📦', name: '引っ越し', base: '引っ越し日', items: [
      [-45, '今の住まいの解約を連絡（多くは1か月前まで）'],
      [-30, '引っ越し業者の見積もり・予約'],
      [-21, '不用品・粗大ごみの処分を予約'],
      [-14, '転出届（役所・他の市区町村へ引っ越す場合）'],
      [-14, '電気・ガス・水道の手続き', ['電気', 'ガス（開栓の立ち会い予約）', '水道']],
      [-14, 'インターネット回線の移転・解約'],
      [-7, '郵便の転送届（郵便局・e転居）'],
      [-3, '荷造り・冷蔵庫の中を空にする'],
      [0, '引っ越し当日：立ち会い・鍵の受け取り・部屋の写真'],
      [14, '転入届・転居届（引っ越しから14日以内）'],
      [14, 'マイナンバーカード・運転免許証の住所変更', ['マイナンバーカード', '運転免許証']],
      [30, '銀行・カード・保険・携帯などの住所変更', ['銀行', 'クレジットカード', '保険', '携帯電話', 'ネット通販のお届け先']],
    ] },
    { id: 'school', icon: '🎒', name: '入学・入園', base: '入学式・入園式', items: [
      [-60, '必要なもののリストを確認'],
      [-45, '制服・体操服・上履きを用意'],
      [-30, '学用品をそろえる', ['かばん', '文房具', '水筒']],
      [-21, '持ち物すべてに名前を付ける'],
      [-14, '通学路・送り迎えの確認'],
      [-7, '提出書類の記入'],
      [0, '入学式・入園式'],
    ] },
    { id: 'baby', icon: '👶', name: '出産', base: '出産予定日', items: [
      [-90, '出産準備品をそろえる', ['肌着', 'おむつ', 'ベビーカー・抱っこひも', 'チャイルドシート']],
      [-60, '入院バッグの準備'],
      [-45, '産休・育休の手続き（勤務先）'],
      [-30, '陣痛タクシー・病院までの交通手段を確認'],
      [14, '出生届（生まれた日から14日以内）'],
      [14, '児童手当の申請'],
      [14, '赤ちゃんの健康保険の加入'],
      [14, '乳幼児医療費の助成の申請'],
      [30, '1か月健診'],
    ] },
    { id: 'job', icon: '💼', name: '転職・退職', base: '最終出社日', items: [
      [-30, '退職の意思を伝える・退職届'],
      [-14, '引き継ぎ資料をつくる'],
      [0, '貸与品の返却・あいさつ'],
      [7, '離職票・源泉徴収票を受け取る'],
      [14, '健康保険・年金の手続き（すぐ次の会社に入らない場合）'],
      [30, '住民税の払い方を確認'],
    ] },
    { id: 'tax', icon: '🧾', name: '確定申告', base: '提出期限（例年3月15日）', defaultDate: () => { const t = today(); const y = t.getMonth() >= 3 ? t.getFullYear() + 1 : t.getFullYear(); return toISO(new Date(y, 2, 15)); }, items: [
      [-45, '書類を集める', ['源泉徴収票', '医療費の領収書', 'ふるさと納税の受領証明書', '保険料控除証明書']],
      [-30, 'マイナンバーカード・e-Tax の準備'],
      [-14, '申告書をつくる'],
      [0, '提出期限'],
    ] },
    { id: 'cleaning', icon: '🧽', name: '年末の大掃除', base: '大掃除を終える日', defaultDate: () => toISO(new Date(today().getFullYear(), 11, 30)), items: [
      [-14, '換気扇・コンロまわり'],
      [-10, '窓・網戸'],
      [-7, '冷蔵庫の整理と掃除'],
      [-5, 'お風呂・洗面所'],
      [-3, 'エアコンのフィルター'],
      [-1, '玄関・ベランダ'],
      [0, '年賀状・しめ飾りの準備'],
    ] },
    { id: 'trip', icon: '✈️', name: '旅行の準備', base: '出発日', items: [
      [-14, '宿・交通の予約を確認'],
      [-7, '持ち物リストをつくる'],
      [-3, 'ペット・植物・郵便物の手配'],
      [-1, '充電・荷造り'],
      [0, '戸締まり・火の元の確認'],
    ] },
  ];

  const dlg = $('#dlg-template');
  const form = $('#tp-form');
  const current = () => TEMPLATES.find((x) => x.id === form.querySelector('input[name="tp"]:checked')?.value) || TEMPLATES[0];

  function preview() {
    const tp = current();
    $('#tp-date-label').firstChild.textContent = tp.base;
    const base = form.elements.date.value ? parseDate(form.elements.date.value) : null;
    $('#tp-preview').innerHTML = tp.items.map(([off, title, subs]) => `<li><span class="dl-main">${esc(title)}${subs ? ` <span class="note">（${subs.length}項目）</span>` : ''}</span>
      <span class="dl-when"><small>${base && off != null ? fmtDate(addDays(base, off)) : ''}</small><small>${off == null ? '' : off === 0 ? '当日' : off < 0 ? `${-off}日前` : `${off}日後`}</small></span></li>`).join('');
    $('#tp-ok').textContent = `${tp.items.length}件のやることを作る`;
  }

  function open() {
    $('#tp-picks').innerHTML = TEMPLATES.map((x, i) => `<label class="feature-pick"><input type="radio" name="tp" value="${x.id}" ${i === 0 ? 'checked' : ''} /><span class="fp-icon">${x.icon}</span><span><b>${esc(x.name)}</b><small>${x.items.length}件</small></span></label>`).join('');
    form.elements.date.value = '';
    preview();
    dlg.showModal();
  }

  form.addEventListener('change', (e) => {
    if (e.target.name === 'tp') {
      const tp = current();
      form.elements.date.value = tp.defaultDate ? tp.defaultDate() : '';
    }
    preview();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const tp = current();
    if (!form.elements.date.value) return;
    const project = `${tp.icon} ${tp.name}`;
    const made = Pages.todo.createFromTemplate(project, form.elements.date.value, tp.items);
    dlg.close();
    toast(`${project}：${made.length}件のやることを作りました`);
    location.hash = '#todo';
    Pages.refresh();
  });
  $('#tp-cancel').addEventListener('click', () => dlg.close());
  $('#td-template').addEventListener('click', open);

  Pages.templates = { all: TEMPLATES, open };
})();
