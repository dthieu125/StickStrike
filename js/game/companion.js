/* =========================================================
 * 🤖 BOT ĐỒNG ĐỘI (tính năng 4) — 1 bot phe bạn trong SINH TỒN / GIỮ LÕI
 * • Bật/tắt ở ⚙️ Cài đặt (mặc định TẮT, lưu `ss_companion`).
 * • Lệnh (phím H hoặc nút mobile): 🚶 THEO TÔI → 🛡️ GIỮ VỊ TRÍ → 🎯 TỰ DO.
 * • Bot chết → hồi sinh sau 8s ngay cạnh người chơi (không tốn vàng).
 * • Dùng lại Bots.spawn với team 'P'; bot đánh quái/địch, không bắn bạn.
 * ========================================================= */
window.Companion = {
  bot: null,

  cfg() { return (window.Config && Config.COMPANION) || {}; },

  enabled() {
    try { return (window.Save ? Save.get(this.cfg().KEY, '0') : '0') === '1'; }
    catch (e) { return false; }
  },

  setEnabled(on) {
    try { Save.set(this.cfg().KEY, on ? '1' : '0'); } catch (e) { /* bỏ qua */ }
    if (!on) this.despawn();
  },

  toggle() {
    const on = !this.enabled();
    this.setEnabled(on);
    return on;
  },

  commands() { return this.cfg().COMMANDS || []; },

  cmdDef(id) {
    return this.commands().find((c) => c.id === id) || this.commands()[0]
      || { id: 'follow', icon: '🚶', name: 'THEO TÔI', hint: '' };
  },

  /* lệnh hiện tại của bot (mặc định THEO TÔI) */
  cmd() {
    return (this.bot && this.bot.cmd) || 'follow';
  },

  setCmd(id) {
    if (!this.bot) return 'follow';
    this.bot.cmd = this.cmdDef(id).id;
    if (this.bot.cmd === 'hold') {
      this.bot.holdX = this.bot.x + this.bot.w / 2; // chốt ngay chỗ đang đứng
      this.bot.holdY = this.bot.y;
    }
    return this.bot.cmd;
  },

  cycle() {
    const ids = this.commands().map((c) => c.id);
    if (!ids.length) return 'follow';
    const i = ids.indexOf(this.cmd());
    return this.setCmd(ids[(i + 1) % ids.length]);
  },

  /* tạo bot nếu đang bật và chưa có (gọi sau khi Player.create) */
  spawn(spawn) {
    if (!this.enabled() || this.bot || !window.Bots) return null;
    const sp = spawn || (window.Level && Level.spawn) || { x: 100, y: 100 };
    const C = this.cfg();
    const b = Bots.spawn('P', sp.x + 42, sp.y, C.WEAPON || 'smg', C.COLOR || '#4ade80');
    if (!b) return null;
    b.companion = true;
    b.name = 'ĐỒNG ĐỘI';
    b.maxHp = C.HP || 120;
    b.hp = b.maxHp;
    b.hat = 'helmet';
    b.cmd = 'follow';
    b.holdX = null;
    this.bot = b;
    return b;
  },

  despawn() {
    const b = this.bot;
    this.bot = null;
    if (!b) return;
    b.dead = true;
    if (window.Bots && Bots.list) {
      const i = Bots.list.indexOf(b);
      if (i !== -1) Bots.list.splice(i, 1);
    }
    if (window.Combatants && Combatants.unregister) Combatants.unregister(b);
  },

  /* đổi trận → xoá bot cũ + tạo lại nếu bật */
  reset(spawn) {
    this.despawn();
    this.spawn(spawn);
  },

  /* bot chết → hồi sinh cạnh người chơi sau 8s */
  respawn(b) {
    if (!b) return false;
    const p = (window.Player && Player.obj) || null;
    const C = this.cfg();
    let x = (p ? p.x + (p.facing || 1) * 34 : (Level ? Level.spawn.x + 34 : 100));
    let y = p ? p.y : (Level ? Level.spawn.y : 100);
    // kẹp trong map
    if (window.Level) {
      x = Math.max(8, Math.min(Level.pxW - 30, x));
      y = Math.max(8, Math.min(Level.pxH - 60, y));
    }
    b.x = x; b.y = y;
    b.vx = 0; b.vy = 0;
    b.hp = b.maxHp; b.dead = false;
    b.mag = b.weapon ? b.weapon.mag : 0; b.mags[0] = b.mag; b.reloadT = 0;
    b.state = 'roam'; b.target = null;
    b.dashT = 0; b.dashCd = 0; b.iframe = 0;
    b.grenCd = 0; b.altCd = 0; b.stuckT = 0; b.calloutT = 0;
    if (window.Particles) Particles.smoke(x + 10, y + 20, 4);
    return true;
  },

  /* điều hướng mỗi frame — Bots.update gọi sau khi chọn mục tiêu */
  steer(b, dt) {
    if (!b || b.dead) return false;
    const p = (window.Player && Player.obj) || null;
    const C = this.cfg();
    if (!p) return false;
    const mx = b.x + b.w / 2;
    const dx = (Level && Level.wrapDx) ? Level.wrapDx(p.x + p.w / 2 - mx) : (p.x + p.w / 2 - mx);

    if (b.cmd === 'hold' && b.holdX != null) {
      b.roamX = b.holdX;
      b.roamY = b.holdY;
      return true;
    }
    if (b.cmd === 'free') return false;

    /* THEO TÔI */
    b.roamX = p.x + p.w / 2;
    if (b.state !== 'engage' && Math.abs(dx) > (C.LEASH || 360)) {
      b.state = 'roam'; // quá xa → bỏ đánh, chạy về trước
    }
    return true;
  },

  /* thông tin cho HUD */
  hud() {
    if (!this.enabled()) return null;
    const b = this.bot;
    const d = this.cmdDef(this.cmd());
    return {
      dead: !b || b.dead,
      respawn: b && b.dead ? Math.max(0, Math.ceil(b.respawnT)) : 0,
      icon: d.icon,
      name: d.name,
      hp: b && !b.dead ? b.hp : 0,
      maxHp: b && b.maxHp ? b.maxHp : (this.cfg().HP || 120),
      x: b ? b.x : 0, y: b ? b.y : 0, w: b ? b.w : 0, h: b ? b.h : 0,
    };
  },
};
