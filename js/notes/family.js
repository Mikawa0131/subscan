'use strict';

// ===================== 家族・ペットのプロフィール =====================
(() => {
  const KEY = 'kurashi-family-v1';
  const FIELDS = ['name', 'kind', 'birthday', 'clothes', 'shoes', 'blood', 'allergy', 'clinic', 'memo'];

  // person = { id, name, kind: 'family'|'pet', birthday, clothes, shoes, blood, allergy, clinic, memo,
  //            annivId（記念日に入れたとき）, records: [{ id, date, text }], created }
  let people = readStore(KEY, []);
  if (!Array.isArray(people)) people = [];
  const save = () => writeStore(KEY, people);

  const form = $('#fm-form');
  let editingId = null;

  function age(p) {
    if (!p.birthday) return '';
    const b = parseDate(p.birthday), t = today();
    let y = t.getFullYear() - b.getFullYear();
    if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) y--;
    if (y >= 1) return `${y}歳`;
    const m = (t.getFullYear() - b.getFullYear()) * 12 + t.getMonth() - b.getMonth() - (t.getDate() < b.getDate() ? 1 : 0);
    return `${Math.max(0, m)}か月`;
  }

  function render() {
    $('#fm-list').innerHTML = people.length
      ? people.map((p) => `<article class="rc-card fm-card ${p.id === editingId ? 'editing' : ''}" data-id="${p.id}" tabindex="0">
          <div class="rc-name">${p.kind === 'pet' ? '🐾' : '🙂'} ${esc(p.name)} ${age(p) ? `<span class="tag gray">${age(p)}</span>` : ''}</div>
          <div class="rc-meta">${[p.clothes && `服 ${esc(p.clothes)}`, p.shoes && `靴 ${esc(p.shoes)}`, p.allergy && `⚠️ ${esc(p.allergy)}`].filter(Boolean).join('・') || 'タップして情報を入れる'}</div>
          ${p.records?.length ? `<div class="note">最近の記録：${fmtDate(parseDate(p.records[0].date))} ${esc(p.records[0].text)}</div>` : ''}
        </article>`).join('')
      : '<p class="empty">まだいません。家族やペットのサイズ・アレルギー・予防接種などをまとめておくと、いざというときに便利です。</p>';
    const p = people.find((x) => x.id === editingId);
    $('#fm-editor').hidden = !p;
    if (!p) return;
    $('#fm-title').textContent = `${p.kind === 'pet' ? '🐾' : '🙂'} ${p.name || '新しいプロフィール'}`;
    $('#fm-records').innerHTML = (p.records || []).length
      ? p.records.map((r) => `<li data-rec="${r.id}"><span class="dl-main">${esc(r.text)}</span><span class="dl-when">${fmtDate(parseDate(r.date))}<button class="mini danger" data-del aria-label="削除">×</button></span></li>`).join('')
      : '<li class="empty">まだ記録はありません</li>';
    if (!$('#fm-rec-form').elements.date.value) $('#fm-rec-form').elements.date.value = toISO(today());
  }

  function open(id) {
    editingId = id;
    const p = people.find((x) => x.id === id);
    form.reset();
    for (const k of FIELDS) form.elements[k].value = p[k] || (k === 'kind' ? 'family' : '');
    form.elements.anniv.checked = !!p.annivId || !p.created;
    render();
    $('#fm-editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // 誕生日を記念日として登録・更新・削除
  function syncAnniv(p, want) {
    const fields = { title: `${p.name}の誕生日`, date: p.birthday, kind: 'anniv', repeat: 'yearly', noYear: false };
    if (want && p.birthday) {
      if (p.annivId && Pages.events.all().some((e) => e.id === p.annivId)) Pages.events.update(p.annivId, fields);
      else p.annivId = Pages.events.add(fields).id;
    } else if (p.annivId) {
      Pages.events.remove(p.annivId);
      delete p.annivId;
    }
  }

  function add(fields = {}) {
    const p = { id: uid(), name: '', kind: 'family', records: [], ...fields };
    people.push(p);
    return p;
  }

  $('#fm-new').addEventListener('click', () => {
    const p = add();
    open(p.id);
    form.elements.name.focus();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const p = people.find((x) => x.id === editingId);
    if (!p) return;
    for (const k of FIELDS) p[k] = form.elements[k].value.trim();
    if (!p.name) return;
    p.created ||= Date.now();
    syncAnniv(p, form.elements.anniv.checked);
    save();
    toast(`「${p.name}」を保存しました`);
    render();
  });
  $('#fm-cancel').addEventListener('click', () => {
    // 名前を入れないまま閉じたら、作りかけを消す
    people = people.filter((x) => x.created || x.id !== editingId);
    editingId = null;
    render();
  });
  $('#fm-delete').addEventListener('click', async () => {
    const p = people.find((x) => x.id === editingId);
    if (!p || !await ask(`「${p.name || '作りかけのプロフィール'}」を削除しますか？`)) return;
    if (p.annivId) Pages.events.remove(p.annivId);
    people = people.filter((x) => x.id !== p.id);
    editingId = null;
    save();
    render();
  });
  $('#fm-list').addEventListener('click', (e) => { const c = e.target.closest('[data-id]'); if (c) open(c.dataset.id); });
  $('#fm-list').addEventListener('keydown', (e) => { const c = e.target.closest('[data-id]'); if (c && e.key === 'Enter') open(c.dataset.id); });
  $('#fm-rec-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const p = people.find((x) => x.id === editingId);
    const f = e.target.elements;
    if (!p || !p.created) { toast('先にプロフィールを保存してください'); return; }
    p.records = [{ id: uid(), date: f.date.value, text: f.text.value.trim() }, ...(p.records || [])].sort((a, b) => b.date.localeCompare(a.date));
    save();
    f.text.value = '';
    render();
  });
  $('#fm-records').addEventListener('click', (e) => {
    const li = e.target.closest('[data-rec]');
    const p = people.find((x) => x.id === editingId);
    if (!li || !p || !e.target.closest('[data-del]')) return;
    p.records = p.records.filter((r) => r.id !== li.dataset.rec);
    save();
    render();
  });

  Pages.family = {
    render,
    all: () => people.filter((p) => p.created),
    age,
    // テスト・ほかの機能用：プロフィールを作って保存
    create: (fields, anniv = false) => { const p = add({ ...fields, created: Date.now() }); syncAnniv(p, anniv); save(); return p; },
  };
})();
