// @ts-check
/* =========================================================
 * 💾 SAVE — một cửa duy nhất cho localStorage của game
 *
 *  · Mọi khoá của game đều có tiền tố 'ss_' (giữ nguyên tên cũ,
 *    save của người chơi đang chơi không bị mất).
 *  · Có số phiên bản ('ss_saveVer') để sau này nâng cấp dữ liệu.
 *  · Xuất / nhập 1 file JSON để đổi máy hoặc sao lưu.
 *  · Xoá hết = chỉ xoá khoá 'ss_*', không đụng dữ liệu web khác.
 * ========================================================= */
window.Save = /** @type {any} */ ({
  VERSION: 1,
  PREFIX: 'ss_',
  VER_KEY: 'ss_saveVer',

  /* ── đọc / ghi cơ bản (lỗi localStorage bị chặn thì trả mặc định) ── */
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : v;
    } catch (e) { return fallback; }
  },

  getNum(key, fallback) {
    const v = parseFloat(this.get(key, ''));
    return isFinite(v) ? v : fallback;
  },

  getJSON(key, fallback) {
    try {
      const v = JSON.parse(this.get(key, 'null'));
      return v === null ? fallback : v;
    } catch (e) { return fallback; }
  },

  set(key, value) {
    try { localStorage.setItem(key, String(value)); return true; }
    catch (e) { return false; }
  },

  setJSON(key, obj) { return this.set(key, JSON.stringify(obj)); },

  remove(key) {
    try { localStorage.removeItem(key); } catch (e) { /* bỏ qua */ }
  },

  /* ── danh sách khoá của GAME (bỏ khoá phiên bản) ── */
  keys() {
    const out = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf(this.PREFIX) === 0 && k !== this.VER_KEY) out.push(k);
      }
    } catch (e) { /* bỏ qua */ }
    return out.sort();
  },

  snapshot() {
    const data = {};
    for (const k of this.keys()) data[k] = this.get(k, '');
    return data;
  },

  /* ── 📤 XUẤT: 1 file JSON gọn (vàng, súng, thành tựu, map, cài đặt...) ── */
  export() {
    return JSON.stringify({
      game: 'stickstrike',
      version: this.VERSION,
      at: new Date().toISOString(),
      data: this.snapshot(),
    }, null, 2);
  },

  /* ── 📥 NHẬP: chỉ nhận khoá 'ss_*' trong file, chống file lạ ghi bậy ── */
  import(json) {
    let obj;
    try { obj = (typeof json === 'string') ? JSON.parse(json) : json; }
    catch (e) { return { ok: false, n: 0, msg: '❌ File không phải JSON hợp lệ' }; }
    const data = obj && obj.data;
    if (!data || typeof data !== 'object') {
      return { ok: false, n: 0, msg: '❌ File save không đúng định dạng StickStrike' };
    }
    let n = 0;
    for (const k of Object.keys(data)) {
      if (k.indexOf(this.PREFIX) !== 0 || k === this.VER_KEY) continue; // chỉ khoá của game
      const v = data[k];
      if (typeof v !== 'string' || v.length > 2000000) continue;
      if (this.set(k, v)) n++;
    }
    if (n) this.set(this.VER_KEY, this.VERSION);
    return {
      ok: n > 0, n,
      msg: n ? ('📥 Đã nhập ' + n + ' mục — tải lại trang để áp dụng') : '❌ File không có dữ liệu game nào',
    };
  },

  /* ── 🗑️ XOÁ HẾT: xoá mọi khoá của game (người gọi phải xác nhận trước) ── */
  resetAll() {
    for (const k of this.keys()) this.remove(k);
    this.remove(this.VER_KEY);
  },

  /* ── nâng cấp dữ liệu cũ ──
   * Từ trước tới nay tên khoá chưa đổi lần nào nên chỉ cần đóng dấu phiên bản.
   * Sau này đổi cấu trúc thì thêm nhánh `if (v < N) { ... }` tại đây. */
  migrate() {
    const v = this.getNum(this.VER_KEY, 0);
    if (v < this.VERSION) this.set(this.VER_KEY, this.VERSION);
    return v;
  },
});
