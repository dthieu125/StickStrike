/* =========================================================
 * LEVEL — nạp & vẽ bản đồ tilemap
 * Nạp từ Maps (dạng chữ hoặc sinh bằng code), kèm:
 *   • Lớp VẾT MÁU vẽ đè lên tường (bám theo map, tự xoá khi đổi map)
 *   • Điểm phát sáng trang trí (lò phản ứng...)
 *   • An toàn: dòng nào lệch độ dài tự động đắp cho đủ
 * ========================================================= */
window.Level = {
  T: window.Config.TILE,
  tiles: [],
  rows: 0, cols: 0, pxW: 0, pxH: 0,
  spawn: { x: 100, y: 100 },
  glows: [],
  stains: null,        // canvas vết máu/bám dính
  _tileLayer: null,    // canvas TĨNH: toàn bộ tường/bậc vẽ sẵn 1 lần (B5)
  _glowGrads: null,    // gradient hào quang — tạo 1 lần/khung hình thay vì mỗi frame
  _glowCtx: null,      // ctx đã tạo gradient hào quang
  _nebGrads: null,     // gradient tinh vân nền
  _planetGrad: null,   // gradient hành tinh nền
  _gradCtx: null,      // canvas ctx đã tạo gradient — đổi ctx thì dựng lại (an toàn)
  _stars: null,        // vị trí/độ sáng sao — tính 1 lần, không gọi Rng mỗi frame
  camX: 0, camY: 0,    // main.js gán mỗi frame (cho thị sai nền)

  /* ── 🧱 TƯỜNG PHÁ ĐƯỢC (C2) ──
   * tileHp: { 'row:baseCol': máu còn lại } — khoá theo cột GỐC nên map nới
   *         hai bên vẫn dùng chung 1 ô (cột đắp là bản sao của cột mép).
   * baseTiles gốc bị đục lỗ luôn → refit/đổi khung nhìn không mọc lại. */
  tileHp: null,
  brokenTiles: null,   // 🧱 ô đã vỡ hẳn { 'row:baseCol': 1 } — đồng bộ co-op
  gravZones: [],       // 🌀 vùng không trọng lực (px, đã cộng offsetX)
  gravT: 0,            // > 0 = đang mất trọng lực
  /* ── 🪟 NỚI MAP THEO KHUNG NHÌN ──
   * Bản gốc (baseTiles) giữ nguyên. Khi khung nhìn rộng hơn map, hai bên
   * được đắp thêm cột bằng cách LẶP LẠI ô ở mép (cột 0 / cột cuối) —
   * sàn tiếp tục, kệ/khoang kéo dài nên không lộ khoảng trống.
   * Map vẫn vòng tròn: mọi toạ độ (spawn, glows, hazard, cây...) đều dời
   * +offsetX / +colOffset nên vẫn khớp tuyệt đối. */
  baseDef: null,       // mapDef gốc — refit() dùng lại
  baseTiles: null, baseRows: 0, baseCols: 0, basePxW: 0, basePxH: 0,
  baseGlows: [],
  baseSpawn: { x: 100, y: 100 },
  padL: 0, padR: 0, offsetX: 0, colOffset: 0,
  viewW: 0,            // bề rộng khung nhìn px đã áp (main.js ghi)

  load(def, viewW) {
    let rows = def.rows || def.build();

    // An toàn: đắp dòng ngắn cho đủ độ dài lớn nhất
    const maxLen = Math.max(...rows.map((r) => r.length));
    rows = rows.map((r) => r + '.'.repeat(maxLen - r.length));

    /* 🧱 mapDef.breakables: [[col,row,w,h], ...] → tô ô 'x' (dùng cho map
     * viết tay như deck, khỏi phải sửa từng chuỗi). */
    if (def.breakables) {
      for (const b of def.breakables) {
        const [bx, by, bw, bh] = b;
        for (let r = by; r < by + (bh || 1); r++) {
          if (r < 0 || r >= rows.length) continue;
          let line = rows[r];
          for (let c = bx; c < bx + (bw || 1); c++) {
            if (c < 0 || c >= line.length) continue;
            line = line.slice(0, c) + 'x' + line.slice(c + 1);
          }
          rows[r] = line;
        }
      }
    }

    this.baseDef = def;
    this.baseTiles = rows.slice();
    this.baseRows = rows.length;
    this.baseCols = maxLen;
    this.basePxW = maxLen * this.T;
    this.basePxH = rows.length * this.T;
    this.baseGlows = (def.glows || []).slice();

    // điểm xuất phát GỐC (trước khi nới map) — ưu tiên 'P' trong map chữ
    let sp = { x: 100, y: 100 };
    for (let r = 0; r < rows.length; r++) {
      const c = rows[r].indexOf('P');
      if (c !== -1) { sp = { x: c * this.T, y: r * this.T }; break; }
    }
    if (def.playerSpawn) sp = { x: def.playerSpawn.x, y: def.playerSpawn.y };
    // map DM không có 'P'/playerSpawn (chơi SINH TỔN trên map DM) → dùng điểm spawn đội A
    else if (def.spawns && def.spawns.A && def.spawns.A[0]) {
      sp = { x: def.spawns.A[0][0], y: def.spawns.A[0][1] };
    }
    this.baseSpawn = sp;

    this.stains = null;
    this.tileHp = {};      // 🧱 máu tường phá được — map mới = lành lại
    this.brokenTiles = {};
    this._tileSig = null;
    this.gravT = 0;
    this._rebuild(viewW || 0, 0);
  },

  /* 🪟 Đổi khung nhìn (kéo cửa sổ) → tính lại phần đắp 2 bên.
   * Trả về độ dời px (dx) để main.js dời người/quái/đạn/hazard theo. */
  refit(viewW) {
    if (!this.baseTiles) return 0;
    const oldPadL = this.padL;
    this._rebuild(viewW || 0, oldPadL);
    return this.padL - oldPadL;
  },

  /* Dựng lại tiles từ bản gốc + đắp 2 bên theo bề rộng khung nhìn.
   * oldPadL: phần đắp trái CŨ (px) — dùng để dời lớp vết máu cho khớp. */
  _rebuild(viewW, oldPadL) {
    const T = this.T;
    const VIEW = Config.VIEW || {};
    const room = VIEW.SIDE_ROOM || 0;

    // map phải rộng hơn khung nhìn ít nhất SIDE_ROOM (2 bên cộng lại)
    const want = viewW > 0 ? viewW + room : 0;
    const extraCols = Math.max(0, Math.ceil((want - this.basePxW) / T));
    const padLCols = Math.floor(extraCols / 2);
    const padRCols = extraCols - padLCols;

    this.tiles = this.baseTiles.map((r) => {
      const first = r.charAt(0) || '.';
      const last = r.charAt(r.length - 1) || '.';
      return first.repeat(padLCols) + r + last.repeat(padRCols);
    });
    this.rows = this.baseRows;
    this.cols = this.baseCols + padLCols + padRCols;
    this.pxW = this.cols * T;
    this.pxH = this.basePxH;
    this.colOffset = padLCols;
    this.padL = padLCols * T;
    this.padR = padRCols * T;
    this.offsetX = this.padL;
    this.viewW = viewW || 0;

    // hào quang + spawn dời theo phần đắp bên trái
    this.glows = this.baseGlows.map((g) => ({ ...g, x: g.x + this.offsetX }));
    this.spawn = { x: this.baseSpawn.x + this.offsetX, y: this.baseSpawn.y };
    // 🌀 vùng không trọng lực theo map (đọc từ mapDef.gravZones, dời theo map nới)
    this.gravZones = ((this.baseDef && this.baseDef.gravZones) || [])
      .map((z) => ({ ...z, x: (z.x || 0) + this.offsetX }));

    // canvas vết máu — giữ vết cũ, dời ngang theo map
    const cv = document.createElement('canvas');
    cv.width = this.pxW;
    cv.height = this.pxH;
    const c2 = cv.getContext('2d');
    const dx = this.padL - (oldPadL || 0);
    if (this.stains && c2 && typeof c2.drawImage === 'function') c2.drawImage(this.stains, dx, 0);
    this.stains = cv;

    // ⚡ B5: map đổi (nạp/nới/thu) → lớp tile tĩnh + gradient hào quang phải dựng lại
    this._tileLayer = null;
    this._glowGrads = null;
  },

  // vẽ vệt máu/bám dính lên lớp stains (gọi khi đạn trúng thịt)
  splatter(x, y, dirAngle, big) {
    if (!this.stains) return;
    const c = this.stains.getContext('2d');
    const n = big ? 7 : 3;
    for (let i = 0; i < n; i++) {
      const a = dirAngle + (Math.random() - 0.5) * 1.4;
      const dist = 6 + Math.random() * (big ? 46 : 22);
      const sx = x + Math.cos(a) * dist;
      const sy = y + Math.sin(a) * dist;
      const r = 1.5 + Math.random() * (big ? 5 : 3);
      c.fillStyle = `rgba(${120 + Math.random() * 40 | 0}, 8, 18, ${0.35 + Math.random() * 0.3})`;
      c.beginPath();
      c.ellipse(sx, sy, r, r * (0.5 + Math.random() * 0.5), Math.random() * Math.PI, 0, Math.PI * 2);
      c.fill();
    }
  },

  tileAt(col, row) {
    if (row < 0) return '#';
    if (row >= this.rows) return '.';
    // MAP VÒNG TRÒN ngang: cột ngoài biên → vòng vòng qua mép kia
    // (đi hết biên phải là ra biên trái — trái phải thông nhau)
    col = ((col % this.cols) + this.cols) % this.cols;
    return this.tiles[row][col];
  },

  /* Chênh lệch x NGẮN NHẤT theo map vòng tròn (dương = nên đi sang phải).
   * VD map rộng 1920: wrapDx(100 - 1890) = 130 — thay vì lội ngược 1790px
   * thì chỉ cần đi tiếp 130px là tới nơi (qua mép map). */
  wrapDx(dx) {
    const W = this.pxW;
    if (!(W > 0)) return dx;
    /* 🔧 lấy modulo thay vì chỉ trừ 1 vòng: |dx| > W (toạ độ cũ sau khi map
     * nới/thu, hoặc delta cộng dồn nhiều vòng) vẫn ra hướng NGẮN NHẤT đúng.
     * Với mọi |dx| < W kết quả y hệt bản cũ nên không đổi hành vi. */
    dx = ((dx % W) + W) % W;      // → [0, W)
    if (dx > W / 2) dx -= W;      // → (-W/2, W/2]
    return dx;
  },

  isSolid(c) { return c === '#' || c === 'x'; },
  isOneWay(c) { return c === '-'; },

  /* ── 🧱 TƯỜNG PHÁ ĐƯỢC (C2) ── */
  /* ô tại (x,y) có phải tường phá được không */
  breakableAt(x, y) {
    return this.tileAt(Math.floor(x / this.T), Math.floor(y / this.T)) === 'x';
  },

  /* cột GỐC của 1 cột hiện tại — cột đắp 2 bên là bản sao cột mép */
  _baseCol(col) {
    if (!this.baseCols) return col;
    return Math.max(0, Math.min(this.baseCols - 1, col - this.colOffset));
  },

  /* máu còn lại của ô tường phá được (null = không phải 'x') */
  tileHpAt(col, row) {
    if (this.tileAt(col, row) !== 'x') return null;
    const k = row + ':' + this._baseCol(((col % this.cols) + this.cols) % this.cols);
    const hp = this.tileHp ? this.tileHp[k] : undefined;
    return (typeof hp === 'number') ? hp : Config.DESTRUCT.HP;
  },

  /* bắn/nổ vào ô (x,y): trừ máu nếu là tường phá được.
   * Trả về { hit, destroyed } — destroyed = ô vừa vỡ (đạn xuyên tiếp). */
  damageTileAt(x, y, dmg) {
    const T = this.T;
    const col = Math.floor(x / T), row = Math.floor(y / T);
    if (row < 0 || row >= this.rows) return { hit: false, destroyed: false };
    const cc = ((col % this.cols) + this.cols) % this.cols;
    if (this.tileAt(cc, row) !== 'x') return { hit: false, destroyed: false };
    const base = this._baseCol(cc);
    const key = row + ':' + base;
    if (!this.tileHp) this.tileHp = {};
    const hp = (typeof this.tileHp[key] === 'number') ? this.tileHp[key] : Config.DESTRUCT.HP;
    const left = hp - Math.max(1, dmg || 0);
    if (left > 0) {
      this.tileHp[key] = left;
      this._tileLayer = null; // vẽ lại vết nứt
      return { hit: true, destroyed: false };
    }
    delete this.tileHp[key];
    this._breakTile(base, row, x, y);
    return { hit: true, destroyed: true };
  },

  /* đục 1 ô GỐC: sửa baseTiles + mọi cột hiện tại đang sao chép cột đó */
  _breakTile(baseCol, row, fx, fy, silent) {
    if (row < 0 || row >= this.baseRows) return;
    const src = this.baseTiles[row];
    if (!src || src[baseCol] !== 'x') return;
    this.baseTiles[row] = src.slice(0, baseCol) + '.' + src.slice(baseCol + 1);
    if (!this.brokenTiles) this.brokenTiles = {};
    this.brokenTiles[row + ':' + baseCol] = 1;
    // cập nhật lưới hiện tại (kể cả cột đắp 2 bên)
    for (let c = 0; c < this.cols; c++) {
      if (this._baseCol(c) !== baseCol) continue;
      const r = this.tiles[row];
      if (r && r[c] === 'x') this.tiles[row] = r.slice(0, c) + '.' + r.slice(c + 1);
    }
    this._tileLayer = null;
    if (silent) return; // đồng bộ từ host: chỉ cập nhật lưới, không phát hiệu ứng
    // hiệu ứng tại ĐÚNG chỗ trúng (không phải cột gốc khi map đã nới)
    const ex = (typeof fx === 'number') ? fx : baseCol * this.T + this.T / 2;
    const ey = (typeof fy === 'number') ? fy : row * this.T + this.T / 2;
    if (window.Particles) {
      Particles.sparks(ex, ey, -Math.PI / 2, 10, '#c9a06a');
      Particles.text(ex, ey - this.T / 2 - 4, '💥', '#ffce54', 12);
    }
    if (window.AudioFX) AudioFX._tone(220, 80, 0.12, 'square', 0.08);
  },

  /* 🌐 co-op: áp trạng thái tường phá được từ snapshot máy host.
   * hp = máu các ô còn nứt · broken = các ô đã vỡ hẳn. */
  applyTileState(state) {
    if (!state) return;
    const broken = state.broken || {};
    const sig = JSON.stringify(state.hp || {}) + '|' + Object.keys(broken).length;
    if (sig === this._tileSig) return; // không đổi → khỏi dựng lại lớp tile mỗi frame
    this._tileSig = sig;
    if (state.hp && typeof state.hp === 'object') this.tileHp = { ...state.hp };
    for (const k in broken) {
      const parts = k.split(':');
      const row = parseInt(parts[0], 10), base = parseInt(parts[1], 10);
      if (!isFinite(row) || !isFinite(base)) continue;
      this._breakTile(base, row, 0, 0, true); // silent
    }
    this._tileLayer = null;
  },

  /* vụ nổ khoét lỗ: phá mọi ô 'x' trong bán kính (giảm dần theo khoảng cách) */
  carve(x, y, radius, dmg) {
    const T = this.T;
    const r = Math.max(T * 0.5, radius * Config.DESTRUCT.CARVE_MIN);
    const c0 = Math.floor((x - r) / T), c1 = Math.floor((x + r) / T);
    const r0 = Math.floor((y - r) / T), r1 = Math.floor((y + r) / T);
    let n = 0;
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const cc = ((col % this.cols) + this.cols) % this.cols;
        if (this.tileAt(cc, row) !== 'x') continue;
        const tx = col * T + T / 2, ty = row * T + T / 2;
        const d = Math.hypot(tx - x, ty - y);
        if (d > r) continue;
        const fall = 1 - 0.55 * (d / r);
        if (this.damageTileAt(tx, ty, (dmg || Config.DESTRUCT.HP) * Config.DESTRUCT.EXPLODE_MUL * fall).destroyed) n++;
      }
    }
    return n;
  },

  /* ── 🌀 KHÔNG TRỌNG LỰC (C2) ── */
  startZeroG(dur) {
    this.gravT = Math.max(this.gravT, dur || Config.GRAV.DURATION);
    if (window.AudioFX) AudioFX._tone(120, 420, 0.5, 'sine', 0.12);
  },
  stopZeroG() { this.gravT = 0; },
  zeroGActive() { return this.gravT > 0; },
  /* hệ số trọng lực tại điểm (x,y): 0 = không trọng lực, 1 = bình thường */
  gravityAt(x, y) {
    if (!(this.gravT > 0)) return 1;
    if (!this.gravZones || !this.gravZones.length) return 0; // map không có vùng → cả map
    for (const z of this.gravZones) {
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return 0;
    }
    return 1;
  },
  update(dt) {
    if (this.gravT > 0) this.gravT = Math.max(0, this.gravT - dt);
  },

  /* Ô chặn ĐẠN/TẦM NHÌN: tường đậm lẫn bậc thềm 1 chiều đều không bắn xuyên
   * (người chơi vẫn nhảy xuyên qua bậc thềm bình thường — chỉ đạn là bị chặn).
   * Cây cối ở map rừng cũng chặn đạn + che mắt (nhưng đi len được). */
  blocksShotAt(x, y) {
    const ch = this.tileAt(Math.floor(x / this.T), Math.floor(y / this.T));
    // 'x' (tường phá được) cũng chặn đạn/tầm nhìn; đạn xử lý riêng ở bullet.js
    if (ch === '#' || ch === '-' || ch === 'x') return true;
    if (window.Trees && Trees.blocksShotAt(x, y)) return true;
    return window.Props ? Props.blocksShotAt(x, y) : false;
  },

  rectOverlapsSolid(x, y, w, h) {
    const T = this.T;
    const c0 = Math.floor(x / T), c1 = Math.floor((x + w - 0.01) / T);
    const r0 = Math.floor(y / T), r1 = Math.floor((y + h - 0.01) / T);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (this.isSolid(this.tileAt(c, r))) {
          return { left: c * T, right: c * T + T, top: r * T, bottom: r * T + T };
        }
      }
    }
    return null;
  },

  oneWayUnder(x, y, w, h, prevBottom) {
    const T = this.T;
    const c0 = Math.floor(x / T), c1 = Math.floor((x + w - 0.01) / T);
    const r0 = Math.floor(y / T), r1 = Math.floor((y + h - 0.01) / T);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (this.isOneWay(this.tileAt(c, r))) {
          const top = r * T;
          if (prevBottom <= top + 1) return top;
        }
      }
    }
    return null;
  },

  /* ---------- PHẦN VẼ ---------- */

  drawBackground(ctx, viewW, viewH, time) {
    ctx.fillStyle = '#05070d';
    ctx.fillRect(0, 0, viewW, viewH);

    // ⚡ B5: vị trí/màu sao tính MỘT LẦN — trước đây gọi Rng ~600 lần + tạo
    // chuỗi màu mới cho từng ngôi sao ở MỌI frame. Giờ chỉ còn Math.sin nhấp nháy.
    if (!this._stars) this._buildStars();
    // gradient gắn với 1 context — đổi canvas (test/ảnh chụp) thì dựng lại
    if (this._gradCtx !== ctx) {
      this._gradCtx = ctx;
      this._nebGrads = null;
      this._planetGrad = null;
      this._glowGrads = null;
    }
    const drawStars = (st, fx, fy) => {
      const spanX = viewW + 40, spanY = viewH + 40;
      for (let i = 0; i < st.n; i++) {
        const tw = st.baseA + st.amp * Math.abs(Math.sin(time * st.spd[i] + st.ph[i]));
        const px = ((st.sx[i] - this.camX * fx) % spanX + spanX) % spanX - 20;
        const py = ((st.sy[i] - this.camY * fy) % spanY + spanY) % spanY - 20;
        const ai = Math.max(0, Math.min(100, Math.round(tw * 100)));
        ctx.fillStyle = st.cols[ai]; // bảng màu dựng sẵn — không tạo chuỗi mỗi frame
        ctx.fillRect(px, py, st.size[i], st.size[i]);
      }
    };
    drawStars(this._stars.base, 0.25, 0.15);

    // 🌌 THỊ SAI SAU (parallax): 2 lớp sao XA trôi chậm hơn + tinh vân màu mờ
    // — hệ số càng nhỏ = càng xa = trôi càng chậm, tạo chiều sâu không gian
    drawStars(this._stars.layers[0], 0.45, 0.25);
    drawStars(this._stars.layers[1], 0.70, 0.35);

    // ☁️ TINH VÂN: vệt sáng màu lớn trôi CỰC chậm — nền vũ trụ không còn trống trải
    // (gradient tạo 1 lần ở gốc 0,0 → mỗi frame chỉ translate, không dựng lại)
    if (!this._nebGrads) {
      const mkG = (col, r) => {
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, `rgba(${col}, 0.10)`);
        g.addColorStop(1, `rgba(${col}, 0)`);
        return g;
      };
      this._nebGrads = [
        mkG('90, 60, 160', 230),   // tím
        mkG('30, 110, 130', 190),  // teal
        mkG('150, 60, 90', 170),   // hồng sẫm
      ];
    }
    const nebulae = [
      { x: 420, y: 220, r: 230, fx: 0.3 },   // tím
      { x: 1500, y: 420, r: 190, fx: 0.4 },  // teal
      { x: 2100, y: 160, r: 170, fx: 0.35 }, // hồng sẫm
    ];
    for (let i = 0; i < nebulae.length; i++) {
      const n = nebulae[i];
      const px = ((n.x - this.camX * n.fx) % (viewW + 600) + viewW + 600) % (viewW + 600) - 300;
      const py = n.y - this.camY * 0.12;
      ctx.save();
      ctx.translate(px, py);
      ctx.fillStyle = this._nebGrads[i];
      ctx.fillRect(-n.r, -n.r, n.r * 2, n.r * 2);
      ctx.restore();
    }

    const planetX = 1150 - this.camX * 0.1;
    const planetY = 140 - this.camY * 0.06;
    if (!this._planetGrad) {
      const grad = ctx.createRadialGradient(-40, -40, 10, 0, 0, 150);
      grad.addColorStop(0, '#4a7fb5');
      grad.addColorStop(1, '#101f38');
      this._planetGrad = grad;
    }
    ctx.save();
    ctx.translate(planetX, planetY);
    ctx.fillStyle = this._planetGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 130, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 190, 42, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  },

  /* ⚡ B5: dựng trước vị trí + bảng màu 101 mức alpha cho 3 lớp sao.
   * Giữ ĐÚNG thứ tự gọi Rng như bản cũ → các ngôi sao nằm y chỗ cũ. */
  _buildStars() {
    const mkCols = (col) => {
      const a = [];
      for (let i = 0; i <= 100; i++) a.push('rgba(' + col + ', ' + (i / 100).toFixed(2) + ')');
      return a;
    };
    const rng = Rng.mulberry32(1337);
    const base = {
      n: Config.STAR_COUNT, sx: [], sy: [], size: [], spd: [], ph: [],
      baseA: 0.35, amp: 0.65, cols: mkCols('200, 220, 255'),
    };
    for (let i = 0; i < base.n; i++) {
      base.sx.push(rng() * 2200);
      base.sy.push(rng() * 1300);
      base.size.push(rng() < 0.85 ? 1 : 2);
      base.spd.push(0.5 + rng());
      base.ph.push(i);
    }
    const mkLayer = (n, seed, baseA, amp, col) => {
      const r2 = Rng.mulberry32(seed);
      const st = { n, sx: [], sy: [], size: [], spd: [], ph: [], baseA, amp, cols: mkCols(col) };
      for (let i = 0; i < n; i++) {
        st.sx.push(r2() * 2200);
        st.sy.push(r2() * 1300);
        st.size.push(r2() < 0.8 ? 1 : 1.6);
        st.spd.push(0.3 + r2() * 0.4);
        st.ph.push(i * 1.7);
      }
      return st;
    };
    this._stars = {
      base,
      layers: [
        mkLayer(90, 450, 0.25, 0.55, '210, 200, 255'), // sao xa tím nhạt
        mkLayer(70, 700, 0.25, 0.55, '255, 235, 210'), // sao gần hơn ánh ấm
      ],
    };
  },

  /* ⚡ B5: vẽ sẵn TOÀN BỘ tường/bậc ra canvas tĩnh — mỗi frame chỉ còn
   * 1 drawImage phần nhìn thấy thay vì hàng nghìn fillRect. */
  _buildTileLayer() {
    const T = this.T;
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, this.pxW);
    cv.height = Math.max(1, this.pxH);
    const c2 = cv.getContext('2d');
    if (!c2 || typeof c2.fillRect !== 'function') return null;
    for (let r = 0; r < this.rows; r++) {
      const row = this.tiles[r];
      for (let c = 0; c < this.cols; c++) {
        const ch = row[c];
        if (ch === '#') this._drawMetalTile(c2, c * T, r * T, r > 0 && this.tiles[r - 1][c] === '#');
        else if (ch === '-') this._drawGrate(c2, c * T, r * T);
        else if (ch === 'x') {
          const k = r + ':' + this._baseCol(c);
          const hp = (this.tileHp && typeof this.tileHp[k] === 'number') ? this.tileHp[k] : Config.DESTRUCT.HP;
          this._drawBreakTile(c2, c * T, r * T, Math.max(0, Math.min(1, hp / Config.DESTRUCT.HP)));
        }
      }
    }
    return cv;
  },

  draw(ctx, camX, camY, viewW, viewH, time) {
    const T = this.T;
    // +1 ô mỗi phía: camera rung (shake) không làm hở mép
    const c0 = Math.max(0, Math.floor(camX / T) - 1);
    const c1 = Math.min(this.cols - 1, Math.floor((camX + viewW) / T) + 1);
    const r0 = Math.max(0, Math.floor(camY / T) - 1);
    const r1 = Math.min(this.rows - 1, Math.floor((camY + viewH) / T) + 1);
    const sx = c0 * T, sy = r0 * T;
    const sw = Math.max(0, Math.min(this.pxW - sx, (c1 - c0 + 1) * T));
    const sh = Math.max(0, Math.min(this.pxH - sy, (r1 - r0 + 1) * T));

    // hào quang trang trí (lò phản ứng...) — gradient dựng 1 lần, nhấp nháy bằng globalAlpha
    if (this.glows.length) {
      if (!this._glowGrads || this._glowGrads.length !== this.glows.length || this._glowCtx !== ctx) this._buildGlowGrads(ctx);
      const pulse = 0.75 + 0.25 * Math.sin(time * 2.2);
      ctx.save();
      ctx.globalAlpha = pulse;
      for (let i = 0; i < this.glows.length; i++) {
        const g = this.glows[i];
        ctx.fillStyle = this._glowGrads[i];
        ctx.fillRect(g.x - g.r, g.y - g.r, g.r * 2, g.r * 2);
      }
      ctx.restore();
    }

    // lớp vết máu in trên tường — chỉ vẽ phần nhìn thấy
    if (this.stains && sw > 0 && sh > 0) ctx.drawImage(this.stains, sx, sy, sw, sh, sx, sy, sw, sh);

    // lớp tile tĩnh — 1 lần drawImage cho cả vùng nhìn thấy
    if (!this._tileLayer) this._tileLayer = this._buildTileLayer();
    if (this._tileLayer && sw > 0 && sh > 0) {
      ctx.drawImage(this._tileLayer, sx, sy, sw, sh, sx, sy, sw, sh);
    }
  },

  _buildGlowGrads(ctx) {
    this._glowCtx = ctx;
    this._glowGrads = this.glows.map((g) => {
      const grad = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, g.r);
      grad.addColorStop(0, `rgba(${g.color}, 0.30)`);
      grad.addColorStop(1, `rgba(${g.color}, 0)`);
      return grad;
    });
  },

  _drawMetalTile(ctx, x, y, hasAbove) {
    ctx.fillStyle = '#262e3f';
    ctx.fillRect(x, y, this.T, this.T);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x + this.T - 2, y, 2, this.T);
    if (!hasAbove) {
      ctx.fillStyle = '#4c5a75';
      ctx.fillRect(x, y, this.T, 5);
      ctx.fillStyle = '#7889a8';
      ctx.fillRect(x, y, this.T, 2);
      ctx.fillStyle = '#8b9ab5';
      ctx.fillRect(x + 5, y + 9, 2, 2);
      ctx.fillRect(x + this.T - 7, y + 9, 2, 2);
    }
  },

  _drawGrate(ctx, x, y) {
    ctx.fillStyle = '#7c88a3';
    ctx.fillRect(x, y + 2, this.T, 6);
    ctx.fillStyle = '#aab4ca';
    ctx.fillRect(x, y + 2, this.T, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x + 2, y + 8, 2, 4);
    ctx.fillRect(x + this.T - 4, y + 8, 2, 4);
  },

  /* 🧱 tường phá được: gạch nứt dần theo máu còn lại */
  _drawBreakTile(ctx, x, y, ratio) {
    const T = this.T;
    ctx.fillStyle = '#3b3028';
    ctx.fillRect(x, y, T, T);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x + T - 3, y, 3, T);
    ctx.fillStyle = '#6b5642';
    ctx.fillRect(x, y, T, 2);
    ctx.fillRect(x, y + T - 2, T, 2);
    // sọc cảnh báo vàng-đen nhỏ ở giữa
    ctx.fillStyle = ratio > 0.35 ? 'rgba(250,204,21,0.55)' : 'rgba(250,204,21,0.25)';
    ctx.fillRect(x + 5, y + T / 2 - 2, T - 10, 4);
    // vết nứt: càng ít máu càng nhiều
    const cracks = Math.ceil((1 - ratio) * 4);
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < cracks; i++) {
      const ox = 6 + ((i * 11 + x / T * 3) % (T - 12));
      ctx.beginPath();
      ctx.moveTo(x + ox, y + 5);
      ctx.lineTo(x + ox + 4, y + 12 + (i % 2) * 6);
      ctx.lineTo(x + ox - 3, y + T - 5);
      ctx.stroke();
    }
    // thanh máu nhỏ khi đã bị bào
    if (ratio < 0.999) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(x + 3, y + T - 5, T - 6, 3);
      ctx.fillStyle = ratio > 0.5 ? '#7ef27a' : (ratio > 0.25 ? '#facc15' : '#ff5c5c');
      ctx.fillRect(x + 3, y + T - 5, (T - 6) * ratio, 3);
    }
  },
};

// (mulberry32 đã chuyển sang js/engine/rng.js — dùng Rng.mulberry32)
