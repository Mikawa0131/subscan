'use strict';

// ===================== お薬・サプリのリマインダー =====================
(() => {
  const KEY = 'kurashi-meds-v1';
  const LOW_DAYS = 7; // 残りがこの日数分を切ったら知らせる

  // state = { meds: [{ id, name, times: ['08:00'], dose, stock(null=数えない), memo, active }],
  //           log: { 'YYYY-MM-DD': { 'medId@08:00': 飲んだ時刻(ms) } } }
  let state = readStore(KEY, null);
  if (!state || !Array.isArray(state.meds)) state = { meds: [], log: {} };
  const save = () => writeStore(KEY, state);

  const form = $('#md-form');
  let editingId = null;

  const nowHM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const parseTimes = (s) => [...new Set(s.split(/[,、\s]+/).map((t) => {
    const m = t.replace(/[：]/g, ':').match(/^(\d{1,2})(?::(\d{2}))?$/);
    if (!m || Number(m[1]) > 23 || Number(m[2] || 0) > 59) return null;
    return `${m[1].padStart(2, '0')}:${(m[2] || '00')}`;
  }).filter(Boolean))].sort();
  const taken = (iso, med, time) => !!state.log[iso]?.[`${med.id}@${time}`];
  const daysLeft = (m) => (m.stock == null ? null : Math.floor(m.stock / (m.dose * m.times.length)));

  // 今日の飲むリスト（時刻順）
  function todayList() {
    const iso = toISO(today());
    return state.meds.filter((m) => m.active !== false)
      .flatMap((m) => m.times.map((time) => ({ m, time, done: taken(iso, m, time) })))
      .sort((a, b) => a.time.localeCompare(b.time) || a.m.name.localeCompare(b.m.name, 'ja'));
  }

  function itemHTML({ m, time, done }) {
    const late = !done && time < nowHM();
    return `<li class="${done ? 'done' : ''} ${late ? 'late' : ''}" data-id="${m.id}" data-time="${time}">
      <input type="checkbox" class="tick" ${done ? 'checked' : ''} aria-label="飲んだ" />
      <span class="td-title">💊 ${esc(m.name)}${m.dose > 1 ? ` ×${m.dose}` : ''}${m.memo ? ` <span class="note">${esc(m.memo)}</span>` : ''}</span>
      <span class="td-meta"><span class="due ${late ? 'overdue' : ''}">${time}${late ? ' まだ' : ''}</span></span>
      <span></span>
    </li>`;
  }

  function adherence(days = 7) {
    let need = 0, ok = 0;
    for (let i = 0; i < days; i++) {
      const iso = toISO(addDays(today(), -i));
      for (const m of state.meds.filter((x) => x.active !== false)) {
        for (const time of m.times) {
          if (i === 0 && time > nowHM()) continue; // 今日のまだ来ていない時刻は数えない
          if (m.created && iso < toISO(new Date(m.created))) continue;
          need++;
          if (taken(iso, m, time)) ok++;
        }
      }
    }
    return need ? Math.round((ok / need) * 100) : null;
  }

  function render() {
    const list = todayList();
    const left = list.filter((x) => !x.done).length;
    $('#md-today-title').textContent = list.length ? `今日のお薬（あと${left}回）` : '今日のお薬';
    const rate = adherence();
    $('#md-rate').textContent = rate == null ? '' : `この7日の飲み忘れなし率 ${rate}%`;
    $('#md-today').innerHTML = list.length ? list.map(itemHTML).join('') : '<li class="empty">お薬は登録されていません</li>';
    $('#md-list').innerHTML = state.meds.length
      ? state.meds.map((m) => {
          const d = daysLeft(m);
          const low = d != null && d < LOW_DAYS;
          return `<li data-id="${m.id}" class="${low ? 'soon' : ''} ${m.id === editingId ? 'editing' : ''}">
            <span class="dl-main"><b>💊 ${esc(m.name)}</b><span class="note dl-memo">${m.times.join('・')}・1回${m.dose}${m.memo ? `・${esc(m.memo)}` : ''}</span></span>
            <span class="dl-when">${m.stock == null ? '' : `残り ${m.stock}`}<small>${d == null ? '' : low ? `<b class="up">あと約${d}日分</b>` : `約${d}日分`}</small>
              ${low ? '<button class="mini" data-shop>買い物リストへ</button>' : ''}</span>
          </li>`;
        }).join('')
      : '<li class="empty">まだありません</li>';
  }

  function toggle(id, time) {
    const m = state.meds.find((x) => x.id === id);
    if (!m) return;
    const iso = toISO(today());
    const key = `${id}@${time}`;
    const day = (state.log[iso] ||= {});
    if (day[key]) {
      delete day[key];
      if (m.stock != null) m.stock += m.dose;
    } else {
      day[key] = Date.now();
      if (m.stock != null) {
        m.stock = Math.max(0, m.stock - m.dose);
        const d = daysLeft(m);
        if (d != null && d < LOW_DAYS) toast(`💊 ${m.name} が残り約${d}日分です`);
      }
    }
    // 古い記録は90日分だけ残す
    const cutoff = toISO(addDays(today(), -90));
    for (const k of Object.keys(state.log)) if (k < cutoff) delete state.log[k];
    save();
  }

  function resetForm() {
    form.reset();
    editingId = null;
    $('#md-form-title').textContent = 'お薬・サプリを追加';
    $('#md-submit').textContent = '追加';
    $('#md-cancel').hidden = true;
    $('#md-delete').hidden = true;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = form.elements;
    const times = parseTimes(f.times.value);
    if (!times.length) { await notice('飲む時刻は「08:00, 20:00」のように入れてください'); return; }
    const prev = state.meds.find((m) => m.id === editingId);
    const data = {
      ...(prev || { created: Date.now(), active: true }),
      id: editingId || uid(), name: f.name.value.trim(), times,
      dose: Math.max(1, Math.round(Number(f.dose.value)) || 1),
      stock: f.stock.value === '' ? null : Math.max(0, Math.round(Number(f.stock.value))),
      memo: f.memo.value.trim(),
    };
    if (!data.name) return;
    const i = state.meds.findIndex((m) => m.id === data.id);
    if (i >= 0) state.meds[i] = data; else state.meds.push(data);
    save();
    resetForm();
    render();
  });
  $('#md-cancel').addEventListener('click', () => { resetForm(); render(); });
  $('#md-delete').addEventListener('click', async () => {
    const m = state.meds.find((x) => x.id === editingId);
    if (!m || !await ask(`「${m.name}」を削除しますか？`)) return;
    state.meds = state.meds.filter((x) => x.id !== m.id);
    save();
    resetForm();
    render();
  });
  $('#md-today').addEventListener('change', (e) => {
    const li = e.target.closest('li[data-id]');
    if (li && e.target.classList.contains('tick')) { toggle(li.dataset.id, li.dataset.time); render(); }
  });
  $('#md-list').addEventListener('click', (e) => {
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    const m = state.meds.find((x) => x.id === li.dataset.id);
    if (!m) return;
    if (e.target.closest('[data-shop]')) {
      toast(Pages.shopping.add(m.name, { from: 'お薬', quiet: true }) ? `🛒 「${m.name}」を買い物リストに入れました` : 'もう買い物リストにあります');
      return;
    }
    editingId = m.id;
    const f = form.elements;
    f.name.value = m.name; f.times.value = m.times.join(', '); f.dose.value = m.dose; f.stock.value = m.stock ?? ''; f.memo.value = m.memo || '';
    $('#md-form-title').textContent = 'お薬を編集';
    $('#md-submit').textContent = '更新';
    $('#md-cancel').hidden = false;
    $('#md-delete').hidden = false;
    render();
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  // 時刻を過ぎて飲んでいないものを通知（1回ずつ）。開いている間は1分ごとに確認
  function notify() {
    const iso = toISO(today());
    for (const { m, time, done } of todayList()) {
      if (!done && time <= nowHM()) notifyOnce(`med|${m.id}|${time}|${iso}`, `💊 ${m.name} の時間です（${time}）`, m.memo || '飲んだらチェックしてください');
    }
  }
  setInterval(() => {
    notify();
    if (!$('[data-page="meds"]').hidden) render();
  }, 60000);

  Pages.meds = { render, notify, todayList, toggle, all: () => state.meds, adherence, takenCount: () => Object.values(state.log).reduce((a, d) => a + Object.keys(d).length, 0) };
})();
