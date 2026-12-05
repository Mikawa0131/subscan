'use strict';

// ===================== データの形の版と移行 =====================
// 保存データの形を変える（項目名を変える・分ける・まとめる）ときに、今使っている人のデータを新しい形に直す仕組み。
// すべての機能がデータを読む前に動かすため、index.html でいちばん最初に読み込む。
//
// 形を変えるときの手順：
//   1. SCHEMA_VERSION を 1 上げる
//   2. MIGRATIONS に「その番号: 直す処理」を足す（下の例を参照）。直す処理は何度動いても壊れないように書く
//   3. tests/tests.js に、古い形のデータが新しい形になることを確かめるテストを足す
//
// 番号のないデータ（この仕組みより前のデータ・バックアップ・同期データ）は版 1 として扱う。

const SCHEMA_KEY = 'kurashi-schema-v1'; // この端末のデータの版（同期・バックアップのデータそのものには含めない）
const SCHEMA_VERSION = 1;

// 版 N にするための処理。edit(キー, 直す関数) で保存データを読み、直した値を返すと保存される
const MIGRATIONS = {
  // 例：家計簿の「memo」を「note」に名前を変えるなら
  // 2: ({ edit }) => edit('kurashi-budget-v1', (s) => {
  //   s.tx.forEach((t) => { if ('memo' in t) { t.note = t.memo; delete t.memo; } });
  //   return s;
  // }),
};

const Schema = (() => {
  // storage を差し替えられるようにしてある（テストは保存できない隔離環境なので、偽物の保存場所を渡す）
  // storage を省くと本物の保存場所（localStorage）。隔離環境では触れただけで失敗するので try の中で取る
  function run(storage = null, migrations = MIGRATIONS, target = SCHEMA_VERSION) {
    let from;
    try {
      storage ||= localStorage;
      from = Number(storage.getItem(SCHEMA_KEY)) || 1;
    } catch { return { status: 'unavailable' }; }
    if (from > target) return { status: 'newer', from, target }; // 新しい版のアプリで保存されたデータ：触らない
    const edit = (key, fn) => {
      const raw = storage.getItem(key);
      if (raw == null) return; // その機能を使っていない
      const next = fn(JSON.parse(raw));
      if (next !== undefined) storage.setItem(key, JSON.stringify(next));
    };
    let v = from;
    try {
      while (v < target) {
        const step = migrations[v + 1];
        if (step) step({ edit, storage });
        v += 1;
        storage.setItem(SCHEMA_KEY, String(v)); // 1段ずつ記録（途中で失敗しても、次はそこから続ける）
      }
    } catch (e) {
      return { status: 'error', from, at: v + 1, error: e };
    }
    if (from === target) {
      try { if (storage.getItem(SCHEMA_KEY) == null) storage.setItem(SCHEMA_KEY, String(target)); } catch { /* 無視 */ }
    }
    return { status: from < target ? 'migrated' : 'ok', from, target };
  }

  // バックアップの復元・同期で取り込んだデータの版を記録する（次の起動で移行が走る）
  function setStored(v) { try { localStorage.setItem(SCHEMA_KEY, String(v || 1)); } catch { /* 無視 */ } }

  const result = run();
  return { run, setStored, result, current: SCHEMA_VERSION };
})();
