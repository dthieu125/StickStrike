/* =========================================================
 * 🐲 RAID BOSS — 2 NGƯỜI (tính năng 7)
 *
 * Một con trùm khổng lồ đứng giữa đấu trường:
 *  · 2 KHIÊN PHỤ bay 2 bên. Bắn sập CẢ HAI trong 8 giây
 *    (khiên thứ 2 phải sập trước khi đồng hồ đồng bộ hết)
 *    → LÕI MỞ 4 giây để cả đội dồn sát thương.
 *  · Hết 4 giây lõi đóng, 2 khiên hồi đầy → lặp lại.
 *  · Boss có 3 đòn phải né: QUÉT TIA, MƯA BOM, GỌI LÍNH.
 *  · Cả 2 người cùng gục = thua. Một người gục thì hồi sinh
 *    sau vài giây (người còn lại phải sống).
 *  · Thắng → lưu thời gian vào TOP 5 local `ss_raid`.
 *
 * Host LAN mô phỏng toàn bộ; guest chỉ nhận snapshot để vẽ.
 * ========================================================= */
window.Raid = {
  KEY: Config.RAID.KEY,

  state: 'idle',      // idle | countdown | active | won | lost
  timer: 0,           // đồng hồ chạy khi trận bắt đầu
  countdown: 0,
  boss: null,
  shields: [],
  coreOpen: false,
  coreT: 0,
  syncPending: false, // đã sập 1 khiên, đang chờ khiên còn lại
  syncT: 0,
  beam: null,
  bombs: [],
  atkIdx: 0,
  atkT: 0,
  result: null,
  mapDef: null,
  _bestCache: undefined,

  /* ── bảng xếp hạng local ── */
  load() {
    try {
      const a = Save.getJSON(this.KEY, []);
      if (Array.isArray(a)) {
        const list = a.filter((v) => typeof v === 'number' && isFinite(v) && v > 0)
          .sort((x, y) => x - y).slice(0, Config.RAID.TOP);
        this._bestCache = list.length ? list[0] : null;
        return list;
      }
    } catch (e) { /* hỏng → rỗng */ }
    this._bestCache = null;
    return [];
  },
  save(list) {
    try { Save.setJSON(this.KEY, list); } catch (e) { /* bỏ qua */ }
    this._bestCache = list.length ? list[0] : null;
  },
  best() {
    if (this._bestCache === undefined) this.load();
    return this._bestCache;
  },
  /* định dạng mm:ss.d */
  fmt(t) {
    if (t == null || !isFinite(t)) return '--:--.-';
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    const d = Math.floor((t * 10) % 10);
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s + '.' + d;
  },
  record(t) {
    const list = this.load();
    const before = list.length ? list[0] : null;
    const arr = list.concat([t]).sort((a, b) => a - b).slice(0, Config.RAID.TOP);
    this.save(arr);
    return {
      best: arr.length ? arr[0] : null,
      isRecord: before == null || t < before,
      rank: arr.indexOf(t) + 1,
      list: arr,
    };
  },
  boardHtml() {
    const list = this.load();
    if (!list.length) return '<div class="br-empty">Chưa có kỷ lục RAID — hạ trùm đầu tiên đi! 🐲</div>';
    return '<div class="br-list">' + list.map((t, i) =>
      '<div class="br-row' + (i === 0 ? ' top' : '') + '">' +
        '<span class="br-rank">' + (i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '#' + (i + 1)) + '</span>' +
        '<span class="br-time">' + this.fmt(t) + '</span>' +
      '</div>').join('') + '</div>';
  },
  renderBoard(id) {
    const el = document.getElementById(id || 'raidBoard');
    if (el) el.innerHTML = this.boardHtml();
  },

  /* ── dọn trạng thái ── */
  reset() {
    this._unregisterAll();
    this.state = 'idle';
    this.timer = 0;
    this.countdown = 0;
    this.boss = null;
    this.shields = [];
    this.coreOpen = false;
    this.coreT = 0;
    this.syncPending = false;
    this.syncT = 0;
    this.beam = null;
    this.bombs = [];
    this.atkIdx = 0;
    this.atkT = 0;
    this.result = null;
    this.mapDef = null;
    if (window.Player) {
      for (const p of Player.list) { p.raidDown = false; p.raidRespawnT = 0; }
    }
  },

  _unregisterAll() {
    if (this.boss && this.boss._registered && window.Combatants) Combatants.unregister(this.boss);
    for (const s of this.shields) {
      if (s._registered && window.Combatants) Combatants.unregister(s);
    }
  },

  /* ── vị trí boss: giữa map, đứng trên mặt sàn ── */
  _placeBoss() {
    const C = Config.RAID;
    const T = (window.Level && Level.T) || 32;
    const pxW = (window.Level && Level.pxW) || 2048;
    const pxH = (window.Level && Level.pxH) || 768;
    const ground = pxH - 2 * T;           // mặt sàn map đấu trường
    const b = {
      x: Math.round(pxW / 2 - C.BOSS_W / 2),
      y: Math.round(ground - C.BOSS_H),
      w: C.BOSS_W, h: C.BOSS_H,
      team: 'M', bloodColor: '#ff4d6d', headRatio: 0.2,
      hp: C.BOSS_HP, maxHp: C.BOSS_HP, dead: false,
      hurtFlash: 0, coreGlow: 0, _registered: false,
      takeDamage(dmg) { return Raid._hurtBoss(dmg); },
      hit(dmg, isHead, hx, hy, shooterTeam, owner) {
        return Raid._hurtBoss(dmg, { isHead, hx, hy, owner });
      },
    };
    this.boss = b;
    this.groundY = ground;
  },

  _makeShield(side) {
    const C = Config.RAID;
    const b = this.boss;
    const bx = b.x + b.w / 2;
    const cy = b.y + b.h * 0.34;
    const s = {
      x: Math.round(bx + side * C.SHIELD_ORBIT - C.SHIELD_W / 2),
      y: Math.round(cy - C.SHIELD_H / 2),
      w: C.SHIELD_W, h: C.SHIELD_H,
      team: 'M', bloodColor: '#7df3ff', headRatio: 0, side,
      hp: C.SHIELD_HP, maxHp: C.SHIELD_HP, dead: false,
      hurtFlash: 0, _registered: false, _pulse: Math.random() * Math.PI * 2,
      takeDamage(dmg) { return Raid._hurtShield(this, dmg); },
      hit(dmg) { return Raid._hurtShield(this, dmg); },
    };
    this.shields.push(s);
    return s;
  },

  _registerShields() {
    if (!window.Combatants) return;
    for (const s of this.shields) {
      if (!s.dead && !s._registered) { Combatants.register(s); s._registered = true; }
    }
  },
  _registerBoss() {
    if (!window.Combatants || !this.boss) return;
    if (!this.boss.dead && !this.boss._registered) {
      Combatants.register(this.boss);
      this.boss._registered = true;
    }
  },
  _unregisterBoss() {
    if (this.boss && this.boss._registered && window.Combatants) {
      Combatants.unregister(this.boss);
      this.boss._registered = false;
    }
  },

  /* ── bắt đầu trận ── */
  start(def) {
    this.reset();
    this.mapDef = def || null;
    this._placeBoss();
    this._makeShield(-1);
    this._makeShield(1);
    this.state = 'countdown';
    this.countdown = Config.RAID.COUNTDOWN;
    if (window.showToast) {
      showToast('🐲 RAID BOSS — bắn sập 2 khiên trong ' + Config.RAID.SYNC +
        's để mở lõi, rồi dồn sát thương!');
    }
    if (window.AudioFX) AudioFX._tone(90, 55, 0.6, 'sawtooth', 0.16);
  },

  _activate() {
    this.state = 'active';
    this.timer = 0;
    this.countdown = 0;
    this.atkIdx = 0;
    this.atkT = 1.6;
    this._registerShields();
    if (window.showToast) showToast('⚔️ TRÙM THỨC GIẤC — né đòn và bắn sập 2 khiên!');
    if (window.AudioFX) AudioFX._tone(160, 320, 0.45, 'sawtooth', 0.14);
  },

  /* ── sát thương lên 1 khiên ── */
  _hurtShield(s, dmg) {
    if (!s || s.dead || this.state !== 'active' || this.coreOpen) return 0;
    const d = Math.max(1, Math.round(dmg || 1));
    s.hp -= d;
    s.hurtFlash = 0.2;
    if (window.Particles) Particles.sparks(s.x + s.w / 2, s.y + s.h / 2, 0, 5, '#7df3ff');
    if (window.AudioFX) AudioFX._tone(680, 420, 0.06, 'square', 0.04);
    if (s.hp <= 0) {
      s.hp = 0;
      s.dead = true;
      if (s._registered && window.Combatants) { Combatants.unregister(s); s._registered = false; }
      if (window.Particles) Particles.poof(s.x + s.w / 2, s.y + s.h / 2);
      if (window.Camera) Camera.addShake(4);
      if (window.AudioFX) AudioFX._tone(220, 90, 0.25, 'sawtooth', 0.1);
      if (!this.syncPending) {
        this.syncPending = true;
        this.syncT = Config.RAID.SYNC;
        if (window.showToast) showToast('🛡️ KHIÊN 1 ĐÃ SẬP — bắn sập khiên còn lại trong ' +
          Config.RAID.SYNC + 's!');
      } else if (this.shields.every((x) => x.dead)) {
        this._openCore();
      }
    }
    return d;
  },

  /* ── mở / đóng lõi ── */
  _openCore() {
    this.syncPending = false;
    this.syncT = 0;
    this.coreOpen = true;
    this.coreT = Config.RAID.OPEN;
    this._registerBoss();
    if (window.showToast) showToast('💥 CẢ 2 KHIÊN ĐÃ SẬP — LÕI MỞ ' + Config.RAID.OPEN + 's! DỒN ĐẠN!');
    if (window.AudioFX) AudioFX._tone(520, 980, 0.5, 'triangle', 0.16);
    if (window.Camera) Camera.addShake(6);
  },

  _closeCore() {
    this.coreOpen = false;
    this.coreT = 0;
    this._unregisterBoss();
    this._respawnShields();
    if (window.showToast) showToast('🛡️ Lõi đóng — 2 khiên hồi đầy, phá tiếp!');
    if (window.AudioFX) AudioFX._tone(240, 130, 0.35, 'sawtooth', 0.09);
  },

  _respawnShields() {
    for (const s of this.shields) {
      s.hp = s.maxHp;
      s.dead = false;
      s.hurtFlash = 0;
    }
    this.syncPending = false;
    this.syncT = 0;
    if (this.state === 'active' && !this.coreOpen) this._registerShields();
  },

  /* ── sát thương lên lõi boss ── */
  _hurtBoss(dmg, info) {
    const b = this.boss;
    if (!b || b.dead || !this.coreOpen || this.state !== 'active') return 0;
    const d = Math.max(1, Math.round(dmg || 1));
    b.hp -= d;
    b.hurtFlash = 0.2;
    b.coreGlow = 0.35;
    const hx = (info && info.hx) || b.x + b.w / 2;
    const hy = (info && info.hy) || b.y + b.h / 2;
    if (window.Particles) {
      Particles.sparks(hx, hy, 0, 6, '#ffe066');
      Particles.text(hx, hy - 12, '-' + d, '#ffe066', 12);
    }
    if (window.AudioFX) AudioFX._tone(420, 200, 0.05, 'square', 0.04);
    if (b.hp <= 0) {
      b.hp = 0;
      b.dead = true;
      this._unregisterBoss();
      if (window.Particles) Particles.poof(b.x + b.w / 2, b.y + b.h / 2);
      if (window.Camera) Camera.addShake(12);
      this._finish(true);
    }
    return d;
  },

  /* ── vòng update (chỉ host / chơi đơn) ── */
  update(dt) {
    if (this.state === 'countdown') {
      this.countdown -= dt;
      if (this.countdown <= 0) this._activate();
      return;
    }
    if (this.state !== 'active') return;

    this.timer += dt;
    if (this.boss) {
      this.boss.hurtFlash = Math.max(0, (this.boss.hurtFlash || 0) - dt);
      this.boss.coreGlow = Math.max(0, (this.boss.coreGlow || 0) - dt);
    }
    for (const s of this.shields) {
      s.hurtFlash = Math.max(0, (s.hurtFlash || 0) - dt);
      s._pulse = (s._pulse || 0) + dt * 2.4;
    }

    /* đồng hồ đồng bộ khiên */
    if (this.syncPending && !this.coreOpen) {
      this.syncT -= dt;
      if (this.syncT <= 0) {
        this.syncPending = false;
        this.syncT = 0;
        this._respawnShields();
        if (window.showToast) showToast('⌛ Hết 8s đồng bộ — 2 khiên hồi đầy, thử lại!');
      }
    }
    /* cửa sổ lõi mở */
    if (this.coreOpen) {
      this.coreT -= dt;
      if (this.coreT <= 0) this._closeCore();
    }

    this._updateAttacks(dt);
    this._updateBombs(dt);
    this._updatePlayers(dt);
  },

  /* ── 3 đòn của boss ── */
  _updateAttacks(dt) {
    if (this.beam) {
      this.beam.t -= dt;
      if (this.beam.phase === 'tele') {
        if (this.beam.t <= 0) {
          this.beam.phase = 'sweep';
          this.beam.t = Config.RAID.BEAM.SWEEP;
          this.beam.tick = 0;
          if (window.AudioFX) AudioFX._tone(720, 220, 0.3, 'sawtooth', 0.1);
        }
        return;
      }
      const C = Config.RAID.BEAM;
      const k = 1 - Math.max(0, this.beam.t) / C.SWEEP;
      this.beam.angle = this.beam.from + (this.beam.to - this.beam.from) * k;
      this.beam.tick -= dt;
      if (this.beam.tick <= 0) {
        this.beam.tick = C.TICK;
        this._beamDamage();
      }
      if (this.beam.t <= 0) this.beam = null;
      return;
    }

    this.atkT -= dt;
    if (this.atkT > 0) return;
    this.atkIdx++;
    const n = this.atkIdx % 3;
    if (n === 1) this._startBeam();
    else if (n === 2) this._startBombs();
    else this._summon();
    this.atkT = Config.RAID.ATTACK_GAP + Math.random() * 1.1;
  },

  _angleTo(p) {
    const b = this.boss;
    const bx = b.x + b.w / 2, by = b.y + b.h * 0.35;
    const dx = (window.Level && Level.wrapDx) ? Level.wrapDx(p.x + p.w / 2 - bx) : (p.x + p.w / 2 - bx);
    const dy = p.y + p.h / 2 - by;
    return Math.atan2(dy, dx);
  },

  _startBeam() {
    const alive = this._alive();
    if (!alive.length) return;
    const first = alive[Math.floor(Math.random() * alive.length)];
    const from = this._angleTo(first);
    let to;
    if (alive.length > 1) {
      const second = alive[(alive.indexOf(first) + 1) % alive.length];
      to = this._angleTo(second);
    } else {
      to = from + (Math.random() < 0.5 ? -1 : 1) * 0.9;
    }
    this.beam = {
      phase: 'tele', t: Config.RAID.BEAM.TELE,
      angle: from, from, to, tick: 0,
    };
    if (window.showToast) showToast('⚡ QUÉT TIA — nhảy/né khỏi vệt sáng!');
    if (window.AudioFX) AudioFX._tone(320, 620, 0.35, 'sawtooth', 0.09);
  },

  _beamDamage() {
    if (!this.beam || !this.boss) return;
    const C = Config.RAID.BEAM;
    const b = this.boss;
    const bx = b.x + b.w / 2, by = b.y + b.h * 0.35;
    const dx = Math.cos(this.beam.angle), dy = Math.sin(this.beam.angle);
    for (const p of this._alive()) {
      if ((p.iframe || 0) > 0) continue;
      const px = p.x + p.w / 2, py = p.y + p.h / 2;
      const vx = (window.Level && Level.wrapDx) ? Level.wrapDx(px - bx) : (px - bx);
      const vy = py - by;
      const proj = vx * dx + vy * dy;
      if (proj <= 0) continue;
      const perp = Math.abs(vx * dy - vy * dx);
      if (perp <= C.WIDTH + p.w * 0.5) this._hurtPlayer(p, C.DMG);
    }
  },

  _startBombs() {
    const alive = this._alive();
    if (!alive.length) return;
    const C = Config.RAID.BOMB;
    this.bombs = [];
    for (const p of alive) {
      for (let i = 0; i < C.COUNT; i++) {
        const off = (i - (C.COUNT - 1) / 2) * C.SPREAD;
        this.bombs.push({
          x: p.x + p.w / 2 + off + (Math.random() - 0.5) * 26,
          y: p.y + p.h * 0.7,
          t: C.FALL + i * 0.09,
          radius: C.RADIUS,
        });
      }
    }
    if (window.showToast) showToast('💣 MƯA BOM — chạy ra khỏi vòng đỏ!');
    if (window.AudioFX) AudioFX._tone(180, 90, 0.4, 'square', 0.1);
  },

  _updateBombs(dt) {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.t -= dt;
      if (b.t > 0) continue;
      this.bombs.splice(i, 1);
      if (window.Particles) {
        Particles.sparks(b.x, b.y, 0, 12, '#ff9d5c');
        Particles.poof(b.x, b.y);
      }
      if (window.AudioFX) AudioFX._tone(140, 60, 0.2, 'sawtooth', 0.1);
      if (window.Camera) Camera.addShake(4);
      for (const p of this._alive()) {
        if ((p.iframe || 0) > 0) continue;
        const dx = (window.Level && Level.wrapDx) ? Level.wrapDx(p.x + p.w / 2 - b.x) : (p.x + p.w / 2 - b.x);
        const dy = p.y + p.h / 2 - b.y;
        if (Math.hypot(dx, dy) <= b.radius) this._hurtPlayer(p, Config.RAID.BOMB.DMG);
      }
    }
  },

  _summon() {
    if (!window.Monsters) return;
    const C = Config.RAID.SUMMON;
    const b = this.boss;
    const cx = b.x + b.w / 2;
    const y = this.groundY || b.y + b.h;
    for (let i = 0; i < C.COUNT; i++) {
      const type = (i % 3 === 0) ? 'brute' : 'crawler';
      const off = (i - (C.COUNT - 1) / 2) * 110;
      const m = Monsters.spawn(type, cx + off, y, 5, 1, 1, {});
      if (m) m.raidMinion = true;
    }
    if (window.showToast) showToast('👾 BOSS GỌI LÍNH — dọn lính hoặc né chúng!');
    if (window.AudioFX) AudioFX._tone(260, 520, 0.35, 'sawtooth', 0.1);
  },

  /* ── người chơi gục / hồi sinh ── */
  _alive() {
    const list = window.Player ? Player.list : [];
    return list.filter((p) => p && !p.dead && p.hp > 0);
  },

  _hurtPlayer(p, dmg) {
    if (!p || p.dead || p.hp <= 0) return;
    if (p.takeDamage) p.takeDamage(dmg, this.boss ? this.boss.x + this.boss.w / 2 : p.x);
    else p.hp -= dmg;
  },

  _updatePlayers(dt) {
    const list = window.Player ? Player.list : [];
    if (!list.length) return;
    const alive = this._alive();
    if (!alive.length) { this._finish(false); return; }

    for (const p of list) {
      if (p.hp > 0 && !p.dead) {
        p.raidDown = false;
        p.raidRespawnT = 0;
        continue;
      }
      if (!p.raidDown) {
        p.raidDown = true;
        p.raidRespawnT = Config.RAID.RESPAWN;
        if (window.showToast) {
          const other = this._alive().length;
          showToast(other ? '💀 Đồng đội gục — hồi sinh sau ' + Config.RAID.RESPAWN + 's!'
            : '💀 BẠN GỤC!');
        }
      } else {
        p.raidRespawnT -= dt;
        if (p.raidRespawnT <= 0) this._revive(p);
      }
    }
  },

  _revive(p) {
    const sp = (window.Level && Level.spawn) || { x: 100, y: 100 };
    p.x = sp.x + (p.idx ? 46 : 0);
    p.y = sp.y;
    p.vx = 0; p.vy = 0;
    p.dead = false;
    p.hp = Math.max(1, Math.round(p.maxHp * 0.6));
    p.iframe = 1.2;
    p.raidDown = false;
    p.raidRespawnT = 0;
    if (window.Grapple) Grapple.reset(p);
    if (window.Particles) {
      Particles.poof(p.x + p.w / 2, p.y + p.h / 2);
      Particles.text(p.x + p.w / 2, p.y - 10, 'HỒI SINH!', '#7ef27a', 13, true);
    }
    if (window.AudioFX) AudioFX._tone(300, 620, 0.25, 'triangle', 0.12);
  },

  _finish(won) {
    if (this.state === 'won' || this.state === 'lost') return;
    this.state = won ? 'won' : 'lost';
    this.beam = null;
    this.bombs = [];
    this._unregisterAll();
    let rec = { best: this.best(), isRecord: false, rank: 0, list: this.load() };
    if (won) rec = this.record(this.timer);
    this.result = {
      won, time: won ? this.timer : null,
      best: rec.best, isRecord: rec.isRecord, rank: rec.rank, list: rec.list,
    };
    if (window.showToast) {
      showToast(won ? '🏆 HẠ GỤC RAID BOSS! Thời gian: ' + this.fmt(this.timer)
        : '💀 CẢ ĐỘI ĐÃ GỤC — thử lại nhé!');
    }
    if (window.AudioFX) AudioFX._tone(won ? 520 : 90, won ? 980 : 50, won ? 0.6 : 0.8, won ? 'triangle' : 'sawtooth', 0.18);
  },

  /* ── co-op snapshot ── */
  snap() {
    return {
      state: this.state, timer: this.timer, countdown: this.countdown,
      coreOpen: this.coreOpen, coreT: this.coreT,
      syncPending: this.syncPending, syncT: this.syncT,
      atkIdx: this.atkIdx,
      boss: this.boss ? {
        x: this.boss.x, y: this.boss.y, w: this.boss.w, h: this.boss.h,
        hp: this.boss.hp, maxHp: this.boss.maxHp, dead: !!this.boss.dead,
        hurtFlash: this.boss.hurtFlash || 0, coreGlow: this.boss.coreGlow || 0,
      } : null,
      shields: this.shields.map((s) => ({
        x: s.x, y: s.y, w: s.w, h: s.h, side: s.side,
        hp: s.hp, maxHp: s.maxHp, dead: !!s.dead,
        hurtFlash: s.hurtFlash || 0, _pulse: s._pulse || 0,
      })),
      beam: this.beam ? {
        phase: this.beam.phase, t: this.beam.t, angle: this.beam.angle,
        from: this.beam.from, to: this.beam.to,
      } : null,
      bombs: this.bombs.map((b) => ({ x: b.x, y: b.y, t: b.t, radius: b.radius })),
      result: this.result ? {
        won: this.result.won, time: this.result.time, best: this.result.best,
        isRecord: this.result.isRecord, rank: this.result.rank, list: this.result.list,
      } : null,
    };
  },

  _guestBoss() {
    return {
      x: 0, y: 0, w: Config.RAID.BOSS_W, h: Config.RAID.BOSS_H,
      team: 'M', hp: 1, maxHp: 1, dead: false, hurtFlash: 0, coreGlow: 0,
      hit() { return 0; }, takeDamage() {},
    };
  },
  _guestShield() {
    return {
      x: 0, y: 0, w: Config.RAID.SHIELD_W, h: Config.RAID.SHIELD_H,
      side: 1, team: 'M', hp: 1, maxHp: 1, dead: false,
      hurtFlash: 0, _pulse: 0, hit() { return 0; }, takeDamage() {},
    };
  },

  applySnap(s) {
    if (!s) return;
    this.state = s.state || 'idle';
    this.timer = s.timer || 0;
    this.countdown = s.countdown || 0;
    this.coreOpen = !!s.coreOpen;
    this.coreT = s.coreT || 0;
    this.syncPending = !!s.syncPending;
    this.syncT = s.syncT || 0;
    this.atkIdx = s.atkIdx || 0;
    if (s.boss) {
      if (!this.boss) this.boss = this._guestBoss();
      Object.assign(this.boss, s.boss);
      this.boss._registered = false;
    } else this.boss = null;
    this.shields = (s.shields || []).map((ss) => {
      const sh = this._guestShield();
      Object.assign(sh, ss);
      sh._registered = false;
      return sh;
    });
    this.beam = s.beam ? Object.assign({}, s.beam) : null;
    this.bombs = (s.bombs || []).map((b) => Object.assign({}, b));
    this.result = s.result || null;
  },

  /* ── VẼ (world-space) ── */
  draw(ctx, time) {
    if (this.state === 'idle') return;
    this._drawBombs(ctx, time);
    if (this.beam) this._drawBeam(ctx, time);
    if (this.boss) this._drawBoss(ctx, time);
    for (const s of this.shields) if (!s.dead) this._drawShield(ctx, s, time);
  },

  _drawBoss(ctx, time) {
    const b = this.boss;
    const cx = b.x + b.w / 2;
    const top = b.y;
    const pulse = 0.5 + 0.5 * Math.sin(time * 3);
    ctx.save();
    /* chân + giáp */
    ctx.fillStyle = '#2a0f33';
    ctx.fillRect(cx - 46, b.y + b.h - 38, 26, 38);
    ctx.fillRect(cx + 20, b.y + b.h - 38, 26, 38);
    /* thân */
    ctx.fillStyle = b.hurtFlash > 0 ? '#ff8fa3' : '#4a1338';
    ctx.fillRect(b.x + 18, b.y + 22, b.w - 36, b.h - 56);
    ctx.strokeStyle = '#ff4d6d';
    ctx.lineWidth = 3;
    ctx.strokeRect(b.x + 18, b.y + 22, b.w - 36, b.h - 56);
    /* vai + ống pháo */
    ctx.fillStyle = '#6d1f4c';
    ctx.fillRect(b.x + 2, b.y + 34, 22, 54);
    ctx.fillRect(b.x + b.w - 24, b.y + 34, 22, 54);
    /* đầu */
    ctx.fillStyle = '#3a0d2b';
    ctx.beginPath();
    ctx.arc(cx, top + 22, 26, 0, Math.PI * 2);
    ctx.fill();
    /* sừng */
    ctx.strokeStyle = '#ffb3c1';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 22, top + 8); ctx.lineTo(cx - 40, top - 14);
    ctx.moveTo(cx + 22, top + 8); ctx.lineTo(cx + 40, top - 14);
    ctx.stroke();
    /* mắt */
    ctx.fillStyle = this.coreOpen ? '#ffe066' : '#ff4d6d';
    ctx.beginPath();
    ctx.arc(cx, top + 22, 9 + pulse * 2, 0, Math.PI * 2);
    ctx.fill();
    /* lõi giữa ngực */
    const cy = b.y + b.h * 0.52;
    ctx.shadowBlur = this.coreOpen ? 26 : 10;
    ctx.shadowColor = this.coreOpen ? '#ffe066' : '#ff4d6d';
    ctx.fillStyle = this.coreOpen ? '#fff2a8' : '#a31f4f';
    ctx.beginPath();
    ctx.arc(cx, cy, 18 + (this.coreOpen ? pulse * 4 : 0), 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    /* vòng lõi mở */
    if (this.coreOpen) {
      ctx.strokeStyle = 'rgba(255,224,102,' + (0.45 + pulse * 0.4) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 34 + pulse * 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    /* thanh máu */
    const bw = Math.max(220, b.w + 80);
    const bx = cx - bw / 2;
    const by = b.y - 26;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(bx, by, bw, 12);
    const hp = Math.max(0, b.hp / b.maxHp);
    ctx.fillStyle = this.coreOpen ? '#ffe066' : '#ff4d6d';
    ctx.fillRect(bx, by, bw * hp, 12);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, bw, 12);
    ctx.restore();
  },

  _drawShield(ctx, s, time) {
    const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
    const pulse = 0.5 + 0.5 * Math.sin((s._pulse || 0) + time);
    ctx.save();
    ctx.shadowBlur = 16;
    ctx.shadowColor = '#7df3ff';
    ctx.fillStyle = s.hurtFlash > 0 ? '#e0fbff' : 'rgba(80,210,255,0.28)';
    ctx.strokeStyle = '#7df3ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, s.w / 2 + pulse * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    /* lõi khiên */
    ctx.fillStyle = '#b8f6ff';
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    /* thanh máu nhỏ dưới khiên */
    const bw = 54, bx = cx - bw / 2, by = cy + s.h / 2 + 6;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(bx, by, bw, 5);
    ctx.fillStyle = '#7df3ff';
    ctx.fillRect(bx, by, bw * Math.max(0, s.hp / s.maxHp), 5);
    ctx.restore();
  },

  _drawBeam(ctx, time) {
    const b = this.boss;
    if (!b) return;
    const bx = b.x + b.w / 2, by = b.y + b.h * 0.35;
    const C = Config.RAID.BEAM;
    const len = 1800;
    const ex = bx + Math.cos(this.beam.angle) * len;
    const ey = by + Math.sin(this.beam.angle) * len;
    ctx.save();
    if (this.beam.phase === 'tele') {
      ctx.strokeStyle = 'rgba(255,224,102,0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
    } else {
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = C.WIDTH * 2;
      ctx.globalAlpha = 0.22;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = Math.max(3, C.WIDTH * 0.45);
      ctx.shadowBlur = 22;
      ctx.shadowColor = '#ffe066';
    }
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  },

  _drawBombs(ctx, time) {
    for (const b of this.bombs) {
      const k = Math.max(0, Math.min(1, b.t / Config.RAID.BOMB.FALL));
      const r = b.radius * (0.45 + 0.55 * k);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,120,80,' + (0.55 + 0.35 * Math.sin(time * 12)) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,90,60,0.16)';
      ctx.fill();
      ctx.restore();
    }
  },
};
