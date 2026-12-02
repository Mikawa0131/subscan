'use strict';

// ===================== ことばの読み取り（検索窓・音声入力で使う） =====================
// 「明日10時に歯医者」「ランチ 1200円」「牛乳を買う」のような日本語から、
// 日付・時刻・金額・内容を取り出して、どこに入れるのがよさそうかを推測する。
const NLP = (() => {
  const Z2H = (s) => s.replace(/[０-９：／，．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  const WD = { 日: 0, 月: 1, 火: 2, 水: 3, 木: 4, 金: 5, 土: 6 };

  function parse(input) {
    let s = Z2H(input).trim();
    const t = today();
    let date = null, time = '', amount = null;
    const cut = (re) => { const m = s.match(re); if (m) s = s.replace(m[0], ' '); return m; };

    // ---- 金額 ----
    let m = cut(/(?:¥|￥)\s*([\d,]+)|([\d,]+)\s*円/);
    if (m) amount = Number((m[1] || m[2]).replace(/,/g, ''));

    // ---- くり返し（「毎日」「毎週火曜」「毎月10日」「毎年」） ----
    let repeat = '';
    const nextWd = (wd) => addDays(t, (wd - t.getDay() + 7) % 7); // 今日を含む次のその曜日
    const nextDay = (day, from = t) => {
      const last = (y, mo) => new Date(y, mo + 1, 0).getDate();
      let d = new Date(from.getFullYear(), from.getMonth(), Math.min(day, last(from.getFullYear(), from.getMonth())));
      if (d < from) d = new Date(from.getFullYear(), from.getMonth() + 1, Math.min(day, last(from.getFullYear(), from.getMonth() + 1)));
      return d;
    };
    if ((m = cut(/毎日/))) { repeat = 'daily'; date = t; }
    else if ((m = cut(/隔週\s*([日月火水木金土])曜(?:日)?/))) { repeat = 'biweekly'; date = nextWd(WD[m[1]]); }
    else if ((m = cut(/毎週\s*([日月火水木金土])曜(?:日)?/))) { repeat = 'weekly'; date = nextWd(WD[m[1]]); }
    else if ((m = cut(/毎週/))) { repeat = 'weekly'; date = t; }
    else if ((m = cut(/毎月\s*(\d{1,2})\s*日/))) { repeat = 'monthly'; date = nextDay(Number(m[1])); }
    else if ((m = cut(/毎月/))) { repeat = 'monthly'; date = t; }
    else if ((m = cut(/毎年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/))) {
      repeat = 'yearly';
      date = new Date(t.getFullYear(), Number(m[1]) - 1, Number(m[2]));
      if (date < t) date = new Date(t.getFullYear() + 1, Number(m[1]) - 1, Number(m[2]));
    } else if ((m = cut(/毎年/))) { repeat = 'yearly'; }

    // ---- 日付 ----
    if (date) { /* くり返しで決まった */ }
    else if ((m = cut(/来月\s*末|翌月末/))) date = new Date(t.getFullYear(), t.getMonth() + 2, 0);
    else if ((m = cut(/今月\s*末|月末/))) date = new Date(t.getFullYear(), t.getMonth() + 1, 0);
    else if ((m = cut(/来月\s*(\d{1,2})\s*日/))) date = nextDay(Number(m[1]), new Date(t.getFullYear(), t.getMonth() + 1, 1));
    else if ((m = cut(/明後日|あさって/))) date = addDays(t, 2);
    else if ((m = cut(/明日|あした/))) date = addDays(t, 1);
    else if ((m = cut(/今日|きょう/))) date = t;
    else if ((m = cut(/(来週|再来週|今週)?\s*([日月火水木金土])曜(?:日)?/))) {
      const target = WD[m[2]];
      const monday = addDays(t, -((t.getDay() + 6) % 7));
      const weekOffset = m[1] === '来週' ? 7 : m[1] === '再来週' ? 14 : 0;
      date = addDays(monday, weekOffset + ((target + 6) % 7));
      if (!m[1] && date < t) date = addDays(date, 7); // 「金曜」だけなら次に来る金曜
    } else if ((m = cut(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/)) || (m = cut(/(?<![\d:])(\d{1,2})\/(\d{1,2})(?![\d:])/))) {
      date = new Date(t.getFullYear(), Number(m[1]) - 1, Number(m[2]));
      if (date < addDays(t, -60)) date = new Date(t.getFullYear() + 1, Number(m[1]) - 1, Number(m[2]));
    } else if ((m = cut(/(?<![\d月/])(\d{1,2})\s*日(?!間)/))) {
      date = new Date(t.getFullYear(), t.getMonth(), Number(m[1]));
      if (date < t) date = new Date(t.getFullYear(), t.getMonth() + 1, Number(m[1]));
    }

    // ---- 時刻 ----
    if ((m = cut(/(午前|午後|朝|夜|夕方)?\s*(\d{1,2}):(\d{2})/)) || (m = cut(/(午前|午後|朝|夜|夕方)?\s*(\d{1,2})\s*時\s*(半|\d{1,2}\s*分)?/))) {
      let h = Number(m[2]);
      const min = m[3] === '半' ? 30 : m[3] ? parseInt(m[3], 10) : 0;
      if ((m[1] === '午後' || m[1] === '夜' || m[1] === '夕方') && h < 12) h += 12;
      if (h <= 24 && min < 60) time = `${String(h % 24).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    }

    // ---- 意図（どこに入れるか） ----
    const shop = /(を|も)?\s*(買う|買い物|かう|買っておく|買わなきゃ)/;
    let intent = 'todo';
    if (amount && !/(払う|振込|支払)/.test(s)) intent = 'expense';
    else if (shop.test(s)) intent = 'shop';
    else if (time || /予定|約束|会議|ミーティング|飲み会|病院|歯医者|美容院|面接|デート/.test(s)) intent = date || time ? 'event' : 'todo';

    // ---- 内容（余分な助詞・語尾を落とす） ----
    const LEAD = /^(までに|まで|から|に|で|は|を|の)\s*/;
    let title = s.replace(shop, '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/(を)?(やる|する|しなきゃ|しないと|忘れずに|リマインド|追加|メモ)$/g, '')
      .trim()
      .replace(LEAD, '')
      .replace(/\s*(に|で|を|は)$/, '')
      .trim();
    if (!title) title = Z2H(input).trim();

    return { text: input, title, date: date ? toISO(date) : '', time, amount, intent, repeat };
  }

  // 支出のカテゴリを言葉から推測
  const CAT_RULES = [
    [/ランチ|昼|夕食|晩ごはん|ディナー|外食|カフェ|コーヒー|スタバ|スターバックス|ドトール|タリーズ|コメダ|飲み会|居酒屋|レストラン|ラーメン|マック|マクドナルド|モスバーガー|ケンタッキー|すき家|吉野家|松屋|サイゼリヤ|ガスト|ウーバーイーツ|Uber ?Eats|出前館|STARBUCKS/i, '外食'],
    [/スーパー|食材|野菜|肉|魚|コンビニ|パン|お菓子|食料|セブン|ローソン|ファミリーマート|ファミマ|イオン|西友|ライフ|まいばすけっと|業務スーパー|成城石井/, '食費'],
    [/電車|バス|タクシー|ガソリン|駐車|新幹線|交通|Suica|suica|SUICA|PASMO|JR|ＪＲ|メトロ|ENEOS|出光/, '交通'],
    [/洗剤|ティッシュ|トイレットペーパー|日用品|シャンプー|ドラッグストア|マツモトキヨシ|ウエルシア|ツルハ|スギ薬局|ダイソー|ニトリ|無印良品/, '日用品'],
    [/病院|薬|歯医者|クリニック|整体|サプリ/, '医療・健康'],
    [/本|書籍|講座|セミナー|参考書/, '教育・学び'],
    [/服|靴|美容院|化粧|コスメ|ヘアカット/, '衣服・美容'],
    [/映画|ゲーム|ライブ|カラオケ|趣味|旅行|チケット/, '趣味・娯楽'],
    [/プレゼント|ご祝儀|お祝い|交際/, '交際費'],
  ];
  const guessCategory = (text) => (CAT_RULES.find(([re]) => re.test(text)) || [null, 'その他'])[1];

  return { parse, guessCategory };
})();
