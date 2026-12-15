'use strict';

// ===================== データの整理（容量の表示・古い記録の削除） =====================
(() => {
  const LABELS = {
    'subscan-v1': '💳 支払い', 'subscan-settings-v1': '🔔 通知の設定', 'kurashi-budget-v1': '📒 家計簿', 'kurashi-todos-v1': '✅ ToDo',
    'kurashi-habits-v1': '🔥 習慣', 'kurashi-notes-v1': '📝 メモ・日記', 'kurashi-events-v1': '📅 予定・記念日', 'kurashi-shopping-v1': '🛒 買い物リスト',
    'kurashi-todo-log-v1': '✅ ToDoの完了記録', 'kurashi-stock-v1': '📦 在庫', 'kurashi-recipes-v1': '🍳 レシピ・献立', 'kurashi-focus-v1': '⏱ 集中の記録',
    'kurashi-expiry-v1': '⏳ 期限', 'kurashi-savings-v1': '🎯 貯金', 'kurashi-health-v1': '🩺 体調', 'kurashi-meds-v1': '💊 お薬',
    'kurashi-wish-v1': '🛍️ 欲しいもの', 'kurashi-split-v1': '🧮 割り勘', 'kurashi-media-v1': '📚 読書・映画', 'kurashi-cards-v1': '🃏 単語帳',
    'kurashi-goals-v1': '🏁 目標', 'kurashi-chores-v1': '🧹 家事', 'kurashi-points-v1': '🎁 ふるさと納税・ポイント',
    'kurashi-trips-v1': '🧳 旅行', 'kurashi-family-v1': '👪 家族・ペット', 'kurashi-emergency-v1': '🆘 もしものとき', 'kurashi-barcodes-v1': '📷 バーコード',
    'kurashi-garbage-v1': '🗑️ ゴミ出し', 'kurashi-fridge-v1': '🧊 冷蔵庫', 'kurashi-bousai-v1': '⛑️ 防災備蓄', 'kurashi-bousai-conf-v1': '⛑️ 防災備蓄の設定', 'kurashi-loans-v1': '🏦 ローン', 'kurashi-tools-v1': '🧰 道具箱',
    'kurashi-income-v1': '💴 定期収入', 'kurashi-assets-v1': '📈 資産', 'kurashi-poikatsu-v1': '🪙 ポイ活', 'kurashi-allowance-v1': '👛 お小遣い帳', 'kurashi-medical-v1': '🏥 医療費控除', 'kurashi-exchange-v1': '💱 両替メモ',
    'kurashi-mealprep-v1': '🍱 作り置き', 'kurashi-meals-v1': '🥗 食事・水分', 'kurashi-plants-v1': '🪴 植物', 'kurashi-care-v1': '👕 洗濯表示',
    'kurashi-cycle-v1': '🌸 周期', 'kurashi-checkup-v1': '🩺 検診結果', 'kurashi-workout-v1': '🏃 運動', 'kurashi-sleep-v1': '😴 睡眠', 'kurashi-mind-v1': '🧘 呼吸・休憩',
    'kurashi-til-v1': '💡 今日の学び', 'kurashi-quotes-v1': '💬 名言', 'kurashi-bucket-v1': '🌈 やりたいこと', 'kurashi-phrase-v1': '🗣️ 1日1フレーズ', 'kurashi-practice-v1': '🎸 練習ログ',
    'kurashi-where-v1': '🔎 あれどこ？', 'kurashi-car-v1': '🚗 車・バイク', 'kurashi-repairs-v1': '🔧 修理・工事', 'kurashi-prices-v1': '🏷️ 底値', 'kurashi-belongings-v1': '📺 持ち物台帳', 'kurashi-parcels-v1': '🚚 届く荷物', 'kurashi-utility-v1': '⚡ 光熱費',
    'kurashi-people-v1': '🙂 人のメモ', 'kurashi-gifts-v1': '🎁 贈り物', 'kurashi-shugi-v1': '💌 ご祝儀・香典', 'kurashi-nenga-v1': '📮 年賀状', 'kurashi-lend-v1': '🤝 貸し借り', 'kurashi-shops-v1': '🍽️ お店リスト',
    'kurashi-shift-v1': '💼 シフト', 'kurashi-timelog-v1': '⏱️ 時間の記録', 'kurashi-timelog-run-v1': '⏱️ 計っている途中', 'kurashi-timetable-v1': '🗓️ 時間割', 'kurashi-study-v1': '📚 学習計画', 'kurashi-clocks-v1': '🌐 世界時計', 'kurashi-decide-v1': '⚖️ 比較して決める',
    'kurashi-vitals-v1': '🩺 血圧・体温', 'kurashi-symptoms-v1': '🤕 症状の日記', 'kurashi-clinic-v1': '🏥 通院', 'kurashi-quit-v1': '🚭 禁煙・禁酒', 'kurashi-lifts-v1': '🏋️ 筋トレ',
    'kurashi-loansim-v1': '🏦 ローンの試算', 'kurashi-future-v1': '🔭 将来の見通し', 'kurashi-challenge-v1': '🐷 貯金チャレンジ',
    'kurashi-sketch-v1': '✏️ 手書きメモ', 'kurashi-voice-v1': '🎙️ 録音メモ', 'kurashi-mindmap-v1': '🧠 マインドマップ', 'kurashi-closet-v1': '👕 クローゼット', 'kurashi-brain-v1': '🧩 脳トレ', 'kurashi-typing-v1': '⌨️ タイピング',
  };
  const fmt = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(bytes / 1024))}KB`);

  async function render() {
    // localStorage は1文字を2バイトとして数えるブラウザが多い
    const rows = DATA_KEYS.map((k) => {
      let len = 0;
      try { len = (localStorage.getItem(k) || '').length * 2; } catch { /* 無視 */ }
      return [LABELS[k] || k, len];
    }).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
    const total = rows.reduce((a, [, n]) => a + n, 0);
    const LIMIT = 5 * 1048576;
    const max = rows.length ? rows[0][1] : 1;
    let photo = '';
    try {
      const s = await Pages.photos.stats();
      if (s.count) photo = `<p class="note">📷 写真：${s.count}枚・${fmt(s.bytes)}（この端末だけ）${s.orphans.length ? `・使われていない写真 ${s.orphans.length}枚` : ''}</p>`;
    } catch { /* 写真の保存場所が使えない環境 */ }
    $('#cl-usage').innerHTML = `
      <div class="cl-total"><span>データ合計 <b>${fmt(total)}</b>（保存できる目安 約5MB の ${Math.round((total / LIMIT) * 100)}%）</span></div>
      <div class="meter ${total / LIMIT > 0.8 ? 'over' : total / LIMIT > 0.6 ? 'near' : ''}"><span style="width:${Math.min(100, (total / LIMIT) * 100)}%"></span></div>
      <details><summary class="link">内訳を見る</summary>
        <div class="breakdown cl-rows">${rows.map(([name, n]) => `<div class="bar-row"><span class="name">${name}</span><div class="bar"><span style="width:${(n / max) * 100}%"></span></div><span class="amt">${fmt(n)}</span></div>`).join('') || '<p class="empty">まだデータはありません</p>'}</div>
      </details>${photo}`;
  }

  const yearsAgo = (n) => { const t = today(); return toISO(new Date(t.getFullYear() - n, t.getMonth(), t.getDate())); };
  const JOBS = {
    todo: { what: '完了から90日以上たったToDo', run: (dry) => Pages.todo.removeDoneBefore(toISO(addDays(today(), -90)), dry) },
    budget: { what: () => `${$('#cl-budget-years').value}年より前の家計簿の記録`, run: (dry) => Pages.budget.removeBefore(yearsAgo(Number($('#cl-budget-years').value)), dry) },
    health: { what: '2年より前の体調の記録', run: (dry) => Pages.health.removeBefore(yearsAgo(2), dry) },
  };

  $('#form-settings').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-clean]');
    if (!b) return;
    const kind = b.dataset.clean;
    if (kind === 'photos') {
      const s = await Pages.photos.stats().catch(() => null);
      if (!s || !s.orphans.length) { toast('使われていない写真はありません'); return; }
      if (!await ask(`どこにも使われていない写真 ${s.orphans.length}枚（${fmt(s.orphans.reduce((a, p) => a + p.size, 0))}）を削除します。元に戻せません。よろしいですか？`)) return;
      toast(`📷 ${await Pages.photos.cleanOrphans()}枚の写真を削除しました`);
    } else {
      const job = JOBS[kind];
      const what = typeof job.what === 'function' ? job.what() : job.what;
      const n = job.run(true);
      if (!n) { toast(`${what}はありません`); return; }
      if (!await ask(`${what} ${n}件を削除します。元に戻せません。よろしいですか？`)) return;
      job.run(false);
      toast(`${n}件を削除しました`);
    }
    render();
  });

  Pages.cleanup = { render };
})();
