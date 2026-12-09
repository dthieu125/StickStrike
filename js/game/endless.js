/* =========================================================
 * 🧱 MAP VÔ TẬN — ghép phòng (tính năng 10)
 *
 * Mỗi run sinh ra một dải phòng nối tiếp bằng CỬA:
 *   [hành lang] 🚪 [giếng] 🚪 [đấu trường] 🚪 [cầu treo] 🚪 …
 * · Cùng seed → cùng dãy phòng (chia sẻ mã END-XXXX).
 * · Đi qua cửa cuối dải → sinh DẢI KẾ TIẾP (vô tận), độ khó
 *   tăng theo số phòng (máu +12%/phòng, tốc +4%/phòng).
 * · Mỗi 5 phòng lưu CHECKPOINT (`ss_endless`) → chết vẫn vào lại
 *   đúng phòng đã qua.
 * · Map sinh ra là mapDef thường (rows/spawns/playerSpawn) nên
 *   `Level.load` dùng được y như map viết tay — xuất/nhập được.
 *
 * Chỉ HOST (hoặc chơi đơn) mô phỏng trận; guest nhận seed + batch
 * qua gói 'start'/'endless-next' rồi tự sinh lại y hệt.
 * ========================================================= */
window.Endless = {
  KEY: Config.ENDLESS.KEY,
  ROWS: 24,
  TYPES: ['hall', 'well', 'arena', 'bridge'],

  seed: 1,
  batch: 0,
  maxRoom: -1,       // phòng XA NHẤT đã vào (chỉ số toàn cục, 0-based)
  _def: null,
  _widths: [],
  _roomX: [],        // toạ độ px bắt đầu từng phòng (chưa cộng offsetX)
  _doorX: [],
  _cols: 0,

  /* ── seed / mã chia sẻ ── */
  randomSeed() {
    return (Math.floor(Math.random() * 0x7fffffff) ^ (Date.now() & 0x7fffffff)) >>> 0;
  },
  /* nhận số, "123", "END-XXXX" hoặc chuỗi bất kỳ → số 32-bit */
  seedNum(v) {
    if (typeof v === 'number' && isFinite(v)) return (v >>> 0) || 1;
    const s = String(v == null ? '' : v).trim();
    if (!s) return 0;
    const m = /^END-([0-9A-Z]+)$/i.exec(s);
    if (m) {
      const n = parseInt(m[1], 36);
      if (isFinite(n) && n > 0) return n >>> 0;
    }
    if (/^\d+$/.test(s)) {
      const n = parseInt(s, 10);
      if (isFinite(n) && n > 0) return n >>> 0;
    }
    /* chuỗi chữ → băm FNV-1a 32-bit (ổn định giữa các máy) */
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0) || 1;
  },
  code(seed) {
    return 'END-' + ((seed >>> 0) || 1).toString(36).toUpperCase();
  },

  /* dãy ngẫu nhiên RIÊNG cho từng (seed, batch, phòng) — không đụng Rng chung */
  _stream(seed, batch, i) {
    let s = (seed >>> 0) ^ Math.imul(batch + 1, 0x9e3779b1) ^ Math.imul(i + 1, 0x85ebca77);
    return Rng.mulberry32(s >>> 0);
  },

  /* ── vẽ phòng ── */
  _blank(w) {
    return Array.from({ length: this.ROWS }, () => Array(w).fill('.'));
  },
  _solid(g, x, y, w, h) {
    for (let r = y; r < y + h; r++) {
      if (r < 0 || r >= this.ROWS) continue;
      for (let c = x; c < x + w; c++) if (g[r] && c >= 0 && c < g[r].length) g[r][c] = '#';
    }
  },
  _grate(g, x, y, w) {
    if (y < 0 || y >= this.ROWS) return;
    for (let c = x; c < x + w; c++) if (g[y] && c >= 0 && c < g[y].length) g[y][c] = '-';
  },
  _breakable(g, x, y, w, h) {
    for (let r = y; r < y + h; r++) {
      if (r < 0 || r >= this.ROWS) continue;
      for (let c = x; c < x + w; c++) if (g[r] && c >= 0 && c < g[r].length) g[r][c] = 'x';
    }
  },

  /* 4 khuôn phòng — LUÔN có sàn liền + chừa lối đi hàng 18-21 ở 2 mép
   * (chỗ nối cửa) để không bao giờ bịt đường sang phòng bên. */
  _room(type, w, rng) {
    const g = this._blank(w);
    const F = this.ROWS - 2;           // hàng mặt sàn (22)
    this._solid(g, 0, F, w, 2);        // sàn liền mạch
    const type2 = type || this.TYPES[Math.floor(rng() * this.TYPES.length)];

    if (type2 === 'well') {
      /* 🏗️ GIẾNG: 2 thang bậc một chiều so le, giữa trống */
      for (let r = F - 3; r >= 6; r -= 3) {
        this._grate(g, 2, r, 5);
        this._grate(g, w - 7, r - 1 >= 6 ? r - 1 : r, 5);
      }
      this._solid(g, 2, F - 1, 2, 1);
      this._solid(g, w - 4, F - 1, 2, 1);
    } else if (type2 === 'arena') {
      /* 🏟️ ĐẤU TRƯỜNG: ụ cover 2 bên + bục giữa 4 ô có bậc 2 ô */
      const cx = Math.floor(w / 2);
      this._solid(g, 3, F - 2, 3, 2);
      this._solid(g, w - 6, F - 2, 3, 2);
      this._solid(g, cx - 5, F - 2, 3, 2);
      this._solid(g, cx + 2, F - 2, 3, 2);
      this._solid(g, cx - 2, F - 4, 4, 4);
      this._grate(g, cx - 6, 14, 12);
      this._breakable(g, w - 9, F - 2, 2, 2);
    } else if (type2 === 'bridge') {
      /* 🌉 CẦU TREO: cầu một chiều bắc ngang, 2 tháp bậc 3 ô hai bên */
      this._grate(g, 2, 16, w - 4);
      this._solid(g, 4, F - 3, 3, 3);
      this._solid(g, w - 7, F - 3, 3, 3);
      this._solid(g, Math.floor(w / 2), F - 2, 2, 2);
      this._breakable(g, 3, F - 2, 2, 2);
    } else {
      /* 🚪 HÀNH LANG: thùng hàng 2 ô hai mép + giàn ngắm trên cao */
      this._solid(g, 2, F - 2, 3, 2);
      this._solid(g, 5, F - 1, 2, 1);
      this._solid(g, w - 5, F - 2, 3, 2);
      this._solid(g, w - 7, F - 1, 2, 1);
      this._grate(g, 6, 17, w - 12);
      this._grate(g, Math.floor(w / 2) - 2, 13, 4);
      this._breakable(g, w - 10, F - 2, 2, 2);
    }
    /* 2 mép phòng: dọn sạch hàng 18-21 để cửa thông */
    for (let r = 18; r <= 21; r++) {
      for (const c of [0, 1, w - 2, w - 1]) if (g[r] && g[r][c] === '#') g[r][c] = '.';
    }
    return g;
  },

  /* ── SINH MAP ──
   * opts: { batch, startRoom, rooms }
   * → mapDef thường + mapDef.endless = { seed, batch, startRoom, doors... } */
  gen(seed, opts) {
    const E = Config.ENDLESS;
    const O = opts || {};
    seed = (typeof seed === 'number' && isFinite(seed) && seed) ? (seed >>> 0) : this.randomSeed();
    const batch = Math.max(0, O.batch | 0 || 0);
    const total = Math.max(1, (O.rooms | 0) || E.ROOMS);
    const startRoom = Math.max(0, Math.min(total - 1, (O.startRoom | 0) || 0));

    const grids = [], widths = [];
    for (let i = 0; i < total; i++) {
      const rng = this._stream(seed, batch, i);
      const w = E.MIN_W + Math.floor(rng() * (E.MAX_W - E.MIN_W + 1));
      const type = i === 0 ? 'hall' : this.TYPES[Math.floor(rng() * this.TYPES.length)];
      grids.push(this._room(type, w, rng));
      widths.push(w);
    }

    /* nối phòng: chèn 1 cột TƯỜNG CỬA giữa 2 phòng — hàng 0-17 đặc,
     * hàng 18-21 TRỐNG (cửa cao 4 ô = 128px), hàng 22-23 là sàn. */
    const rows = Array.from({ length: this.ROWS }, () => '');
    const roomX = [];
    for (let i = 0; i < grids.length; i++) {
      roomX.push(rows[0].length);
      for (let r = 0; r < this.ROWS; r++) rows[r] += grids[i][r].join('');
      if (i < grids.length - 1) {
        for (let r = 0; r < this.ROWS; r++) {
          rows[r] += (r >= 18 && r <= 21) ? '.' : (r >= 22 ? '#' : '#');
        }
      }
    }
    const cols = rows[0].length;
    const T = Config.TILE || 32;
    const doorX = [];
    for (let i = 0; i < grids.length - 1; i++) {
      doorX.push((roomX[i] + widths[i]) * T);
    }

    /* điểm trồi quái: rải đều từng phòng ngay trên sàn */
    const floorY = (this.ROWS - 2) * T;
    const A = [], B = [];
    const glows = [];
    for (let i = 0; i < total; i++) {
      const x0 = roomX[i] * T, wpx = widths[i] * T;
      for (const f of [0.25, 0.5, 0.75]) {
        (i % 2 ? B : A).push([Math.round(x0 + wpx * f), floorY]);
      }
      glows.push({
        x: Math.round(x0 + wpx / 2), y: 20 * T, r: 72,
        color: ['80,200,255', '255,180,80', '180,120,255', '80,255,160'][i % 4],
      });
    }

    const spX = roomX[startRoom] * T + 2 * T;
    const def = {
      id: 'endless',
      name: '🧱 Vô tận · ' + this.code(seed) + ' · phòng ' + (batch * total + startRoom + 1),
      mode: 'wave',
      rows,
      glows,
      spawns: { A, B },
      playerSpawn: { x: spX, y: floorY - 52 },
      endless: {
        seed, batch, startRoom, rooms: total,
        widths, roomX, doors: doorX, cols, rows: this.ROWS,
        checkpoints: E.CHECKPOINT,
      },
    };
    return def;
  },

  /* nạp thông tin map vừa sinh vào module (dùng cho roomAt / tick / nextBatch) */
  _use(def) {
    const m = (def && def.endless) || null;
    if (!m) return false;
    this._def = def;
    this._widths = m.widths || [];
    this._roomX = m.roomX || [];
    this._doorX = m.doors || [];
    this._cols = m.cols || 0;
    this.seed = m.seed >>> 0;
    this.batch = m.batch | 0;
    return true;
  },

  /* bắt đầu run (hoặc vào lại checkpoint): đặt mốc phòng hiện tại */
  begin(seed, opts) {
    const E = Config.ENDLESS;
    const O = opts || {};
    this.seed = (seed >>> 0) || 1;
    this.batch = Math.max(0, O.batch | 0 || 0);
    const startRoom = Math.max(0, Math.min(E.ROOMS - 1, O.startRoom | 0 || 0));
    this.maxRoom = this.batch * E.ROOMS + startRoom - 1;
    if (O.def) this._use(O.def);
  },

  /* x (px, CHƯA cộng Level.offsetX) → chỉ số phòng cục bộ */
  roomAt(x) {
    if (!this._roomX.length) return 0;
    const T = Config.TILE || 32;
    const px = Math.max(0, x || 0);
    for (let i = this._roomX.length - 1; i >= 0; i--) {
      if (px >= this._roomX[i] * T) return i;
    }
    return 0;
  },
  /* số phòng hiển thị (1-based) tại x */
  roomNumAt(x) {
    return this.batch * this._widths.length + this.roomAt(x) + 1;
  },

  /* vào phòng mới → cập nhật kỷ lục + checkpoint mỗi 5 phòng */
  tick(x, silent) {
    const local = this.roomAt(x);
    const g = this.batch * (this._widths.length || Config.ENDLESS.ROOMS) + local;
    const num = g + 1;
    if (g <= this.maxRoom) return { room: num, newRoom: false, checkpoint: false };
    this.maxRoom = g;
    const E = Config.ENDLESS;
    let checkpoint = false;
    if (num % E.CHECKPOINT === 0) {
      this._saveCheckpoint(g);
      checkpoint = true;
    }
    this._saveBest(num);
    if (!silent && window.showToast) {
      showToast('🧱 PHÒNG ' + num + (checkpoint ? ' — 💾 ĐÃ LƯU CHECKPOINT!' : ' — độ khó tăng dần'));
    }
    if (!silent && window.AudioFX) AudioFX._tone(checkpoint ? 520 : 340, checkpoint ? 900 : 460, 0.25, 'triangle', 0.1);
    return { room: num, newRoom: true, checkpoint };
  },

  /* hệ số quái theo phòng đã vào (bắt đầu từ 1) */
  mult() {
    const E = Config.ENDLESS;
    const n = Math.max(0, this.maxRoom);
    return {
      hp: Math.min(E.MAX_HP, 1 + n * E.HP_PER_ROOM),
      speed: Math.min(E.MAX_SPEED, 1 + n * E.SPEED_PER_ROOM),
    };
  },

  /* đã tới cửa cuối dải chưa → sinh dải kế tiếp */
  needsNext(x) {
    const def = this._def;
    if (!def || !def.endless) return false;
    const T = Config.TILE || 32;
    return x >= def.endless.cols * T - 3 * T;
  },

  /* sinh dải phòng kế tiếp (vô tận) */
  nextBatch() {
    const E = Config.ENDLESS;
    this.batch++;
    const def = this.gen(this.seed, { batch: this.batch, startRoom: 0 });
    this._use(def);
    this.maxRoom = this.batch * E.ROOMS - 1;
    return def;
  },

  /* ── lưu / đọc checkpoint + kỷ lục ── */
  _store() {
    try {
      const o = Save.getJSON(this.KEY, {});
      return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
    } catch (e) { return {}; }
  },
  _write(o) {
    try { Save.setJSON(this.KEY, o); } catch (e) { /* bỏ qua */ }
  },
  checkpoint() {
    const c = this._store().cp;
    if (!c || typeof c !== 'object') return null;
    if (typeof c.seed !== 'number' || !isFinite(c.seed) || c.seed <= 0) return null;
    const room = Math.max(0, c.room | 0 || 0);
    return { seed: c.seed >>> 0, batch: Math.max(0, c.batch | 0 || 0), room, at: c.at || 0 };
  },
  _saveCheckpoint(g) {
    const E = Config.ENDLESS;
    const per = this._widths.length || E.ROOMS;
    const o = this._store();
    o.cp = {
      seed: this.seed, batch: Math.floor(g / per), room: g, at: Date.now(),
    };
    this._write(o);
  },
  clearCheckpoint() {
    const o = this._store();
    delete o.cp;
    this._write(o);
  },
  best() {
    const b = this._store().best;
    if (!b || typeof b !== 'object') return null;
    const room = Math.max(0, b.room | 0 || 0);
    if (!room) return null;
    return { room, seed: b.seed >>> 0, code: this.code(b.seed || 1) };
  },
  _saveBest(roomNum) {
    const o = this._store();
    const b = o.best;
    if (b && typeof b === 'object' && (b.room | 0 || 0) >= roomNum) return;
    o.best = { room: roomNum, seed: this.seed, at: Date.now() };
    this._write(o);
  },
};
