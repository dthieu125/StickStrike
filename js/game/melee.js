/* =========================================================
 * 🗡️ MELEE + PARRY (tính năng 2) — phím J
 * • Chém cung 70px / 35 dmg / hồi 0.6s. Trúng quái → choáng 0.6s.
 * • 0.18s ĐẦU mỗi cú bấm = cửa sổ ĐỠ: đạn hitscan/đạn bay tới TRƯỚC MẶT
 *   bị dội ngược về phía bắn (75% sát thương, đổi phe).
 * • Solo/host mô phỏng; guest bấm J → gửi {t:'melee'} để host làm hộ.
 * ========================================================= */
window.Melee = {
  cfg() { return (window.Config && Config.MELEE) || {}; },

  /* góc lệch chuẩn hoá về [-π, π] */
  _angDiff(a, b) {
    return ((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  },

  /* hướng hiện tại của người chơi (ưu tiên aimAngle) */
  _aim(p) {
    if (p && Number.isFinite(p.aimAngle)) return p.aimAngle;
    return p && p.facing < 0 ? Math.PI : 0;
  },

  update(dt, players) {
    const list = players || (window.Player && Player.list) || [];
    for (const p of list) {
      if (!p) continue;
      p.meleeCd = Math.max(0, (p.meleeCd || 0) - dt);
      p.parryT = Math.max(0, (p.parryT || 0) - dt);
      p.meleeSwingT = Math.max(0, (p.meleeSwingT || 0) - dt);
    }
  },

  /* ── CHÉM ── trả true nếu swing được (kể cả trượt), false khi đang hồi chiêu */
  attack(p, mouseWorld) {
    if (!p || p.hp <= 0) return false;
    if ((p.meleeCd || 0) > 0) return false;
    const C = this.cfg();

    /* máy GUEST không mô phỏng — nhờ host chém hộ */
    if (window.Net && Net.mode === 'guest') {
      const x = (mouseWorld && Number.isFinite(mouseWorld.x)) ? mouseWorld.x : p.x + p.w / 2;
      const y = (mouseWorld && Number.isFinite(mouseWorld.y)) ? mouseWorld.y : p.y + p.h / 2;
      Net.send({ t: 'melee', x, y });
      p.meleeSwingT = C.SWING || 0.12;
      return false;
    }

    if (window.Shop && Shop.open) return false;
    if (window.Ping && Ping.open) return false;

    p.meleeCd = C.CD || 0.6;
    p.parryT = C.PARRY || 0.18;      // mở cửa sổ đỡ đạn
    p.meleeSwingT = C.SWING || 0.12;

    const cx = p.x + p.w / 2, cy = p.y + p.h * 0.42;
    const aim = this._aim(p);
    let hits = 0;

    for (const c of Combatants.hostiles(p.team)) {
      if (!c || c.dead || c.untargetable) continue;
      const tx = c.x + c.w / 2, ty = c.y + c.h / 2;
      const dx = (window.Level && Level.wrapDx) ? Level.wrapDx(tx - cx) : tx - cx;
      const dy = ty - cy;
      const d = Math.hypot(dx, dy);
      if (d > (C.RANGE || 70) + (c.w || 0) / 2) continue;
      if (Math.abs(this._angDiff(Math.atan2(dy, dx), aim)) > (C.ARC || 0.9)) continue;

      const dmg = C.DMG || 35;
      const applied = c.hit(dmg, false, tx, ty, p.team, p, 'melee');
      if (window.Ultimate) Ultimate.onDamage(p, applied);
      if (window.Feedback && applied > 0) Feedback.hit(false, !!(c.dead || c.hp <= 0));
      // 🌳 meta chí mạng cho cả melee
      if (window.Meta && Meta.critMul(p) > 1 && c.hp > 0) {
        const extra = c.hit(Math.round(dmg * 0.5), false, tx, ty, p.team, p, 'melee');
        if (extra > 0) Particles.text(tx, ty - 26, 'CHÍ MẠNG!', '#ffe066', 11);
      }
      // quái trúng đòn trong lúc đỡ → choáng
      if (c.stunT !== undefined) c.stunT = Math.max(c.stunT, C.STUN || 0.6);
      if (c.x !== undefined && c.state !== undefined) { c.vx = 0; c.state = 'roam'; } // bot đứng khựng
      if (applied > 0) {
        Particles.sparks(tx, ty, aim, 8, '#ffd166');
        Particles.text(tx, ty - 12, String(applied), '#ffe066', 13);
        hits++;
      }
    }

    p.meleeLastHits = hits;
    AudioFX._tone(720, 240, 0.08, 'sawtooth', 0.12);
    if (window.Net && Net.mode === 'host' && Net.peer) {
      Net.fx({ k: 'melee', x: cx, y: cy, a: aim, who: p.idx || 0 });
    }
    return true;
  },

  /* đang trong cửa sổ đỡ + hướng tới đúng mặt trước? (ang = hướng tới nguồn đạn) */
  canParry(p, ang) {
    if (!p || !(p.parryT > 0)) return false;
    return Math.abs(this._angDiff(ang, this._aim(p))) <= Math.PI * 0.55; // ±~100°
  },

  /* hiệu ứng khi đỡ thành công */
  parryFx(p, x, y, ang) {
    if (!p) return;
    p.parryT = 0; // mỗi cú bấm đỡ được 1 đòn
    const C = this.cfg();
    if (window.Particles) {
      Particles.ring && Particles.ring(x, y, 26, C.COLOR || '#ffe066');
      Particles.sparks(x, y, ang + Math.PI, 10, C.COLOR || '#ffe066');
    }
    AudioFX._tone(1200, 600, 0.12, 'square', 0.16);
    if (window.PWA) PWA.haptic(20);
    if (window.Net && Net.mode === 'host' && Net.peer) {
      Net.fx({ k: 'parry', x, y, a: ang, who: p.idx || 0 });
    }
  },

  /* đạn BAY tới trước mặt → dội ngược. Trả true nếu đã phản xạ. */
  tryParryProjectile(p, b) {
    if (!p || !b || b._parried) return false;
    const cx = p.x + p.w / 2, cy = p.y + p.h * 0.42;
    const srcAng = Math.atan2(b.y - cy, b.x - cx); // hướng từ người chơi TỚI viên đạn
    if (!this.canParry(p, srcAng)) return false;
    const C = this.cfg();
    this.parryFx(p, cx + Math.cos(srcAng) * 22, cy + Math.sin(srcAng) * 22, srcAng);

    b._parried = true;
    b.shooterTeam = p.team;  // đạn thành của mình
    b.owner = p;
    b.noHit = null;
    const ang = Math.atan2(b.vy, b.vx) + Math.PI;
    const sp = Math.hypot(b.vx, b.vy) || (b.w && b.w.projSpeed) || 400;
    b.vx = Math.cos(ang) * sp;
    b.vy = Math.sin(ang) * sp;
    b.x += Math.cos(ang) * 14;
    b.y += Math.sin(ang) * 14;
    if (b.w) b.w = Object.assign({}, b.w, { damage: (b.w.damage || 10) * (C.REFLECT || 0.75) });
    return true;
  },

  /* vẽ vệt chém */
  draw(ctx, p, time) {
    if (!p || !(p.meleeSwingT > 0)) return;
    const C = this.cfg();
    const cx = p.x + p.w / 2, cy = p.y + p.h * 0.42;
    const aim = this._aim(p);
    const k = 1 - p.meleeSwingT / (C.SWING || 0.12);
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.55 * (1 - k);
    ctx.strokeStyle = C.COLOR || '#ffe066';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, (C.RANGE || 70) * (0.55 + 0.45 * k), aim - (C.ARC || 0.9), aim + (C.ARC || 0.9));
    ctx.stroke();
    ctx.restore();
  },

  /* vòng sáng báo cửa sổ đỡ + icon kiếm HUD */
  drawAura(ctx, p, time) {
    if (!p || !(p.parryT > 0)) return;
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    const C = this.cfg();
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.25 * Math.sin((time || 0) * 30);
    ctx.strokeStyle = C.COLOR || '#ffe066';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  },

  drawHud(ctx, p, viewW, viewH, time) {
    if (!p) return;
    const C = this.cfg();
    const x = 24, y = viewH - 34;
    const ready = (p.meleeCd || 0) <= 0;
    ctx.save();
    ctx.font = '700 11px Consolas, monospace';
    ctx.fillStyle = ready ? (C.COLOR || '#ffe066') : 'rgba(220,235,255,0.45)';
    ctx.fillText(ready ? '🗡️ J — SẴN SÀNG' : '🗡️ J — ' + (p.meleeCd || 0).toFixed(1) + 's', x, y);
    ctx.restore();
  },
};
