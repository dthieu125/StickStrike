/* =========================================================
 * GRAPPLE — 🪝 MÓC CÂU + ⛽ JETPACK (C1)
 *
 * MÓC CÂU (phím F): bắn móc thẳng theo HƯỚNG NGẮM tới tường/bậc gần nhất
 *   trong tầm Config.GRAPPLE.RANGE, rồi KÉO người về điểm neo.
 *   • Dây phóng ra có hình (state 'fly') đúng tốc độ SPEED → nhìn thấy rõ.
 *   • Kéo: tốc độ tăng dần PULL_START → PULL_MAX, đè hẳn vận tốc thường
 *     nên leo tường/tháp đứng rất nhanh.
 *   • Tự nhả khi: tới sát neo · giữ quá MAX_TIME · kẹt (không tiến thêm) ·
 *     dash · dây bị tường chặn giữa đường · bấm F lần nữa (nhả sớm).
 *   • Nhả dây GIỮ NGUYÊN ĐÀ (không phanh) → chuỗi "móc → nhảy → móc".
 *
 * JETPACK (GIỮ NHẢY khi đã dùng hết nhảy đôi): đốt nhiên liệu để bay lên,
 *   chạm đất thì hồi dần. Cho phép lên tới các bệ mà nhảy đôi không với.
 *
 * Mọi trạng thái nằm ngay trên object người chơi (số phẳng) nên snapshot
 * co-op tự gửi sang máy bạn 2 — không cần thêm gói tin mạng.
 * ========================================================= */
