// @ts-check
/* =========================================================
 * GAME LOOP — tim của game, chạy 60 lần/giây (60 FPS)
 * Mỗi frame: update(dt) cập nhật logic → render() vẽ hình.
 * dt = thời gian frame thực tế → game giống nhau trên mọi máy.
 *
 * AN TOÀN: requestAnimationFrame được đăng ký TRƯỚC khi update/render
 * + có try/catch → nếu một bug nào đó xảy ra, game KHÔNG chết im lặng
 * mà tiếp tục chạy và hiện lỗi lên màn hình (dễ báo lỗi và sửa).
 * ========================================================= */
window.GameLoop = /** @type {any} */ ({
  error: null, // lỗi gần nhất (main.js đọc để hiện toast)

  /* ⚡ B5 — BƯỚC MÔ PHỎNG CỐ ĐỊNH (fixed timestep):
   * Mỗi frame thực được chia thành các bước 1/60 giây, cộng dồn phần dư.
   * Lợi ích: máy 30Hz hay 144Hz đều mô phỏng CÙNG một nhịp → vật lý/va chạm
   * ổn định, frame dài (lag, chuyển tab) không làm xuyên tường.
   * Chọn 1/60 (không phải 1/120): toàn bộ AI/quái được cân bằng theo 60 nhịp/giây;
   * bước 1/120 sẽ khiến quyết định ngẫu nhiên của bot chạy gấp đôi và tốn CPU gấp đôi.
   * Cạnh phím (wasPressed) được XOÁ giữa các bước → 1 lần bấm không chạy 2 lần. */
  FIXED_STEP: 1 / 60,
  MAX_STEPS: 3,      // trần 50ms/frame — khớp mức chặn dt cũ (1/20)
  _acc: 0,           // phần thời gian dư chưa mô phỏng
  frameDt: 1 / 60,   // thời gian frame THẬT (giây) — main.js đo FPS bằng số này

  start(update, render) {
    let last = performance.now();

    const tick = (now) => {
      const frame = (now - last) / 1000; // giây thực của frame này
      last = now;

      // Đăng ký frame kế tiếp TRƯỚC — bug cũng không làm đứng vòng lặp
      requestAnimationFrame(tick);

      try {
        this.advance(frame, update, render);
      } catch (err) {
        // chỉ "đập" lỗi 1 lần/giây thay vì 60 lần/giây cho đỡspam console
        if (!this.error || now - this.errorTime > 1000) {
          this.error = err;
          this.errorTime = now;
          console.error('Lỗi game:', err);
          this._paintError(err); // vẽ lỗi NGAY LÊN MÀN HÌNH — không cần bấm F12
        }
      }
    };

    requestAnimationFrame(tick);
  },

  /* Một frame: chia frameDt thành bước cố định → update từng bước → render 1 lần.
   * Tách khỏi requestAnimationFrame để test được (tests/render.test.js). */
  advance(frameDt, update, render) {
    this.frameDt = frameDt;
    if (!isFinite(frameDt) || frameDt < 0) frameDt = this.FIXED_STEP;
    if (frameDt > 0.25) frameDt = 0.25; // thủng frame cực dài → khỏi "đuổi kịp" vô hạn
    const step = this.FIXED_STEP;
    this._acc += frameDt;

    let n = 0;
    while (this._acc >= step && n < this.MAX_STEPS) {
      this._acc -= step;
      n++;
      update(step);
      // còn bước nữa trong frame này → xoá cạnh phím ảo + thật
      if (this._acc >= step && n < this.MAX_STEPS) {
        if (window.Mobile) Mobile.endFrame();
        window.Input.endFrame();
        if (window.Mobile && Mobile.clearPressed) Mobile.clearPressed();
      }
    }
    // frame quá dài (lag nặng) → bỏ phần dư, không dồn vô hạn
    if (n >= this.MAX_STEPS) this._acc = 0;

    render();
    /* ⚠️ CHỈ xoá cạnh phím KHI frame này đã chạy ít nhất 1 bước mô phỏng.
     * Màn hình tần số cao (144Hz…) có frame NGẮN hơn 1/60 → n = 0, update
     * không chạy. Nếu vẫn xoá cạnh ở đây thì cú bấm W rơi đúng frame đó
     * sẽ MẤT (phải bấm nhiều lần mới nhảy) — đây là bug "W lúc ăn lúc không".
     * Giữ cạnh lại cho frame sau (khi có bước chạy) xử lý.
     * 📱 mobile: dồn input ẢO trước Input thật (cạnh thật còn nguyên). */
    if (n > 0) {
      if (window.Mobile) Mobile.endFrame();
      window.Input.endFrame();
    }
  },

  /* Vẽ dải báo lỗi đỏ lên canvas — người chơi thấy ngay khi có bug */
  _paintError(err) {
    try {
      if (!this._ctx) {
        const cv = /** @type {HTMLCanvasElement | null} */ (document.getElementById('game'));
        this._ctx = cv ? cv.getContext('2d') : null;
      }
      const c = this._ctx;
      if (!c) return;
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0); // bỏ qua camera
      c.fillStyle = 'rgba(70,0,10,0.9)';
      c.fillRect(0, 0, 1280, 96);
      c.strokeStyle = '#ff5a5a';
      c.strokeRect(2, 2, 1276, 92);
      c.fillStyle = '#ffd0d0';
      c.font = '700 20px Consolas, monospace';
      c.textAlign = 'left';
      c.fillText('🐞 Lỗi game (gửi dòng này cho dev): ' + err.message, 16, 34);
      c.font = '400 14px Consolas, monospace';
      c.fillText(String(err.stack || '').split('\n')[1] || '', 16, 62);
      c.restore();
    } catch (_) { /* trượt luôn thì thôi — tránh lỗi trong lỗi */ }
  },
});
