'use strict';

// ===================== 集中タイマー（ポモドーロ） =====================
// 終了時刻で管理するので、タブを切り替えたり画面を読み直したりしても正しく進む。
(() => {
  const BASE_TITLE = document.title; // 「くらし帳 ― …」。タイマーが止まったらこれに戻す
  const KEY = 'kurashi-focus-v1';        // { sessions: [{ date, min, title, at }] } ※同期対象
  const RUN_KEY = 'kurashi-focus-run-v1'; // 動いているタイマーの状態（この端末だけ）

  let data = readStore(KEY, null);
  if (!data || !Array.isArray(data.sessions)) data = { sessions: [] };
  const save = () => writeStore(KEY, data);

  // run = { phase: 'idle'|'work'|'break', endAt, left(一時停止中の残りms), total(ms), title }
  let run = readStore(RUN_KEY, null) || { phase: 'idle' };
  const saveRun = () => writeStore(RUN_KEY, run);
  let ticker = null;

  const mmss = (ms) => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };
  const workMs = () => Number($('#fc-work').value) * 60000;
  const breakMs = () => Number($('#fc-break').value) * 60000;
  const remaining = () => (run.phase === 'idle' ? workMs() : run.left != null ? run.left : run.endAt - Date.now());
  const running = () => run.phase !== 'idle' && run.left == null;

  // 終わりの合図（音＋通知）
  function chime() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.25, 0.5].forEach((t, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = [880, 988, 1175][i];
        g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.22);
        o.connect(g).connect(ctx.destination);
        o.start(ctx.currentTime + t);
        o.stop(ctx.currentTime + t + 0.25);
      });
    } catch { /* 音が出せない環境 */ }
  }
  function ping(title, body) {
    chime();
    if (settings.notify && notifyAvailable && Notification.permission === 'granted') {
      try { new Notification(title, { body, tag: 'focus' }); } catch { /* 無視 */ }
    }
  }

  function finishPhase() {
    if (run.phase === 'work') {
      const min = Math.round(run.total / 60000);
      data.sessions.push({ date: toISO(today()), min, title: run.title || '', at: Date.now() });
      // 古い記録は1年分だけ残す
      const cutoff = toISO(addDays(today(), -366));
      data.sessions = data.sessions.filter((s) => s.date >= cutoff);
      save();
      ping('⏱ おつかれさまでした！', `${run.title ? `「${run.title}」` : ''}${min}分集中しました。${Math.round(breakMs() / 60000)}分休憩しましょう`);
      toast(`⏱ ${min}分の集中が終わりました。休憩しましょう`);
      run = { phase: 'break', endAt: Date.now() + breakMs(), total: breakMs(), title: run.title };
    } else {
      ping('☕ 休憩おわり', '次の集中を始めましょう');
      toast('☕ 休憩おわり。次もがんばりましょう');
      run = { phase: 'idle' };
    }
    saveRun();
  }

  function tick() {
    if (running() && remaining() <= 0) finishPhase();
    draw();
    const need = running();
    if (need && !ticker) ticker = setInterval(tick, 500);
    if (!need && ticker) { clearInterval(ticker); ticker = null; }
  }

  function draw() {
    const left = remaining();
    const total = run.phase === 'idle' ? workMs() : run.total;
    const label = { idle: '集中', work: '集中中', break: '休憩中' }[run.phase] + (run.left != null && run.phase !== 'idle' ? '（一時停止）' : '');
    $('#fc-time').textContent = mmss(left);
    $('#fc-phase').textContent = label;
    $('#fc-ring').style.setProperty('--p', String(run.phase === 'idle' ? 0 : 1 - left / total));
    $('#fc-ring').dataset.phase = run.phase;
    $('#fc-start').textContent = run.phase === 'idle' ? '▶ 開始' : running() ? '⏸ 一時停止' : '▶ 再開';
    $('#fc-skip').hidden = run.phase !== 'break';
    $('#fc-work').disabled = run.phase !== 'idle';
    $('#fc-break').disabled = run.phase !== 'idle';
    if (run.phase !== 'idle' && document.activeElement !== $('#fc-task')) $('#fc-task').value = run.title || '';

    // 上のバーの小さな表示
    const mini = $('#focus-mini');
    mini.hidden = run.phase === 'idle';
    mini.textContent = `${run.phase === 'work' ? '⏱' : '☕'} ${mmss(left)}${run.left != null ? ' ⏸' : ''}`;
    if (running()) document.title = `${mmss(left)} ${run.phase === 'work' ? '集中' : '休憩'}｜くらし帳`;
    else if (document.title !== BASE_TITLE) document.title = BASE_TITLE;
  }

  function render() {
    // ToDoの候補
    $('#fc-task-list').innerHTML = Pages.todo.todayItems().map((t) => `<option value="${esc(t.title)}">`).join('');
    const todayIso = toISO(today());
    const todays = data.sessions.filter((s) => s.date === todayIso);
    const week = data.sessions.filter((s) => s.date >= toISO(addDays(today(), -6)));
    $('#fc-stats').textContent = `今日 ${todays.length}回・${todays.reduce((a, s) => a + s.min, 0)}分　／　この7日 ${week.reduce((a, s) => a + s.min, 0)}分`;
    tick();
  }

  $('#fc-start').addEventListener('click', () => {
    if (run.phase === 'idle') {
      run = { phase: 'work', endAt: Date.now() + workMs(), total: workMs(), title: $('#fc-task').value.trim() };
    } else if (running()) {
      run.left = run.endAt - Date.now(); // 一時停止
    } else {
      run.endAt = Date.now() + run.left; // 再開
      delete run.left;
    }
    saveRun();
    tick();
  });
  $('#fc-reset').addEventListener('click', async () => {
    if (run.phase === 'work' && !await ask('タイマーをリセットしますか？（この回は記録されません）')) return;
    run = { phase: 'idle' };
    saveRun();
    tick();
  });
  $('#fc-skip').addEventListener('click', () => { run = { phase: 'idle' }; saveRun(); tick(); });
  $('#fc-task').addEventListener('change', (e) => { if (run.phase !== 'idle') { run.title = e.target.value.trim(); saveRun(); } });
  ['#fc-work', '#fc-break'].forEach((s) => $(s).addEventListener('change', draw));

  tick();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

  Pages.focus = {
    render,
    sessions: () => data.sessions,
    minutesBetween: (f, t) => data.sessions.filter((s) => s.date >= f && s.date <= t).reduce((a, s) => a + s.min, 0),
  };
})();