window.Grapple = {
  /* gắn field mới vào người chơi (gọi trong Player.create) */
  init(p) {
    p.grapState = 'idle'; // 'idle' | 'fly' | 'pull'
    p.grapX = 0;          // điểm neo (px thế giới)
    p.grapY = 0;
    p.grapCd = 0;         // hồi chiêu bắn móc
    p.grapT = 0;          // thời gian dây đang bay / đang kéo
    p.grapDist = 0;       // khoảng cách tới neo lúc bắt đầu
    p.grapLast = 0;       // khoảng cách frame trước (phát hiện kẹt)
    p.grapStuck = 0;
    p.grapLoS = 0;        // đồng hồ kiểm tra dây bị tường chặn
    p.grapLedge = false;  // 🧗 neo là GỜ đứng lên được → trồi lên đỉnh
    p.jetFuel = Config.JETPACK.MAX_FUEL; // ⛽ nhiên liệu jetpack (giây đốt)
    p.jetT = 0;           // thời gian từ lần đốt cuối (delay hồi)
  },

  /* reset khi hồi sinh / được cứu */
  reset(p) {
    if (!p) return;
    p.grapState = 'idle';
    p.grapT = 0;
    p.grapCd = 0;
    p.grapStuck = 0;
    p.jetFuel = Config.JETPACK.MAX_FUEL;
    p.jetT = 0;
  },

  /* ── BẮN MÓC: dò tia theo góc ngắm tới ô đặc/bậc gần nhất ──
   * Trả về true nếu móc được (đã sang state 'fly'). */
  tryCast(p, angle) {
    const C = Config.GRAPPLE;
    if (!p || p.hp <= 0) return false;
    if (p.grapState !== 'idle') { this.release(p, 0); return true; } // đang móc → nhả sớm
    if (p.grapCd > 0) return false;
    const cx = p.x + p.w / 2, cy = p.y + p.h * 0.4;
    const step = 6;
    for (let d = step; d <= C.RANGE; d += step) {
      const x = cx + Math.cos(angle) * d;
      const y = cy + Math.sin(angle) * d;
      // móc bám TƯỜNG/BẬC của map (không bám cây/thùng — chúng phá được)
      const tile = Level.tileAt(Math.floor(x / Level.T), Math.floor(y / Level.T));
      if (tile === '#' || tile === '-') {
        const anchor = this._ledgeAnchor(x, y);
        p.grapState = 'fly';
        p.grapX = anchor.x; p.grapY = anchor.y;
        p.grapLedge = anchor.ledge;
        p.grapT = 0;
        p.grapDist = Math.hypot(anchor.x - cx, anchor.y - cy);
        p.grapCd = C.CD;
        p.grapStuck = 0;
        p.grapLoS = 0;
        AudioFX._tone(660, 1500, 0.09, 'square', 0.1); // tiếng "phụt" dây phóng
        Particles.sparks(x, y, angle + Math.PI, 4, '#9ff3ff');
        return true;
      }
    }
    AudioFX.empty(); // ngoài tầm / không có gì để móc
    p.grapCd = 0.18;
    return false;
  },

  /* ── 🧗 ĐIỂM NEO THÔNG MINH: móc vào gờ ĐỨNG LÊN ĐƯỢC thì nhắm ĐỈNH gờ ──
   * Móc trần/sàn chỉ kéo người ĐẦU vào tường = không leo được gì. Thay vào đó:
   * nếu ô vừa chạm có MẶT TRÊN trống (gờ) và phía trên trống ≥ 2 hàng thì nhắm
   * lên ĐỈNH gờ → kéo người trồi hẳn lên trên. Tường phẳng (không có mặt trên
   * trống) thì giữ nguyên điểm chạm → chỉ là móc treo/kéo ngang.
   * Lưu ý: BẬC MỘT CHIỀU `-` cũng đứng lên được (Level.isOneWay) — phải tính,
   * nếu chỉ xét `#` thì móc vào giàn giáo sẽ không bao giờ trồi lên. */
  _ledgeAnchor(x, y) {
    const C = Config.GRAPPLE;
    const T = Level.T;
    const col = Math.floor(x / T);
    const row = Math.floor(y / T);
    if (!C.LEDGE) return { x, y, ledge: false };
    // soi LÊN tối đa 6 hàng tìm mặt đứng được gần nhất (kể cả bậc một chiều)
    for (let r = row; r >= row - 6 && r >= 1; r--) {
      const t = Level.tileAt(col, r);
      const standOn = Level.isSolid(t) || Level.isOneWay(t);
      if (!standOn) continue;
      // cần 2 hàng TRỐNG ngay trên để có chỗ đứng
      if (Level.tileAt(col, r - 1) !== '.' || Level.tileAt(col, r - 2) !== '.') return { x, y, ledge: false };
      const topY = r * T;
      // gờ thấp hơn đầu người → kéo ngang là đủ, không cần trồi
      if (topY > y - 24) return { x, y, ledge: false };
      return { x: col * T + T / 2, y: topY - 4, ledge: true };
    }
    return { x, y, ledge: false };
  },

  /* ── NHẢ DÂY: giữ đà, thêm cú bật nhẹ lên (boost>0) ── */
  release(p, boost) {
    if (!p || p.grapState === 'idle') return;
    p.grapState = 'idle';
    p.grapT = 0;
    if (boost) p.vy -= boost;
    AudioFX.click();
    Particles.sparks(p.x + p.w / 2, p.y + p.h * 0.4, -90, 3, '#7df3ff');
  },

  /* ── MỖI FRAME (gọi sau khi đã cộng trọng lực, TRƯỚC moveAndCollide) ── */
  update(p, level, dt, inp) {
    const C = Config.GRAPPLE, JP = Config.JETPACK;
    if (!p || p.hp <= 0) { this.reset(p); return; }

    p.grapCd = Math.max(0, p.grapCd - dt);
    p.jetT = Math.max(0, p.jetT - dt);

    /* 🏃 đang dash → nhả dây (dash phải thắng, không thì 2 lực đè nhau) */
    if (p.grapState !== 'idle' && p.dashT > 0) this.release(p, 0);

    const cx = p.x + p.w / 2, cy = p.y + p.h * 0.4;

    if (p.grapState === 'fly') {
      /* dây đang phóng: chờ móc bám rồi mới kéo (nhìn thấy dây bay ra) */
      p.grapT += dt;
      if (p.grapT * C.SPEED >= p.grapDist) {
        p.grapState = 'pull';
        p.grapT = 0;
        p.grapLast = p.grapDist;
        AudioFX._tone(1200, 700, 0.06, 'triangle', 0.08); // "tách" móc bám
      }
    }

    if (p.grapState === 'pull') {
      p.grapT += dt;
      const dx = p.grapX - cx, dy = p.grapY - cy;
      const dist = Math.hypot(dx, dy);

      /* tới sát neo → nhả, GIỮ ĐÀ */
      if (dist <= C.STOP_T) {
        // 🧗 neo là GỜ: kéo người TRỒI LÊN đỉnh gờ (nếu chưa đứng trên đó)
        if (p.grapLedge && (p.y + p.h) > p.grapY + 10) {
          p.y = p.grapY - p.h;
          p.vy = -C.CLIMB_POP;               // nhún nhẹ cho mượt
          p.vx = 0;
          Particles.sparks(p.x + p.w / 2, p.grapY, -90, 5, '#9ff3ff');
          AudioFX._tone(520, 900, 0.08, 'triangle', 0.1); // tiếng "trồi lên"
        }
        this.release(p, 0);
      }
      /* kẹt (đâm vào tường chắn giữa đường) — không tiến gần thêm */
      else if (dist > p.grapLast - 1.2) {
        p.grapStuck += dt;
        if (p.grapStuck > C.STUCK_T) this.release(p, 0);
      } else {
        p.grapStuck = 0;
        p.grapLast = dist;
      }
      /* giữ dây quá lâu → tự thả (không treo lơ lửng vô hạn) */
      if (p.grapState === 'pull' && p.grapT > C.MAX_TIME) this.release(p, 0);
      /* dây bị TƯỜNG ĐẶC chặn giữa đường (vòng qua góc) → thả
       * (không dùng Level.blocksShotAt: hàm đó coi cả bậc một chiều `-` và
       * cây/thùng là chắn → móc vào giàn giáo sẽ tự nhả ngay lập tức).
       * Bỏ qua khi neo là GỜ: trồi lên gờ thì đường kéo ĐI XUYÊN khối gờ là
       * đúng ý đồ, không phải bị chặn. */
      p.grapLoS -= dt;
      if (p.grapState === 'pull' && p.grapLoS <= 0) {
        p.grapLoS = 0.1;
        if (!p.grapLedge && dist > 24 && Level.isSolid(Level.tileAt(
          Math.floor((cx + dx * 0.4) / Level.T), Math.floor((cy + dy * 0.4) / Level.T)))) {
          this.release(p, 0);
        }
      }

      if (p.grapState === 'pull') {
        /* KÉO: tốc độ tăng dần theo thời gian giữ dây */
        const spd = Math.min(C.PULL_MAX, C.PULL_START + C.PULL_ACCEL * p.grapT);
        const inv = 1 / Math.max(1, dist);
        p.vx = dx * inv * spd;
        p.vy = dy * inv * spd;
        if (p.grapT > 0.12 && Math.random() < 0.5) { // bụi sáng theo dây
          Particles.add({
            type: 'dot', x: cx - dx * inv * 8, y: cy - dy * inv * 8,
            vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
            life: 0.18, size: 1.6, color: '#7df3ff', gravity: 0,
          });
        }
      }
    }

    /* ── ⛽ JETPACK: GIỮ NHẢY khi đang bay và đã hết lượt nhảy đôi ── */
    const wantJet = inp && inp.isDown('jump') && !p.onGround && (p.airJumps || 0) <= 0
      && !p.prone && p.jetFuel > 0 && p.grapState !== 'pull';
    if (wantJet) {
      p.jetFuel = Math.max(0, p.jetFuel - dt);
      p.jetT = JP.REGEN_DELAY;             // chờ chút rồi mới hồi
      p.vy = Math.max(-JP.MAX_UP, p.vy - JP.THRUST * dt);
      if (Math.random() < 0.6) {           // vệt lửa dưới chân
        Particles.add({
          type: 'dot', x: p.x + p.w / 2 + (Math.random() - 0.5) * 10, y: p.y + p.h,
          vx: (Math.random() - 0.5) * 60, vy: 120 + Math.random() * 120,
          life: 0.22, size: 2, color: Math.random() < 0.5 ? '#ffb347' : '#ff7043', gravity: 0,
        });
      }
    } else if (p.onGround && p.jetT <= 0) {
      p.jetFuel = Math.min(JP.MAX_FUEL, p.jetFuel + JP.REGEN * dt); // hồi khi chạm đất
    }
  },

  /* ── VẼ DÂY MÓC (gọi trước khi vẽ người chơi) ── */
  draw(ctx) {
    if (!window.Player || !Player.list) return;
    for (const pl of Player.list) {
      if (!pl || pl.grapState === 'idle') continue;
      const cx = pl.x + pl.w / 2, cy = pl.y + pl.h * 0.4;
      let ex = pl.grapX, ey = pl.grapY;
      if (pl.grapState === 'fly') {
        const k = Math.min(1, (pl.grapT * Config.GRAPPLE.SPEED) / Math.max(1, pl.grapDist));
        ex = cx + (ex - cx) * k;
        ey = cy + (ey - cy) * k;
      }
      ctx.save();
      ctx.strokeStyle = 'rgba(159,243,255,0.30)';
      ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.strokeStyle = pl.grapState === 'pull' ? '#d9fbff' : '#7df3ff';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
      // móc bám: chấm + vòng sáng (đang kéo thì thêm vòng)
      ctx.fillStyle = '#d9fbff';
      ctx.beginPath(); ctx.arc(ex, ey, 3.4, 0, Math.PI * 2); ctx.fill();
      if (pl.grapState === 'pull') {
        ctx.strokeStyle = 'rgba(125,243,255,0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(ex, ey, 8, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }
  },
};
