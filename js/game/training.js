/* =========================================================
 * 🎯 TRAINING — PHÒNG TẬP + BẢNG DPS/TTK
 *
 * Mục đích: cân bằng súng bằng SỐ ĐO, không phải cảm giác.
 *   • Bia tập BẤT TỬ đặt cách 320px — không chết, không di chuyển.
 *   • Mở khoá MỌI súng + đạn vô hạn, không quái, không hazard.
 *   • Đo bằng cách gọi THẲNG `Bullets.fireHitscan` (đúng đường đạn thật,
 *     có kiểm tra tường/khoảng cách) → số đo khớp trong trận.
 *
 * Cách tính:
 *   • DPS      = tổng sát thương ÷ số giây TẮT-BẮN-THẬT (không tính lúc nạp)
 *   • TTK      = thời gian hạ 1 mục tiêu 100 máu (gồm nạp đạn) khi GIỮ cò
 *   • DPS nạp  = tổng ÷ tổng thời gian (gồm cả nạp) — số "thực tế" hơn
 *   • Số phát, số phát trúng, headshot, tỉ lệ trúng
 * ========================================================= */
window.Training = {
  targetHp: 100,          // máu "mục tiêu tham chiếu" để tính TTK
  dist: 320,              // khoảng cách bia (px)
  timeLimit: 6,           // đo mỗi khẩu trong tối đa ngần này giây
  open: false,
  results: [],            // kết quả từng khẩu (đo xong mới có)
  running: false,

  /* bia bất tử: nhận sát thương, không bao giờ chết */
  _makeTarget(team) {
    const D = this.dist;
    return {
      // bia RỘNG như 1 người que nằm ngang + thấp hơn tầm đầu → mọi viên
      // của shotgun (tản đạn) đều trúng, đúng như bắn người ở cự ly này
      x: 0, y: 0, w: 90, h: 52,
      team: team,
      dead: false, hp: 1e9, maxHp: 1e9,
      headRatio: 0.28, bloodColor: '#8be9fd',
      untargetable: false,
      taken: 0, hits: 0, heads: 0,
      hit(dmg, isHead) {
        this.taken += dmg;
        this.hits++;
        if (isHead) this.heads++;
        return dmg;
      },
    };
  },

  /* súng bắn ĐẠN BAY (rocket/plasma) không đo bằng hitscan được —
   * đạn phải bay rồi mới nổ, cần mô phỏng theo frame. Trả null = bỏ khỏi bảng. */
  _isProjectile(w) { return w.kind === 'proj'; },

  /* đo 1 khẩu. Trả về object kết quả. */
  measure(w, opts) {
    const O = opts || {};
    /* 🚀 rocket/plasma: đạn bay thật rồi mới nổ → không đo bằng hitscan.
     * Báo rõ là "chưa đo" thay vì trả DPS 0 gây hiểu nhầm. */
    if (this._isProjectile(w)) {
      const S0 = (window.GunUp) ? GunUp.stats(w) : w;
      return {
        id: w.id, name: w.name, short: w.short, skipped: 'proj',
        damage: Math.round(S0.damage * 100) / 100, pellets: S0.pellets || 1,
        fireDelay: S0.fireDelay, mag: S0.mag, reload: S0.reload,
        dps: 0, dpsReal: 0, ttk: null, shots: 0, hits: 0, heads: 0, acc: 0,
        magDmg: Math.round(S0.damage * (S0.pellets || 1) * 10) / 10,
        note: 'đạn bay — cần bắn thử trong trận',
      };
    }
    const S = (window.GunUp) ? GunUp.stats(w) : w;
    const magSize = Math.max(1, (window.GunUp ? GunUp.mag(w) : w.mag));
    const reloadT = S.reload;
    const fireDelay = Math.max(0.001, S.fireDelay);
    const target = this._makeTarget('T');   // team khác 'A' → không bắn trúng nhầm
    /* 📐 Dò 1 vùng TRỐNG thật: map nới theo khung nhìn nên "giữa màn hình"
     * không chắc là chỗ trống (viewport hẹp → sàn/trần khác). Quét cả X lẫn Y. */
    let x0 = 0, tx = 0, y = 0, found = false;
    const T = Level.T;
    const maxX = Math.max(T, Level.pxW - this.dist - T);
    const maxY = Math.max(T, Level.pxH - T);
    for (let ry = T; ry < maxY && !found; ry += T) {
      for (let rx = T; rx <= maxX; rx += T) {
        const cx = rx + this.dist;
        if (Level.blocksShotAt(rx, ry)) continue;
        if (Level.blocksShotAt(rx + this.dist / 2, ry)) continue;
        if (Level.blocksShotAt(cx, ry)) continue;
        x0 = rx; tx = cx; y = ry; found = true; break;
      }
    }
    if (!found) {
      /* Không tìm được chỗ thông: báo rõ để UI hiện "không đo được" thay vì DPS 0. */
      return {
        id: w.id, name: w.name, short: w.short, skipped: 'nomap',
        damage: S.damage, pellets: S.pellets || 1,
        fireDelay, mag: magSize, reload: S.reload,
        dps: 0, dpsReal: 0, ttk: null, shots: 0, hits: 0, heads: 0, acc: 0,
        magDmg: Math.round(S.damage * (w.pellets || 1) * 10) / 10,
        note: 'map không đủ chỗ đặt bia',
      };
    }
    target.x = tx - target.w / 2;
    target.y = y - target.h / 2;

    // đăng ký bia vào sổ combatant rồi ĐO
    const wasList = Combatants.list.slice();
    Combatants.register(target);
    const angle = 0;   // bắn sang phải, cùng độ cao tâm bia

    let t = 0;            // tổng thời gian mô phỏng (gồm nạp)
    let tFiring = 0;      // thời gian tắt-bắn (không gồm nạp)
    let ttkAt = null;     // thời điểm sát thương tích luỹ chạm mốc 100 máu
    let shots = 0, mag = magSize, reloading = 0;
    let sumDmg = 0;
    const lim = O.timeLimit || this.timeLimit;
    const maxShots = O.maxShots || 4000;

    while (t < lim && shots < maxShots) {
      if (reloading > 0) {
        // đang nạp: thời gian trôi, không bắn
        const step = Math.min(reloading, fireDelay);
        reloading -= step; t += step;
        if (reloading <= 0) mag = magSize;
        continue;
      }
      if (mag <= 0) { reloading = reloadT; continue; }
      // 1 phát — shotgun bắn nhiều viên: game thật gọi fireHitscan 1 lần/VIÊN
      const before = target.taken;
      const pellets = Math.max(1, S.pellets || 1);
      for (let pi = 0; pi < pellets; pi++) {
        Bullets.fireHitscan(x0, y, angle, S, 'A', null);
      }
      sumDmg += (target.taken - before);
      shots++; mag--;
      t += fireDelay; tFiring += fireDelay;
      if (sumDmg >= this.targetHp && ttkAt === null) { ttkAt = t; break; } // đủ 100 máu → chốt TTK
    }

    // dọn bia khỏi sổ combatant
    Combatants.list = wasList;

    const dps = tFiring > 0 ? sumDmg / tFiring : 0;
    const dpsReal = t > 0 ? sumDmg / t : 0;
    const magDmg = S.damage * (w.pellets || 1);
    const ttk = ttkAt !== null ? ttkAt : Infinity;
    const acc = (shots > 0 && (S.pellets || 1) > 1)
      ? Math.min(1, target.hits / (shots * (S.pellets || 1)))  // shotgun: nhiều viên/phát
      : (shots > 0 ? target.hits / shots : 0);

    return {
      id: w.id, name: w.name, short: w.short,
      damage: Math.round(S.damage * 100) / 100,
      pellets: S.pellets || 1,
      fireDelay: Math.round(fireDelay * 1000) / 1000,
      mag: magSize,
      reload: Math.round(reloadT * 1000) / 1000,
      dps: Math.round(dps * 10) / 10,
      dpsReal: Math.round(dpsReal * 10) / 10,
      ttk: Math.round(ttk * 1000) / 1000,
      shots, hits: target.hits, heads: target.heads,
      acc: Math.round(acc * 1000) / 1000,
      burst: Math.round((tFiring > 0 ? sumDmg / tFiring : 0) * 10) / 10,
      // 1 băng gây được bao nhiêu máu (chỉ số "đủ giết mấy mạng")
      magDmg: Math.round(magDmg * 10) / 10,
    };
  },

  /* đo TẤT CẢ súng đang có trong Weapons.list */
  measureAll() {
    /* 🗺️ Đảm bảo có map để dò chỗ đặt bia — màn hình mở từ MENU (chưa vào
     * trận) thì Level có thể chưa nạp → mọi phép đo ra 0. */
    if (!Level.pxW || !Level.tiles || !Level.tiles.length) {
      if (window.Maps) Level.load(Maps.deck || Maps[Object.keys(Maps)[0]]);
    }
    const out = [];
    for (const w of Weapons.list) {
      try { out.push(this.measure(w)); }
      catch (e) { out.push({ id: w.id, name: w.name, short: w.short, error: String(e && e.message) }); }
    }
    this.results = out;
    return out;
  },

  /* bảng xếp hạng DPS giảm dần */
  ranked() {
    return this.results
      .filter((r) => !r.error && r.dps > 0)
      .slice()
      .sort((a, b) => b.dps - a.dps);
  },

  /* dòng chữ tóm tắt nhanh cho 1 khẩu */
  line(r) {
    if (!r) return '';
    if (r.error) return r.short + ': LỖI ' + r.error;
    return r.short + ' — DPS ' + r.dps + ' · TTK ' + r.ttk + 's · trúng ' +
      Math.round(r.acc * 100) + '%';
  },
};
