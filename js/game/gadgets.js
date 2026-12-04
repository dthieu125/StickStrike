/* =========================================================
 * GADGETS — 4 món đặt được (C3)
 *   🔫 TRỤ SÚNG     : tự bắn mục tiêu gần nhất trong tầm
 *   🛡️ KHIÊN NĂNG LƯỢNG : chặn đạn của ĐỘI ĐỊCH (đồng đội bắn xuyên)
 *   ➕ TRẠM HỒI MÁU : hồi máu cho người cùng đội đứng gần
 *   🛸 DRONE TRINH SÁT : bay quanh người đặt, quét + bắn tia yếu
 *
 * • Mỗi người có 1 món đang chọn (phím X đổi, phím V đặt).
 * • Hồi chiêu riêng từng món (p.gadgetCd) + trần số món mỗi đội.
 * • Host mô phỏng; guest chỉ nhận danh sách qua snapshot để vẽ.
 * • Đạn của ĐỊCH chạm khiên → khiên hấp thụ (bullet.js gọi shieldAt/hurt).
 * ========================================================= */
window.Gadgets = {
  list: [],

  /* ── tiện ích cấu hình ── */
  cfg(kind) { return (Config.GADGET && Config.GADGET[kind]) || null; },
  order() { return (Config.GADGET && Config.GADGET.ORDER) || ['turret', 'shield', 'heal', 'drone']; },

  /* món đang chọn của 1 người chơi + hồi chiêu còn lại (HUD dùng) */
  current(p) {
    const ord = this.order();
    if (!p) return null;
    const sel = Math.max(0, Math.min(ord.length - 1, p.gadgetSel | 0));
    const kind = ord[sel];
    const def = this.cfg(kind);
    const cd = (p.gadgetCd && p.gadgetCd[kind]) || 0;
    return { kind, def, cd, sel };
  },

  /* đổi món đang chọn — hiện tên ngắn trên đầu người chơi */
  cycle(p) {
    const ord = this.order();
    p.gadgetSel = ((p.gadgetSel | 0) + 1) % ord.length;
    const c = this.current(p);
    if (window.Particles && c && c.def) {
      Particles.text(p.x + p.w / 2, p.y - 14, c.def.name, c.def.color, 11);
    }
    if (window.AudioFX && AudioFX.click) AudioFX.click();
    return p.gadgetSel;
  },

  /* ── tìm chỗ đặt: quét xuống dưới chân tìm mặt đất gần nhất ── */
  _groundBelow(cx, fromY) {
    const T = Level.T;
    const col = Math.floor(cx / T);
    for (let y = Math.max(0, fromY); y <= fromY + 120; y += 6) {
      const row = Math.floor(y / T);
      const ch = Level.tileAt(col, row);
      if (Level.isSolid(ch) || Level.isOneWay(ch)) return row * T;
    }
    return null;
  },

  /* thử đặt món tại 1 toạ độ; trả về gadget hoặc null */
  _trySpot(p, kind, def, cx, footY) {
    const groundY = this._groundBelow(cx, footY - 2);
    if (groundY == null) return null;
    const x = cx - def.w / 2;
    const y = groundY - def.h;
    if (Level.rectOverlapsSolid(x, y, def.w, def.h)) return null;
    return { x, y };
  },

  /* ── ĐẶT GADGET (phím V / nút mobile) ── */
  place(p) {
    if (!p || p.hp <= 0 || p.dead) return false;
    const c = this.current(p);
    if (!c || !c.def) return false;
    if (c.cd > 0) {
      if (window.Particles) {
        Particles.text(p.x + p.w / 2, p.y - 16, '⏳ ' + Math.ceil(c.cd) + 's', '#facc15', 11);
      }
      if (window.AudioFX && AudioFX.empty) AudioFX.empty();
      return false;
    }
    const def = c.def;
    const kind = c.kind;

    /* trần số món cùng loại của ĐỘI → gỡ món cũ nhất trước khi đặt mới */
    const max = (Config.GADGET.MAX_ACTIVE && Config.GADGET.MAX_ACTIVE[kind]) || 1;
    const mine = this.list.filter((g) => g.kind === kind && g.team === p.team && !g.dead);
    while (mine.length >= max) {
      const old = mine.shift();
      old.dead = true;
      const oi = this.list.indexOf(old);
      if (oi !== -1) this.list.splice(oi, 1); // gỡ NGAY để snapshot/đếm trần không thấy món cũ
      if (window.Particles) Particles.poof(old.x + old.w / 2, old.y + old.h / 2);
    }

    /* thử lần lượt: trước mặt → ngay dưới chân → sau lưng */
    const feet = p.y + p.h;
    const cx = p.x + p.w / 2;
    const face = p.facing || 1;
    const spots = [
      [cx + face * 34, feet],
      [cx, feet],
      [cx - face * 34, feet],
    ];
    let spot = null;
    for (const s of spots) {
      spot = this._trySpot(p, kind, def, s[0], s[1]);
      if (spot) break;
    }
    if (!spot) {
      if (window.Particles) Particles.text(cx, p.y - 16, '❌ KHÔNG CÓ CHỖ ĐẶT', '#ff6b6b', 11);
      if (window.AudioFX && AudioFX.empty) AudioFX.empty();
      return false;
    }

    const g = {
      kind, team: p.team, owner: p,
      x: spot.x, y: spot.y, w: def.w, h: def.h,
      hp: def.hp, maxHp: def.hp,
      life: def.life, maxLife: def.life,
      fireT: 0, healT: 0, aim: -Math.PI / 2,
      angle: 0, dead: false, flash: 0, born: 0,
    };
    this.list.push(g);
    if (!p.gadgetCd) p.gadgetCd = {};
    p.gadgetCd[kind] = def.cd;
    if (window.Particles) {
      Particles.ring && Particles.ring(g.x + g.w / 2, g.y + g.h / 2, 20, def.color);
      Particles.text(g.x + g.w / 2, g.y - 8, def.name, def.color, 12);
    }
    if (window.AudioFX) AudioFX._tone(420, 760, 0.16, 'triangle', 0.12);
    return true;
  },

  /* ── KHIÊN: có ô khiên nào của ĐỘI KHÁC đang chắn điểm (x,y)? ── */
  shieldAt(x, y, shooterTeam) {
    for (const g of this.list) {
      if (g.kind !== 'shield' || g.dead || g.hp <= 0) continue;
      if (g.team === shooterTeam) continue; // đồng đội bắn xuyên
      if (x >= g.x && x <= g.x + g.w && y >= g.y && y <= g.y + g.h) return g;
    }
    return null;
  },

  /* trừ máu gadget (đạn/nổ) — vỡ thì poof + gỡ khỏi danh sách */
  hurt(g, dmg, x, y) {
    if (!g || g.dead) return;
    g.hp -= Math.max(1, dmg || 1);
    g.flash = 0.12;
    if (window.Particles) {
      Particles.sparks(x == null ? g.x + g.w / 2 : x, y == null ? g.y + g.h / 2 : y, 0, 5, '#9be7ff');
    }
    if (g.hp <= 0) {
      g.hp = 0;
      g.dead = true;
      if (window.Particles) {
        Particles.poof(g.x + g.w / 2, g.y + g.h / 2);
        Particles.ring && Particles.ring(g.x + g.w / 2, g.y + g.h / 2, 24, '#7df3ff');
      }
      if (window.AudioFX) AudioFX._tone(520, 180, 0.16, 'sawtooth', 0.1);
    }
  },

  /* ── chọn mục tiêu gần nhất nhìn thấy được ── */
  _nearestHostile(g, range) {
    if (!window.Combatants) return null;
    const cx = g.x + g.w / 2, cy = g.y + g.h * 0.35;
    let best = null, bestD = range;
    for (const c of Combatants.hostiles(g.team)) {
      if (!c || c.dead || c.untargetable) continue;
      const dx = Level.wrapDx(c.x + c.w / 2 - cx);
      const dy = c.y + c.h / 2 - cy;
      const d = Math.hypot(dx, dy);
      if (d >= bestD) continue;
      if (!Combatants.canSee(cx, cy, c, range)) continue;
      best = c; bestD = d;
    }
    return best;
  },

  /* ── bắn 1 tia từ gadget (dùng chung hệ hitscan của Bullets) ── */
  _shoot(g, target, def) {
    if (!window.Bullets) return;
    const mx = g.x + g.w / 2;
    const my = g.y + g.h * 0.3;
    const tx = target.x + target.w / 2;
    const ty = target.y + target.h * 0.45;
    const ang = Math.atan2(ty - my, Level.wrapDx(tx - mx));
    g.aim = ang;
    Bullets.fireHitscan(mx, my, ang, {
      id: g.kind, damage: def.dmg, range: def.range || def.radius || 460,
      tracerColor: def.color, tracerWidth: 1.6, tracerLife: 0.07, headMult: 1.2,
    }, g.team, g.owner);
    if (window.AudioFX) AudioFX._tone(g.kind === 'drone' ? 900 : 640, 1100, 0.04, 'square', 0.05);
  },

  /* ── cập nhật hành vi từng món ── */
  _updateOne(g, dt) {
    const def = this.cfg(g.kind);
    if (!def) return;
    g.life -= dt;
    g.flash = Math.max(0, (g.flash || 0) - dt);
    g.born = Math.min(1, (g.born || 0) + dt * 4);
    if (g.life <= 0) { g.dead = true; return; }

    if (g.kind === 'turret') {
      g.fireT -= dt;
      if (g.fireT <= 0) {
        const target = this._nearestHostile(g, def.range);
        if (target) { this._shoot(g, target, def); g.fireT = def.fireCd; }
        else g.fireT = 0.2;
      }
    } else if (g.kind === 'heal') {
      g.healT -= dt;
      if (g.healT <= 0) {
        g.healT = 0.5;
        const cx = g.x + g.w / 2, cy = g.y + g.h / 2;
        for (const pl of (window.Player ? Player.list : [])) {
          if (!pl || pl.dead || pl.hp <= 0 || pl.team !== g.team) continue;
          const d = Math.hypot(Level.wrapDx(pl.x + pl.w / 2 - cx), pl.y + pl.h / 2 - cy);
          if (d > def.radius) continue;
          const before = pl.hp;
          pl.hp = Math.min(pl.maxHp, pl.hp + def.hps * 0.5);
          if (pl.hp > before && window.Particles) {
            Particles.text(pl.x + pl.w / 2, pl.y - 8, '+' + Math.ceil(pl.hp - before), '#7ef27a', 10);
          }
        }
      }
    } else if (g.kind === 'drone') {
      /* bay quanh người đặt; người đặt gục thì treo tại chỗ */
      const owner = g.owner;
      if (owner && !owner.dead && owner.hp > 0) {
        g.angle += dt * 1.4;
        const tx = owner.x + owner.w / 2 + Math.cos(g.angle) * def.orbit;
        const ty = owner.y + owner.h * 0.35 + Math.sin(g.angle) * def.orbit * 0.45;
        g.x += (tx - g.w / 2 - g.x) * Math.min(1, dt * 8);
        g.y += (ty - g.h / 2 - g.y) * Math.min(1, dt * 8);
      }
      g.fireT -= dt;
      if (g.fireT <= 0) {
        const target = this._nearestHostile(g, def.radius);
        if (target) { this._shoot(g, target, def); g.fireT = def.fireCd; }
        else g.fireT = 0.25;
      }
    }
  },

  /* main.js gọi mỗi frame (host/chơi đơn — guest không mô phỏng) */
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const g = this.list[i];
      this._updateOne(g, dt);
      if (g.dead) {
        if (window.Particles && g.life <= 0) Particles.poof(g.x + g.w / 2, g.y + g.h / 2);
        this.list.splice(i, 1);
      }
    }
  },

  /* ── VẼ ── */
  draw(ctx, time) {
    for (const g of this.list) {
      const def = this.cfg(g.kind);
      if (!def) continue;
      const cx = g.x + g.w / 2, cy = g.y + g.h / 2;
      ctx.save();
      if (g.life < 3) ctx.globalAlpha = 0.45 + 0.45 * Math.abs(Math.sin(time * 8)); // sắp hết giờ
      if (g.flash > 0) ctx.globalAlpha *= 0.7;

      if (g.kind === 'turret') {
        ctx.fillStyle = 'rgba(10,22,34,0.9)';
        ctx.fillRect(g.x, g.y + g.h - 8, g.w, 8); // đế
        ctx.fillStyle = def.color;
        ctx.beginPath();
        ctx.arc(cx, g.y + g.h - 12, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.translate(cx, g.y + g.h - 14);
        ctx.rotate(g.aim || 0);
        ctx.fillStyle = '#dff8ff';
        ctx.fillRect(0, -2.5, 18, 5); // nòng
        ctx.restore();
        ctx.fillStyle = 'rgba(125,243,255,0.18)';
        ctx.beginPath(); ctx.arc(cx, cy, 14, 0, Math.PI * 2); ctx.fill();
      } else if (g.kind === 'shield') {
        ctx.fillStyle = 'rgba(80,210,255,0.14)';
        ctx.fillRect(g.x, g.y, g.w, g.h);
        ctx.strokeStyle = def.color;
        ctx.lineWidth = 2;
        ctx.strokeRect(g.x + 1, g.y + 1, g.w - 2, g.h - 2);
        ctx.strokeStyle = 'rgba(180,245,255,0.35)';
        ctx.lineWidth = 1;
        for (let x = g.x + 12; x < g.x + g.w; x += 16) {
          ctx.beginPath(); ctx.moveTo(x, g.y + 3); ctx.lineTo(x, g.y + g.h - 3); ctx.stroke();
        }
      } else if (g.kind === 'heal') {
        ctx.fillStyle = 'rgba(10,30,18,0.9)';
        ctx.fillRect(g.x, g.y, g.w, g.h);
        ctx.strokeStyle = def.color;
        ctx.lineWidth = 2;
        ctx.strokeRect(g.x + 1, g.y + 1, g.w - 2, g.h - 2);
        ctx.fillStyle = def.color;
        ctx.fillRect(cx - 2.5, g.y + 5, 5, g.h - 10);
        ctx.fillRect(g.x + 5, cy - 2.5, g.w - 10, 5);
        const pulse = 0.16 + 0.1 * Math.sin(time * 4);
        ctx.strokeStyle = 'rgba(126,242,122,' + pulse.toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(cx, cy, def.radius * 0.35, 0, Math.PI * 2); ctx.stroke();
      } else if (g.kind === 'drone') {
        ctx.fillStyle = 'rgba(190,150,255,0.25)';
        ctx.beginPath(); ctx.arc(cx, cy, 14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = def.color;
        ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(220,200,255,0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(cx - 10, cy - 6); ctx.lineTo(cx + 10, cy - 6); ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(cx, cy, 2, 0, Math.PI * 2); ctx.fill();
      }

      /* thanh máu nhỏ khi đã bị bào */
      if (g.hp < g.maxHp) {
        const bw = Math.max(22, g.w);
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(cx - bw / 2, g.y - 8, bw, 4);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(cx - bw / 2, g.y - 8, bw * Math.max(0, g.hp / g.maxHp), 4);
      }
      ctx.restore();
    }
  },

  /* ── co-op: host gửi danh sách gọn, guest dựng lại để vẽ ── */
  snap() {
    return this.list.filter((g) => !g.dead).map((g) => ({
      kind: g.kind, team: g.team, x: Math.round(g.x * 10) / 10, y: Math.round(g.y * 10) / 10,
      w: g.w, h: g.h, hp: g.hp, maxHp: g.maxHp, life: g.life, maxLife: g.maxLife,
      aim: g.aim || 0, angle: g.angle || 0,
    }));
  },
  applySnap(list) {
    this.list = (list || []).map((g) => ({
      kind: g.kind, team: g.team, x: g.x, y: g.y, w: g.w, h: g.h,
      hp: g.hp, maxHp: g.maxHp, life: g.life, maxLife: g.maxLife,
      aim: g.aim || 0, angle: g.angle || 0, fireT: 0, healT: 0,
      dead: false, flash: 0, born: 1,
    }));
  },

  /* map nới/thu 2 bên → dời gadget theo */
  shift(dx) {
    if (!dx) return;
    for (const g of this.list) g.x += dx;
  },

  clear() { this.list.length = 0; },
};
