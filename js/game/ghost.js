/* =========================================================
 * GHOST — 👻 BÓNG MA KỶ LỤC (C6)
 *
 * Ghi lại đường đi + trạng thái của NGƯỜI CHƠI trong trận SINH TỒN
 * (mẫu ~6,7 lần/giây), lưu bản TỐT NHẤT theo từng map vào `ss_ghost`.
 * Trận sau, một "bóng ma" trong suốt chạy lại đúng đường đó để đua.
 *
 * • Chỉ ghi khi: chế độ wave · không phải máy guest · bật trong menu.
 * • Mẫu lưu toạ độ GỐC của map (trừ `Level.offsetX`) → đổi cỡ cửa sổ
 *   hay mở máy khác vẫn khớp; lúc vẽ mới cộng offset hiện tại.
 * • Bản tốt hơn = điểm cao hơn → wave cao hơn → sống lâu hơn.
 * • Chia sẻ với bạn bè bằng mã `SSG1:` + JSON đã encodeURIComponent.
 * • Không đụng save cũ: chỉ thêm khoá mới `ss_ghost` / `ss_ghostOn`.
 * ========================================================= */
window.Ghost = {
  KEY: 'ss_ghost',        // { v, best: { [mapId]: record } }
  ON_KEY: 'ss_ghostOn',   // '1' | '0' — bật/tắt bóng ma

  enabled: true,
  rec: null,              // bản đang ghi
  best: null,             // bản tốt nhất của map đang chơi (để vẽ)
  mapId: null,
  playT: 0,               // đồng hồ phát lại
  lastResult: null,       // { saved, wave, score, bestWave, bestScore }

  /* ── nạp cấu hình bật/tắt lúc khởi động ── */
  init() {
    const v = window.Save ? Save.get(this.ON_KEY, null) : null;
    this.enabled = (v === null) ? true : (v === '1' || v === 'true');
    this.rec = null; this.best = null; this.playT = 0; this.lastResult = null;
    return this.enabled;
  },

  /* ── đọc/ghi toàn bộ kho ── */
  _loadAll() {
    const d = window.Save ? Save.getJSON(this.KEY, null) : null;
    if (!d || typeof d !== 'object' || !d.best || typeof d.best !== 'object') {
      return { v: 1, best: {} };
    }
    return d;
  },
  _saveAll(d) {
    if (window.Save) Save.setJSON(this.KEY, d);
  },

  /* một bản ghi hợp lệ? (chống dữ liệu hỏng / mã lạ) */
  _validRec(r) {
    if (!r || typeof r !== 'object') return false;
    if (typeof r.map !== 'string' || !r.map) return false;
    if (typeof r.seed !== 'number' || !isFinite(r.seed)) return false;
    if (typeof r.score !== 'number' || typeof r.wave !== 'number') return false;
    if (!Array.isArray(r.samples) || !r.samples.length) return false;
    if (r.samples.length > 20000) return false;
    for (const s of r.samples) {
      if (!Array.isArray(s) || s.length < 13 || !isFinite(s[0]) || !isFinite(s[1]) || !isFinite(s[2])) return false;
    }
    return true;
  },

  bestFor(mapId) {
    const d = this._loadAll();
    const r = d.best[mapId];
    return this._validRec(r) ? r : null;
  },

  /* bản mới có tốt hơn bản cũ? điểm → wave → thời gian sống */
  _better(a, b) {
    if (!b) return true;
    if ((a.score | 0) !== (b.score | 0)) return (a.score | 0) > (b.score | 0);
    if ((a.wave | 0) !== (b.wave | 0)) return (a.wave | 0) > (b.wave | 0);
    return (a.t || 0) > (b.t || 0);
  },

  /* ── bắt đầu ghi (Wave.start gọi) ── */
  start(mapId, seed) {
    this.lastResult = null;
    this.rec = null;
    this.playT = 0;
    this.mapId = String(mapId || 'deck');
    this.best = this.bestFor(this.mapId);
    if (!this.enabled) return false;
    // máy guest chỉ vẽ theo snapshot — không tự ghi bóng ma
    if (window.Net && Net.mode === 'guest') return false;
    const s = Number.isFinite(seed) ? seed : 0;
    this.rec = {
      v: 1, map: this.mapId, seed: s, t: 0, nextT: 0,
      samples: [], score: 0, wave: 0, ended: false,
    };
    this._push(true);
    return true;
  },

  /* ghi 1 mẫu (nếu đã tới nhịp) — toạ độ GỐC, trừ offset hiện tại */
  _push(force) {
    const r = this.rec;
    if (!r || r.ended) return;
    if (!force && r.t < r.nextT) return;
    const p = window.Player && Player.obj;
    if (!p) return;
    if (r.samples.length >= ((window.Config && Config.GHOST && Config.GHOST.MAX_SAMPLES) || 4000)) return;
    const off = (window.Level && Level.offsetX) || 0;
    r.samples.push([
      Math.round(r.t * 100) / 100,
      Math.round(p.x + p.w / 2 - off),
      Math.round(p.y + p.h),
      p.facing | 0,
      Math.round((p.runPhase || 0) * 100) / 100,
      Math.abs(p.vx || 0) > 15 ? 1 : 0,
      p.onGround ? 1 : 0,
      p.crouch ? 1 : 0,
      p.prone ? 1 : 0,
      p.wi | 0,
      Math.round(p.hp),
      r.wave | 0,
      Math.round(r.score),
    ]);
    const G = (window.Config && Config.GHOST) || {};
    r.nextT = r.t + (G.SAMPLE_DT || 0.15);
  },

  /* ── mỗi frame (main.js gọi ở chế độ wave) ── */
  update(dt, wave) {
    // phát lại bóng ma tốt nhất
    if (this.best) this.playT += dt;
    const r = this.rec;
    if (!r || r.ended) return;
    r.t += dt;
    if (wave) {
      r.wave = wave.num | 0;
      r.score = wave.score | 0;
    }
    const G = (window.Config && Config.GHOST) || {};
    if (r.t >= (G.MAX_T || 600) ||
      r.samples.length >= (G.MAX_SAMPLES || 4000)) {
      this.stop(wave);
      return;
    }
    this._push(false);
  },

  /* ── kết thúc ghi: lưu nếu tốt hơn bản cũ ── */
  stop(wave) {
    const r = this.rec;
    if (!r || r.ended) return false;
    r.ended = true;
    if (wave) {
      r.wave = wave.num | 0;
      r.score = wave.score | 0;
    }
    this._push(true);
    const old = this.bestFor(r.map);
    let saved = false;
    if (r.samples.length > 1 && this._better(r, old)) {
      const d = this._loadAll();
      d.v = 1;
      d.best[r.map] = r;
      this._saveAll(d);
      this.best = r;
      saved = true;
    }
    this.lastResult = {
      saved,
      map: r.map,
      wave: r.wave | 0,
      score: r.score | 0,
      bestWave: (this.best || old || {}).wave | 0,
      bestScore: (this.best || old || {}).score | 0,
    };
    this.rec = null;
    return saved;
  },

  /* dừng ghi KHÔNG lưu (đổi map / về menu / vào chế độ khác) */
  reset() {
    this.rec = null;
    this.best = null;
    this.mapId = null;
    this.playT = 0;
    this.lastResult = null;
  },

  /* ── bật/tắt (menu) ── */
  toggle(on) {
    this.enabled = (on === undefined) ? !this.enabled : !!on;
    if (window.Save) Save.set(this.ON_KEY, this.enabled ? '1' : '0');
    if (!this.enabled) this.rec = null;
    return this.enabled;
  },

  /* ── giải mã 1 mẫu ── */
  _decode(s) {
    return {
      t: s[0], x: s[1], y: s[2], facing: s[3] || 1, runPhase: s[4] || 0,
      moving: !!s[5], onGround: !!s[6], crouch: !!s[7], prone: !!s[8],
      wi: s[9] | 0, hp: s[10], wave: s[11] | 0, score: s[12] | 0,
    };
  },

  /* ── lấy mẫu tại thời điểm t (nội suy, xử lý map vòng tròn) ── */
  sampleAt(t) {
    const arr = this.best && this.best.samples;
    if (!arr || !arr.length) return null;
    if (t <= arr[0][0]) return this._decode(arr[0]);
    const last = arr[arr.length - 1];
    if (t >= last[0]) return this._decode(last);
    let lo = 0, hi = arr.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (arr[mid][0] <= t) lo = mid; else hi = mid;
    }
    const a = arr[lo], b = arr[hi];
    const f = (t - a[0]) / Math.max(0.0001, b[0] - a[0]);
    const W = (window.Level && Level.baseCols && Level.T) ? Level.baseCols * Level.T : 0;
    let dx = b[1] - a[1];
    if (W && Math.abs(dx) > W / 2) dx -= Math.sign(dx) * W;
    let x = a[1] + dx * f;
    if (W) { while (x < 0) x += W; while (x >= W) x -= W; }
    const near = f < 0.5 ? a : b;
    return {
      t,
      x,
      y: a[2] + (b[2] - a[2]) * f,
      facing: near[3] || 1,
      runPhase: a[4] + (b[4] - a[4]) * f,
      moving: !!near[5], onGround: !!near[6], crouch: !!near[7], prone: !!near[8],
      wi: near[9] | 0,
      hp: Math.round(a[10] + (b[10] - a[10]) * f),
      wave: near[11] | 0,
      score: near[12] | 0,
    };
  },

  /* ── vẽ bóng ma (gọi trong render, sau khi camera áp) ── */
  draw(ctx, time) {
    if (!this.enabled || !this.best) return;
    if (window.Net && Net.mode === 'guest') return; // guest không mô phỏng
    if (!window.Wave || Wave.state === 'idle') return; // chỉ chế độ SINH TỒN
    const s = this.sampleAt(this.playT);
    if (!s || !window.drawStickman) return;
    const off = (window.Level && Level.offsetX) || 0;
    const x = s.x + off;
    drawStickman(ctx, {
      cx: x, feetY: s.y, h: 48,
      facing: s.facing, runPhase: s.runPhase,
      moving: s.moving, onGround: s.onGround, crouch: s.crouch,
      prone: s.prone,
      color: 'rgba(125,243,255,0.42)',
      visor: true, glow: false, hat: null, aimAngle: null,
      gun: (window.Weapons && Weapons.list) ? Weapons.list[s.wi] : null,
      gunKick: 0,
    });
    // nhãn nhỏ trên đầu — nhấp nháy nhẹ để dễ nhận ra
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(125,243,255,' + (0.55 + 0.25 * Math.sin(time * 4)).toFixed(2) + ')';
    ctx.fillText('👻 KỶ LỤC', x, s.y - 54);
    ctx.restore();
  },

  /* ── HUD: bóng ma đang ở đâu so với mình ── */
  hudInfo() {
    if (!this.enabled || !this.best) return null;
    const s = this.sampleAt(this.playT);
    if (!s) return null;
    const live = (window.Wave ? Wave.score : 0) | 0;
    const d = live - (s.score | 0);
    return {
      wave: s.wave | 0,
      score: s.score | 0,
      bestWave: this.best.wave | 0,
      bestScore: this.best.score | 0,
      delta: d,
      text: '👻 BÓNG MA: Wave ' + (s.wave | 0) + ' · ' + (s.score | 0) + ' điểm · ' +
        (d > 0 ? 'HƠN ' + d : d < 0 ? 'KÉM ' + (-d) : 'NGANG'),
    };
  },

  /* ── nhãn cho nút menu ── */
  label(mapId) {
    const r = this.bestFor(mapId || this.mapId || (window.Game && Game._waveMap) || 'deck');
    if (!r) return 'chưa có bóng ma';
    return 'Wave ' + (r.wave | 0) + ' · ' + (r.score | 0) + ' điểm · ' + Math.round(r.t || 0) + 's';
  },

  /* ── 📤 mã chia sẻ cho bạn bè ── */
  shareCode(mapId) {
    const r = this.bestFor(mapId || this.mapId || (window.Game && Game._waveMap) || 'deck');
    if (!r) return '';
    try {
      return 'SSG1:' + encodeURIComponent(JSON.stringify({
        v: 1, map: r.map, seed: r.seed, score: r.score, wave: r.wave, t: r.t,
        samples: r.samples,
      }));
    } catch (e) { return ''; }
  },

  /* ── 📥 nhập mã bạn bè gửi ── */
  importShare(code) {
    if (typeof code !== 'string') return { ok: false, msg: '❌ Mã bóng ma không hợp lệ' };
    const s = code.trim();
    if (s.indexOf('SSG1:') !== 0) return { ok: false, msg: '❌ Mã phải bắt đầu bằng SSG1:' };
    let r;
    try { r = JSON.parse(decodeURIComponent(s.slice(5))); }
    catch (e) { return { ok: false, msg: '❌ Mã bóng ma bị hỏng' }; }
    if (!this._validRec(r)) return { ok: false, msg: '❌ Mã bóng ma không đúng định dạng' };
    // chuẩn hoá + chặn map id lạ (không cho ghi bậy khoá object)
    r.map = String(r.map);
    if (!/^[A-Za-z0-9_-]{1,60}$/.test(r.map)) return { ok: false, msg: '❌ Tên map trong mã không hợp lệ' };
    const d = this._loadAll();
    d.v = 1;
    d.best[r.map] = r;
    this._saveAll(d);
    if (this.mapId === r.map) { this.best = r; this.playT = 0; }
    return {
      ok: true,
      msg: '📥 Đã nhập bóng ma "' + r.map + '": Wave ' + (r.wave | 0) + ' · ' + (r.score | 0) + ' điểm',
    };
  },
};
