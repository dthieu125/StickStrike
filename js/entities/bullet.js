/* =========================================================
 * BULLETS — đạn của mọi khẩu súng (người chơi, bot, quái)
 * • fireHitscan: tia đạn lan TỨC THỜI — bắn dần theo hướng, chạm
 *   tường/bia là dừng (sniper & railgun xuyên NHIỀU BIA, không xuyên tường)
 * • fireProjectile: đạn bay thật (tên lửa, plasma, axit quái)
 * • Đạn chỉ trúng TEAM KHÁC — đồng đội đi ngang qua vô hại.
 * ========================================================= */
window.Bullets = {
  projectiles: [],
  tracers: [],
  /* 🚦 CHỐNG LAG GĐ 23: súng liên thanh push vệt đạn 36 lần/s — nẹp số lượng,
   * quá trần thì xả vệt CŨ NHẤT (vệt đạn sống có 0.07s nên mắt không thấy mất gì) */
  TRACER_MAX: 150,
  _pushTracer(t) {
    this.tracers.push(t);
    if (this.tracers.length > this.TRACER_MAX) {
      this.tracers.splice(0, this.tracers.length - this.TRACER_MAX);
    }
  },
  _rayId: 0,

  /* ── 🔊 PHÂN LOẠI BỀ MẶT tại điểm (x,y) — quyết định TIẾNG TRÚNG ĐẠN ──
   *  'metal' tường thép/bậc thềm · 'wood' thùng gỗ/cây · 'flesh' thịt người-quái */
  surfaceAt(x, y) {
    if (window.Trees && Trees.blocksShotAt(x, y)) return 'wood';
    if (window.Props) {
      const p = Props._propAt && Props._propAt(x, y);
      if (p) return p.type === 'crate' ? 'wood' : 'metal'; // thùng gỗ = gỗ · thùng nổ/ống ga = thép
    }
    return 'metal'; // tường/bậc thềm của tàu = kim loại
  },

  /* Bắn 1 tia. Trả về { dmg, head, kill, x, y } */
  fireHitscan(x, y, angle, w, shooterTeam, owner) {
    if (window.Stats && !w._ricochet) Stats.onShot(owner, w); // 📊 đếm phát bắn (tia nảy không tính thêm)
    const step = 5;
    const dx = Math.cos(angle) * step, dy = Math.sin(angle) * step;
    let cx = x, cy = y;
    let endX = x + Math.cos(angle) * w.range;
    let endY = y + Math.sin(angle) * w.range;
    let totalDmg = 0, anyHead = false, killed = false;

    const enemies = Combatants.hostiles(shooterTeam);

    // xuyên đạn: perk ĐẠN AP (rifle lv5) xuyên 1 bia · modifier wave "ĐẠN XUYÊN" thêm N bia
    let pierceLeft = (!w.pierceTargets && shooterTeam === 'P') ? (w.pierceBase || 0) : 0;
    if (pierceLeft < (Config.UPGRADE.MAX_LV + 1) // chặn vô lý
      && !w.pierceTargets && shooterTeam === 'P'
      && window.Wave && Wave.mods && Wave.mods.pierce && Wave.state !== 'idle') {
      pierceLeft = Wave.mods.pierce; // modifier đè lên perk (lấy N bia)
    }

    this._rayId++;
    let stopped = false;
    let seamY = null, seamSide = 0; // tia xuyên mép map: vị trí + phía vòng qua
    for (let d = 0; d < w.range && !stopped; d += step) {
      cx += dx; cy += dy;

      // map vòng tròn: tia vượt biên phải → vòng về biên trái (và ngược lại)
      if (cx >= Level.pxW) { seamY = cy; seamSide = 1; cx -= Level.pxW; }
      else if (cx < 0) { seamY = cy; seamSide = -1; cx += Level.pxW; }

      // tường + bậc thềm đều chặn tia (bậc thềm không bắn xuyên được)
      if (Level.breakableAt(cx, cy)) {
        // 🧱 tường phá được: bào máu ô; vỡ rồi thì tia XUYÊN tiếp qua lỗ
        const br = Level.damageTileAt(cx, cy, w.damage);
        if (this.surfaceAt(cx, cy) === 'metal') AudioFX.hitSurface('metal');
        Particles.sparks(cx, cy, angle + Math.PI, 5, '#c9a06a');
        if (br.destroyed) continue;
        endX = cx; endY = cy;
        break;
      }
      if (Level.blocksShotAt(cx, cy)) {
        endX = cx; endY = cy;
        // 🔊 tiếng trúng theo BỀ MẶT — nhưng cây/thùng prop để hitAt dưới lo (1 tiếng duy nhất)
        if (this.surfaceAt(cx, cy) === 'metal') AudioFX.hitSurface('metal');
        /* 🎯 PERK ĐẦU RUN "ĐẠN NẢY": tia trúng tường dội 1 tia phụ 50% sát thương.
         * Đoán mặt tường bằng ô bên cạnh: chặn ngang → đổi dấu sin; chặn đứng → đổi dấu cos. */
        if (owner && owner.perk === 'bounce' && !w._ricochet && shooterTeam === 'P') {
          const px = cx - dx, py = cy - dy;
          const side = Level.blocksShotAt(cx, py);   // tường ĐỨNG cạnh điểm chạm
          const flat = Level.blocksShotAt(px, cy);   // sàn/trần cạnh điểm chạm
          const na = (flat && !side) ? -angle : (Math.PI - angle);
          Particles.sparks(cx, cy, na, 6, '#7df3ff');
          this.fireHitscan(cx, cy, na, {
            ...w, damage: (w.damage || 0) * 0.5, _ricochet: true,
            tracerColor: '#7df3ff', tracerWidth: 1.2, tracerLife: 0.06,
          }, shooterTeam, owner);
        }
        break;
      }
      // 🛡️ C3: KHIÊN NĂNG LƯỢNG của đội địch chắn tia — hấp thụ rồi dừng
      if (window.Gadgets) {
        const sg = Gadgets.shieldAt(cx, cy, shooterTeam);
        if (sg) {
          Gadgets.hurt(sg, w.damage || 10, cx, cy);
          endX = cx; endY = cy;
          break;
        }
      }
      // trúng ai không?
      for (const c of enemies) {
        if (c._rayId === this._rayId) continue;
        if (c.untargetable) continue; // 🪱 giun đang lặn — đạn xuyên qua
        if (cx >= c.x - 2 && cx <= c.x + c.w + 2 && cy >= c.y - 2 && cy <= c.y + c.h + 2) {
          c._rayId = this._rayId; // 1 tia chỉ trúng 1 mục tiêu 1 lần
          /* 🗡️ ĐỠ ĐẠN: người chơi trong cửa sổ parry + đạn tới trước mặt
           * → không mất máu, dội 75% sát thương về phía kẻ bắn. */
          if (window.Melee && window.Player && Player.list.indexOf(c) !== -1
            && Melee.canParry(c, angle + Math.PI)) {
            Melee.parryFx(c, cx, cy, angle + Math.PI);
            const back = Math.round((w.damage || 10) * ((Config.MELEE && Config.MELEE.REFLECT) || 0.75));
            if (owner && owner.hit && !owner.dead && owner.team !== c.team) {
              owner.hit(back, false, owner.x + owner.w / 2, owner.y + owner.h / 2, c.team, c, 'melee');
            }
            endX = cx; endY = cy;
            break;
          }
          const isHead = cy < c.y + c.h * (c.headRatio || 0.28);
          const dmg = Math.round(w.damage * (isHead ? (w.headMult || 2) : 1));
          const applied = c.hit(dmg, isHead, cx, cy, shooterTeam, owner);
          if (window.Ultimate) Ultimate.onDamage(owner, applied); // ⚡ nạp thần kỹ
          // 🌐 co-op: báo máy guest văng máu + tiếng trúng đạn (vẽ lại cho giống)
          if (window.Net && Net.mode === 'host') Net.fx({ k: 'hit', x: cx, y: cy, a: angle, c: c.bloodColor });

          totalDmg += applied;
          const isKill = !!(c.dead || c.hp <= 0);
          if (isKill) killed = true;
          if (isHead) { anyHead = true; Time.hitstop(0.045); } // hitstop headshot!
          if (applied > 0) AudioFX.hitSurface('flesh'); // 🔊 tiếng trúng THỊT (bẹt máu)
          // 🎯 HITMARKER + 🗞️ KILL FEED — chỉ cho NGƯỜI CHƠI (máy mình hoặc bạn 2 qua mạng)
          if (window.Feedback && applied > 0 && window.Player
            && (owner === Player.obj || Player.list.indexOf(owner) !== -1)) {
            const mine = (owner === Player.obj);
            if (mine) {
              Feedback.hit(isHead, isKill);
              if (isKill) Feedback.kill('BẠN', Feedback.nameOf(c), '#7df3ff', c.bloodColor || '#ff9d5c');
            } else if (window.Net && Net.mode === 'host') {
              // host mô phỏng đạn của bạn 2 → báo máy guest hiện hitmarker/feed
              Net.fx({ k: 'mark', head: isHead, kill: isKill });
              if (isKill) Net.fx({ k: 'feed', a: 'BẠN', b: Feedback.nameOf(c), ca: '#7df3ff', cb: c.bloodColor });
              if (isKill) Feedback.kill('BẠN 2', Feedback.nameOf(c), '#ffd166', c.bloodColor || '#ff9d5c');
            }
          }
          if (applied > 0 && c.bloodColor) {
            Particles.blood(cx, cy, angle, isHead ? 12 : 6, c.bloodColor);
            Level.splatter(cx, cy, angle, isHead);
          }
          /* 🧬 SHOTGUN TIẾN HÓA "ĐẠN CHÁY": gắn thiêu đốt (dps lấy từ GunUp.stats) */
          if (w.ignite && !c.dead && applied > 0) {
            c.burnT = Math.max(c.burnT || 0, 3);
            c.burnDps = Math.max(c.burnDps || 0, w.ignite);
            c.burnOwner = owner;
            Particles.sparks(cx, cy, 0, 5, '#ff7a2f');
          }
          /* 🧬 RAIL TIẾN HÓA "SÉT XÍCH": tia điện nhảy sang mục tiêu gần */
          if (w.chain && !c.dead) this.chainLightning(cx, cy, w, shooterTeam, owner, c);
          endX = cx; endY = cy;
          if (!w.pierceTargets) {
            if (pierceLeft > 0) pierceLeft--; // modifier xuyên: tiếp tục bay
            else stopped = true;
          }
          break;
        }
      }
    }

    // vệt đạn: nếu tia xuyên mép map thì vẽ 2 đoạn rời nhau (không kẻ ngang cả map)
    const tracer = (x1, y1, x2, y2) => this._pushTracer({
      x1, y1, x2, y2,
      life: w.tracerLife || 0.07, maxLife: w.tracerLife || 0.07,
      color: w.tracerColor || '#ffe9a8', width: w.tracerWidth || 1.8,
    });
    if (seamSide === 1) { tracer(x, y, Level.pxW, seamY); tracer(0, seamY, endX, endY); }
    else if (seamSide === -1) { tracer(x, y, 0, seamY); tracer(Level.pxW, seamY, endX, endY); }
    else tracer(x, y, endX, endY);
    Trees.hitAt(endX, endY, w.damage); // tia dừng tại cây → cây hao mòn dần
    if (window.Props) Props.hitAt(endX, endY, w.damage); // 🛢️ vật thể phá được cũng hao mòn dần
    Particles.sparks(endX, endY, angle + Math.PI, 4, '#ffce54');
    // 📊 1 phát trúng (tính 1 lần dù xuyên nhiều bia) — accuracy + damage + headshot
    if (window.Stats && totalDmg > 0) Stats.onHit(owner, w, totalDmg, anyHead);
    return { dmg: totalDmg, head: anyHead, kill: killed, x: endX, y: endY };
  },

  /* 🧬 RAIL "SÉT XÍCH" — nhảy sang N mục tiêu gần nhất trong bán kính,
   * mỗi bước 60% sát thương gốc, vẽ tia chớp nối các nạn nhân. Không đệ quy. */
  chainLightning(x, y, w, shooterTeam, owner, primary) {
    const ch = w.chain;
    if (!ch || !(ch.n > 0)) return;
    const hit = new Set();
    if (primary) hit.add(primary);
    let fx = x, fy = y;
    for (let i = 0; i < ch.n; i++) {
      let best = null, bd = ch.radius;
      for (const c of Combatants.hostiles(shooterTeam)) {
        if (c === primary || c.dead || c.untargetable || hit.has(c)) continue;
        const tx = c.x + c.w / 2, ty = c.y + c.h / 2;
        const d = Math.hypot(tx - fx, ty - fy);
        if (d < bd) { bd = d; best = c; }
      }
      if (!best) break;
      hit.add(best);
      const tx = best.x + best.w / 2, ty = best.y + best.h / 2;
      this._pushTracer({
        x1: fx, y1: fy, x2: tx, y2: ty,
        life: 0.14, maxLife: 0.14, color: '#9ff3ff', width: 2.4,
      });
      const dmg = Math.round(w.damage * (ch.mul || 0.6));
      const applied = best.hit(dmg, false, tx, ty, shooterTeam, owner, 'chain');
      if (window.Ultimate) Ultimate.onDamage(owner, applied); // ⚡ nạp thần kỹ
      Particles.sparks(tx, ty, 0, 6, '#9ff3ff');
      if (window.Net && Net.mode === 'host') Net.fx({ k: 'hit', x: tx, y: ty, a: 0, c: best.bloodColor });
      if (applied > 0 && best.bloodColor) Particles.blood(tx, ty, 0, 3, best.bloodColor);
      fx = tx; fy = ty;
    }
  },

  fireProjectile(x, y, angle, w, shooterTeam, owner) {
    if (window.Stats) Stats.onShot(owner, w); // 📊 đếm phát bắn (rocket/plasma)
    this.projectiles.push({
      x, y, angle, w, shooterTeam, owner,
      vx: Math.cos(angle) * w.projSpeed,
      vy: Math.sin(angle) * w.projSpeed,
      dist: 0,
      bouncesLeft: w.bounce || 0, // plasma CẦU NẢY: số lần dội tường còn lại
    });
  },

  /* 💣 NÉM LỰU ĐẠN — văng có QUỸ ĐẠO CONG (trọng lực riêng nhẹ hơn người),
   * chạm đất/tường/quái/vật thể là nổ; trúng CẢ HAI BÊN (đội 'X' = trung lập). */
  throwGrenade(x, y, angle, dist, thrower) {
    if (window.Stats) Stats.onShot(thrower, { id: 'grenade' }); // 📊 tính cả lựu đạn
    const G = Config.GRENADE;
    const sp = Math.max(G.THROW_MIN, Math.min(G.THROW_MAX, dist || 400));
    this.projectiles.push({
      x, y, angle,
      w: { id: 'grenade', kind: 'proj', damage: G.DAMAGE, explodeRadius: G.RADIUS, shakeOnBoom: 5, projSpeed: sp },
      shooterTeam: 'X', // trung lập: nổ trúng ai đứng gần cũng dính (kể cả người ném!)
      noHit: thrower,   // nhưng KHÔNG nổ ngay trong tay người ném
      owner: thrower,   // 🤝 co-op: nhớ ai ném → vàng từ quái nổ vì lựu về túi NGƯỜI ĐÓ
      vx: Math.cos(angle) * sp,
      vy: Math.sin(angle) * sp - G.LIFT, // đẩy lên 1 nhịp cho quỹ đạo cong
      dist: 0,
      bouncesLeft: 0,
      g: G.GRAV, // đạn có trọng lực
    });
    AudioFX.click(); // tiếng bật chốt
  },

  /* nổ tại (x,y): sát thương vùng cho kẻ địch + hiệu ứng + rung + tiếng
   * • Nhìn THẲNG tới nạn nhân → sát thương nổ thường (giảm dần theo khoảng cách)
   * • Bị TƯỜNG chặn → sóng xung kích vẫn xuyên yếu: trúng 50% máu tối đa
   * • Nổ ngay DƯỚI sàn MỎNG (1 ô) mà nạn nhân đang đứng → trúng 75% máu tối đa
   *   (đạn không xuyên sàn nhưng rung sập sàn — đúng góp ý "bazoka phóng lựu") */
  explode(x, y, w, shooterTeam, owner) {
    let appliedTotal = 0; // 📊 tổng sát thương vụ nổ gây ra cho NGƯỜI CHƠI này
    /* 🧬 PLASMA "HỐ ĐEN": hút quái quanh tâm vào giữa TRƯỚC khi tính sát thương.
     * Kéo từng bước nhỏ + kiểm tra tường → không nhét quái vào trong tường. */
    if (w.pull) {
      const R = w.explodeRadius * 2.2;
      for (const c of Combatants.hostiles(shooterTeam)) {
        if (c.dead || c.untargetable) continue;
        const tx = c.x + c.w / 2, ty = c.y + c.h / 2;
        const d = Math.hypot(tx - x, ty - y);
        if (d <= 1 || d >= R) continue;
        const k = (1 - d / R) * (c.type === 'boss' ? 10 : 26);
        const nx = c.x + (x - tx) / d * k;
        const ny = c.y + (y - ty) / d * k;
        if (!Level.rectOverlapsSolid(nx, c.y, c.w, c.h)) c.x = nx;
        if (!Level.rectOverlapsSolid(c.x, ny, c.w, c.h)) c.y = ny;
        c.vx = (c.vx || 0) + (x - tx) / d * k * 8;
        c.vy = (c.vy || 0) + (y - ty) / d * k * 8;
        Particles.add({ type: 'dot', x: tx, y: ty, vx: (x - tx) / d * 80, vy: (y - ty) / d * 80,
          life: 0.25, size: 2.2, color: '#c084fc', gravity: 0 });
      }
    }
    /* 🧱 C2: vụ nổ KHOÉT LỖ tường phá được trước khi tính sát thương —
     * mở đường cho sóng xung kích xuyên qua lỗ vừa đục. */
    if (Level.carve && w.explodeRadius) Level.carve(x, y, w.explodeRadius, w.damage || 0);
    for (const c of Combatants.hostiles(shooterTeam)) {
      if (c.untargetable) continue; // 🪱 giun đang lặn — miễn nhiễm
      const tx = c.x + c.w / 2, ty = c.y + c.h / 2;
      const d = Math.hypot(tx - x, ty - y);
      if (d < w.explodeRadius + 12) {
        let dmg;
        if (Combatants.canSee(x, y, c, w.explodeRadius + 20)) {
          const fall = 1 - 0.7 * Math.min(1, d / w.explodeRadius);
          dmg = Math.round(w.damage * fall);
        } else {
          // nổ bị chặn → phần trăm máu tối đa (sàn mỏng dưới chân thì nặng hơn)
          const thinFloor = this._thinFloorUnder(x, y, c);
          dmg = Math.round(c.maxHp * (thinFloor
            ? Config.EXPLODE.THROUGH_FLOOR
            : Config.EXPLODE.THROUGH_WALL));
        }
        const applied = c.hit(dmg, false, tx, ty, shooterTeam, owner, 'explode');
        if (window.Ultimate) Ultimate.onDamage(owner, applied); // ⚡ nạp thần kỹ
        appliedTotal += (applied || 0);
        // 🎯 nổ cũng báo trúng (không headshot) — người chơi + bạn 2 qua mạng
        if (window.Feedback && applied > 0 && window.Player
          && (owner === Player.obj || Player.list.indexOf(owner) !== -1)) {
          const isKill = !!(c.dead || c.hp <= 0);
          if (owner === Player.obj) {
            Feedback.hit(false, isKill);
            if (isKill) Feedback.kill('BẠN', Feedback.nameOf(c), '#7df3ff', c.bloodColor || '#ff9d5c');
          } else if (window.Net && Net.mode === 'host') {
            Net.fx({ k: 'mark', head: false, kill: isKill });
            if (isKill) Net.fx({ k: 'feed', a: 'BẠN', b: Feedback.nameOf(c), ca: '#7df3ff', cb: c.bloodColor });
            if (isKill) Feedback.kill('BẠN 2', Feedback.nameOf(c), '#ffd166', c.bloodColor || '#ff9d5c');
          }
        }
        if (applied > 0) {
          Particles.text(tx, ty - 20, String(applied), '#ff9d5c', 14);
          if (c.bloodColor) {
            Particles.blood(tx, ty, Math.atan2(ty - y, tx - x), 10, c.bloodColor);
            Level.splatter(tx, ty, Math.atan2(ty - y, tx - x), true);
          }
        }
      }
    }
    Particles.explosion(x, y, w.explodeRadius);
    if (window.Stats && appliedTotal > 0) Stats.onHit(owner, w, appliedTotal, false); // 📊 vụ nổ trúng địch
    Trees.explodeAt(x, y, w.explodeRadius); // vụ nổ quét qua → cây trong bán kính bay màu cả cây
    if (window.Props) Props.explodeAt(x, y, w.explodeRadius); // 🛢️ vật thể trong bán kính vỡ luôn (dãn nổ dây chuyền)
    // 🛡️ C3: nổ của QUÁI gần lõi → trừ máu lõi (kamikaze/axit)
    if (shooterTeam === 'M' && window.CoreDefense) {
      CoreDefense.damageAt(x, y, w.explodeRadius, w.damage);
    }
    Camera.addShake(w.shakeOnBoom || 6);
    if (window.PWA) PWA.hapticBoom(x, y); // 📳 nổ gần người chơi → rung máy
    AudioFX.explode();
    // 🌐 co-op: báo máy guest nổ lại (hiệu ứng + rung + tiếng) — máy host tự thấy rồi
    if (window.Net && Net.mode === 'host') Net.fx({ k: 'boom', x, y, r: w.explodeRadius, shake: w.shakeOnBoom || 6 });
  },

  /* Nạn nhân có đang đứng trên SÀN MỎNG (1 ô) mà vụ nổ ở ngay DƯỚI chân không?
   * Đúng 2 điều kiện: (1) nổ thấp hơn nạn nhân, (2) sàn dưới chân dày đúng 1 ô. */
  _thinFloorUnder(ex, ey, c) {
    if (ey <= c.y + c.h * 0.5) return false; // nổ không hẳn ở dưới người
    const col = Math.floor((c.x + c.w / 2) / Level.T);
    let r = Math.floor((c.y + c.h) / Level.T); // ô đầu tiên dưới chân
    let thick = 0;
    while (thick < 2 && (Level.isSolid(Level.tileAt(col, r)) || Level.isOneWay(Level.tileAt(col, r)))) {
      thick++;
      r++;
    }
    return thick === 1; // mỏng đúng 1 ô
  },

  update(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const b = this.projectiles[i];
      const w = b.w;
      const SUB = 2, sdt = dt / SUB;
      let boom = false, absorbed = false, bx = b.x, by = b.y;

      for (let s = 0; s < SUB; s++) {
        b.x += b.vx * sdt; b.y += b.vy * sdt;
        if (b.g) b.vy += b.g * sdt; // 💣 lựu đạn / 🌧️ mưa axit: rơi theo trọng lực
        b.dist += w.projSpeed * sdt;
        // map vòng tròn: đạn vượt biên → vòng qua mép kia rồi mới nổ
        if (b.x >= Level.pxW) b.x -= Level.pxW;
        else if (b.x < 0) b.x += Level.pxW;
        if (Level.breakableAt(b.x, b.y)) Level.damageTileAt(b.x, b.y, w.damage || 10);
        if (Level.blocksShotAt(b.x, b.y)) {
          // 🔧 CẦU NẢY (plasma alt): còn lượt dội → phản xạ theo mặt tường
          if (w.bounce && b.bouncesLeft > 0) {
            b.bouncesLeft--;
            const prevX = b.x - b.vx * sdt * 2, prevY = b.y - b.vy * sdt * 2;
            const freeX = !Level.blocksShotAt(prevX, b.y); // lùi ngang được → tường dọc → dội ngang
            const freeY = !Level.blocksShotAt(b.x, prevY); // lùi dọc được → tường ngang → dội dọc
            if (freeX) b.vx = -b.vx;
            if (freeY) b.vy = -b.vy;
            if (!freeX && !freeY) { b.vx = -b.vx; b.vy = -b.vy; }
            b.x += b.vx * sdt * 3; b.y += b.vy * sdt * 3; // nhảy ra khỏi tường theo hướng mới
            AudioFX._tone(700, 950, 0.05, 'square', 0.07); // tiếng "ceng"
            continue; // sống tiếp — nổ khi hết lượt dội hoặc trúng địch
          }
          boom = true; // tường + bậc thềm đều dội nổ
        }
        for (const c of Combatants.hostiles(b.shooterTeam)) {
          if (b.noHit && c === b.noHit) continue; // lựu đạn bỏ qua người ném
          if (c.untargetable) continue; // 🪱 giun đang lặn — đạn bay qua
          if (b.x >= c.x && b.x <= c.x + c.w && b.y >= c.y && b.y <= c.y + c.h) {
            // 🗡️ đang đỡ + đạn bay tới trước mặt → dội ngược, không nổ
            if (window.Melee && window.Player && Player.list.indexOf(c) !== -1
              && Melee.tryParryProjectile(c, b)) break;
            boom = true;
          }
        }
        // 🛡️ C3: khiên năng lượng của đội địch hấp thụ đạn (không nổ)
        if (!boom && window.Gadgets) {
          const sg = Gadgets.shieldAt(b.x, b.y, b.shooterTeam);
          if (sg) {
            Gadgets.hurt(sg, w.damage || 10, b.x, b.y);
            absorbed = true; bx = b.x; by = b.y;
            break;
          }
        }
        if (boom) { bx = b.x; by = b.y; break; }
      }

      if (absorbed) { this.projectiles.splice(i, 1); continue; }
      if (!boom) {
        Particles.trail(b.x, b.y, w);
        if (w.airAt && b.dist >= w.airAt) { boom = true; bx = b.x; by = b.y; } // 🔧 KÍCH NỔ GIÓ: nổ giữa đường
        if (b.dist > 1800) { boom = true; bx = b.x; by = b.y; }
      }
      if (boom) { this.explode(bx, by, w, b.shooterTeam, b.owner); this.projectiles.splice(i, 1); }
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].life -= dt;
      if (this.tracers[i].life <= 0) this.tracers.splice(i, 1);
    }
  },

  /* mô phỏng đường đạn thẳng → điểm kết thúc (vẽ đường ngắm mờ).
   * Trả kèm `segs` = các ĐOẠN RỜI NHAU để vẽ đúng khi tia vòng mép map.
   * Nếu chỉ vẽ 1 đường từ đầu tới cuối, tia vòng qua mép sẽ thành 1 nét
   * kẻ ngang cả map — nhìn như "đường ngắm bị dội ngược", rất rối mắt. */
  previewEnd(x, y, angle, w, shooterTeam) {
    const step = 6;
    const dx = Math.cos(angle) * step, dy = Math.sin(angle) * step;
    let cx = x, cy = y;
    const segs = [[{ x, y }]];
    const enemies = Combatants.hostiles(shooterTeam);
    for (let d = 0; d < w.range; d += step) {
      cx += dx; cy += dy;
      // map vòng tròn: đường ngắm cũng vòng qua mép kia — TÁCH đoạn mới,
      // tuyệt đối không nối mép phải với mép trái bằng 1 nét dài.
      if (cx >= Level.pxW) {
        segs[segs.length - 1].push({ x: Level.pxW, y: cy });
        cx -= Level.pxW;
        segs.push([{ x: 0, y: cy }]);
      } else if (cx < 0) {
        segs[segs.length - 1].push({ x: 0, y: cy });
        cx += Level.pxW;
        segs.push([{ x: Level.pxW, y: cy }]);
      }
      if (Level.blocksShotAt(cx, cy)) break; // đường ngắm cũng bị bậc thềm chặn
      let hitTarget = false;
      for (const c of enemies) {
        if (c.untargetable) continue; // 🪱 giun đang lặn
        if (cx >= c.x && cx <= c.x + c.w && cy >= c.y && cy <= c.y + c.h) { hitTarget = true; break; }
      }
      if (hitTarget) break;
    }
    segs[segs.length - 1].push({ x: cx, y: cy });
    return { x: cx, y: cy, segs };
  },

  draw(ctx) {
    for (const tr of this.tracers) {
      ctx.globalAlpha = (tr.life / tr.maxLife) * 0.9;
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = tr.width;
      ctx.beginPath();
      ctx.moveTo(tr.x1, tr.y1);
      ctx.lineTo(tr.x2, tr.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (const b of this.projectiles) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(Math.atan2(b.vy, b.vx));
      if (b.w.id === 'plasma') {
        const hot = !!b.w.bounce; // CẦU NẢY: nóng cam — khác cầu plasma thường
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 10);
        g.addColorStop(0, hot ? 'rgba(255,240,220,0.95)' : 'rgba(220,255,255,0.95)');
        g.addColorStop(0.45, hot ? 'rgba(255,150,80,0.85)' : 'rgba(84,224,255,0.8)');
        g.addColorStop(1, hot ? 'rgba(255,150,80,0)' : 'rgba(84,224,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
      } else if (b.w.id === 'grenade') { // 💣 lựu đạn: viên đen + chớp đỏ khi sắp bay xa
        ctx.rotate(0); // lăn tròn
        ctx.fillStyle = '#2c3540';
        ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = (Math.floor(b.dist / 60) % 2) ? '#ff4d4d' : '#8b1a1a'; // đèn đỏ nhấp nháy
        ctx.beginPath(); ctx.arc(0, -2, 1.8, 0, Math.PI * 2); ctx.fill();
      } else if (b.w.acid) { // giọt axit quái phun
        ctx.fillStyle = '#8ef27a';
        ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(142,242,122,0.4)';
        ctx.beginPath(); ctx.arc(-4, -3, 2.5, 0, Math.PI * 2); ctx.fill();
      } else { // tên lửa
        ctx.fillStyle = '#ffb347';
        ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(-14 - Math.random() * 6, -2); ctx.lineTo(-14 - Math.random() * 6, 2); ctx.fill();
        ctx.fillStyle = '#a9b2c0';
        ctx.fillRect(-5, -2.5, 11, 5);
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(1, -2.5); ctx.lineTo(1, 2.5); ctx.fill();
      }
      ctx.restore();
    }
  },

  clear() { this.projectiles.length = 0; this.tracers.length = 0; },
};
