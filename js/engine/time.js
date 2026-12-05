// @ts-check
/* =========================================================
 * TIME — đồng hồ game, có HITSTOP
 * Hitstop = khựng thời gian vài chục mili-giây khi bắn trúng đầu/
 * hạ gục → cú "giật tay" đã đưa như game bắn súng lớn.
 * ========================================================= */
window.Time = /** @type {any} */ ({
  hitstopT: 0,
  hitstopCd: 0,
  /* 🚦 CHỐNG LAG GĐ 23: súng liên thanh trúng đầu liên tục (36 phát/s × 28% trúng đầu)
   * → hitstop được gọi suốt → thời gian chảy 6% VĨNH VIỄN → game như đóng băng,
   * súng cứ bắn mà không điều khiển được. Giới hạn: hitstop chỉ hiệu lực 1 lần mỗi 0.18s */
  HITSTOP_GAP: 0.18,

  /* 🐢 NHỊP ĐỘ GAME — hệ số nhân vào dt của MỌI thứ (đi, bắn, quái, đạn…).
   * Chỉnh ở ⚙️ Cài đặt → 🐢 NHỊP ĐỘ (Settings.v.pace). 1 = bình thường.
   * Hệ số nhân đều nên va chạm/tầm bắn/vật lý vẫn khớp tuyệt đối, không lệch. */
  scale: 1,

  hitstop(dur) {
    if (this.hitstopCd > 0) return; // 🚦 đang trong thời gian hồi — bỏ qua cú khựng này
    this.hitstopT = Math.max(this.hitstopT, dur);
    this.hitstopCd = this.HITSTOP_GAP;
  },

  /* Đọc hệ số nhịp độ từ Settings. Kẹp 0.5..1.5 để không ai làm game
   * chậm/ nhanh tới mức vô lý (0 sẽ làm mọi thứ đóng băng). */
  _syncScale() {
    const v = (window.Settings && Settings.v && Settings.v.pace);
    this.scale = (typeof v === 'number' && isFinite(v)) ? Math.max(0.5, Math.min(1.5, v)) : 1;
    return this.scale;
  },

  // gọi mỗi frame: trả về dt "đã xử lý" cho update
  step(rawDt) {
    const pace = this._syncScale();
    if (this.hitstopCd > 0) this.hitstopCd -= rawDt;
    if (this.hitstopT > 0) {
      this.hitstopT -= rawDt;
      return rawDt * 0.06 * pace; // thời gian chảy chậm 94% trong lúc khựng
    }
    return rawDt * pace;
  },

  reset() { this.hitstopT = 0; this.hitstopCd = 0; },
});
