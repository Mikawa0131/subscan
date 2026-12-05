'use strict';

// ===================== もしものときのカード =====================
(() => {
  const KEY = 'kurashi-emergency-v1';
  const FIELDS = ['name', 'birthday', 'blood', 'conditions', 'allergy', 'clinic', 'insurance', 'memo'];

  // data = { name, birthday, blood, contacts: [{ name, rel, tel }], conditions, allergy, clinic, insurance, memo, showOnLock }
  let data = readStore(KEY, null) || {};
  if (!Array.isArray(data.contacts)) data.contacts = [];
  const save = () => writeStore(KEY, data);
  const form = $('#em-form');

  const has = () => FIELDS.some((k) => data[k]) || data.contacts.length;
  const telHref = (t) => `tel:${String(t).replace(/[^\d+]/g, '')}`;

  function cardHTML() {
    if (!has()) return '<p class="empty">まだ何も入っていません。「編集する」から、緊急連絡先や持病・アレルギーを入れておきましょう。救急のときや、家族があなたの代わりに伝えるときに役立ちます。</p>';
    const meds = Pages.meds.all().map((m) => m.name);
    const row = (label, v) => (v ? `<div class="em-row"><span class="em-label">${label}</span><span class="em-value">${esc(v)}</span></div>` : '');
    const age = data.birthday ? (() => { const b = parseDate(data.birthday), t = today(); let y = t.getFullYear() - b.getFullYear(); if (t < new Date(t.getFullYear(), b.getMonth(), b.getDate())) y--; return `${b.getFullYear()}年${b.getMonth() + 1}月${b.getDate()}日（${y}歳）`; })() : '';
    return `
      ${data.name ? `<div class="em-name">${esc(data.name)}</div>` : ''}
      ${row('生年月日', age)}${row('血液型', data.blood)}
      ${data.contacts.length ? `<div class="em-row"><span class="em-label">緊急連絡先</span><span class="em-value">${data.contacts.map((c) => `<a href="${telHref(c.tel)}" class="em-tel">📞 ${esc(c.name)}${c.rel ? `（${esc(c.rel)}）` : ''} ${esc(c.tel)}</a>`).join('')}</span></div>` : ''}
      ${row('持病・既往歴', data.conditions)}${row('アレルギー', data.allergy)}
      ${row('飲んでいる薬', meds.join('、'))}
      ${row('かかりつけ', data.clinic)}${row('保険証などの場所', data.insurance)}${row('そのほか', data.memo)}`;
  }

  function render() {
    $('#em-card').innerHTML = cardHTML();
    const lockBtn = $('#lock-emergency');
    lockBtn.hidden = !(data.showOnLock && has());
  }

  function openForm() {
    for (const k of FIELDS) form.elements[k].value = data[k] || '';
    form.elements.contacts.value = data.contacts.map((c) => [c.name, c.rel, c.tel].join(',')).join('\n');
    form.elements.showOnLock.checked = !!data.showOnLock;
    $('#em-form-panel').hidden = false;
    form.elements.name.focus();
  }

  function setData(fields) {
    data = { ...data, ...fields };
    if (!Array.isArray(data.contacts)) data.contacts = [];
    save();
    render();
  }
  const parseContacts = (text) => text.split('\n').map((l) => l.split(/[,，、\t]/).map((s) => s.trim())).filter((p) => p[0])
    .map(([name, rel = '', tel = '']) => (tel ? { name, rel, tel } : /\d{2,}/.test(rel) ? { name, rel: '', tel: rel } : { name, rel, tel: '' }));

  $('#em-edit').addEventListener('click', openForm);
  $('#em-cancel').addEventListener('click', () => { $('#em-form-panel').hidden = true; });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements;
    const fields = Object.fromEntries(FIELDS.map((k) => [k, f[k].value.trim()]));
    setData({ ...fields, contacts: parseContacts(f.contacts.value), showOnLock: f.showOnLock.checked });
    $('#em-form-panel').hidden = true;
    toast('🆘 もしものときのカードを保存しました');
  });

  // ロック画面から見る（設定でオンにした場合だけ）
  $('#lock-emergency').addEventListener('click', () => {
    const box = $('#lock-em-card');
    box.hidden = !box.hidden;
    if (!box.hidden) box.innerHTML = cardHTML();
  });

  render();
  Pages.emergency = { render, setData, cardHTML, parseContacts, get: () => data };
})();
