/* =========================================================
 * 📲 PWA / MOBILE — toàn màn hình · rung máy · service worker
 *  · Nút ⛶ (góc trên-phải): bật/tắt toàn màn hình, dùng được cả PC lẫn điện thoại
 *  · Rung máy khi trúng đòn / nổ gần — máy không hỗ trợ thì lặng lẽ bỏ qua
 *  · Đăng ký sw.js khi mở qua http(s); mở thẳng file:// thì bỏ qua (SW không chạy)
 * ========================================================= */
window.PWA = {
  _btn: null,

  init() {
    // đánh dấu máy cảm ứng → CSS mới hiện gợi ý xoay ngang (desktop hẹp thì không)
    if (typeof window.ontouchstart !== 'undefined' || (navigator.maxTouchPoints || 0) > 0) {
      document.documentElement.classList.add('touch');
    }

    this._btn = document.getElementById('btnFullscreen');
    if (this._btn) {
      this._btn.addEventListener('click', () => {
        if (window.AudioFX) AudioFX.click();
        this.toggleFullscreen();
      });
    }
    // đồng bộ icon nút khi vào/thoát fullscreen bằng phím F11 / vuốt hệ thống
    const sync = () => this._syncBtn();
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    this._syncBtn();

    this._rotateHint();

    // service worker chỉ có tác dụng khi phục vụ qua http(s) — file:// sẽ lỗi nên bỏ qua
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch(() => { /* không chặn game */ });
    }
  },

  /* ── ⛶ TOÀN MÀN HÌNH ── */
  fullscreenOn() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  },

  toggleFullscreen() {
    const doc = document;
    if (this.fullscreenOn()) {
      (doc.exitFullscreen || doc.webkitExitFullscreen || function () {}).call(doc);
      return;
    }
    const el = doc.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!req) {
      // iOS Safari không cho bật fullscreen bằng JS — nhắc người chơi cách khác
      if (window.showToast) showToast('📵 Trình duyệt này không cho bật toàn màn hình — xoay ngang máy là đủ rộng');
      return;
    }
    try {
      const r = req.call(el, { navigationUI: 'hide' });
      if (r && r.catch) r.catch(() => { /* người dùng từ chối → bỏ qua */ });
    } catch (e) { /* trình duyệt cũ — bỏ qua */ }
  },

  _syncBtn() {
    if (!this._btn) return;
    const on = this.fullscreenOn();
    this._btn.textContent = on ? '⤡' : '⛶';
    this._btn.title = on ? 'Thoát toàn màn hình' : 'Toàn màn hình';
  },

  /* ── 📳 RUNG MÁY ──
   * Cường độ lấy từ ⚙️ Cài đặt (Settings.v.haptic, 0 = tắt).
   * Chưa nạp Settings (hiếm) thì đọc khoá cũ 'ss_haptic' cho tương thích. */
  haptic(pattern) {
    if (!navigator.vibrate) return;
    let lvl = 1;
    if (window.Settings && Settings.v) lvl = Settings.v.haptic;
    else { try { if (localStorage.getItem('ss_haptic') === '0') lvl = 0; } catch (e) { /* bỏ qua */ } }
    if (!(lvl > 0)) return;
    let p = pattern;
    if (typeof p === 'number') p = Math.max(6, Math.round(p * lvl));
    try { navigator.vibrate(p); } catch (e) { /* bỏ qua */ }
  },

  /* Nổ ở (x, y): chỉ rung khi người chơi đứng gần, càng gần càng mạnh */
  hapticBoom(x, y) {
    const p = (window.Player && Player.obj) ? Player.obj : null;
    if (!p) return;
    const d = Math.hypot((p.x + p.w / 2) - x, (p.y + p.h / 2) - y);
    if (d > 620) return;
    this.haptic(Math.round(20 + 60 * (1 - d / 620)));
  },

  /* 📱 gợi ý xoay ngang: hiện 6 giây đầu, xoay máy là ẩn ngay */
  _rotateHint() {
    const el = document.getElementById('rotateHint');
    if (!el || !document.documentElement.classList.contains('touch')) return;
    el.classList.add('show');
    const hide = () => el.classList.remove('show');
    setTimeout(hide, 6000);
    window.addEventListener('orientationchange', hide);
  },
};
