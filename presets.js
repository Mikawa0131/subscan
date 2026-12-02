'use strict';

// サービス名の入力候補。金額は登録時の「目安」です（税込・円）。
// 価格は改定されることがあるので、実際の請求額に合わせて直してください。
// 自由に追加・修正してOKです：
//   { name, category, amount, cycle, kind?, variable? }
//   cycle    : 'monthly' | 'bimonthly' | 'quarterly' | 'semiannual' | 'yearly' | 'weekly'
//   kind     : 'fixed' で固定費（省略するとサブスク）
//   amount   : 省略すると金額は入れない（家賃など人によって違うもの）
//   variable : true で「毎回金額が変わる」にチェック
const PRESETS = [
  // ===== 固定費 =====
  { name: '家賃', category: '住まい', cycle: 'monthly', kind: 'fixed' },
  { name: '管理費・共益費', category: '住まい', cycle: 'monthly', kind: 'fixed' },
  { name: '住宅ローン', category: '住まい', cycle: 'monthly', kind: 'fixed' },
  { name: '駐車場代', category: '住まい', cycle: 'monthly', kind: 'fixed' },
  { name: '電気代', category: '光熱費', cycle: 'monthly', kind: 'fixed', variable: true },
  { name: 'ガス代', category: '光熱費', cycle: 'monthly', kind: 'fixed', variable: true },
  { name: '水道代', category: '光熱費', cycle: 'bimonthly', kind: 'fixed', variable: true },
  { name: 'スマホ代', category: '通信', cycle: 'monthly', kind: 'fixed' },
  { name: 'インターネット回線', category: '通信', cycle: 'monthly', kind: 'fixed' },
  { name: 'NHK受信料', category: '通信', amount: 1100, cycle: 'monthly', kind: 'fixed' },
  { name: '生命保険', category: '保険', cycle: 'monthly', kind: 'fixed' },
  { name: '医療保険', category: '保険', cycle: 'monthly', kind: 'fixed' },
  { name: '自動車保険', category: '保険', cycle: 'yearly', kind: 'fixed' },
  { name: '火災保険', category: '保険', cycle: 'yearly', kind: 'fixed' },
  { name: '自動車税', category: '税金', cycle: 'yearly', kind: 'fixed' },
  { name: '奨学金の返済', category: 'ローン', cycle: 'monthly', kind: 'fixed' },
  { name: 'ジム・習い事', category: '健康・学び', cycle: 'monthly', kind: 'fixed' },
  { name: '保育料・学費', category: '子ども', cycle: 'monthly', kind: 'fixed' },

  // ===== サブスク =====
  // 動画
  { name: 'Netflix（広告つきスタンダード）', category: '動画', amount: 890, cycle: 'monthly' },
  { name: 'Netflix（スタンダード）', category: '動画', amount: 1590, cycle: 'monthly' },
  { name: 'Netflix（プレミアム）', category: '動画', amount: 2290, cycle: 'monthly' },
  { name: 'Disney+（スタンダード）', category: '動画', amount: 1140, cycle: 'monthly' },
  { name: 'U-NEXT', category: '動画', amount: 2189, cycle: 'monthly' },
  { name: 'Hulu', category: '動画', amount: 1026, cycle: 'monthly' },
  { name: 'ABEMAプレミアム', category: '動画', amount: 1080, cycle: 'monthly' },
  { name: 'DAZN', category: '動画', amount: 4200, cycle: 'monthly' },
  { name: 'YouTube Premium', category: '動画', amount: 1280, cycle: 'monthly' },
  { name: 'dアニメストア', category: '動画', amount: 550, cycle: 'monthly' },

  // 音楽
  { name: 'Spotify Premium', category: '音楽', amount: 1080, cycle: 'monthly' },
  { name: 'Apple Music', category: '音楽', amount: 1080, cycle: 'monthly' },
  { name: 'Amazon Music Unlimited', category: '音楽', amount: 1080, cycle: 'monthly' },
  { name: 'YouTube Music Premium', category: '音楽', amount: 1080, cycle: 'monthly' },
  { name: 'LINE MUSIC', category: '音楽', amount: 980, cycle: 'monthly' },

  // 買い物・会員
  { name: 'Amazonプライム（年払い）', category: '買い物', amount: 5900, cycle: 'yearly' },
  { name: 'Amazonプライム（月払い）', category: '買い物', amount: 600, cycle: 'monthly' },
  { name: 'LYPプレミアム', category: '買い物', amount: 508, cycle: 'monthly' },

  // 本・雑誌・ニュース
  { name: 'Kindle Unlimited', category: '本・雑誌', amount: 980, cycle: 'monthly' },
  { name: 'Audible', category: '本・雑誌', amount: 1500, cycle: 'monthly' },
  { name: 'dマガジン', category: '本・雑誌', amount: 580, cycle: 'monthly' },
  { name: '楽天マガジン', category: '本・雑誌', amount: 572, cycle: 'monthly' },
  { name: '日経電子版', category: 'ニュース', amount: 4277, cycle: 'monthly' },

  // クラウド・仕事
  { name: 'iCloud+（50GB）', category: 'クラウド', amount: 150, cycle: 'monthly' },
  { name: 'iCloud+（200GB）', category: 'クラウド', amount: 450, cycle: 'monthly' },
  { name: 'iCloud+（2TB）', category: 'クラウド', amount: 1500, cycle: 'monthly' },
  { name: 'Google One（100GB）', category: 'クラウド', amount: 250, cycle: 'monthly' },
  { name: 'Google One（2TB）', category: 'クラウド', amount: 1300, cycle: 'monthly' },
  { name: 'Dropbox Plus', category: 'クラウド', amount: 1500, cycle: 'monthly' },
  { name: 'Microsoft 365 Personal', category: '仕事', amount: 21300, cycle: 'yearly' },
  { name: 'Adobe Creative Cloud', category: '仕事', amount: 7780, cycle: 'monthly' },
  { name: 'ChatGPT Plus', category: '仕事', amount: 3000, cycle: 'monthly' },
  { name: 'Claude Pro', category: '仕事', amount: 3000, cycle: 'monthly' },

  // ゲーム
  { name: 'Nintendo Switch Online', category: 'ゲーム', amount: 2400, cycle: 'yearly' },
  { name: 'PlayStation Plus エッセンシャル', category: 'ゲーム', amount: 850, cycle: 'monthly' },
  { name: 'Xbox Game Pass Ultimate', category: 'ゲーム', amount: 1450, cycle: 'monthly' },

  // その他
  { name: 'Apple One（個人）', category: 'その他', amount: 1200, cycle: 'monthly' },
];
