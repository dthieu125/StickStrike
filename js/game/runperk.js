/* =========================================================
 * 🎯 RUNPERK — PERK ĐẦU RUN (chọn 1 trong 3 ở màn đếm ngược)
 *
 * • Áp dụng cho MỌI người chơi trong run (co-op: host chọn, guest nhận qua snapshot).
 * • Chỉ tồn tại trong run hiện tại — sang run mới bốc lại 3 lựa chọn.
 * • 3 perk (đúng kế hoạch C4):
 *     dash2  — DASH KÉP: 2 lần lướt dồn liền
 *     leech  — HÚT MÁU: headshot hồi 4 máu
 *     bounce — ĐẠN NẢY: tia trúng tường dội 1 tia phụ 50% sát thương
 *
 * Không dùng localStorage — trạng thái chỉ nằm trong bộ nhớ + checkpoint
 * (`ss_run`) để TIẾP TỤC đúng perk đang chơi.
 * ========================================================= */
window.RunPerk = {
  LIST: [
    { id: 'dash2', icon: '🏃', name: 'DASH KÉP', desc: '2 lần lướt dồn liền trước khi hồi chiêu' },
    { id: 'leech', icon: '🩸', name: 'HÚT MÁU', desc: 'Mỗi headshot hồi 4 máu (không vượt máu tối đa)' },
    { id: 'bounce', icon: '⤴️', name: 'ĐẠN NẢY', desc: 'Đạn trúng tường dội 1 tia phụ 50% sát thương' },
  ],

  picked: null,  // id perk đã chọn (null = chưa chọn)
  offers: null,  // 3 lựa chọn đang hiện (null = không chọn nữa)

  /* bắt đầu run: có perk cũ (TIẾP TỤC) → áp luôn; không → mở 3 lựa chọn */
  start(saved) {
    this.picked = null;
    this.offers = null;
    if (saved && this.LIST.some((p) => p.id === saved)) {
      this.picked = saved;
      this.applyAll();
    } else {
      this.offers = this.LIST.slice();
    }
  },

  reset() {
    this.picked = null;
    this.offers = null;
  },

  def(id) { return this.LIST.find((p) => p.id === id) || null; },

  /* chọn perk số i (0..2) — áp cho mọi người chơi đang có */
  choose(i) {
    if (!this.offers || !this.offers[i]) return false;
    const p = this.offers[i];
    this.picked = p.id;
    this.offers = null;
    this.applyAll();
    window.showToast && showToast('🎯 PERK: ' + p.icon + ' ' + p.name + ' — ' + p.desc);
    if (window.AudioFX) AudioFX.reloadEnd();
    return true;
  },

  /* áp perk lên 1 người chơi (giữ nguyên nếu null) */
  apply(p) {
    if (!p) return;
    p.perk = this.picked;
    if (p.perk === 'dash2') {
      p.dashMax = 2;
      p.dashCharge = 2;
    } else {
      p.dashMax = 1;
      p.dashCharge = Math.min(p.dashCharge == null ? 1 : p.dashCharge, 1);
    }
  },

  applyAll() {
    if (!window.Player || !Player.list) return;
    for (const p of Player.list) this.apply(p);
  },
};
