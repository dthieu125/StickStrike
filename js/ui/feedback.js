/* =========================================================
 * 🎯 FEEDBACK KHI BẮN — cảm giác "đã tay" hơn
 *  • Hitmarker ở tâm ngắm (trắng = trúng · vàng = headshot · đỏ = hạ gục)
 *  • Cung đỏ quanh nhân vật chỉ HƯỚNG bị bắn
 *  • Kill feed góc phải (BẠN ⚔ địch)
 *  • Cảnh báo ĐẠN THẤP vẽ ở tâm ngắm (main.js)
 * Toàn bộ chỉ là hiệu ứng hình — không đụng logic gameplay.
 * ========================================================= */
window.Feedback = {
  HIT_LIFE: 0.26,
  DMG_LIFE: 1.15,
  FEED_LIFE: 4.5,
  FEED_MAX: 4,

  _hits: [],   // { t, head, kill }
  _dmg: [],    // { t, ang }
  _feed: [],   // { t, a, b, ca, cb }

  reset() {
    this._hits.length = 0;
    this._dmg.length = 0;
    this._feed.length = 0;
  },

  /* 🎯 trúng đạn — headshot / hạ gục đổi màu */
  hit(head, kill) {
    this._hits.push({ t: 0, head: !!head, kill: !!kill });
    if (this._hits.length > 8) this._hits.shift();
  },

  /* 🧭 hướng bị bắn — góc radian tính từ tâm nhân vật tới nguồn */
  damageAngle(ang) {
    if (!isFinite(ang)) return;
    this._dmg.push({ t: 0, ang });
    if (this._dmg.length > 6) this._dmg.shift();
  },

  /* 🗞️ kill feed — người hạ ⚔ nạn nhân */
  kill(a, b, ca, cb) {
    this._feed.unshift({
      t: 0, a: String(a || '?'), b: String(b || '?'),
      ca: ca || '#7df3ff', cb: cb || '#ff9d5c',
    });
    if (this._feed.length > this.FEED_MAX) this._feed.length = this.FEED_MAX;
  },

  /* tên hiển thị của 1 entity (quái/bot/người chơi) */
  nameOf(ent) {
    if (!ent) return '?';
    if (window.Player && ent === Player.obj) return 'BẠN';
    if (ent.name) return ent.name;
    if (ent.team === 'P') return 'BẠN';
    if (ent.bossKind && window.Config && Config.WAVE && Config.WAVE.BOSS.KINDS) {
      const K = Config.WAVE.BOSS.KINDS[ent.bossKind];
      if (K && K.name) return K.name;
    }
    const NAMES = {
      crawler: 'Quái bò', spitter: 'Quái phun', brute: 'Quái to',
      tank: 'Quái giáp', kamikaze: 'Quái bom', sniper: 'Quái tỉa',
      boss: 'BOSS', elite_mini: 'BOSS nhỏ', drone: 'Drone',
    };
    if (ent.type && NAMES[ent.type]) return NAMES[ent.type];
    if (ent.team) return 'Bot ' + ent.team;
    return 'Địch';
  },

  update(dt) {
    for (const h of this._hits) h.t += dt;
    for (const d of this._dmg) d.t += dt;
    for (const f of this._feed) f.t += dt;
    this._hits = this._hits.filter((h) => h.t < this.HIT_LIFE);
    this._dmg = this._dmg.filter((d) => d.t < this.DMG_LIFE);
    this._feed = this._feed.filter((f) => f.t < this.FEED_LIFE);
  },

  draw(ctx, viewW, viewH) {
    this._drawDmgDirs(ctx);
    this._drawHitmarkers(ctx);
    this._drawFeed(ctx, viewW);
  },

  /* 🧭 cung đỏ quanh nhân vật — càng lâu càng mờ */
  _drawDmgDirs(ctx) {
    const p = window.Player && Player.obj;
    if (!p || this._dmg.length === 0 || !window.Camera) return;
    const cx = p.x + p.w / 2 - Camera.x;
    const cy = p.y + p.h / 2 - Camera.y;
    for (const d of this._dmg) {
      const q = d.t / this.DMG_LIFE;
      const a = (1 - q) * 0.8;
      if (a <= 0.02) continue;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(d.ang);
      ctx.strokeStyle = 'rgba(255,64,64,' + a.toFixed(2) + ')';
      ctx.lineWidth = 7 - q * 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 58 + q * 10, -0.42, 0.42);
      ctx.stroke();
      // mũi nhọn chỉ thẳng về phía nguồn
      ctx.fillStyle = 'rgba(255,64,64,' + a.toFixed(2) + ')';
      ctx.beginPath();
      ctx.moveTo(74 + q * 8, 0);
      ctx.lineTo(62 + q * 8, -6);
      ctx.lineTo(62 + q * 8, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  },

  /* 🎯 hitmarker 4 vạch chéo ở tâm ngắm */
  _drawHitmarkers(ctx) {
    if (this._hits.length === 0) return;
    const m = (window.Mobile && Mobile.active()) ? Mobile.mouse : (window.Input && Input.mouse);
    if (!m) return;
    const D = Math.SQRT1_2;
    for (const h of this._hits) {
      const q = h.t / this.HIT_LIFE;
      const a = 1 - q;
      const col = h.kill ? '255,77,77' : h.head ? '255,209,102' : '255,255,255';
      const g = 7 + q * 4;
      const len = 7 + q * 2;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = 'rgba(' + col + ',0.95)';
      ctx.lineWidth = h.kill ? 3 : 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const s of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.moveTo(m.x + s[0] * g * D, m.y + s[1] * g * D);
        ctx.lineTo(m.x + s[0] * (g + len) * D, m.y + s[1] * (g + len) * D);
      }
      ctx.stroke();
      ctx.restore();
    }
  },

  /* 🗞️ kill feed góc phải trên — mỗi dòng 1 "viên thuốc" tối */
  _drawFeed(ctx, viewW) {
    if (this._feed.length === 0) return;
    ctx.save();
    ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const y0 = 16;
    for (let i = 0; i < this._feed.length; i++) {
      const f = this._feed[i];
      const alpha = Math.min(1, (this.FEED_LIFE - f.t) / 0.5);
      const y = y0 + i * 26;
      const wA = ctx.measureText(f.a).width;
      const wB = ctx.measureText(f.b).width;
      const sword = ' ⚔ ';
      const wS = ctx.measureText(sword).width;
      const pad = 9;
      const w = wA + wS + wB + pad * 2;
      const x = viewW - 12 - w;
      ctx.globalAlpha = Math.max(0, alpha) * 0.92;
      ctx.fillStyle = 'rgba(4,10,20,0.72)';
      ctx.fillRect(x, y - 11, w, 22);
      ctx.fillStyle = f.ca;
      ctx.fillText(f.a, x + pad, y);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillText(sword, x + pad + wA, y);
      ctx.fillStyle = f.cb;
      ctx.fillText(f.b, x + pad + wA + wS, y);
    }
    ctx.restore();
  },
};
