/* =========================================================
 * GUNUP — 🔧 NÂNG CẤP SÚNG bằng vàng (lưu vĩnh viễn ss_gunLv)
 * Mỗi khẩu 5 cấp (Config.UPGRADE): mỗi cấp +10% dame · +10% băng · nạp nhanh 5%.
 * Cấp 3 mở ALT-FIRE (bắn phụ) · cấp 5 mở PERK riêng từng khẩu.
 * Mua ở 🏪 CỬA HÀNG (menu chính) bằng VÀNG TÍCH LUỸ — cấp độ giữ qua các trận.
 * Player.fire / startReload / băng đạn... đọc qua GunUp.stats() nên cấp độ
 * áp dụng ngay cho mọi chế độ (wave + deathmatch). Bot KHÔNG được nâng cấp.
 * ========================================================= */
window.GunUp = {
  lv: {},  // id khẩu súng → cấp 0..10
  evo: {}, // id khẩu súng → id hướng tiến hóa cấp 10 (ss_gunEvo)

  load() {
    try {
      const saved = Save.getJSON('ss_gunLv', null);
      if (saved) {
        for (const w of Weapons.list) {
          const v = parseFloat(saved[w.id]);
          if (isFinite(v)) {
            this.lv[w.id] = Math.max(0, Math.min(Config.UPGRADE.MAX_LV, Math.floor(v)));
          }
        }
      }
      const evo = Save.getJSON('ss_gunEvo', null);
      if (evo) {
        for (const w of Weapons.list) {
          const id = evo[w.id];
          if (id && (w.evolutions || []).some((e) => e.id === id)) this.evo[w.id] = id;
        }
      }
    } catch (e) { /* file lưu hỏng → bỏ qua */ }
  },
  save() {
    Save.setJSON('ss_gunLv', this.lv);
    Save.setJSON('ss_gunEvo', this.evo);
  },

  lvl(id) { return this.lv[id] || 0; },

  /* 🧬 TIẾN HÓA CẤP 10: danh sách hướng của khẩu (rỗng = khẩu chưa có tiến hóa) */
  evolutions(w) { return (w && w.evolutions) || []; },
  evoOf(id) { return this.evo[id] || null; },
  evoDef(id) {
    const w = Weapons.list.find((x) => x.id === id);
    if (!w) return null;
    return this.evolutions(w).find((e) => e.id === this.evoOf(id)) || null;
  },
  /* chọn hướng tiến hóa — CHỈ khi đã cấp 10; đổi hướng được (không mất vàng) */
  chooseEvo(id, evoId) {
    const w = Weapons.list.find((x) => x.id === id);
    if (!w || this.lvl(id) < Config.UPGRADE.MAX_LV) return false;
    if (!this.evolutions(w).some((e) => e.id === evoId)) return false;
    this.evo[id] = evoId;
    this.save();
    return true;
  },

  /* Giá lên CẤP KẾ tiếp — càng lên càng đắt (lv0→1 rẻ nhất, lv4→5 đắt nhất)
   * 🔫 súng ĐỘC QUYỀN chợ (Gatling): đắt GẤP ĐÔI khẩu đắt nhất + làm tròn
   *    BỘI SỐ CỦA 8 (8-theme: 8888 · 88 · 304 · 600 · 904...) */
  cost(w) {
    const G = (w.marketOnly && Config.MARKET_GUNS) ? Config.MARKET_GUNS[w.id] : null;
    if (G) {
      const raw = G.upgBase * G.upgX2 * Config.UPGRADE.COST_MUL * (this.lvl(w.id) + 1);
      return Math.ceil(raw / G.mult8) * G.mult8;
    }
    const base = Math.max(w.price, Config.UPGRADE.COST_BASE_MIN);
    return Math.round(base * Config.UPGRADE.COST_MUL * (this.lvl(w.id) + 1));
  },

  /* Mua 1 cấp: trừ vàng tích luỹ, +1 cấp, lưu. Trả true nếu thành công. */
  buy(id) {
    const w = Weapons.list.find((x) => x.id === id);
    if (!w) return false;
    if (this.lvl(id) >= Config.UPGRADE.MAX_LV) return false;
    if (!Gold.spend(this.cost(w))) return false;
    this.lv[id] = this.lvl(id) + 1;
    this.save();
    return true;
  },

  /* Thẻ súng SAU NÂNG CẤP — mọi chỗ tính dame/băng/nạp đều đọc qua đây.
   * (lv 0 → đúng số gốc; lv cao → nhân hệ số + perk lv5) */
  stats(w) {
    const lv = this.lvl(w.id);
    const s = {
      ...w,
      damage: w.damage * (1 + lv * Config.UPGRADE.DMG_PER_LV),
      mag: Math.round(w.mag * (1 + lv * Config.UPGRADE.MAG_PER_LV)),
      reload: w.reload * (1 - lv * Config.UPGRADE.RELOAD_PER_LV),
      spread: w.spread,
      pellets: w.pellets,
      explodeRadius: w.explodeRadius,
      headMult: w.headMult,
    };
    // 🔫 GATLING: băng đạn lên theo ĐƯỜNG MUỘT riêng — 100 viên gốc × 5^(lv/10)
    // → lv5 ~224 viên · MAX (lv10) = 500 viên đúng như thiết kế
    const G = (w.marketOnly && Config.MARKET_GUNS) ? Config.MARKET_GUNS[w.id] : null;
    if (G) s.mag = Math.min(G.maxMag, Math.round(w.mag * Math.pow(5, lv / 10)));
    if (lv >= Config.UPGRADE.PERK_LV) {
      switch (w.id) {
        case 'pistol':  s.reload *= 0.85; break;              // nòng ngắn
        case 'revolver': s.damage *= 1.15; break;             // đạn nóng
        case 'smg':     s.spread *= 0.75; break;              // bớt phụt
        case 'shotgun': s.pellets += 1; break;                // +1 viên bi
        case 'rifle':   s.pierceBase = 1; break;              // đạn AP xuyên 1 bia
        case 'minigun': s.mag = Math.round(s.mag * 1.25); break; // băng đôi
        case 'gatling': s.mag = Math.min(G ? G.maxMag : s.mag, Math.round(s.mag * 1.10)); break; // băng thép
        case 'sniper':  s.headMult = 2.5; break;              // headshot ×2.5
        case 'rail':    s.reload *= 0.8; break;               // cuộn siêu dẫn
        case 'rocket':  s.explodeRadius = Math.round(s.explodeRadius * 1.2); break;
        case 'plasma':  s.explodeRadius = Math.round(s.explodeRadius * 1.15); break;
      }
    }
    /* 🧬 TIẾN HÓA CẤP 10 — hiệu ứng thật đọc bởi bullet.js/player.js qua s.evo */
    const evo = (lv >= Config.UPGRADE.MAX_LV) ? this.evoOf(w.id) : null;
    if (evo) {
      s.evo = evo;
      switch (evo) {
        case 'dragon':     s.ignite = Math.max(1, s.damage * 0.35); break; // đạn cháy (dps)
        case 'flechette':  s.pellets += 2; s.pierceBase = (s.pierceBase || 0) + 2; s.spread *= 0.7; break;
        case 'storm':      s.chain = { n: 2, radius: 240, mul: 0.6 }; break; // sét xích
        case 'overload':   s.pierceBase = (s.pierceBase || 0) + 2; s.damage *= 1.25; break;
        case 'singularity': s.pull = 1; break;                              // hố đen hút
        case 'nova':       s.explodeRadius = Math.round(s.explodeRadius * 1.6); s.damage *= 1.1; break;
      }
    }
    s.reload = Math.max(0.2, s.reload); // nạp không thể nhanh hơn 0.2s
    return s;
  },

  /* Băng đạn hiện tại của khẩu (đã cộng nâng cấp) */
  mag(w) { return this.stats(w).mag; },

  /* ALT-FIRE đã mở chưa (cấp 3) — minigun là "giữ" nên vẫn tính mở */
  altOpen(w) { return this.lvl(w.id) >= Config.UPGRADE.ALT_LV; },
};
