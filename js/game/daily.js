/* =========================================================
 * 📅 DAILY — THỬ THÁCH HẰNG NGÀY
 *
 * Mỗi ngày một seed (Rng.dailySeed theo giờ MÁY) → ai chơi trong cùng ngày
 * đều gặp đúng thứ tự quái, đúng bản đồ đường đi, đúng event/modifier.
 * Kỷ lục lưu riêng theo ngày ở `ss_dailyBest`, KHÔNG lẫn kỷ lục thường.
 *
 * Cách chơi: menu → 📅 THỬ THÁCH NGÀY → vào SINH TỒN với seed của ngày.
 * ========================================================= */
window.Daily = {
  KEY: 'ss_dailyBest',

  /* thông tin ngày hôm nay */
  today() {
    const d = Rng.dailySeed(new Date());
    return { key: d.key, seed: d.seed };
  },

  /* toàn bộ bảng kỷ lục { 'YYYY-MM-DD': { wave, score } } */
  _all() {
    const o = Save.getJSON(this.KEY, {});
    return (o && typeof o === 'object') ? o : {};
  },

  /* kỷ lục của 1 ngày (mặc định hôm nay) */
  best(key) {
    const k = key || this.today().key;
    const rec = this._all()[k];
    return (rec && typeof rec === 'object') ? { wave: rec.wave || 0, score: rec.score || 0 } : { wave: 0, score: 0 };
  },

  /* gọi khi kết thúc trận daily: cập nhật nếu tốt hơn.
   * "Tốt hơn" = WAVE cao hơn, hoặc cùng wave mà ĐIỂM cao hơn (một trận duy nhất —
   * không trộn wave của trận này với điểm của trận khác).
   * Trả về { wave, score, better } — wave/score là KỶ LỤC hiện tại của ngày. */
  submit(wave, score) {
    const t = this.today();
    const all = this._all();
    const cur = all[t.key] || { wave: 0, score: 0 };
    const better = wave > cur.wave || (wave === cur.wave && score > cur.score);
    if (better) {
      all[t.key] = { wave, score };
      Save.setJSON(this.KEY, all);
      return { wave, score, better: true };
    }
    return { wave: cur.wave, score: cur.score, better: false };
  },

  /* dọn kỷ lục cũ (giữ KEEP_DAYS ngày gần nhất) — gọi lúc khởi động */
  prune() {
    const all = this._all();
    const keys = Object.keys(all).sort();
    const lim = Config.DAILY ? Config.DAILY.KEEP_DAYS : 60;
    const drop = keys.slice(0, Math.max(0, keys.length - lim));
    if (!drop.length) return 0;
    for (const k of drop) delete all[k];
    Save.setJSON(this.KEY, all);
    return drop.length;
  },

  /* dựng chuỗi chia sẻ kết quả (dán vào chat) */
  shareText(wave, score) {
    const t = this.today();
    return 'StickStrike — THỬ THÁCH NGÀY ' + t.key + '\n' +
      '🏆 Wave ' + wave + ' · ' + score + ' điểm\n' +
      'Ai phá được không? (seed ' + t.seed + ')';
  },
};
