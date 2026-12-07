/* =========================================================
 * ♿ A11Y — trợ năng: aim assist mobile + HUD scale + colorblind
 * • Đọc trực tiếp Settings.v (ss_settings) — không thêm key mới.
 * • Màu colorblind: đội A / người 1 = xanh dương, đội B / người 2 = cam.
 * ========================================================= */
window.A11y = {
  val(key, def) {
    return (window.Settings && Settings.v && Settings.v[key] !== undefined) ? Settings.v[key] : def;
  },

  hudScale() { return this.val('hudScale', 1) || 1; },
  colorblind() { return !!this.val('colorblind', 0); },
  aimLevel() { return this.val('aimAssist', 1) | 0; },

  /* màu đội theo bảng mù màu (giữ màu gốc nếu tắt) */
  teamColor(team, base) {
    if (!this.colorblind()) return base;
    if (team === 'B') return '#ff9a3c'; // cam
    if (team === 'A' || team === 'P') return '#4da3ff'; // xanh dương
    return base;
  },

  /* màu entity: ưu tiên idx (co-op) rồi team */
  entityColor(e, base) {
    if (!this.colorblind() || !e) return base;
    if (e.idx === 1 || e.team === 'B') return '#ff9a3c';
    if (e.idx === 0 || e.team === 'A' || e.team === 'P') return '#4da3ff';
    return base;
  },

  /* ── AIM ASSIST (mobile joystick) ──
   * Nếu hướng ngắm lệch mục tiêu ≤ ~10° và nhìn thấy → hút nhẹ về mục tiêu.
   * Trả true nếu đã chỉnh mouse (toạ độ MÀN HÌNH). */
  assistAim(p, mouse) {
    const lv = this.aimLevel();
    if (!lv || !p || !mouse || !window.Camera || !window.Combatants) return false;
    const cx = p.x + p.w / 2 - Camera.x;
    const cy = p.y + p.h * 0.38 - Camera.y;
    const dx = mouse.x - cx, dy = mouse.y - cy;
    const r = Math.hypot(dx, dy);
    if (r < 1) return false;
    const ang = Math.atan2(dy, dx);
    let best = null, bestD = 0.18; // ~10°
    for (const c of Combatants.hostiles(p.team)) {
      if (!c || c.dead || c.untargetable) continue;
      if (Combatants.canSee && !Combatants.canSee(p.x + p.w / 2, p.y + p.h / 2, c, 900)) continue;
      const tx = c.x + c.w / 2 - Camera.x;
      const ty = c.y + c.h * 0.38 - Camera.y;
      const ta = Math.atan2(ty - cy, tx - cx);
      const d = Math.abs(((ta - ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (d < bestD) { bestD = d; best = ta; }
    }
    if (best === null) return false;
    let diff = ((best - ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI; // [-π, π]
    const strength = lv >= 2 ? 0.65 : 0.3;
    const na = ang + diff * strength;
    mouse.x = cx + Math.cos(na) * r;
    mouse.y = cy + Math.sin(na) * r;
    return true;
  },
};
