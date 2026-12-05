/* =========================================================
 * MONSTERS — quái vật chế độ Sinh tồn
 * ┌──────────┬────────────────────────────────────────────────┐
 * │ Crawler  │ nhỏ, nhanh, lao vào cắn (12 dmg)               │
 * │ Spitter  │ giữ khoảng cách, phun axit theo VÒNG CUNG      │
 * │ Brute    │ to, chậm, máu trâu, đập 25 dmg + bật lùi       │
 * │ Tank     │ GIÁP PHÍA TRƯỚC: đạn trúng ngực chỉ 20% dmg    │
 * │          │ → phải bắn LƯNG hoặc headshot; đập 20 dmg      │
 * │ Kamikaze │ lao rất nhanh, đến gần là TỰ NỔ (45 dmg vùng); │
 * │          │ bị bắn chết cũng nổ — bắn từ xa kẻo vạ!        │
 * │ Sniper   │ đứng RẤT xa, có TIA ĐỎ cảnh báo 0.7s rồi bắn   │
 * └──────────┴────────────────────────────────────────────────┘
 * Quái cũng là "người que" — phân biệt bằng màu + dáng + mắt đỏ.
 * ========================================================= */
window.Monsters = {
  list: [],

  /* súng bắn tỉa của quái sniper (dùng chung hệ hitscan của Bullets) */
  SNIPER_GUN: {
    id: 'msniper', damage: 25, range: 900,
    tracerColor: '#ff8080', tracerWidth: 2.2, tracerLife: 0.14, headMult: 1.5,
  },

  TYPES: {
    crawler: { w: 26, h: 26, hp: 30, speed: 140, dmg: 12, money: 10, score: 10, blood: '#7ef27a' },   // 140 = 200 giảm 30%
    spitter: { w: 24, h: 40, hp: 45, speed: 77, dmg: 14, money: 15, score: 15, blood: '#c77dff' },    // 77 = 110 giảm 30%
    brute:   { w: 44, h: 64, hp: 220, speed: 60, dmg: 25, money: 30, score: 30, blood: '#ff8a5c' },   // 60 = 85 giảm 30%
    tank:    { w: 40, h: 58, hp: 160, speed: 55, dmg: 20, money: 25, score: 25, blood: '#9db4d4' },
    kamikaze:{ w: 24, h: 28, hp: 20, speed: 250, dmg: 0, money: 15, score: 15, blood: '#ffd166' },
    sniper:  { w: 24, h: 44, hp: 40, speed: 90, dmg: 25, money: 20, score: 20, blood: '#f783ac' },
    boss:    { w: 56, h: 92, hp: 700, speed: 55, dmg: 30, money: 150, score: 200, blood: '#ff4d4d' },
    elite_mini: { w: 40, h: 68, hp: 240, speed: 70, dmg: 24, money: 60, score: 60, blood: '#f0abfc' }, // 👹 BOSS NHỎ — máu ≤50% là CUỒNG NỘ
  },

  clear() { for (const m of this.list) Combatants.unregister(m); this.list.length = 0; },

  spawn(typeId, x, y, wave, speedMul, hpMul, opts) {
    const O = opts || {};
    const T = this.TYPES[typeId];
    const isBoss = typeId === 'boss';
    const kind = isBoss ? (O.bossKind || 'cannon') : null;
    const K = isBoss ? (Config.WAVE.BOSS.KINDS[kind] || Config.WAVE.BOSS.KINDS.cannon) : null;
    const BW = K ? K.w : T.w;
    const BH = K ? K.h : T.h;
    // BOSS: máu gốc lấy từ Config (dễ chỉnh) — wave càng cao càng trâu
    const hpBase = isBoss ? Config.WAVE.BOSS.HP * (K ? K.hpMul : 1) : T.hp;
    const hpScale = 1 + wave * Config.WAVE.HP_SCALE;
    const m = {
      type: typeId,
      bossKind: kind,              // cannon | drone | worm | shield
      affix: O.affix || null,      // volatile | healer | reflect | stealth
      x: x - BW / 2, y: y - BH,
      w: BW, h: BH,
      vx: 0, vy: 0, onGround: false,
      hp: Math.round(hpBase * hpScale * (hpMul || 1)), maxHp: Math.round(hpBase * hpScale * (hpMul || 1)),
      speed: T.speed * (1 + wave * Config.WAVE.SPEED_SCALE) * (speedMul || 1) * (K ? K.speedMul : 1),
      dmg: T.dmg, money: T.money, score: T.score,
      bloodColor: T.blood, team: 'M', dead: false, headRatio: 0.3,
      facing: 1, runPhase: 0, flash: 0,
      biteCd: 0, spitCd: 1 + Math.random(), spawnFade: 1, // vừa trồi lên
      jumpCd: 0,
      flankT: 0, flankDir: 1,      // bị tường cao chặn → đi VÒNG tìm lối (không đứng nhảy tại chỗ)
      aimT: 0, aimX: 0, aimY: 0,   // sniper: đồng hồ ngắm + điểm đã chốt
      boomed: false,               // kamikaze: nổ 1 lần thôi
      /* ── riêng BOSS 3 phase ── */
      phase: 1,                    // 1 pháo thủ · 2 gọi quân · 3 cuồng nộ
      stunT: 0,                    // choáng khi vừa ĐỔI PHASE (cơ hội dồn đạn)
      volleyCd: 1.5, summonCd: 2,  // đồng hồ ném loạt (P1) + gọi quân (P2)
      bossMinion: false,           // crawler do boss trồi lên (đếm để giới hạn)
      /* ── riêng BOSS KIND ── */
      fly: kind === 'drone',       // drone: bay lượn, bỏ trọng lực
      shielded: kind === 'shield', // shield: khiên trước còn nguyên
      burrowed: false,             // worm: đang chui đất
      untargetable: false,         // worm burrow: đạn không trúng
      wormState: kind === 'worm' ? 'surface' : null,
      wormT: kind === 'worm' ? 4 + Math.random() * 2 : 0,
      diveT: 0, diveCd: 2,
      /* ── riêng ELITE AFFIX ── */
      healCd: 1 + Math.random() * 2,
      reflectCd: 0,
      stealthOn: false,
      stealthT: 2 + Math.random() * 3,
      /* ── 👹 riêng BOSS NHỎ (elite_mini) ── */
      enraged: false,              // máu ≤ 50% → CUỒNG NỘ (nhanh + nhảy đè)
      leapCd: 2.5,                 // đồng hồ cú nhảy đè (chỉ khi cuồng)
      hit(dmg, isHead, hx, hy, shooterTeam, owner, srcKind) {
        if (this.dead || this.untargetable) return 0;
        // 🤝 co-op: NHỚ AI BẮN (owner = entity người chơi) → chết thì tiền về túi NGƯỜI ĐÓ
        if (owner && owner.money != null && owner.idx != null) this.lastHitBy = owner;
        let d = dmg;
        /* 🛡️ KHIÊN GIÁP: đạn từ PHÍA TRƯỚC chỉ còn 20% — phải vòng ra sau lưng */
        if (isBoss && this.bossKind === 'shield' && this.shielded) {
          const front = (hx - (this.x + this.w / 2)) * this.facing > 0;
          if (front) {
            d = Math.max(1, Math.round(d * (K ? K.frontReduce : 0.2)));
            Particles.sparks(hx, hy, 0, 5, '#93c5fd');
          }
        }
        /* 🧬 REFLECT: bị bắn trước mặt → giảm đòn + phản lại người bắn
         * (chỉ đạn thường — nổ/lựu đạn không phản để tránh tự sát) */
        if (this.affix === 'reflect' && this.reflectCd <= 0 && srcKind !== 'explode') {
          const A = Config.WAVE.ELITE_AFFIX;
          const front = (hx - (this.x + this.w / 2)) * this.facing > 0;
          if (front && owner && typeof owner.takeDamage === 'function') {
            d = Math.max(1, Math.round(d * A.REFLECT.REDUCE));
            owner.takeDamage(Math.max(1, Math.round(d * A.REFLECT.BACK)), this.x + this.w / 2);
            this.reflectCd = A.REFLECT.CD;
            Particles.sparks(hx, hy, 0, 6, '#7df3ff');
          }
        }
        /* ĐIỂM YẾU BOSS: chấm vàng nhấp nháy ĐỔI CHỖ theo phase/kind
         * (cannon: đầu/ngực/chân · drone: lõi · worm: đầu · shield: sau lưng) */
        if (isBoss && !this.dead) {
          const s = Monsters._weakSpot(this);
          if (s && Math.hypot(hx - s.x, hy - s.y) < s.r + 6) {
            d = Math.round(d * Config.WAVE.BOSS.WEAK_MULT);
            Particles.sparks(hx, hy, 0, 8, '#ffe066'); // văng sáng vàng báo trúng điểm yếu
          }
        }
        /* GIÁP TANK: trúng PHÍA TRƯỚC chỉ còn 20% — headshot và bắn lưng thì đủ đòn */
        if (typeId === 'tank' && !isHead) {
          const cx = this.x + this.w / 2;
          const front = (hx >= cx && this.facing === 1) || (hx < cx && this.facing === -1);
          if (front) {
            d = Math.max(1, Math.round(d * 0.2));
            Particles.sparks(hx, hy, 0, 5, '#cfd8e3'); // tia lửa văng trên thép
          }
        }
        this.hp -= d;
        this.flash = 0.12;
        if (this.hp <= 0) { this.dead = true; Wave.onMonsterKilled(this); }
        return d;
      },
    };
    // 🛸 drone xuất hiện TRÊN CAO (bay lượn) — không đứng dưới đất như boss thường
    if (kind === 'drone') m.y = Math.max(70, m.y - 150);
    this.list.push(m);
    Combatants.register(m);
    return m;
  },

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i];
      /* 🤝 CO-OP: mỗi con tự đuổi NGƯỜI SỐNG GẦN NHẤT (người 1 hay 2 đều bị quây) */
      let p = Player.nearest(m.x + m.w / 2, m.y + m.h / 2);
      /* 🛡️ C3 GIỮ LÕI: lõi vẫn là mục tiêu CHÍNH, nhưng quái chỉ bỏ qua người chơi
       * khi người đó ở XA. Đứng gần thì quái quay sang cắn người trước (bảo vệ lõi
       * vẫn phải giữ khoảng cách!), xa quá AGGRO_RADIUS thì tiếp tục lao vào lõi. */
      if (window.CoreDefense) {
        const core = CoreDefense.activeTarget();
        if (core) {
          const mx = m.x + m.w / 2, my = m.y + m.h / 2;
          const nearPlayer = p && !p.dead
            ? Math.hypot(Level.wrapDx(p.x + p.w / 2 - mx), p.y + p.h / 2 - my)
              <= ((Config.CORED && Config.CORED.AGGRO_RADIUS) || 280)
            : false;
          if (!nearPlayer) p = core;
        }
      }

      if (m.dead) { // xác nát mờ dần rồi biến mất
        // kamikaze bị BẮN CHẾT cũng nổ — ai đứng gần cũng dính (bắn từ xa kẻo vạ!)
        if (m.type === 'kamikaze' && !m.boomed) {
          m.boomed = true;
          const K = Config.WAVE.KAMIKAZE;
          Bullets.explode(m.x + m.w / 2, m.y + m.h / 2,
            { id: 'kamikaze', explodeRadius: K.BOOM_R, damage: K.BOOM_DMG, shakeOnBoom: 7 }, 'M');
        }
        // 👑 BOSS GỤC: loé sáng + báo thưởng modifier hiếm (Boss Rush: chỉ báo hạ boss)
        if (m.type === 'boss' && !m.boomed) {
          m.boomed = true;
          Particles.sparks(m.x + m.w / 2, m.y + m.h / 2, 0, 24, '#ffe066');
          Particles.text(m.x + m.w / 2, m.y - 30, 'BOSS GỤC!', '#ffe066', 22, true);
          AudioFX._tone(500, 120, 0.6, 'sawtooth', 0.16);
          const rush = window.BossRush && BossRush.state !== 'idle';
          window.showToast && showToast(rush ? '👑 BOSS GỤC — nhanh lên, boss kế đang tới!' : '👑 BOSS GỤC! Vàng lớn + 2/3 lựa chọn HIẾM đang chờ!');
        }
        // 👹 BOSS NHỎ GỤC: loé sáng tím + toasts nhỏ (không có modifier hiếm)
        if (m.type === 'elite_mini' && !m.boomed) {
          m.boomed = true;
          Particles.sparks(m.x + m.w / 2, m.y + m.h / 2, 0, 16, '#f0abfc');
          Particles.text(m.x + m.w / 2, m.y - 26, 'BOSS NHỎ GỤC!', '#f0abfc', 18, true);
          AudioFX._tone(420, 100, 0.45, 'sawtooth', 0.14);
        }
        // 🧬 VOLATILE: chết là NỔ — ai đứng gần cũng dính
        if (m.affix === 'volatile' && !m.affixBoomed) {
          m.affixBoomed = true;
          const V = Config.WAVE.ELITE_AFFIX.VOLATILE;
          Bullets.explode(m.x + m.w / 2, m.y + m.h / 2,
            { id: 'volatile', explodeRadius: V.R, damage: V.DMG, shakeOnBoom: 5 }, 'M');
        }
        m.deadT = (m.deadT || 0) + dt;
        if (m.deadT > 0.8) { Combatants.unregister(m); this.list.splice(i, 1); }
        continue;
      }

      // rơi khỏi map (hố Boong tàu) → tan biến, không để kẹt wave
      if (m.y > Level.pxH + 80) {
        Combatants.unregister(m);
        this.list.splice(i, 1);
        continue;
      }

      m.flash = Math.max(0, m.flash - dt);
      m.spawnFade = Math.min(1, m.spawnFade + dt * 2);
      m.biteCd -= dt; m.spitCd -= dt; m.jumpCd -= dt; m.leapCd = (m.leapCd || 0) - dt;

      /* 🔥 ĐẠN CHÁY (shotgun tiến hóa): trừ máu theo giây, gom lẻ rồi mới trừ
       * để không gọi hit() 60 lần/giây (mỗi lần đều phát sinh hiệu ứng/âm thanh). */
      if (m.burnT > 0) {
        m.burnT -= dt;
        m.burnAcc = (m.burnAcc || 0) + (m.burnDps || 0) * dt;
        if (m.burnAcc >= 1) {
          const burn = Math.floor(m.burnAcc);
          m.burnAcc -= burn;
          m.hit(burn, false, m.x + m.w / 2, m.y + m.h * 0.4, 'P', m.burnOwner, 'burn');
          m.flash = 0.08;
        }
        m.burnFx = (m.burnFx || 0) - dt;
        if (m.burnFx <= 0) {
          m.burnFx = 0.28;
          Particles.sparks(m.x + m.w / 2 + (Math.random() - 0.5) * m.w, m.y + m.h * 0.35, -Math.PI / 2, 3, '#ff8a3c');
        }
        if (m.dead) continue; // cháy chết → xác xử lý ở frame sau (kamikaze vẫn nổ)
      }

      const dx = Level.wrapDx(p.x + p.w / 2 - (m.x + m.w / 2)); // map vòng tròn: đuổi theo qua mép map
      const dist = Math.abs(dx);
      m.facing = dx >= 0 ? 1 : -1;

      /* ── 👑 BOSS: kiểm tra ĐỔI PHASE theo máu còn lại ── */
      if (m.type === 'boss') {
        const B = Config.WAVE.BOSS;
        const frac = m.hp / m.maxHp;
        const want = frac <= B.PHASE3_AT ? 3 : frac <= B.PHASE2_AT ? 2 : 1;
        if (want > m.phase) {
          m.phase = want;
          m.stunT = B.STUN;                 // choáng đứng im — phần thưởng cho người bắn khỏe
          m.volleyCd = B.TELEGRAPH; m.summonCd = 1.5;
          m.flash = 0.5;                    // nháy trắng báo đổi phase
          Particles.text(m.x + m.w / 2, m.y - 26, '⚠️ PHASE ' + want + '!', '#ff5a5a', 18, true);
          Particles.sparks(m.x + m.w / 2, m.y + m.h / 2, 0, 14, '#ff5a5a');
          AudioFX._tone(180, 90, 0.4, 'sawtooth', 0.14);
          window.showToast && showToast(
            m.bossKind === 'cannon'
              ? (want === 2 ? '👑 BOSS GỌI QUÂN! Điểm yếu dời xuống NGỰC'
                : '👑 BOSS CUỒNG NỘ! Điểm yếu dời xuống CHÂN — chạy kẻo đè!')
              : m.bossKind === 'drone' ? (want === 2 ? '🛸 ONG BAY nổi điên! Thả bom dày hơn!'
                : '🛸 ONG BAY BỔ NHÀO! Né sang ngang ngay!')
              : m.bossKind === 'worm' ? (want === 2 ? '🪱 GIUN ĐẤT lặn sâu hơn! Coi chừng trồi lên!'
                : '🪱 GIUN ĐẤT CUỒNG NỘ! Nó lao húc — nhảy lên!')
              : (want === 2 ? '🛡️ KHIÊN GIÁP siết chặt đội hình!'
                : '🛡️ KHIÊN GIÁP NỔI ĐIÊN! Nhảy đè — né nhanh!'));
        }
      }

      /* ── 👹 BOSS NHỎ: máu ≤ 50% → CUỒNG NỘ (nhanh ×1.6 + nhảy đè) ── */
      if (m.type === 'elite_mini' && !m.enraged) {
        const E = Config.WAVE.ELITE_MINI;
        if (m.hp / m.maxHp <= E.ENRAGE_AT) {
          m.enraged = true;
          m.leapCd = 1.2;                     // cuồng xong nhảy sớm — đừng đứng gần!
          m.flash = 0.5;                      // nháy trắng báo chuyển trạng thái
          Particles.text(m.x + m.w / 2, m.y - 26, '⚠️ CUỒNG NỘ!', '#ff2b5e', 17, true);
          Particles.sparks(m.x + m.w / 2, m.y + m.h / 2, 0, 14, '#ff2b5e');
          AudioFX._tone(160, 100, 0.4, 'sawtooth', 0.14);
          window.showToast && showToast('👹 BOSS NHỎ CUỒNG NỘ! Nhảy đè — né nhanh!');
        }
      }

      /* ── 🧬 ELITE AFFIX: đồng hồ + hành vi (hồi máu / tàng hình) ── */
      if (m.affix) this._affixUpdate(m, p, dt);

      /* ── AI từng loại ── */
      if (m.type === 'boss') {
        this._bossAI(m, p, dist, dx, dt);
      } else if (m.type === 'elite_mini') {
        // 👹 BOSS NHỎ: thường = xông lên đập như brute; CUỒNG NỘ = nhanh ×1.6
        // + NHẢY ĐÈ người chơi (leap) — xa quá và đủ hồi thì bồng lên đè
        const E = Config.WAVE.ELITE_MINI;
        const spd = m.enraged ? m.speed * E.ENRAGE_SPEED : m.speed;
        const mv = this._wallMove(m, m.facing, m.enraged ? 900 : 500, dt);
        if (mv === m.facing) m.vx = _approach(m.vx, m.facing * spd, (m.enraged ? 900 : 500) * dt);
        if (m.enraged) {
          // xa quá → NHẢY ĐÈ (telegraph: khựng 0.35s không cần — bay nhanh là đủ dễ né)
          if (dist > E.LEAP_MIN && m.onGround && m.leapCd <= 0) {
            m.vx = Math.sign(dx) * Math.min(420, Math.abs(dx) * 1.8);
            m.vy = -700;
            m.leapCd = E.LEAP_CD;
            AudioFX._tone(190, 320, 0.18, 'square', 0.1);
          }
        }
        if (m.biteCd <= 0 && _overlap(m, p)) {
          p.takeDamage(m.dmg, m.x + m.w / 2);
          m.biteCd = 1.0;
          Particles.sparks(p.x + p.w / 2, p.y + p.h / 2, 0, 8, '#f0abfc');
        }
      } else if (m.type === 'crawler') {
        // lao thẳng; tường thấp thì NHẢY QUA, tường cao thì ĐI VÒNG tìm lối
        const mv = this._wallMove(m, m.facing, 1600, dt);
        if (mv === m.facing) m.vx = _approach(m.vx, m.facing * m.speed, 1600 * dt);
        // cắn khi chạm người chơi
        if (m.biteCd <= 0 && _overlap(m, p)) {
          p.takeDamage(m.dmg, m.x + m.w / 2);
          m.biteCd = 0.9;
          m.vx += m.facing * 120; // hích thêm một cú
        }
      } else if (m.type === 'spitter') {
        // giữ khoảng cách ~280px
        if (dist > 330) m.vx = _approach(m.vx, m.facing * m.speed, 900 * dt);
        else if (dist < 190) m.vx = _approach(m.vx, -m.facing * m.speed, 900 * dt);
        else m.vx = _approach(m.vx, 0, 900 * dt);
        if (m.spitCd <= 0 && Combatants.canSee(m.x + m.w / 2, m.y + 6, p, 620)) {
          this._spit(m, p);
          m.spitCd = 1.6 + Math.random() * 0.5;
        }
      } else if (m.type === 'tank') {
        // như brute nhưng chậm hơn — đột lên trước làm khiên cho đồng bọn
        const mv = this._wallMove(m, m.facing, 400, dt);
        if (mv === m.facing) m.vx = _approach(m.vx, m.facing * m.speed, 400 * dt);
        if (m.biteCd <= 0 && _overlap(m, p)) {
          p.takeDamage(m.dmg, m.x + m.w / 2);
          m.biteCd = 1.2;
        }
      } else if (m.type === 'kamikaze') {
        // lao CỰC nhanh, tới gần MỤC TIÊU (người chơi hoặc lõi) là TỰ NỔ
        const mv = this._wallMove(m, m.facing, 2200, dt);
        if (mv === m.facing) m.vx = _approach(m.vx, m.facing * m.speed, 2200 * dt);
        const pd = Math.hypot(Level.wrapDx(p.x + p.w / 2 - (m.x + m.w / 2)), p.y + p.h / 2 - (m.y + m.h / 2));
        if (pd < 55 && !m.dead) this._selfBoom(m);
      } else if (m.type === 'sniper') {
        // giữ RẤT xa (400-640) + bắn tỉa CÓ TIA ĐỎ cảnh báo 0.7s trước
        if (dist > 640) m.vx = _approach(m.vx, m.facing * m.speed, 700 * dt);
        else if (dist < 400) m.vx = _approach(m.vx, -m.facing * m.speed, 700 * dt);
        else m.vx = _approach(m.vx, 0, 700 * dt);
        if (m.aimT > 0) {
          m.aimT -= dt;
          if (m.aimT <= 0) {
            // bắn về điểm ĐÃ CHỐT lúc bắt đầu ngắm (người né được nếu kịp nhảy)
            const ex = m.x + m.w / 2, ey = m.y + 6;
            const ang = Math.atan2(m.aimY - ey, Level.wrapDx(m.aimX - ex));
            Bullets.fireHitscan(ex, ey, ang + (Math.random() - 0.5) * 0.06, this.SNIPER_GUN, 'M');
            m.spitCd = 2.4 + Math.random() * 0.8;
          }
        } else if (m.spitCd <= 0 && Combatants.canSee(m.x + m.w / 2, m.y + 6, p, 820)) {
          m.aimT = 0.7; // bắt đầu ngắm — tia đỏ hiện ra
          m.aimX = p.x + p.w / 2;
          m.aimY = p.y + p.h * 0.45;
        }
      } else { // brute
        const mv = this._wallMove(m, m.facing, 500, dt);
        if (mv === m.facing) m.vx = _approach(m.vx, m.facing * m.speed, 500 * dt);
        if (m.biteCd <= 0 && _overlap(m, p)) {
          p.takeDamage(m.dmg, m.x + m.w / 2);
          m.biteCd = 1.1;
          Particles.sparks(p.x + p.w / 2, p.y + p.h / 2, 0, 6, '#ffb347');
        }
      }

      if (m.fly) {
        // 🛸 drone: bay tự do, không trọng lực
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.x = Math.max(10, Math.min(Level.pxW - m.w - 10, m.x));
        m.y = Math.max(50, Math.min(Level.pxH - m.h - 30, m.y));
        m.onGround = false;
        m.runPhase += dt * 6;
      } else if (m.burrowed) {
        // 🪱 worm: bò dưới đất, không va chạm
        m.x += m.vx * dt;
        m.x = Math.max(20, Math.min(Level.pxW - m.w - 20, m.x));
        m.vy = 0; m.onGround = true; m.runPhase = 0;
      } else {
        m.vy = Math.min(m.vy + Config.GRAVITY * ((Level.gravityAt) ? Level.gravityAt(m.x + m.w / 2, m.y + m.h / 2) : 1) * dt, Config.MAX_FALL);
        Physics.moveAndCollide(m, Level, dt);
        if (m.onGround && Math.abs(m.vx) > 15) m.runPhase += Math.abs(m.vx) * dt * 0.07;
        else m.runPhase = 0;
      }
    }
  },

  /* ══════════════════════════════════════════════════════════
   * 👑 BOSS AI — 4 kiểu: cannon · drone · worm · shield
   * ══════════════════════════════════════════════════════════ */
  _bossAI(m, p, dist, dx, dt) {
    const B = Config.WAVE.BOSS;
    const K = B.KINDS[m.bossKind] || B.KINDS.cannon;
    if (m.stunT > 0) {
      // CHOÁNG khi vừa đổi phase: đứng khựng — người chơi dồn đạn điểm yếu ngay
      m.stunT -= dt;
      m.vx = _approach(m.vx, 0, 900 * dt);
      return;
    }
    if (m.bossKind === 'drone') this._bossDrone(m, p, dist, dx, dt, B, K);
    else if (m.bossKind === 'worm') this._bossWorm(m, p, dist, dx, dt, B, K);
    else if (m.bossKind === 'shield') this._bossShield(m, p, dist, dx, dt, B, K);
    else this._bossCannon(m, p, dist, dx, dt, B, K);
  },

  /* 👑 PHÁO THỦ — bản gốc 3 phase */
  _bossCannon(m, p, dist, dx, dt, B) {
    const pd = dist;
    if (m.phase === 1) {
      // PHASE 1 — giữ khoảng cách 300-460, ném loạt 3 viên có vòng đỏ báo trước
      if (pd > 460) m.vx = _approach(m.vx, m.facing * m.speed, 500 * dt);
      else if (pd < 300) m.vx = _approach(m.vx, -m.facing * m.speed, 500 * dt);
      else m.vx = _approach(m.vx, 0, 500 * dt);
      if (m.aimT > 0) {
        m.aimT -= dt;
        if (m.aimT <= 0 && Combatants.canSee(m.x + m.w / 2, m.y + 8, p, 900)) this._bossVolley(m, p);
      } else {
        m.volleyCd -= dt;
        if (m.volleyCd <= 0 && Combatants.canSee(m.x + m.w / 2, m.y + 8, p, 900)) {
          m.aimT = B.TELEGRAPH;
          m.volleyCd = B.VOLLEY_CD;
          AudioFX._tone(320, 200, 0.2, 'square', 0.09);
        }
      }
    } else if (m.phase === 2) {
      // PHASE 2 — GỌI QUÂN
      m.summonCd -= dt;
      m.vx = _approach(m.vx, 0, 400 * dt);
      if (m.summonCd <= 0) {
        m.summonCd = B.MINION_CD;
        const alive = this.list.filter((m2) => m2.bossMinion && !m2.dead).length;
        if (alive < B.MINION_CAP) {
          for (let i = 0; i < B.MINIONS_PER_CALL; i++) {
            const mx = m.x + m.w / 2 + (i - (B.MINIONS_PER_CALL - 1) / 2) * 46;
            const c = this.spawn('crawler', Math.max(40, Math.min(Level.pxW - 40, mx)), m.y + m.h, Wave.num);
            c.bossMinion = true;
            c.spawnFade = 0;
          }
          AudioFX._tone(140, 260, 0.3, 'sawtooth', 0.12);
        }
      }
      if (m.spitCd <= 0 && Combatants.canSee(m.x + m.w / 2, m.y + 6, p, 700)) {
        this._spit(m, p);
        m.spitCd = 2.2 + Math.random();
      }
    } else {
      // PHASE 3 — CUỒNG NỘ: lao nhanh ×1.7, nhảy đè
      const bs = m.speed * 1.7;
      const mv = this._wallMove(m, m.facing, 1400, dt);
      if (mv === m.facing) m.vx = _approach(m.vx, m.facing * bs, 1400 * dt);
      if (pd > 200 && m.onGround && m.jumpCd <= 0) {
        m.vx = Math.sign(dx) * Math.min(360, Math.abs(dx) * 2.2);
        m.vy = -800;
        m.jumpCd = 2.2;
        AudioFX._tone(200, 340, 0.18, 'square', 0.1);
      }
      if (m.biteCd <= 0 && _overlap(m, p)) {
        p.takeDamage(m.dmg, m.x + m.w / 2);
        m.biteCd = 1.0;
        Particles.sparks(p.x + p.w / 2, p.y + p.h / 2, 0, 10, '#ff5a5a');
      }
    }
  },

  /* 🛸 ONG BAY — lượn trên đầu, thả bom; phase 3 bổ nhào */
  _bossDrone(m, p, dist, dx, dt, B, K) {
    m.bombCd -= dt; m.diveCd -= dt;
    const cx = m.x + m.w / 2;
    const hoverY = p.y - (K.hoverY || 150);
    if (m.diveT > 0) {
      // BỔ NHÀO: lao thẳng xuống người chơi
      m.diveT -= dt;
      m.vx = _approach(m.vx, Math.sign(dx) * 340, 1800 * dt);
      m.vy = _approach(m.vy, 620, 2200 * dt);
      if (m.diveT <= 0) {
        // CHẠM ĐẤT → nổ nhỏ + bật lên lại
        Bullets.explode(m.x + m.w / 2, m.y + m.h,
          { id: 'droneSlam', explodeRadius: 50, damage: m.dmg, shakeOnBoom: 6 }, 'M');
        m.diveCd = K.diveCd || 4.5; m.vy = -320;
      }
      if (m.biteCd <= 0 && _overlap(m, p)) {
        p.takeDamage(m.dmg, cx); m.biteCd = 1.0;
        Particles.sparks(p.x + p.w / 2, p.y + p.h / 2, 0, 10, '#ffd166');
      }
    } else {
      // lượn theo trục ngang bám người chơi + giữ độ cao
      m.vx = _approach(m.vx, Math.sign(dx) * Math.min(210, Math.abs(dx) * 1.6), 700 * dt);
      m.vy = _approach(m.vy, (hoverY - m.y) * 2.4, 900 * dt);
      m.vy = Math.max(-300, Math.min(300, m.vy));
      if (m.phase >= 3 && m.diveCd <= 0 && Math.abs(dx) < 300) {
        m.diveT = 0.9;
        AudioFX._tone(300, 120, 0.25, 'square', 0.12);
      }
    }
    // PHASE 2+: gọi 2 kamikaze rơi xuống từ bụng
    if (m.phase >= 2) {
      m.summonCd -= dt;
      if (m.summonCd <= 0) {
        m.summonCd = 6;
        const alive = this.list.filter((o) => o.bossMinion && !o.dead).length;
        if (alive < 4) {
          for (let i = 0; i < 2; i++) {
            const c = this.spawn('kamikaze', m.x + m.w / 2 + (i ? 34 : -34), m.y + m.h, Wave.num);
            c.bossMinion = true; c.spawnFade = 0;
          }
          AudioFX._tone(160, 300, 0.25, 'sawtooth', 0.1);
        }
      }
    }
    // THẢ BOM — quỹ đạo cong rơi xuống chỗ người chơi
    if (m.bombCd <= 0 && Combatants.canSee(cx, m.y + m.h, p, 900)) {
      m.bombCd = (K.bombCd || 1.8) * (m.phase === 3 ? 0.65 : 1);
      this._droneBomb(m, p, K);
    }
  },

  _droneBomb(m, p, K) {
    const sx = m.x + m.w / 2, sy = m.y + m.h;
    const tx = p.x + p.w / 2 + (Math.random() - 0.5) * 50;
    const ty = p.y + p.h * 0.6;
    const dx = Level.wrapDx(tx - sx), dy = ty - sy;
    const g = 900;
    const t = Math.max(0.45, Math.abs(dx) / 220);
    const vx = dx / t, vy = (dy - 0.5 * g * t * t) / t;
    const shot = {
      projSpeed: Math.hypot(vx, vy), explodeRadius: 34,
      damage: K.bombDmg || 16, shakeOnBoom: 3, g,
    };
    Bullets.fireProjectile(sx, sy, Math.atan2(vy, vx), shot, 'M');
    const pr = Bullets.projectiles[Bullets.projectiles.length - 1];
    if (pr) { pr.vx = vx; pr.vy = vy; pr.g = g; }
    AudioFX._tone(420, 160, 0.15, 'square', 0.08);
  },

  /* 🪱 GIUN ĐẤT — chui đất → trồi lên phun axit; phase 3 lao húc */
  _bossWorm(m, p, dist, dx, dt, B, K) {
    const cx = m.x + m.w / 2;
    if (m.wormState === 'burrow') {
      // lặn dưới đất: bò về phía người chơi, không ăn đạn
      m.vx = _approach(m.vx, Math.sign(dx) * m.speed * 1.5, 1200 * dt);
      m.wormT -= dt;
      if (m.wormT <= 0) {
        // TRỒI LÊN ngay dưới chân người chơi
        m.x = Math.max(20, Math.min(Level.pxW - m.w - 20, p.x + p.w / 2 - m.w / 2));
        m.y = m.burrowY != null ? m.burrowY : m.y;
        m.burrowed = false; m.untargetable = false;
        m.wormState = 'surface'; m.wormT = 3.4 + Math.random() * 2;
        m.spitCd = 0.7;
        m.stunT = 0.35;      // cửa sổ dễ bắn ngay khi trồi lên
        m.spawnFade = 0;     // hiệu ứng trồi lên
        const ncx = m.x + m.w / 2;
        const near = Math.hypot(Level.wrapDx(p.x + p.w / 2 - ncx), p.y + p.h / 2 - (m.y + m.h / 2));
        if (near < (K.emergeR || 80)) {
          p.takeDamage(m.dmg, ncx);
          p.vy = Math.min(p.vy, -300);
        }
        Particles.explosion(ncx, m.y + m.h, 46);
        AudioFX._tone(150, 80, 0.3, 'sawtooth', 0.14);
      }
      return;
    }
    // TRÊN MẶT ĐẤT: bò chậm + phun axit
    const spd = m.speed * (m.phase >= 3 ? 1.8 : 1);
    const mv = this._wallMove(m, m.facing, 600, dt);
    if (mv === m.facing) m.vx = _approach(m.vx, m.facing * spd, 600 * dt);
    if (m.spitCd <= 0 && Combatants.canSee(cx, m.y + 6, p, 720)) {
      this._spit(m, p);
      m.spitCd = (K.spitCd || 1.8) + Math.random() * 0.6;
    }
    // phase 3: lao húc khi ở gần
    if (m.phase >= 3 && dist < 240 && m.biteCd <= 0 && _overlap(m, p)) {
      p.takeDamage(m.dmg, cx); m.biteCd = 1.0;
    }
    // PHASE 2+: gọi spitter hỗ trợ
    if (m.phase >= 2) {
      m.summonCd -= dt;
      if (m.summonCd <= 0) {
        m.summonCd = 5;
        const alive = this.list.filter((o) => o.bossMinion && !o.dead).length;
        if (alive < 3) {
          const c = this.spawn('spitter', m.x + m.w / 2 + (Math.random() < 0.5 ? -46 : 46),
            m.y + m.h, Wave.num);
          c.bossMinion = true; c.spawnFade = 0;
          AudioFX._tone(180, 300, 0.25, 'sawtooth', 0.1);
        }
      }
    }
    m.wormT -= dt;
    if (m.wormT <= 0) {
      m.wormState = 'burrow'; m.burrowed = true; m.untargetable = true;
      m.wormT = K.burrow || 2.2; m.burrowY = m.y;
      m.vx = 0; m.vy = 0;
      Particles.smoke(m.x + m.w / 2, m.y + m.h, 8);
      AudioFX._tone(120, 60, 0.3, 'sawtooth', 0.12);
    }
  },

  /* 🛡️ KHIÊN GIÁP — khiên trước giảm 80%; vỡ khi máu ≤ 1/3 */
  _bossShield(m, p, dist, dx, dt, B, K) {
    const spd = m.speed * (m.phase >= 3 ? 1.6 : 1);
    const mv = this._wallMove(m, m.facing, 700, dt);
    if (mv === m.facing) m.vx = _approach(m.vx, m.facing * spd, 700 * dt);
    if (m.phase >= 3 && dist > 260 && m.onGround && m.jumpCd <= 0) {
      m.vx = Math.sign(dx) * Math.min(340, Math.abs(dx) * 2);
      m.vy = -760; m.jumpCd = 2.4;
    }
    if (m.biteCd <= 0 && _overlap(m, p)) {
      p.takeDamage(m.dmg, m.x + m.w / 2);
      m.biteCd = 1.0;
      Particles.sparks(p.x + p.w / 2, p.y + p.h / 2, 0, 8, '#93c5fd');
    }
    // P1/P2: ném loạt chậm trong khi giữ khiên
    if (m.phase < 3) {
      if (m.aimT > 0) {
        m.aimT -= dt;
        if (m.aimT <= 0 && Combatants.canSee(m.x + m.w / 2, m.y + 8, p, 900)) this._bossVolley(m, p);
      } else {
        m.volleyCd -= dt;
        if (m.volleyCd <= 0 && Combatants.canSee(m.x + m.w / 2, m.y + 8, p, 900)) {
          m.aimT = B.TELEGRAPH * 1.2;
          m.volleyCd = B.VOLLEY_CD * 1.6;
          AudioFX._tone(300, 190, 0.2, 'square', 0.09);
        }
      }
    }
    // P2+: gọi 1 tank mỗi 6s
    if (m.phase >= 2) {
      m.summonCd -= dt;
      if (m.summonCd <= 0) {
        m.summonCd = 6;
        const alive = this.list.filter((o) => o.bossMinion && !o.dead).length;
        if (alive < 3) {
          const c = this.spawn('tank', m.x + m.w / 2 + (Math.random() < 0.5 ? -50 : 50),
            m.y + m.h, Wave.num);
          c.bossMinion = true; c.spawnFade = 0;
          AudioFX._tone(140, 240, 0.3, 'sawtooth', 0.11);
        }
      }
    }
    // VỠ KHIÊN khi máu thấp
    if (m.shielded && m.hp / m.maxHp <= (K.breakAt || 1 / 3)) {
      m.shielded = false;
      Particles.sparks(m.x + m.w / 2, m.y + m.h / 2, 0, 22, '#93c5fd');
      Particles.text(m.x + m.w / 2, m.y - 28, 'KHIÊN VỠ!', '#7dd3fc', 18, true);
      AudioFX._tone(260, 80, 0.4, 'square', 0.14);
      window.showToast && showToast('🛡️ KHIÊN VỠ! Giờ bắn đâu cũng đau — dồn sát thương!');
    }
  },

  /* ── 🧬 ELITE AFFIX: hồi máu đồng bọn / tàng hình theo chu kỳ ── */
  _affixUpdate(m, p, dt) {
    const A = Config.WAVE.ELITE_AFFIX;
    m.reflectCd = Math.max(0, (m.reflectCd || 0) - dt);
    if (m.affix === 'healer') {
      m.healCd -= dt;
      if (m.healCd <= 0) {
        m.healCd = A.HEALER.CD;
        let healed = 0;
        for (const o of this.list) {
          if (o === m || o.dead) continue;
          if (Math.hypot(Level.wrapDx(o.x - m.x), o.y - m.y) > A.HEALER.R) continue;
          if (o.hp >= o.maxHp) continue;
          o.hp = Math.min(o.maxHp, o.hp + A.HEALER.HEAL);
          healed++;
          Particles.sparks(o.x + o.w / 2, o.y + o.h / 2, 0, 3, '#7ef27a');
        }
        if (healed) Particles.text(m.x + m.w / 2, m.y - 22, '+', '#7ef27a', 13);
      }
    } else if (m.affix === 'stealth') {
      m.stealthT -= dt;
      if (m.stealthT <= 0) {
        m.stealthOn = !m.stealthOn;
        m.stealthT = m.stealthOn ? A.STEALTH.ON : A.STEALTH.OFF;
        if (m.stealthOn) Particles.smoke(m.x + m.w / 2, m.y + m.h / 2, 3);
      }
    }
  },

  /* 👑 BOSS — ném LOẠT 3 viên cầu nổ theo VÒNG CUNG quanh người chơi
   * (đã có TELEGRAPH 0.8s: vòng đỏ chớp quanh boss trước khi ném) */
  _bossVolley(m, p) {
    const B = Config.WAVE.BOSS;
    for (let i = 0; i < B.VOLLEY_SHOTS; i++) {
      const sx = m.x + m.w / 2 + (i - 1) * 12, sy = m.y + 8;
      // ném rải quanh người chơi (±35px) — đứng im ăn trọn loạt, chạy là né
      const tx = p.x + p.w / 2 + (Math.random() - 0.5) * 70;
      const ty = p.y + p.h * 0.4;
      const dx = Level.wrapDx(tx - sx), dy = ty - sy;
      const g = 900;
      const t = Math.max(0.5, Math.abs(dx) / 260);
      const vx = dx / t, vy = (dy - 0.5 * g * t * t) / t;
      const shot = { projSpeed: Math.hypot(vx, vy), explodeRadius: 30, damage: 16, shakeOnBoom: 2 };
      Bullets.fireProjectile(sx, sy, Math.atan2(vy, vx), shot, 'M');
      const pr = Bullets.projectiles[Bullets.projectiles.length - 1];
      pr.vx = vx; pr.vy = vy;
    }
    AudioFX._tone(180, 90, 0.3, 'sawtooth', 0.12);
  },

  /* 👑 BOSS — vị trí ĐIỂM YẾU hiện tại (đổi theo phase):
   * P1 = ĐẦU (đứng bắn tỉa đầu) · P2 = NGỰC (nằm/nấp sẽ khó trúng) · P3 = CHÂN */
  _weakSpot(m) {
    const cx = m.x + m.w / 2;
    const r = Config.WAVE.BOSS.WEAK_R;
    const kind = m.bossKind || 'cannon';
    if (kind === 'drone') return { x: cx, y: m.y + m.h * (m.phase >= 3 ? 0.25 : 0.5), r };
    if (kind === 'worm') return { x: cx, y: m.y + m.h * 0.16, r };
    if (kind === 'shield') {
      // khiên còn → điểm yếu SAU LƯNG; khiên vỡ → chính giữa
      return m.shielded
        ? { x: cx - m.facing * m.w * 0.42, y: m.y + m.h * 0.5, r }
        : { x: cx, y: m.y + m.h * 0.42, r };
    }
    if (m.phase === 1) return { x: cx, y: m.y + m.h * 0.10, r };
    if (m.phase === 2) return { x: cx, y: m.y + m.h * 0.45, r };
    return { x: cx, y: m.y + m.h * 0.88, r };
  },

  /* Tường chắn ngang hướng chạy: {blocked, h} — h = số ô ĐẶM tính từ chân trở lên.
   * Tường ≤ 2 ô: một cú nhảy (-560 ≈ 71px ≈ 2 ô) là qua được. */
  _wallAhead(m, dir) {
    const col = Math.floor((m.x + m.w / 2 + dir * 20) / Level.T);
    const feetRow = Math.floor((m.y + m.h - 8) / Level.T);
    let h = 0;
    while (h < 8 && Level.isSolid(Level.tileAt(col, feetRow - h))) h++;
    return { blocked: h > 0, h };
  },

  /* Xử lý tường chắn CHO QUÁI CẬN CHIẾN (góp ý người chơi: đừng đứng nhảy tại chỗ!):
   * • tường thấp ≤ 2 ô → nhảy qua như cũ;
   * • tường CAO → ĐI VÒNG: chọn phía có lối trống, lóc ra ~1-2s rồi mới
   *   xác định lại vị trí người chơi và xông tới. Trả về hướng nên chạy. */
  _wallMove(m, dir, accel, dt) {
    const wall = this._wallAhead(m, m.flankT > 0 ? m.flankDir : dir);
    if (m.flankT > 0) {
      m.flankT -= dt;
      if (!wall.blocked) { m.flankT = 0; return dir; } // vòng ra chỗ trống rồi → đuổi tiếp
      m.vx = _approach(m.vx, m.flankDir * m.speed * 0.9, accel * dt);
      return m.flankDir;
    }
    if (!wall.blocked) return dir;
    if (wall.h <= 2) {
      if (m.onGround && m.jumpCd <= 0) { m.vy = -560; m.jumpCd = 0.8; }
      return dir;
    }
    // tường cao không nhảy nổi → chọn phía CÓ LỐI rồi vòng qua
    if (m.onGround) {
      m.flankT = 1.1 + Math.random() * 0.8;
      const leftBlocked = this._wallAhead(m, -1).blocked;
      const rightBlocked = this._wallAhead(m, 1).blocked;
      m.flankDir = (leftBlocked && rightBlocked) ? (Math.random() < 0.5 ? -1 : 1)
        : leftBlocked ? 1 : -1;
      m.vx = _approach(m.vx, m.flankDir * m.speed * 0.9, accel * dt);
    }
    return dir;
  },

  /* Kamikaze chạm người chơi → TỰ NỔ: chết + vẫn thưởng (bẫy được nó là tài),
   * vụ nổ trúng người chơi qua hệ explode của Bullets (có chặn tường như tên lửa) */
  _selfBoom(m) {
    if (m.boomed) return;
    m.boomed = true;
    m.dead = true;
    Wave.onMonsterKilled(m);
    const K = Config.WAVE.KAMIKAZE;
    Bullets.explode(m.x + m.w / 2, m.y + m.h / 2,
      { id: 'kamikaze', explodeRadius: K.BOOM_R, damage: K.BOOM_DMG, shakeOnBoom: 7 }, 'M');
  },

  /* phun giọt axit theo VÒNG CUNG trúng luôn vị trí người chơi đang đứng */
  _spit(m, p) {
    const sx = m.x + m.w / 2, sy = m.y + 6;
    const tx = p.x + p.w / 2, ty = p.y + p.h / 2;
    // map vòng tròn: phun QUA MÉP map nếu người chơi đứng bên kia seam
    const dx = Level.wrapDx(tx - sx), dy = ty - sy;
    const g = 900;
    const t = Math.max(0.35, Math.abs(dx) / 238); // thời gian bay theo khoảng cách (238 = 340 giảm 30%)
    const vx = dx / t;
    const vy = (dy - 0.5 * g * t * t) / t; // công thức ném trúng đích
    const acid = {
      projSpeed: Math.hypot(vx, vy), acid: true,
      damage: m.dmg, explodeRadius: 26, shakeOnBoom: 1,
    };
    Bullets.fireProjectile(sx, sy, Math.atan2(vy, vx), acid, 'M');
    // sửa vận tốc đúng theo tính toán ballistic
    const pr = Bullets.projectiles[Bullets.projectiles.length - 1];
    pr.vx = vx; pr.vy = vy;
    AudioFX._tone(500, 180, 0.15, 'square', 0.08); // tiếng "phựt"
  },

  draw(ctx, time) {
    for (const m of this.list) {
      const col = m.flash > 0 ? '#ffffff'
        : m.type === 'crawler' ? '#5ecf6e'
        : m.type === 'spitter' ? '#a86ee0'
        : m.type === 'tank' ? '#93a7c4'
        : m.type === 'kamikaze' ? '#ffa94d'
        : m.type === 'sniper' ? '#f783ac'
        : m.type === 'boss' ? (m.phase === 3 ? '#ff2b5e' : m.phase === 2 ? '#ff8a3c'
          : m.bossKind === 'drone' ? '#7dd3fc' : m.bossKind === 'worm' ? '#c2a06b'
          : m.bossKind === 'shield' ? '#93c5fd' : '#b478ff')
        : m.type === 'elite_mini' ? (m.enraged ? '#ff2b5e' : '#c084fc')
        : '#e2574c';
      // hào quang khi vừa trồi lên
      if (m.spawnFade < 1) {
        ctx.strokeStyle = `rgba(142,242,122,${(1 - m.spawnFade).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(m.x + m.w / 2, m.y + m.h / 2, 30 * (1 - m.spawnFade) + 10, 0, Math.PI * 2);
        ctx.stroke();
      }
      const stealthA = m.stealthOn ? Config.WAVE.ELITE_AFFIX.STEALTH.ALPHA : 1;
      ctx.globalAlpha = (m.dead ? Math.max(0, 1 - (m.deadT || 0) / 0.8) : m.spawnFade) * stealthA;
      if (m.burrowed) {
        // 🪱 giun đất đang lặn: chỉ thấy đất đùn lên
        const cx0 = m.x + m.w / 2, gy = m.y + m.h;
        ctx.fillStyle = '#6b4f2a';
        ctx.beginPath();
        ctx.ellipse(cx0, gy - 4, m.w * 0.75, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8a6a3a';
        ctx.beginPath();
        ctx.ellipse(cx0, gy - 7, m.w * 0.45, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        // ⚠️ telegraph: sắp trồi lên dưới chân người chơi
        if (m.wormT < 0.55) {
          const pp = Player.nearest(cx0, gy);
          if (pp) {
            const a = 0.35 + 0.45 * Math.sin(time * 20);
            ctx.strokeStyle = `rgba(255,90,90,${a.toFixed(2)})`;
            ctx.lineWidth = 3;
            ctx.setLineDash([7, 6]);
            ctx.beginPath();
            ctx.ellipse(pp.x + pp.w / 2, pp.y + pp.h, m.w * 0.8, 10, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
      } else {
        drawStickman(ctx, {
          cx: m.x + m.w / 2, feetY: m.y + m.h, h: m.h,
          facing: m.facing, runPhase: m.runPhase,
          moving: Math.abs(m.vx) > 15, onGround: m.onGround, crouch: false,
          color: col, hat: 'none', aimAngle: null,
          thick: m.type === 'brute' ? 1.6 : 1,
        });
        // mắt đỏ quái vật
        if (!m.dead) {
          const headR = Math.max(6, m.h * 0.155);
          ctx.fillStyle = '#ff2b2b';
          ctx.beginPath();
          ctx.arc(m.x + m.w / 2 + m.facing * headR * 0.42, m.y + headR - headR * 0.1, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      /* ── đồ riêng từng loại ── */
      if (!m.dead && !m.burrowed) {
        if (m.type === 'tank') {
          // TẤM GIÁP phía trước — đạn trúng đây chỉ làm xước 20%
          const cx = m.x + m.w / 2, px = cx + m.facing * m.w * 0.5;
          ctx.strokeStyle = '#8fa3bf';
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(px, m.y + 4); ctx.lineTo(px, m.y + m.h - 6); ctx.stroke();
          ctx.strokeStyle = '#5c6b80';
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(px, m.y + 4); ctx.lineTo(px, m.y + m.h - 6); ctx.stroke();
        }
        if (m.type === 'kamikaze') {
          // tới gần NGƯỜI GẦN NHẤT (co-op: người 1 hay 2) → nhấp nháy CHỚP CHỚP báo sắp nổ
          const p = Player.nearest(m.x + m.w / 2, m.y + m.h / 2);
          const pd = p ? Math.hypot(Level.wrapDx(p.x + p.w / 2 - (m.x + m.w / 2)), p.y + p.h / 2 - (m.y + m.h / 2)) : 999;
          if (pd < 160) {
            const a = Math.max(0, 0.3 + 0.4 * Math.sin(time * 18));
            ctx.strokeStyle = `rgba(255,80,40,${a.toFixed(2)})`;
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(m.x + m.w / 2, m.y + m.h / 2, m.w * 0.95, 0, Math.PI * 2); ctx.stroke();
          }
        }
        if (m.type === 'sniper' && m.aimT > 0) {
          // TIA ĐỎ cảnh báo — còn 0.7s là bắn, né ngay!
          const a = 0.25 + 0.55 * Math.min(1, (0.7 - m.aimT) / 0.7);
          ctx.strokeStyle = `rgba(255,80,80,${a.toFixed(2)})`;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(m.x + m.w / 2, m.y + 6);
          ctx.lineTo(m.x + m.w / 2 + Level.wrapDx(m.aimX - (m.x + m.w / 2)), m.aimY);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (m.type === 'boss') {
          const cx = m.x + m.w / 2;
          // TELEGRAPH ném loạt (P1): vòng đỏ chớp quanh boss — sắp mưa cầu nổ!
          if (m.phase === 1 && m.aimT > 0) {
            const a = 0.3 + 0.4 * Math.sin(time * 22);
            ctx.strokeStyle = `rgba(255,90,90,${a.toFixed(2)})`;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(cx, m.y + m.h * 0.35, m.w * 0.8, 0, Math.PI * 2);
            ctx.stroke();
          }
          // CHOÁNG đổi phase: vòng sáng vàng to dần — "dồn đạn ngay đi!"
          if (m.stunT > 0) {
            const t = 1 - m.stunT / Config.WAVE.BOSS.STUN;
            ctx.strokeStyle = `rgba(255,224,102,${(0.9 - t * 0.6).toFixed(2)})`;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(cx, m.y + m.h / 2, 20 + t * 46, 0, Math.PI * 2);
            ctx.stroke();
          }
          // ĐIỂM YẾU: chấm vàng nhấp nháy — ĐỔI CHỖ theo phase (đầu/ngực/chân)
          const s = Monsters._weakSpot(m);
          const wa = 0.45 + 0.35 * Math.sin(time * 6);
          ctx.fillStyle = `rgba(255,224,102,${wa.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.stroke();
          // chấm giữa điểm yếu
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
          ctx.fill();
          // 🛸 drone: cánh quạt xoay trên đầu
          if (m.bossKind === 'drone') {
            const spin = time * 18;
            ctx.strokeStyle = 'rgba(125,211,252,0.85)';
            ctx.lineWidth = 2;
            for (const sgn of [-1, 1]) {
              const rx = cx + sgn * m.w * 0.42;
              ctx.beginPath(); ctx.moveTo(rx - 9, m.y + 6); ctx.lineTo(rx + 9, m.y + 6); ctx.stroke();
              ctx.beginPath(); ctx.ellipse(rx, m.y + 6, 7, 2.5, spin, 0, Math.PI * 2); ctx.stroke();
            }
          }
          // 🛡️ shield: cung khiên trước mặt
          if (m.bossKind === 'shield' && m.shielded) {
            const px = cx + m.facing * m.w * 0.5;
            ctx.strokeStyle = 'rgba(147,197,253,0.9)';
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.arc(px - m.facing * 8, m.y + m.h / 2, m.h * 0.46, -Math.PI / 2, Math.PI / 2);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(255,255,255,0.5)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(px - m.facing * 8, m.y + m.h / 2, m.h * 0.46, -Math.PI / 2, Math.PI / 2);
            ctx.stroke();
          }
          // 🪱 worm: gai lưng nhấp nhô
          if (m.bossKind === 'worm') {
            ctx.strokeStyle = 'rgba(194,160,107,0.95)';
            ctx.lineWidth = 2;
            for (let i = 0; i < 3; i++) {
              const sx = cx - m.w * 0.25 + i * m.w * 0.25;
              ctx.beginPath();
              ctx.moveTo(sx, m.y + m.h * 0.2);
              ctx.lineTo(sx, m.y + m.h * 0.2 - 7);
              ctx.stroke();
            }
          }
        }
        if (m.type === 'elite_mini') {
          // 👹 BOSS NHỎ: vương miện nhọn trên đầu — cuồng thì đỏ rực chớp chớp
          const cx = m.x + m.w / 2;
          const a = m.enraged ? 0.5 + 0.4 * Math.sin(time * 14) : 0.75;
          ctx.strokeStyle = m.enraged ? `rgba(255,60,90,${a.toFixed(2)})` : 'rgba(216,180,254,0.8)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx - 8, m.y - 2);
          ctx.lineTo(cx - 8, m.y - 8);
          ctx.lineTo(cx - 3, m.y - 3);
          ctx.lineTo(cx, m.y - 10);
          ctx.lineTo(cx + 3, m.y - 3);
          ctx.lineTo(cx + 8, m.y - 8);
          ctx.lineTo(cx + 8, m.y - 2);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      // 🧬 nhãn AFFIX (elite): biết ngay con nào nguy hiểm
      if (!m.dead && m.affix) {
        const AI = { volatile: '💥', healer: '💚', reflect: '🪞', stealth: '👻' };
        ctx.font = '11px "Segoe UI Emoji", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(AI[m.affix] || '✨', m.x + m.w / 2,
          m.y - (m.type === 'boss' || m.type === 'elite_mini' ? 34 : 18));
        ctx.textAlign = 'left';
      }

      // 👻 stealth: bóng tím mờ + ẩn thanh máu
      if (!m.dead && m.stealthOn) {
        ctx.strokeStyle = 'rgba(216,180,254,0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(m.x + m.w / 2, m.y + m.h / 2, m.w * 0.7, 0, Math.PI * 2);
        ctx.stroke();
      }

      // thanh máu
      if (!m.dead && !m.stealthOn && m.hp < m.maxHp) {
        const bw = m.w + 14, pct = Math.max(0, m.hp / m.maxHp);
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(m.x + m.w / 2 - bw / 2, m.y - 10, bw, 4);
        ctx.fillStyle = '#ff5a5a';
        ctx.fillRect(m.x + m.w / 2 - bw / 2 + 0.5, m.y - 9.5, (bw - 1) * pct, 3);
      }
      // 👑 thanh máu BOSS riêng: RỘNG + nhãn PHASE (đỡ nhìn nhầm với quái thường)
      if (!m.dead && m.type === 'boss') {
        const bw = m.w + 60, pct = Math.max(0, m.hp / m.maxHp);
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(m.x + m.w / 2 - bw / 2, m.y - 22, bw, 9);
        const KIND_COL = { cannon: '#b478ff', drone: '#ffd166', worm: '#86efac', shield: '#93c5fd' };
        ctx.fillStyle = KIND_COL[m.bossKind] || (m.phase === 3 ? '#ff2b5e' : m.phase === 2 ? '#ff8a3c' : '#b478ff');
        ctx.fillRect(m.x + m.w / 2 - bw / 2 + 1, m.y - 21, (bw - 2) * pct, 7);
        ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffe066';
        const KN = (Config.WAVE.BOSS.KINDS[m.bossKind] || {});
        ctx.fillText((KN.icon || '👑') + ' ' + (KN.name || 'BOSS') + ' · PHASE ' + m.phase + '/3',
          m.x + m.w / 2, m.y - 26);
        ctx.textAlign = 'left';
      }
      // 👹 thanh máu BOSS NHỎ: rộng hơn quái thường + nhãn CUỒNG NỘ khi máu ≤50%
      if (!m.dead && m.type === 'elite_mini') {
        const bw = m.w + 34, pct = Math.max(0, m.hp / m.maxHp);
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(m.x + m.w / 2 - bw / 2, m.y - 18, bw, 8);
        ctx.fillStyle = m.enraged ? '#ff2b5e' : '#c084fc';
        ctx.fillRect(m.x + m.w / 2 - bw / 2 + 1, m.y - 17, (bw - 2) * pct, 6);
        ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = m.enraged ? '#ff8fb0' : '#e9d5ff';
        ctx.fillText(m.enraged ? '👹 BOSS NHỎ · CUỒNG NỘ!' : '👹 BOSS NHỎ', m.x + m.w / 2, m.y - 22);
        ctx.textAlign = 'left';
      }
    }
  },
};

function _overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function _approach(v, target, step) {
  if (v < target) return Math.min(v + step, target);
  return Math.max(v - step, target);
}
