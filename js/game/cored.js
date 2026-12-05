/* =========================================================
 * CORE DEFENSE — 🛡️ GIỮ LÕI (C3)
 * Một lõi năng lượng đứng giữa map. Quái trồi lên theo ĐỢT và ưu tiên
 * lao vào lõi; nếu người chơi đứng GẦN (trong AGGRO_RADIUS) thì quay
 * sang cắn người trước, xa quá thì bỏ qua và tiếp tục lao vào lõi.
 * Người chơi đặt gadget + bắn để giữ lõi qua đủ số đợt.
 *
 * • Trạng thái: idle → countdown → active → gap → ... → won/lost
 * • Monsters.update đọc CoreDefense.activeTarget() để đổi mục tiêu sang lõi.
 * • Nổ của quái (kamikaze/axit) gọi damageAt() qua bullet.js.
 * • Host mô phỏng; guest nhận snapshot (core + state) để vẽ/HUD.
 * ========================================================= */
window.CoreDefense = {
  state: 'idle', // idle | countdown | active | gap | won | lost
  wave: 0,
  total: 6,
  timer: 0,
  core: null,
  queue: [],
  spawnPoints: [],
  spawnT: 0,
  _respawnT: 0,

  reset() {
    this.state = 'idle';
    this.wave = 0;
    this.total = (Config.CORED && Config.CORED.WAVES) || 6;
    this.timer = 0;
    this.core = null;
    this.queue = [];
    this.spawnPoints = [];
    this.spawnT = 0;
    this._respawnT = 0;
    this.queueLeft = 0;
  },

  /* ── đặt lõi: cột gần giữa map, trên mặt đất, 3 ô phía trên trống ── */
  _placeCore() {
    const T = Level.T;
    const W = Level.cols, H = Level.rows;
    const C = Config.CORED;
    const mid = Math.floor(W / 2);
    const tryCol = (c) => {
      if (c < 2 || c >= W - 2) return null;
      for (let r = 3; r < H; r++) {
        if (!Level.isSolid(Level.tileAt(c, r))) continue;
        let free = true;
        for (let k = 1; k <= 3; k++) {
          if (Level.isSolid(Level.tileAt(c, r - k))) { free = false; break; }
        }
        if (!free) return null;
        const x = c * T + T / 2 - C.CORE_W / 2;
        const y = r * T - C.CORE_H;
        if (Level.rectOverlapsSolid(x, y, C.CORE_W, C.CORE_H)) return null;
        return { x, y };
      }
      return null;
    };
    for (let d = 0; d < W; d++) {
      const cols = d === 0 ? [mid] : [mid + d, mid - d];
      for (const c of cols) {
        const p = tryCol(c);
        if (p) return p;
      }
    }
    return { x: Level.spawn.x, y: Level.spawn.y - C.CORE_H };
  },

  /* ── bắt đầu trận giữ lõi ── */
  start(def) {
    this.reset();
    const C = Config.CORED;
    const pos = this._placeCore();
    this.core = {
      x: pos.x, y: pos.y, w: C.CORE_W, h: C.CORE_H,
      hp: C.CORE_HP, maxHp: C.CORE_HP,
      team: 'C', dead: false, hurtFlash: 0,
      takeDamage(dmg, srcX) { CoreDefense._hurt(dmg, srcX); },
    };
    const sp = def && def.spawns;
    this.spawnPoints = (sp && sp.A)
      ? [...sp.A, ...sp.B].map((s) => [s[0] + Level.offsetX, s[1]])
      : Config.WAVE.SPAWNS.map((s) => [s[0], s[1]]); // mặc định đã là toạ độ thế giới (như Wave)
    this.state = 'countdown';
    this.timer = C.COUNTDOWN;
    if (window.showToast) showToast('🛡️ GIỮ LÕI: quái lao vào lõi — đặt gadget + bắn giữ!');
    if (window.AudioFX) AudioFX._tone(300, 520, 0.3, 'triangle', 0.12);
  },

  /* lõi có đang là mục tiêu hợp lệ? (Monsters.update gọi) */
  activeTarget() {
    return (this.state === 'active' && this.core && !this.core.dead) ? this.core : null;
  },

  /* quái còn sống + quái chưa trồi */
  monstersLeft() {
    let n = Math.max(this.queue.length, this.queueLeft || 0);
    if (window.Monsters) for (const m of Monsters.list) if (!m.dead) n++;
    return n;
  },

  /* ── dựng hàng đợi theo đợt (càng sau càng đông/trâu) ── */
  _buildQueue() {
    const w = this.wave;
    const q = [];
    const crawlers = 4 + w * 2;
    for (let i = 0; i < crawlers; i++) q.push('crawler');
    if (w >= 2) for (let i = 0; i < w - 1; i++) q.push('brute');
    if (w >= 3) for (let i = 0; i < Math.floor(w / 2); i++) q.push('tank');
    if (w >= 2) for (let i = 0; i < Math.floor(w / 2); i++) q.push('kamikaze');
    if (w === this.total) q.push('elite_mini'); // đợt cuối: boss nhỏ
    // xáo trộn nhẹ để đội hình trồi không đoán trước
    for (let i = q.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = q[i]; q[i] = q[j]; q[j] = t;
    }
    return q;
  },

  _startWave() {
    this.wave++;
    if (this.wave > this.total) { this.state = 'won'; return; }
    this.queue = this._buildQueue();
    this.state = 'active';
    this.spawnT = 0;
    if (window.showToast) {
      showToast('🌊 ĐỢT ' + this.wave + '/' + this.total + ' — bảo vệ lõi!');
    }
    if (window.AudioFX) AudioFX._tone(240, 360, 0.25, 'sawtooth', 0.1);
  },

  _spawnOne() {
    if (!this.queue.length) return;
    const pts = this.spawnPoints.length ? this.spawnPoints : Config.WAVE.SPAWNS;
    const sp = pts[Math.floor(Math.random() * pts.length)] || [80, 640];
    const type = this.queue.shift();
    const opts = type === 'elite_mini' ? { affix: 'volatile' } : {};
    const m = window.Monsters ? Monsters.spawn(type, sp[0], sp[1], this.wave, 1, 1, opts) : null;
    if (m) m.coreMode = true;
  },

  /* ── sát thương lên lõi ── */
  _hurt(dmg, srcX) {
    const c = this.core;
    if (!c || c.dead || this.state === 'won' || this.state === 'lost') return;
    c.hp -= Math.max(1, dmg || 1);
    c.hurtFlash = 0.35;
    if (window.Particles) {
      Particles.sparks(c.x + c.w / 2, c.y + c.h / 2, 0, 8, '#ff6b6b');
      Particles.text(c.x + c.w / 2, c.y - 12, '-' + Math.round(dmg), '#ff6b6b', 12);
    }
    if (window.Camera) Camera.addShake(3);
    if (window.AudioFX) AudioFX._tone(140, 90, 0.12, 'sawtooth', 0.08);
    if (c.hp <= 0) {
      c.hp = 0;
      c.dead = true;
      this.state = 'lost';
      if (window.Particles) Particles.poof(c.x + c.w / 2, c.y + c.h / 2);
      if (window.showToast) showToast('💥 LÕI ĐÃ VỠ! Quái tràn qua — thử lại nhé!');
      if (window.AudioFX) AudioFX._tone(90, 50, 0.8, 'sawtooth', 0.2);
    }
  },

  /* vụ nổ của quái (kamikaze/axit) trong bán kính → trừ máu lõi */
  damageAt(x, y, radius, dmg) {
    const c = this.core;
    if (!c || c.dead || !(radius > 0)) return;
    const d = Math.hypot(
      Level.wrapDx(c.x + c.w / 2 - x),
      (c.y + c.h / 2) - y
    );
    if (d > radius) return;
    const mul = 1 - 0.45 * (d / radius); // càng gần tâm nổ càng đau
    this._hurt(Math.max(1, Math.round((dmg || 10) * mul)), x);
  },

  /* main.js gọi mỗi frame (host/chơi đơn) */
  update(dt) {
    if (this.state === 'idle' || this.state === 'won' || this.state === 'lost') return;
    const c = this.core;
    if (c) c.hurtFlash = Math.max(0, (c.hurtFlash || 0) - dt);

    /* người chơi gục → hồi sinh sau ít giây (giữ lõi không bị "chết đứng") */
    for (const p of (window.Player ? Player.list : [])) {
      if (!p) continue;
      if (p.dead || p.hp <= 0) {
        p._cdRespawnT = (p._cdRespawnT || 0) + dt;
        if (p._cdRespawnT >= Config.CORED.PLAYER_RESPAWN) {
          p._cdRespawnT = 0;
          Player.respawnAt(p, Level.spawn.x + (p.idx || 0) * 42, Level.spawn.y);
          p.hp = Math.ceil(p.maxHp * 0.6);
          p.iframe = 1.4;
          if (window.Particles) Particles.text(p.x + p.w / 2, p.y - 10, '↩️ HỒI SINH', '#7df3ff', 13);
        }
      } else p._cdRespawnT = 0;
    }

    if (this.state === 'countdown' || this.state === 'gap') {
      this.timer -= dt;
      if (this.timer <= 0) this._startWave();
      return;
    }

    if (this.state === 'active') {
      this.spawnT -= dt;
      if (this.queue.length && this.spawnT <= 0) {
        this._spawnOne();
        this.spawnT = Config.CORED.SPAWN_GAP;
      }
      if (this.queue.length === 0 && window.Monsters && Monsters.list.every((m) => m.dead)) {
        if (this.wave >= this.total) {
          this.state = 'won';
          if (window.showToast) showToast('🏆 LÕI AN TOÀN! Bạn đã giữ qua ' + this.total + ' đợt!');
          if (window.AudioFX) AudioFX._tone(520, 880, 0.5, 'triangle', 0.16);
        } else {
          this.state = 'gap';
          this.timer = Config.CORED.WAVE_GAP;
          if (window.showToast) showToast('✅ Dọn sạch đợt ' + this.wave + ' — chuẩn bị đợt kế!');
        }
      }
    }
  },

  /* ── VẼ lõi ── */
  draw(ctx, time) {
    const c = this.core;
    if (!c) return;
    const cx = c.x + c.w / 2;
    const cy = c.y + c.h / 2;
    const pulse = 0.5 + 0.5 * Math.sin(time * 3);
    const spin = time * 0.6;
    ctx.save();
    if (c.dead) ctx.globalAlpha = 0.4;

    /* hào quang lớn + cột sáng: dùng 'lighter' để lõi nổi bật trên nền tối */
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, 84 + pulse * 10);
    halo.addColorStop(0, c.dead ? 'rgba(255,90,90,0.30)' : 'rgba(180,250,255,0.42)');
    halo.addColorStop(0.45, c.dead ? 'rgba(255,90,90,0.10)' : 'rgba(125,243,255,0.16)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(cx, cy, 84 + pulse * 10, 0, Math.PI * 2); ctx.fill();

    /* cột sáng dọc phía trên lõi */
    const beam = ctx.createLinearGradient(0, c.y - 120, 0, cy);
    beam.addColorStop(0, 'rgba(125,243,255,0)');
    beam.addColorStop(1, 'rgba(125,243,255,' + (0.10 + pulse * 0.10).toFixed(3) + ')');
    ctx.fillStyle = beam;
    ctx.fillRect(cx - 16 - pulse * 4, c.y - 120, 32 + pulse * 8, c.h + 120);

    /* tia năng lượng xoay quanh lõi */
    ctx.strokeStyle = 'rgba(160,250,255,' + (0.20 + pulse * 0.22).toFixed(2) + ')';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const a = spin + i * Math.PI / 3;
      const r0 = 34 + pulse * 5, r1 = 50 + pulse * 8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';

    /* quầng sáng dưới chân */
    ctx.fillStyle = 'rgba(125,243,255,' + (0.06 + pulse * 0.06).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(cx, c.y + c.h, 46 + pulse * 6, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // đế
    ctx.fillStyle = '#0b1a2a';
    ctx.fillRect(c.x, c.y + c.h - 10, c.w, 10);
    ctx.fillStyle = '#1d3a52';
    ctx.fillRect(c.x + 4, c.y + c.h - 8, c.w - 8, 4);

    // pha lê
    const gem = c.dead ? '#ff6b6b' : (c.hurtFlash > 0 ? '#ff8a8a' : '#7df3ff');
    ctx.fillStyle = gem;
    ctx.beginPath();
    ctx.moveTo(cx, c.y + 4);
    ctx.lineTo(c.x + c.w - 8, cy);
    ctx.lineTo(cx, c.y + c.h - 12);
    ctx.lineTo(c.x + 8, cy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = c.dead ? '#ffb3b3' : '#dffbff';
    ctx.lineWidth = 2;
    ctx.stroke();

    // cạnh sáng bên trong pha lê
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, c.y + 12);
    ctx.lineTo(cx + c.w * 0.28, cy);
    ctx.stroke();

    // lõi sáng
    ctx.fillStyle = 'rgba(255,255,255,' + (0.55 + pulse * 0.35).toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(cx, cy, 7 + pulse * 2, 0, Math.PI * 2); ctx.fill();

    // thanh máu
    const bw = 100;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(cx - bw / 2, c.y - 16, bw, 6);
    ctx.fillStyle = c.hp / c.maxHp > 0.5 ? '#4ade80' : c.hp / c.maxHp > 0.25 ? '#facc15' : '#f43f5e';
    ctx.fillRect(cx - bw / 2, c.y - 16, bw * Math.max(0, c.hp / c.maxHp), 6);
    ctx.restore();
  },

  /* ── co-op snapshot ── */
  snap() {
    const c = this.core;
    return {
      state: this.state, wave: this.wave, total: this.total, timer: this.timer,
      queueLeft: this.queue.length,
      core: c ? {
        x: c.x, y: c.y, w: c.w, h: c.h,
        hp: c.hp, maxHp: c.maxHp, dead: !!c.dead, hurtFlash: c.hurtFlash || 0,
      } : null,
    };
  },
  applySnap(s) {
    if (!s) return;
    this.state = s.state || 'idle';
    this.wave = s.wave || 0;
    this.total = s.total || this.total;
    this.timer = s.timer || 0;
    this.queueLeft = s.queueLeft || 0;
    if (s.core) {
      if (!this.core) this.core = { team: 'C', takeDamage() {} };
      Object.assign(this.core, s.core);
    } else this.core = null;
  },

  shift(dx) {
    if (this.core && dx) this.core.x += dx;
    for (const sp of this.spawnPoints) sp[0] += dx;
  },
};
