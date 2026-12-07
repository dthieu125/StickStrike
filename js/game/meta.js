/* =========================================================
 * 🌳 META — cây kỹ năng vĩnh viễn (tiêu vàng tích luỹ ngoài trận)
 * • Khác GunUp (nâng cấp từng khẩu trong chợ): đây là chỉ số CỦA NGƯỜI CHƠI,
 *   áp cho mọi súng / mọi trận, giữ mãi trong localStorage `ss_meta`.
 * • 3 nhánh × 4 node × 3 cấp (Config.META). Giá tăng theo cấp.
 * • Đổi hướng (respec) hoàn 70% vàng đã tiêu.
 * • Co-op: chỉ số của mỗi máy được gửi sang host qua gói 'meta' để host
 *   mô phỏng đúng người đó (giống bộ trang bị Market).
 * ========================================================= */
window.Meta = {
  levels: {},   // { nodeId: 0..3 }

  defs() {
    const out = [];
    const C = (window.Config && Config.META) || { BRANCHES: [] };
    for (const br of C.BRANCHES) {
      for (const n of br.nodes) out.push(Object.assign({ branch: br.id }, n));
    }
    return out;
  },

  def(id) { return this.defs().find((n) => n.id === id) || null; },

  load() {
    this.levels = {};
    try {
      const saved = (window.Save ? Save.getJSON(Config.META.KEY, null) : null);
      if (saved && typeof saved === 'object') {
        for (const n of this.defs()) {
          const lv = parseInt(saved[n.id], 10);
          this.levels[n.id] = Math.max(0, Math.min(n.costs.length, isFinite(lv) ? lv : 0));
        }
      }
    } catch (e) { /* file lưu hỏng → coi như chưa mua gì */ }
  },

  save() {
    if (window.Save) Save.setJSON(Config.META.KEY, this.levels);
  },

  level(id) { return this.levels[id] || 0; },

  maxed(id) {
    const n = this.def(id);
    return !!n && this.level(id) >= n.costs.length;
  },

  /* giá của CẤP KẾ (0 nếu đã max) */
  cost(id) {
    const n = this.def(id);
    if (!n) return 0;
    const lv = this.level(id);
    if (lv >= n.costs.length) return 0;
    return n.costs[lv];
  },

  /* mua 1 cấp: trừ vàng tích luỹ + ghi lưu. Trả true nếu thành công. */
  buy(id) {
    const n = this.def(id);
    if (!n || this.maxed(id)) return false;
    const price = this.cost(id);
    if (price <= 0) return false;
    if (!window.Gold || !Gold.spend(price)) return false;
    this.levels[id] = this.level(id) + 1;
    this.save();
    return true;
  },

  /* tổng vàng đã tiêu (theo giá hiện tại của các cấp đã mua) */
  spent() {
    let sum = 0;
    for (const n of this.defs()) {
      const lv = this.level(n.id);
      for (let i = 0; i < lv && i < n.costs.length; i++) sum += n.costs[i];
    }
    return sum;
  },

  /* hoàn 70% vàng đã tiêu, xoá hết cấp. Trả số vàng hoàn lại. */
  respec() {
    const refund = Math.floor(this.spent() * ((Config.META.RESPEC != null) ? Config.META.RESPEC : 0.7));
    this.levels = {};
    this.save();
    if (refund > 0 && window.Gold) {
      Gold.balance += refund;
      Gold.save();
    }
    return refund;
  },

  /* ── cộng dồn chỉ số từ các cấp đã mua ── */
  stats() {
    const s = {
      dmg: 0, crit: 0, pierce: 0, ult: 0,
      hp: 0, dr: 0, regen: 0, shield: 0,
      speed: 0, dash: 0, reload: 0, jump: 0,
    };
    for (const n of this.defs()) {
      const lv = this.level(n.id);
      if (!lv) continue;
      const key = n.id;
      if (s[key] === undefined) continue;
      s[key] += (n.per || 0) * lv;
    }
    s.pierce = Math.round(s.pierce);
    return s;
  },

  snapshot() { return this.stats(); },

  /* áp chỉ số lên người chơi (gọi trong Player.create + khi host nhận 'meta') */
  apply(p, stats) {
    if (!p) return null;
    const s = stats || this.stats();
    const fresh = !p.meta;
    p.meta = s;
    p.maxHp = ((window.Config && Config.PLAYER) ? Config.PLAYER.MAX_HP : 100) + (s.hp || 0);
    if (fresh) p.hp = p.maxHp;
    else p.hp = Math.min(p.hp, p.maxHp);
    p.metaShield = s.shield || 0;
    p.speedMul = 1 + (s.speed || 0);
    p.jumpMul = 1 + (s.jump || 0);
    p.dashCdMul = 1 - (s.dash || 0);
    p.reloadMul = 1 - (s.reload || 0);
    return s;
  },

  /* hệ số nạp thần kỹ thêm (Ultimate.onDamage dùng) */
  ultMul(p) { return 1 + ((p && p.meta && p.meta.ult) || 0); },

  /* roll chí mạng: trả bội số sát thương (1 = không chí mạng) */
  critMul(p, rng) {
    const c = (p && p.meta && p.meta.crit) || 0;
    if (c <= 0) return 1;
    const r = (typeof rng === 'function') ? rng() : Math.random();
    return r < c ? 2 : 1;
  },
};
