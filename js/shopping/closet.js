'use strict';

// ===================== クローゼット（服の台帳とコーデ） =====================
(() => {
  const isoNow = () => toISO(today());
  const KINDS = ['トップス', 'ボトムス', 'ワンピース', 'アウター', '靴', 'バッグ', '小物'];
  const SEASONS = ['春', '夏', '秋', '冬'];
  // 今の季節（3〜5月は春…）
  const seasonNow = (d = today()) => SEASONS[Math.floor(((d.getMonth() + 10) % 12) / 3)];
  const worn = (x) => (x.worn || []).length;
  const perWear = (x) => (x.price && worn(x) ? Math.round(x.price / worn(x)) : null);
  const lastWorn = (x) => (x.worn || []).at(-1) || null;
  const idle = (x) => { const l = lastWorn(x) || x.bought; return l ? -daysBetween(today(), parseDate(l)) : null; };
  const fitsNow = (x, s = seasonNow()) => !(x.seasons || []).length || x.seasons.includes(s);
  const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
  // 今日のコーデ：季節に合い、最近着ていないものを優先して1組選ぶ
  function outfit(items, s = seasonNow()) {
    const pool = (k) => {
      const xs = items.filter((x) => x.kind === k && fitsNow(x, s) && !x.away);
      const fresh = xs.filter((x) => lastWorn(x) !== isoNow() && (idle(x) ?? 99) >= 3);
      return fresh.length ? fresh : xs;
    };
    const one = pool('ワンピース');
    const tops = pool('トップス'), bottoms = pool('ボトムス');
    const useOne = one.length && (!tops.length || !bottoms.length || Math.random() < 0.3);
    const base = useOne ? [pick(one)] : tops.length && bottoms.length ? [pick(tops), pick(bottoms)] : [];
    if (!base.length) return [];
    const outer = s === '冬' || s === '秋' ? pool('アウター') : [];
    const shoes = pool('靴');
    return [...base, ...(outer.length ? [pick(outer)] : []), ...(shoes.length ? [pick(shoes)] : [])];
  }
  let suggestion = null;

  const api = crudPage({
    key: 'kurashi-closet-v1',
    page: 'closet',
    title: 'クローゼット',
    intro: '服を写真といっしょに登録すると、似た服を買ってしまうのを防げます。「今日着た」を押すと、1回あたりの値段と、ずっと着ていない服が分かります。',
    fields: [
      { name: 'name', label: '名前', required: true, placeholder: '例：白のシャツ' },
      { name: 'kind', label: '種類', type: 'select', options: KINDS },
      { name: 'color', label: '色（任意）', placeholder: '例：白', suggest: (xs) => xs.map((x) => x.color) },
      { name: 'brand', label: 'ブランド・買った店（任意）', suggest: (xs) => xs.map((x) => x.brand) },
      { name: 'price', label: '値段（円・任意）', type: 'number', min: 0, step: 1 },
      { name: 'bought', label: '買った日（任意）', type: 'date' },
      { name: 'seasons', label: '着る季節（選ばなければ通年）', type: 'checks', options: SEASONS, wide: true },
      { name: 'away', label: 'しまってある・クリーニング中', type: 'checkbox' },
      { name: 'photos', label: '写真を追加', type: 'photos' },
      { name: 'memo', label: 'メモ（任意）', placeholder: '例：洗濯ネットに入れる' },
    ],
    find: { icon: '👕', label: 'クローゼット', text: (x) => `${x.name} ${x.kind} ${x.color || ''} ${x.brand || ''} ${x.memo || ''}`, title: (x) => x.name, sub: (x) => [x.kind, x.color].filter(Boolean).join('・') },
    sort: (a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || (lastWorn(b) || '').localeCompare(lastWorn(a) || ''),
    row: (x) => {
      const i = idle(x);
      return {
        main: `<b>${esc(x.name)}</b>${x.away ? ' <span class="note">しまってある</span>' : ''}`,
        sub: [x.kind, x.color ? esc(x.color) : '', (x.seasons || []).length ? x.seasons.join('') : '通年', worn(x) ? `${worn(x)}回着た` : 'まだ着ていない', perWear(x) ? `1回 ${yen(perWear(x))}` : ''].filter(Boolean).join('・'),
        right: lastWorn(x) ? `${fmtDate(parseDate(lastWorn(x)))}<small>最後に着た日</small>` : x.price ? yen(x.price) : '',
        cls: i != null && i >= 365 ? 'soon' : '',
      };
    },
    actions: [
      { id: 'wear', label: '今日着た', show: (x) => lastWorn(x) !== isoNow(), run: (x) => { x.worn = [...(x.worn || []), isoNow()]; toast(`「${x.name}」${worn(x)}回目${perWear(x) ? `（1回あたり${yen(perWear(x))}）` : ''}`); } },
      { id: 'unwear', label: '今日着たを取り消す', show: (x) => lastWorn(x) === isoNow(), run: (x) => { x.worn = x.worn.slice(0, -1); } },
    ],
    summary: (items) => {
      if (!items.length) return '';
      const s = seasonNow();
      const count = KINDS.map((k) => [k, items.filter((x) => x.kind === k).length]).filter(([, n]) => n);
      const sleepers = items.filter((x) => !x.away && (idle(x) ?? 0) >= 365);
      const total = items.reduce((a, x) => a + (x.price || 0), 0);
      if (suggestion) suggestion = suggestion.map((x) => api.find(x.id)).filter(Boolean);
      return `<div class="stats-row"><div><small>服の数</small><b>${items.length}着</b><small>${count.map(([k, n]) => `${k}${n}`).join('・')}</small></div>${total ? `<div><small>値段の合計</small><b>${yen(total)}</b></div>` : ''}<div><small>1年着ていない</small><b class="${sleepers.length ? 'up' : ''}">${sleepers.length}着</b></div></div>
        <div class="cz-outfit"><div class="list-head"><h3 class="dc-h">今日のコーデ（${s}）</h3><button type="button" class="ghost mini" id="cz-pick">${suggestion ? '別の組み合わせ' : '選んでもらう'}</button></div>
        ${suggestion ? (suggestion.length ? `<ul class="cz-set">${suggestion.map((x) => `<li>${(x.photos || [])[0] ? `<span class="nt-photo cz-ph" data-photo="${x.photos[0]}"></span>` : ''}<span><b>${esc(x.name)}</b><small>${esc(x.kind)}</small></span></li>`).join('')}</ul><p><button type="button" class="primary mini" id="cz-wear">この組み合わせを今日着た</button></p>` : '<p class="note">トップスとボトムス（またはワンピース）を登録すると選べます</p>') : ''}</div>
        ${sleepers.length ? `<p class="note">1年以上着ていない服：${sleepers.slice(0, 8).map((x) => esc(x.name)).join('、')}${sleepers.length > 8 ? ' ほか' : ''}。手放すか、着る日を決めてみては？</p>` : ''}`;
    },
    listTitle: '服',
    addLabel: '登録する',
  });
  const root = document.querySelector('.page[data-page="closet"]');
  root.addEventListener('click', (e) => {
    if (e.target.closest('#cz-pick')) {
      suggestion = outfit(api.all());
      api.render();
      Pages.photos?.fill(root.querySelector('.cz-outfit'));
      $('#cz-pick')?.focus({ preventScroll: true });
    } else if (e.target.closest('#cz-wear') && suggestion) {
      suggestion.forEach((x) => { if (lastWorn(x) !== isoNow()) x.worn = [...(x.worn || []), isoNow()]; });
      api.save();
      toast(`${suggestion.length}着を「今日着た」にしました`);
      suggestion = null;
      api.render();
    }
  });
  Object.assign(Pages.closet, { outfit, seasonNow, perWear, idle });
})();
