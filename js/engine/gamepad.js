/* =========================================================
 * 🎮 GAMEPAD — tay cầm chuẩn (Xbox/PS) cho PC
 * • Cần bật/tắt? Tự nhận khi cắm tay cầm, không cần cài đặt riêng.
 * • Phím ảo được OR với bàn phím qua Input.setVirtual (không đè phím thật).
 * • Cần cắm tay cầm rồi bấm 1 nút để trình duyệt cho phép đọc.
 * ========================================================= */
window.Gamepad = {
  active: false,
  prev: Object.create(null),
  prevFire: false,

  /* nút chuẩn → hành động game */
  MAP: {
    0: 'jump',       // A
    1: 'grenade',    // B
    2: 'reload',     // X
    3: 'ult',        // Y
    4: 'dash',       // LB
    5: 'grapple',    // RB
    6: 'altfire',    // LT
    8: 'pickup',     // Back / Share
    9: 'pause',      // Start / Options
    10: 'gadget',    // LS
    11: 'gadgetNext',// RS
    12: 'jump',      // D-pad up
    13: 'crouch',    // D-pad down
    14: 'left',      // D-pad left
    15: 'right',     // D-pad right
  },

  /* đọc 1 pad thô → trạng thái thuần (dễ test) */
  readPad(pad) {
    const down = Object.create(null);
    for (const i in this.MAP) {
      const b = pad.buttons && pad.buttons[i];
      if (b && (b.pressed || b.value > 0.5)) down[this.MAP[i]] = true;
    }
    /* cần TRÁI = đi ngang (lên = nhảy) */
    const lx = (pad.axes && pad.axes[0]) || 0;
    const ly = (pad.axes && pad.axes[1]) || 0;
    if (lx < -0.35) down.left = true;
    if (lx > 0.35) down.right = true;
    if (ly < -0.6) down.jump = true;
    const ax = (pad.axes && pad.axes[2]) || 0;
    const ay = (pad.axes && pad.axes[3]) || 0;
    const fire = !!(pad.buttons && pad.buttons[7]
      && (pad.buttons[7].pressed || pad.buttons[7].value > 0.5));
    return { down, ax, ay, fire };
  },

  poll(dt) {
    const nav = window.navigator;
    if (!nav || !nav.getGamepads || !window.Input || !Input.setVirtual) return;
    let pad = null;
    try {
      const pads = nav.getGamepads();
      for (const p of pads) { if (p && p.connected) { pad = p; break; } }
    } catch (e) { return; }

    if (!pad) {
      if (this.active) this.release();
      return;
    }
    this.active = true;
    const s = this.readPad(pad);

    for (const a in this.prev) {
      if (!s.down[a]) Input.setVirtual(a, false, false);
    }
    for (const a in s.down) {
      Input.setVirtual(a, true, !this.prev[a]);
    }
    this.prev = s.down;

    /* 🎯 cần phải: đẩy chuột ảo theo trục phải (tốc độ ~700px/s) */
    const m = Input.mouse;
    if (m && (Math.abs(s.ax) > 0.15 || Math.abs(s.ay) > 0.15)) {
      const sp = 700 * Math.max(0, Math.min(dt || 0.016, 0.05));
      const cw = (document.getElementById('game') && document.getElementById('game').width) || 1280;
      const ch = (document.getElementById('game') && document.getElementById('game').height) || 720;
      m.x = Math.max(0, Math.min(cw, m.x + s.ax * sp));
      m.y = Math.max(0, Math.min(ch, m.y + s.ay * sp));
    }

    /* 🔫 cò phải = bắn (giữ = auto, nhấn đầu = pressed) */
    if (s.fire) {
      m.down = true;
      if (!this.prevFire) m.pressed = true;
    } else if (this.prevFire) {
      m.down = false;
    }
    this.prevFire = s.fire;
  },

  release() {
    this.active = false;
    this.prev = Object.create(null);
    this.prevFire = false;
    if (window.Input) {
      for (const a of Object.values(this.MAP)) Input.setVirtual(a, false, false);
      if (Input.mouse) Input.mouse.down = false;
    }
  },
};
