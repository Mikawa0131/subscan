'use strict';

// ===================== 記念日・誕生日（予定データの「毎年」くり返しとして保存） =====================
(() => {
  const form = $('#an-form');
  let editingId = null;

  const annivs = () => Pages.events.all().filter((e) => e.kind === 'anniv');
  // 次に来る日と、あと何日か
  const upcomingList = () => annivs()
    .map((e) => { const next = Pages.events.nextOccurrence(e) || e.date; return { e, next, days: daysBetween(today(), parseDate(next)) }; })
    .sort((a, b) => a.days - b.days);
  const daysText = (d) => (d === 0 ? '<b class="up">今日！</b>' : d === 1 ? '明日' : `あと${d}日`);

  function render() {
    const list = upcomingList();
    $('#an-list').innerHTML = list.length
      ? list.map(({ e, next, days }) => `
        <li data-id="${e.id}" class="${days <= 7 ? 'soon' : ''} ${e.id === editingId ? 'editing' : ''}">
          <span class="dl-main"><b>🎂 ${esc(e.title)}</b>${Pages.events.annivLabel(e, next) ? ` <span class="tag">${Pages.events.annivLabel(e, next)}</span>` : ''}
            ${e.memo ? `<span class="note dl-memo">${esc(e.memo)}</span>` : ''}</span>
          <span class="dl-when">${fmtDate(parseDate(next))}<small>${daysText(days)}</small></span>
        </li>`).join('')
      : '<li class="empty">まだありません。家族や友だちの誕生日、記念日を登録しましょう。</li>';
  }

  function resetForm() {
    form.reset();
    editingId = null;
    $('#an-form-title').textContent = '記念日・誕生日を追加';
    $('#an-submit').textContent = '追加';
    $('#an-cancel').hidden = true;
    $('#an-delete').hidden = true;
  }
  function edit(id) {
    const e = annivs().find((x) => x.id === id);
    if (!e) return;
    editingId = id;
    const f = form.elements;
    f.title.value = e.title;
    f.date.value = e.date;
    f.noYear.checked = !!e.noYear;
    f.memo.value = e.memo || '';
    $('#an-form-title').textContent = '記念日を編集';
    $('#an-submit').textContent = '更新';
    $('#an-cancel').hidden = false;
    $('#an-delete').hidden = false;
    render();
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = form.elements;
    const fields = { title: f.title.value.trim(), date: f.date.value, noYear: f.noYear.checked, memo: f.memo.value.trim(), kind: 'anniv', repeat: 'yearly' };
    if (!fields.title || !fields.date) return;
    if (editingId) Pages.events.update(editingId, fields); else Pages.events.add(fields);
    toast(editingId ? '更新しました' : `🎂「${fields.title}」を追加しました`);
    resetForm();
    render();
  });
  $('#an-cancel').addEventListener('click', () => { resetForm(); render(); });
  $('#an-delete').addEventListener('click', async () => {
    const e = annivs().find((x) => x.id === editingId);
    if (!e || !await ask(`「${e.title}」を削除しますか？`)) return;
    Pages.events.remove(e.id);
    resetForm();
    render();
  });
  $('#an-list').addEventListener('click', (e) => {
    const li = e.target.closest('li[data-id]');
    if (li) edit(li.dataset.id);
  });

  // 7日前と当日にお知らせ
  function notify() {
    for (const { e, next, days } of upcomingList()) {
      if (days === 0) notifyOnce(`an|${e.id}|0|${next}`, `🎂 今日は「${e.title}」です`, Pages.events.annivLabel(e, next) || '');
      else if (days <= 7) notifyOnce(`an|${e.id}|7|${next}`, `🎂 「${e.title}」まで あと${days}日`, `${fmtDate(parseDate(next))}${e.memo ? `・${e.memo}` : ''}`);
    }
  }

  resetForm();
  Pages.anniv = { render, edit, notify, soon: (within = 14) => upcomingList().filter((x) => x.days <= within) };
})();
