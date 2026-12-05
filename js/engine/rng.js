// @ts-check
/* =========================================================
 * 🎲 RNG — nguồn ngẫu nhiên CÓ SEED dùng chung
 *
 * Trước đây mỗi chỗ gọi Math.random() riêng: không thể tái lập một trận,
 * không làm được "thử thách hằng ngày" (mọi máy phải ra GIỐNG NHAU).
 *
 * Nguyên tắc dùng:
 *   • Rng.next()/int()/pick()/chance() → cho phần ẢNH HƯỞNG TỚI TRẬN
 *     (bốc event, chọn 3 modifier, vẽ bản đồ đường đi, điểm trồi quái,
 *      affix, vàng thưởng). Cùng seed → cùng trận.
 *   • Math.random() → giữ nguyên cho thứ chỉ để NHÌN (hạt, lệch pha, tản đạn,
 *     sai số ngắm của bot). Không cần tái lập, đổi luôn cho tự nhiên.
 *
 * `mulberry32` là hàm băm nhỏ, dãy số trông ngẫu nhiên nhưng chạy lại đúng
 * y hệt từ cùng 1 seed. (Chuyển từ level.js sang đây để dùng chung.)
 * ========================================================= */
window.Rng = /** @type {any} */ ({
  seed: 1,
  _f: null,

  /* hàm sinh số từ seed — cũng export để nơi khác tự tạo dãy riêng */
  mulberry32(seed) {
    let a = seed | 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },

  /* đặt seed cho dãy toàn cục (0 cũng là seed hợp lệ → ép về số dương) */
  setSeed(n) {
    const s = (Number.isFinite(n) ? Math.floor(n) : 1) | 0;
    this.seed = s === 0 ? 1 : s;
    this._f = this.mulberry32(this.seed);
    return this.seed;
  },

  /* seed ngẫu nhiên mới (bắt đầu 1 trận thường) */
  randomSeed() {
    return this.setSeed(Math.floor(Math.random() * 0x7FFFFFFF) + 1);
  },

  /* ── API lấy số ── */
  next() { return this._f ? this._f() : Math.random(); },
  int(n) { return Math.floor(this.next() * Math.max(1, n)); },
  range(a, b) { return a + this.next() * (b - a); },
  pick(arr) { return arr.length ? arr[this.int(arr.length)] : null; },
  chance(p) { return this.next() < p; },

  /* xáo trộn TẠI CHỖ (dùng seed → tái lập được) */
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  },

  /* seed theo NGÀY (giờ máy) → thử thách hằng ngày giống nhau trên mọi máy.
   * Dạng YYYY-MM-DD, băm chuỗi thành số nguyên 32-bit ổn định. */
  dailySeed(date) {
    const d = date || new Date();
    const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
      '-' + String(d.getDate()).padStart(2, '0');
    let h = 2166136261; // FNV-1a
    for (let i = 0; i < key.length; i++) {
      h ^= key.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return { key, seed: (h >>> 0) % 0x7FFFFFFF || 1 };
  },
});
