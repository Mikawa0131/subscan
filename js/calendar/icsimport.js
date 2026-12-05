'use strict';

// ===================== 予定の取り込み（.ics：Googleカレンダー・iPhone・Outlook など） =====================
// ファイルは端末の中だけで読む。毎日・毎週・隔週・毎月・毎年の繰り返しにも対応。
(() => {
  const unescape = (s) => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');

  // 「YYYYMMDD」または「YYYYMMDDTHHMMSS(Z)」→ { date, time }。Z（世界標準時）は日本時間などの端末の時刻に直す
  function parseDT(v) {
    const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
    if (!m) return null;
    if (!m[4]) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: '' };
    const d = m[7]
      ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]))
      : new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    return { date: toISO(d), time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` };
  }

  function parse(text) {
    // 折り返された行（先頭が空白）をつなぐ
    const lines = text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
    const events = [];
    let cur = null;
    for (const line of lines) {
      if (line === 'BEGIN:VEVENT') { cur = {}; continue; }
      if (line === 'END:VEVENT') { if (cur) events.push(cur); cur = null; continue; }
      if (!cur) continue;
      const i = line.indexOf(':');
      if (i < 0) continue;
      const [name] = line.slice(0, i).split(';');
      cur[name.toUpperCase()] = line.slice(i + 1);
    }
    return events.map((v) => {
      const start = v.DTSTART && parseDT(v.DTSTART);
      if (!start || !v.SUMMARY) return null;
      const end = v.DTEND && parseDT(v.DTEND);
      let repeat = '', until = '', partial = false;
      if (v.RRULE) {
        const r = Object.fromEntries(v.RRULE.split(';').map((kv) => kv.split('=')));
        const iv = Number(r.INTERVAL || 1);
        repeat = { DAILY: iv === 1 ? 'daily' : '', WEEKLY: iv === 1 ? 'weekly' : iv === 2 ? 'biweekly' : '', MONTHLY: iv === 1 ? 'monthly' : '', YEARLY: iv === 1 ? 'yearly' : '' }[r.FREQ] || '';
        // 「毎週月・水・金」のような複数曜日などは、1回目だけ取り込む
        if (!repeat || (r.BYDAY && r.BYDAY.includes(','))) { repeat = ''; partial = true; }
        if (r.UNTIL) until = parseDT(r.UNTIL)?.date || '';
        if (r.COUNT && repeat) partial = true;
      }
      return {
        uid: v.UID || '', title: unescape(v.SUMMARY).slice(0, 80), date: start.date, time: start.time,
        end: start.time && end && end.date === start.date ? end.time : '',
        place: v.LOCATION ? unescape(v.LOCATION).slice(0, 60) : '',
        memo: v.DESCRIPTION ? unescape(v.DESCRIPTION).replace(/\s+/g, ' ').slice(0, 120) : '',
        repeat, until, partial,
      };
    }).filter(Boolean);
  }

  async function importFile(file, { confirmFn = ask } = {}) {
    const list = parse(await file.text());
    if (!list.length) { await notice('予定が見つかりませんでした（.ics 形式のファイルを選んでください）'); return 0; }
    const have = new Set(Pages.events.all().map((e) => e.icsUid).filter(Boolean));
    const fresh = list.filter((x) => !x.uid || !have.has(x.uid));
    const partial = fresh.filter((x) => x.partial).length;
    if (!fresh.length) { toast('すべて取り込み済みです'); return 0; }
    if (!await confirmFn(`「${file.name}」から ${fresh.length}件の予定を取り込みます。${list.length - fresh.length ? `（取り込み済みの ${list.length - fresh.length}件は除きます）` : ''}${partial ? `\n※ 複雑な繰り返し ${partial}件は、1回目だけ取り込みます。` : ''}`)) return 0;
    fresh.forEach((x) => Pages.events.add({ title: x.title, date: x.date, time: x.time, end: x.end, place: x.place, memo: x.memo, repeat: x.repeat, until: x.until, icsUid: x.uid }));
    toast(`📥 ${fresh.length}件の予定を取り込みました`);
    Pages.refresh();
    return fresh.length;
  }

  $('#ics-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) importFile(file).catch(() => notice('ファイルを読み込めませんでした'));
  });

  Pages.icsImport = { parse, importFile };
})();
