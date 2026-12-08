/* =========================================================
 * 🎛️ CHẠY TÙY CHỈNH (tính năng 6)
 * • Mutator: máu quái ×0.5–2, tốc quái ×0.5–2, không gadget,
 *   boss sớm, súng lục only. Điểm cuối trận × hệ số khó.
 * • Seed nhập tay (số = seed; chữ = băm thành số) → tái lập được.
 * • Lưu `ss_custom`; bảng xếp hạng riêng theo hash mutator qua
 *   `GET/POST /api/scores` của server.js.
 * ========================================================= */
window.CustomRun = {
  _opts: null,

  cfg() { return (window.Config && Config.CUSTOM) || {}; },

  defaults() {
    return {
      hpMul: 1, speedMul: 1,
      noGadgets: false, bossEarly: false, pistolOnly: false,
      seed: '', name: 'BẠN',
    };
  },

  _clampNum(v, min, max) {
    if (v === null || v === undefined || v === '') return 1;
    v = Number(v);
    if (!isFinite(v)) return 1;
    return Math.max(min, Math.min(max, Math.round(v * 10) / 10));
  },

  /* chuẩn hoá dữ liệu từ localStorage / form — chống số rác, chữ lạ */
  validate(raw) {
    const C = this.cfg(), d = this.defaults();
    const o = Object.assign({}, d, (raw && typeof raw === 'object') ? raw : {});
    o.hpMul = this._clampNum(o.hpMul, C.HP_MIN || 0.5, C.HP_MAX || 2);
    o.speedMul = this._clampNum(o.speedMul, C.SPEED_MIN || 0.5, C.SPEED_MAX || 2);
    o.noGadgets = o.noGadgets === true;
    o.bossEarly = o.bossEarly === true;
    o.pistolOnly = o.pistolOnly === true;
    o.seed = String(o.seed == null ? '' : o.seed).replace(/[^\w \-]/g, '').trim()
      .slice(0, (C.SEED_MAX || 24));
    o.name = String(o.name == null ? '' : o.name).replace(/[\u0000-\u001f<>]/g, '').trim()
      .slice(0, 14) || 'BẠN';
    return o;
  },

  load() {
    let raw = null;
    try { raw = window.Save ? Save.getJSON(this.cfg().KEY || 'ss_custom', null) : null; }
    catch (e) { raw = null; }
    return this.validate(raw);
  },

  save(opts) {
    const o = this.validate(opts);
    this._opts = o;
    try { if (window.Save) Save.setJSON(this.cfg().KEY || 'ss_custom', o); }
    catch (e) { /* localStorage hỏng → vẫn chơi được trận này */ }
    return o;
  },

  /* tuỳ chọn đang dùng (trận đang chạy hoặc bản đã lưu gần nhất) */
  current() {
    return this._opts || this.load();
  },

  begin(opts) {
    this._opts = this.save(opts);
    return this._opts;
  },

  /* trận hiện tại có phải custom? (main.js gán Game._customRun) */
  active() { return !!(window.Game && Game._customRun); },
  runOpts() { return (window.Game && Game._customRun) || this.current(); },
  pistolOnly() { return this.active() && !!this.runOpts().pistolOnly; },
  blocksGadgets() { return this.active() && !!this.runOpts().noGadgets; },

  /* hệ số điểm — càng khó càng cao, tối thiểu 0.5 */
  scoreMul(opts) {
    const o = this.validate(opts || this.current());
    const C = this.cfg(), W = C.W || {};
    let m = 1;
    m += (o.hpMul - 1) * (W.HP || 0.35);
    m += (o.speedMul - 1) * (W.SPEED || 0.30);
    if (o.noGadgets) m += W.NO_GADGET || 0.15;
    if (o.bossEarly) m += W.BOSS_EARLY || 0.25;
    if (o.pistolOnly) m += W.PISTOL || 0.15;
    return Math.max(0.5, Math.round(m * 100) / 100);
  },

  finalScore(score, opts) {
    return Math.round((Number(score) || 0) * this.scoreMul(opts));
  },

  /* băm chuỗi 32-bit (FNV-1a) — seed chữ → số ổn định */
  hashStr(str) {
    let h = 0x811c9dc5;
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  },

  /* seed nhập tay: số → giữ nguyên; chữ → băm; rỗng → 0 (random) */
  seedNum(opts) {
    const s = this.validate(opts || this.current()).seed;
    if (!s) return 0;
    if (/^\d+$/.test(s)) {
      const n = Number(s) % 4294967295;
      return n > 0 ? n : 1;
    }
    return this.hashStr('custom|' + s) || 1;
  },

  /* bảng xếp hạng riêng theo tổ hợp mutator (không gồm tên/seed) */
  boardKey(opts) {
    const o = this.validate(opts || this.current());
    const sig = [
      o.hpMul.toFixed(1), o.speedMul.toFixed(1),
      o.noGadgets ? 1 : 0, o.bossEarly ? 1 : 0, o.pistolOnly ? 1 : 0,
    ].join('|');
    return 'custom-' + this.hashStr(sig).toString(36);
  },

  summary(opts) {
    const o = this.validate(opts || this.current());
    const bits = [];
    if (o.hpMul !== 1) bits.push('❤️×' + o.hpMul.toFixed(1));
    if (o.speedMul !== 1) bits.push('🏃×' + o.speedMul.toFixed(1));
    if (o.noGadgets) bits.push('🚫 gadget');
    if (o.bossEarly) bits.push('👑 boss sớm');
    if (o.pistolOnly) bits.push('🔫 lục only');
    if (o.seed) bits.push('🎲 ' + o.seed);
    return bits.length ? bits.join(' · ') : 'mặc định';
  },

  /* gửi điểm lên server (lỗi mạng → im lặng, không phá màn kết thúc) */
  async submit(wave, score, opts) {
    const o = this.validate(opts || this.current());
    if (typeof fetch !== 'function') return null;
    try {
      const r = await fetch('/api/scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          board: this.boardKey(o), name: o.name,
          wave: Math.max(0, Math.round(wave)), score: Math.max(0, Math.round(score)),
        }),
      });
      if (!r.ok) return null;
      return await r.json();
    } catch (e) { return null; }
  },

  async top(opts) {
    if (typeof fetch !== 'function') return null;
    try {
      const r = await fetch('/api/scores?board=' + encodeURIComponent(this.boardKey(opts)));
      if (!r.ok) return null;
      return await r.json();
    } catch (e) { return null; }
  },

  _esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },

  /* đổ top 20 vào 1 ô DOM; server tắt → ghi chú offline */
  async renderBoard(el, opts) {
    if (!el) return;
    el.innerHTML = '<p class="market-note">⏳ Đang tải bảng xếp hạng…</p>';
    const d = await this.top(opts || this.runOpts());
    if (!el.isConnected && el.parentNode == null) return;
    if (!d || !Array.isArray(d.top)) {
      el.innerHTML = '<p class="market-note">🏆 Bảng server chưa bật — chạy <b>node server.js</b> để lưu điểm.</p>';
      return;
    }
    if (!d.top.length) {
      el.innerHTML = '<p class="market-note">🏆 Chưa ai lọt bảng này — bạn là người đầu tiên!</p>';
      return;
    }
    el.innerHTML = '<div class="score-title">🏆 TOP ' + d.top.length + ' — ' + this._esc(this.summary(opts)) + '</div>' +
      d.top.map((r, i) => '<div class="score-row' + (i < 3 ? ' top' : '') + '">' +
        '<span class="sr-rank">#' + (i + 1) + '</span>' +
        '<span class="sr-name">' + this._esc(r.name) + '</span>' +
        '<span class="sr-wave">Wave ' + r.wave + '</span>' +
        '<span class="sr-score">' + r.score + ' điểm</span>' +
      '</div>').join('');
  },
};
