// @ts-check
/* =========================================================
 * ⚙️ SETTINGS — tuỳ chọn âm thanh / hiệu ứng dùng chung toàn game
 *
 *  Một chỗ duy nhất cho các giá trị người chơi chỉnh ở ⚙️ CÀI ĐẶT →
 *  🔊 ÂM THANH & HIỆU ỨNG. Lưu ở localStorage 'ss_settings' qua Save.
 *  AudioFX đọc để đặt âm lượng, Particles đọc mật độ hạt,
 *  PWA đọc cường độ rung, Player đọc tự nạp đạn...
 * ========================================================= */
window.Settings = /** @type {any} */ ({
  KEY: 'ss_settings',

  /* giá trị 0..1 (riêng dmgNum / autoReload / pauseHidden là bật/tắt 0-1) */
  DEFAULTS: {
    master: 0.6,      // 🔊 tổng
    music: 0.55,      // 🎵 nhạc nền
    sfx: 0.85,        // 💥 hiệu ứng
    particles: 1,     // ✨ mật độ hạt (0.2..1)
    haptic: 1,        // 📳 cường độ rung máy (0 = tắt)
    shake: 1,         // 🎥 rung màn hình (0 / 0.5 / 1)
    dmgNum: 1,        // 🔢 hiện số damage
    autoReload: 1,    // 🔄 tự nạp khi hết băng (A3: mặc định BẬT)
    pauseHidden: 1,   // ⏸ tự tạm dừng khi chuyển tab
    /* 🐢 NHỊP ĐỘ GAME — hệ số nhân vào dt của mọi thứ (Time.step).
     * 0.5 = chậm một nửa · 1 = tốc độ gốc · 1.5 = nhanh.
     * Mặc định 0.85: người chơi thấy nhịp gốc hơi ngộp khi mới vào. */
    pace: 0.85,
    /* ♿ TRỢ NĂNG */
    hudScale: 1,      // 0.8 / 1 / 1.25 / 1.5 — HUD + thanh súng
    colorblind: 0,    // 0 thường · 1 bảng màu xanh dương/cam cho đội
    aimAssist: 1,     // 0 tắt · 1 nhẹ · 2 mạnh (chỉ joystick mobile)
  },

  v: null,

  load() {
    const saved = (window.Save) ? Save.getJSON(this.KEY, {}) : {};
    this.v = Object.assign({}, this.DEFAULTS, (saved && typeof saved === 'object') ? saved : {});
    this._clamp();
    this.apply();
  },

  _clamp() {
    const v = this.v;
    const num = (x, lo, hi, def) => {
      const n = parseFloat(x);
      return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def;
    };
    v.master = num(v.master, 0, 1, this.DEFAULTS.master);
    v.music = num(v.music, 0, 1, this.DEFAULTS.music);
    v.sfx = num(v.sfx, 0, 1, this.DEFAULTS.sfx);
    v.particles = num(v.particles, 0.2, 1, this.DEFAULTS.particles);
    v.haptic = num(v.haptic, 0, 1, this.DEFAULTS.haptic);
    v.shake = num(v.shake, 0, 1, this.DEFAULTS.shake);
    v.dmgNum = v.dmgNum ? 1 : 0;
    v.autoReload = v.autoReload ? 1 : 0;
    v.pauseHidden = v.pauseHidden ? 1 : 0;
    v.pace = num(v.pace, 0.5, 1.5, this.DEFAULTS.pace);
    const scales = [0.8, 1, 1.25, 1.5];
    v.hudScale = scales.indexOf(parseFloat(v.hudScale)) !== -1 ? parseFloat(v.hudScale) : 1;
    v.colorblind = v.colorblind ? 1 : 0;
    v.aimAssist = [0, 1, 2].indexOf(parseInt(v.aimAssist, 10)) !== -1 ? parseInt(v.aimAssist, 10) : 1;
  },

  save() {
    if (window.Save) Save.setJSON(this.KEY, this.v);
  },

  /* đổi 1 giá trị: lưu ngay + áp dụng ngay (hộp thoại Cài đặt vẫn có HUỶ để trả lại) */
  set(key, val) {
    if (!this.v) this.load();
    this.v[key] = val;
    this._clamp();
    this.save();
    this.apply();
  },

  apply() {
    if (window.AudioFX && AudioFX.applyVolumes) AudioFX.applyVolumes();
  },
});
