/* =========================================================
 * MAPEDITOR — 🛠️ TRÌNH THIẾT KẾ MAP NGAY TRONG GAME
 * Tô tile bằng chuột, đặt spawn / ống ga / cột điện / cây,
 * chơi thử ngay, lưu vào localStorage ('ss_maps') và xuất JSON.
 *
 * Điều khiển:
 *   • Chuột trái  : vẽ bằng công cụ đang chọn
 *   • Chuột phải  : xoá (theo công cụ)
 *   • Space / giữa: kéo map · lăn chuột: zoom
 *   • 1..9 / 0    : đổi công cụ nhanh
 *   • Ctrl+Z / Y  : hoàn tác / làm lại
 *   • ESC         : đóng editor (bản nháp tự lưu)
 * ========================================================= */
window.MapEditor = {
  isOpen: false,
  draft: null,
  tool: 'solid',
  z: 18,                 // px mỗi ô
  camC: 0, camR: 0,      // camera theo ô
  cw: 0, ch: 0,
  history: [], future: [],
  _raf: 0, _inited: false,
  _painting: false, _panning: false, _space: false,
  _panStart: null, _lastPaint: '',
  _mouse: { c: -1, r: -1, x: 0, y: 0 },
  _zapStart: null,
  _draftT: 0,
  DRAFT_KEY: 'ss_mapDraft',
  TILE: 32,
  TOOL_NAMES: {
    solid: '🧱 Tường đặc', grate: '🪜 Bậc 1 chiều', erase: '🧽 Tẩy ô',
    spawnA: '🔵 Spawn đội A', spawnB: '🔴 Spawn đội B', pspawn: '🟡 Spawn người chơi',
    gas: '☠️ Ống ga', zap: '⚡ Cột điện', tree: '🌲 Cây', pan: '🖐 Kéo map',
  },

  /* ═════════ khởi tạo DOM (1 lần) ═════════ */
  init() {
    if (this._inited) return;
    this._inited = true;
    const $ = (id) => document.getElementById(id);
    this.cv = $('edCanvas');
    if (!this.cv) return;
    this.ctx = this.cv.getContext('2d');

    // công cụ
    document.querySelectorAll('#edTools [data-tool]').forEach((b) => {
      b.onclick = () => { if (window.AudioFX) AudioFX.click(); this.setTool(b.getAttribute('data-tool')); };
    });

    // nút chức năng
    $('edUndo').onclick = () => { if (window.AudioFX) AudioFX.click(); this.undo(); };
    $('edRedo').onclick = () => { if (window.AudioFX) AudioFX.click(); this.redo(); };
    $('edClear').onclick = () => { if (window.AudioFX) AudioFX.click(); this.clearAll(); };
    $('edNew').onclick = () => { if (window.AudioFX) AudioFX.click(); this.newMap(); };
    $('edFit').onclick = () => { if (window.AudioFX) AudioFX.click(); this.fit(); this.draw(); };
    $('edZoomIn').onclick = () => { if (window.AudioFX) AudioFX.click(); this.zoomBy(1.2); };
    $('edZoomOut').onclick = () => { if (window.AudioFX) AudioFX.click(); this.zoomBy(1 / 1.2); };
    $('edSave').onclick = () => { if (window.AudioFX) AudioFX.click(); this.save(); };
    $('edPlayDM').onclick = () => { if (window.AudioFX) AudioFX.click(); this.test('dm'); };
    $('edPlayWave').onclick = () => { if (window.AudioFX) AudioFX.click(); this.test('wave'); };
    $('edExport').onclick = () => { if (window.AudioFX) AudioFX.click(); this.exportJson(); };
    $('edShare').onclick = () => { if (window.AudioFX) AudioFX.click(); this.share(); };
    $('edShareCopy').onclick = () => { if (window.AudioFX) AudioFX.click(); this.shareCopy(); };
    $('edShareLoad').onclick = () => { if (window.AudioFX) AudioFX.click(); this.shareLoad(); };
    $('edShareClose').onclick = () => {
      if (window.AudioFX) AudioFX.click();
      const box = $('edShareBox');
      if (box) box.classList.add('hidden');
    };
    $('edImport').onclick = () => { if (window.AudioFX) AudioFX.click(); const f = $('edFile'); if (f) { f.value = ''; f.click(); } };
    $('edBack').onclick = () => { if (window.AudioFX) AudioFX.click(); this.back(); };
    $('edColsMinus').onclick = () => { if (window.AudioFX) AudioFX.click(); this.setCols(this.draft.grid[0].length - 2); };
    $('edColsPlus').onclick = () => { if (window.AudioFX) AudioFX.click(); this.setCols(this.draft.grid[0].length + 2); };
    $('edRowsMinus').onclick = () => { if (window.AudioFX) AudioFX.click(); this.setRows(this.draft.grid.length - 1); };
    $('edRowsPlus').onclick = () => { if (window.AudioFX) AudioFX.click(); this.setRows(this.draft.grid.length + 1); };

    $('edName').oninput = () => {
      if (!this.draft) return;
      this.draft.name = $('edName').value.slice(0, 40);
      this._autosave();
    };
    $('edFile').onchange = (e) => this._importFile(e);

    // chuột / cảm ứng trên canvas
    const cv = this.cv;
    cv.addEventListener('pointerdown', (e) => this._down(e));
    cv.addEventListener('pointermove', (e) => this._move(e));
    cv.addEventListener('pointerup', (e) => this._up(e));
    cv.addEventListener('pointercancel', (e) => this._up(e));
    cv.addEventListener('pointerleave', () => {
      this._mouse.c = -1; this._mouse.r = -1;
      if (this.isOpen) this.draw();
    });
    cv.addEventListener('wheel', (e) => this._wheel(e), { passive: false });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('resize', () => {
      if (!this.isOpen) return;
      this._resize();
      this._clampCam();
      this.draw();
    });
    window.addEventListener('keydown', (e) => this._key(e));
    window.addEventListener('keyup', (e) => { if (e.code === 'Space') this._space = false; });
    window.addEventListener('blur', () => { this._space = false; this._painting = false; this._panning = false; });
  },

  /* ═════════ mở / đóng ═════════ */
  /* mapId: map có sẵn để sửa · fresh: bỏ qua bản nháp, tạo map trống */
  open(mapId, fresh) {
    this.init();
    if (!this.cv || !window.Menu) return;

    let d = null;
    if (mapId) d = this._fromDef(mapId);
    if (!d && !fresh) d = this._loadDraft();
    if (!d) d = this._fromTemplate();

    this.draft = d;
    this.history = [];
    this.future = [];
    this._zapStart = null;
    this._painting = false;
    this._panning = false;
    this.isOpen = true;

    const $ = (id) => document.getElementById(id);
    if ($('edName')) $('edName').value = d.name;
    // 🔗 hộp mã chia sẻ của lần trước → đóng + xoá nội dung
    const sBox = $('edShareBox'), sInp = $('edShareCode');
    if (sBox) sBox.classList.add('hidden');
    if (sInp) sInp.value = '';
    this._syncSizeLabels();

    Menu.show('mapeditor');
    this._resize();
    this.fit();
    this.setTool(this.tool || 'solid', true);
    this._status(mapId ? '✏️ Đang sửa "' + d.name + '"' : '🆕 Map mới — vẽ xong bấm 💾 LƯU hoặc ▶ CHƠI THỬ');
    this._hint();
    this.draw();
    this._autosave();
  },

  back() {
    this.close();
    if (window.Menu) {
      Menu.show('mymaps');
      if (typeof Menu._myMapRender === 'function') Menu._myMapRender();
    }
  },

  close() {
    this.isOpen = false;
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
    this._autosave();
  },

  /* ═════════ nạp dữ liệu ═════════ */
  _fromTemplate() {
    const raw = MapEdit.template();
    return {
      id: null,
      name: '🗺️ Map của tôi',
      grid: raw.rows.map((r) => r.split('')),
      spawnsA: raw.spawns.A.map((s) => s.slice()),
      spawnsB: raw.spawns.B.map((s) => s.slice()),
      playerSpawn: null,
      hazards: [],
      trees: [],
    };
  },

  _fromDef(mapId) {
    const def = Maps[mapId];
    if (!def) return null;
    let rows = def.rows;
    if (!rows && typeof def.build === 'function') {
      try { rows = def.build(); } catch (e) { rows = null; }
    }
    if (!Array.isArray(rows) || !rows.length) return null;
    const maxLen = Math.max(...rows.map((r) => String(r).length));
    const grid = rows.map((r) => (String(r) + '.'.repeat(maxLen - String(r).length)).split(''));

    // 'P' trong lưới → điểm spawn người chơi (rồi xoá khỏi lưới)
    let playerSpawn = def.playerSpawn
      ? { x: Math.round(def.playerSpawn.x), y: Math.round(def.playerSpawn.y) } : null;
    for (let r = 0; r < grid.length; r++) {
      const c = grid[r].indexOf('P');
      if (c !== -1) {
        if (!playerSpawn) playerSpawn = { x: c * this.TILE + this.TILE / 2, y: (r + 1) * this.TILE };
        grid[r][c] = '.';
      }
    }

    const sp = def.spawns || {};
    const custom = MapEdit.has(mapId);
    return {
      id: custom ? mapId : null,
      sourceId: mapId,
      name: custom ? def.name : (def.name + ' — bản sửa').slice(0, 40),
      grid,
      spawnsA: (sp.A || []).map((s) => [s[0], s[1]]),
      spawnsB: (sp.B || []).map((s) => [s[0], s[1]]),
      playerSpawn,
      hazards: (def.hazards || []).map((h) => Object.assign({}, h)),
      trees: (def.trees || []).map((t) => Object.assign({}, t)),
    };
  },

  _loadDraft() {
    try {
      const o = JSON.parse(localStorage.getItem(this.DRAFT_KEY) || 'null');
      if (!o || !Array.isArray(o.grid) || !o.grid.length) return null;
      if (o.grid.length < MapEdit.MIN_ROWS || o.grid.length > MapEdit.MAX_ROWS) return null;
      const maxLen = Math.max(...o.grid.map((r) => String(r).length));
      if (maxLen < MapEdit.MIN_COLS || maxLen > MapEdit.MAX_COLS) return null;
      return {
        id: (o.id && MapEdit.has(o.id)) ? o.id : null,
        name: String(o.name || '🗺️ Map của tôi').slice(0, 40),
        grid: o.grid.map((r) => String(r).padEnd(maxLen, '.').replace(/[^#.\-]/g, '.').split('')),
        spawnsA: Array.isArray(o.spawnsA) ? o.spawnsA.filter((s) => Array.isArray(s) && s.length >= 2) : [],
        spawnsB: Array.isArray(o.spawnsB) ? o.spawnsB.filter((s) => Array.isArray(s) && s.length >= 2) : [],
        playerSpawn: (o.playerSpawn && typeof o.playerSpawn === 'object')
          ? { x: +o.playerSpawn.x || 0, y: +o.playerSpawn.y || 0 } : null,
        hazards: Array.isArray(o.hazards) ? o.hazards.filter(Boolean) : [],
        trees: Array.isArray(o.trees) ? o.trees.filter(Boolean) : [],
      };
    } catch (e) { return null; }
  },

  _autosave() {
    if (!this.draft) return;
    clearTimeout(this._draftT);
    this._draftT = setTimeout(() => {
      try {
        const d = this.draft;
        localStorage.setItem(this.DRAFT_KEY, JSON.stringify({
          id: d.id, name: d.name,
          grid: d.grid.map((r) => r.join('')),
          spawnsA: d.spawnsA, spawnsB: d.spawnsB, playerSpawn: d.playerSpawn,
          hazards: d.hazards, trees: d.trees,
        }));
      } catch (e) { /* bỏ qua */ }
    }, 250);
  },

  /* ═════════ công cụ ═════════ */
  setTool(t, silent) {
    if (!this.TOOL_NAMES[t]) return;
    this.tool = t;
    this._zapStart = null;
    document.querySelectorAll('#edTools [data-tool]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-tool') === t);
    });
    if (!silent) this._hint();
    if (this.isOpen) this.draw();
  },

  zoomBy(f) {
    if (!this.draft) return;
    const cc = this.camC + (this.cw / this.z) / 2;
    const cr = this.camR + (this.ch / this.z) / 2;
    this.z = Math.max(4, Math.min(48, this.z * f));
    this.camC = cc - (this.cw / this.z) / 2;
    this.camR = cr - (this.ch / this.z) / 2;
    this._clampCam();
    this.draw();
  },

  fit() {
    if (!this.draft) return;
    const cols = this.draft.grid[0].length, rows = this.draft.grid.length;
    if (!this.cw || !this.ch) { this.cw = 800; this.ch = 420; }
    this.z = Math.max(4, Math.min(40, Math.min((this.cw - 28) / cols, (this.ch - 28) / rows)));
    this.camC = (cols - this.cw / this.z) / 2;
    this.camR = (rows - this.ch / this.z) / 2;
    this._clampCam();
  },

  /* ═════════ lưới kích thước ═════════ */
  _syncSizeLabels() {
    if (!this.draft) return;
    const cols = this.draft.grid[0].length, rows = this.draft.grid.length;
    const a = document.getElementById('edColsLabel');
    const b = document.getElementById('edRowsLabel');
    if (a) a.textContent = cols + ' cột';
    if (b) b.textContent = rows + ' hàng';
  },

  setCols(n) {
    if (!this.draft) return;
    n = Math.max(MapEdit.MIN_COLS, Math.min(MapEdit.MAX_COLS, Math.round(n)));
    const d = this.draft, old = d.grid[0].length;
    if (n === old) return;
    this._pushUndo();
    d.grid = d.grid.map((row) => (n > old ? row.concat(Array(n - old).fill('.')) : row.slice(0, n)));
    const maxX = n * this.TILE - this.TILE / 2;
    for (const arr of [d.spawnsA, d.spawnsB]) {
      for (const s of arr) s[0] = Math.max(this.TILE / 2, Math.min(maxX, s[0]));
    }
    if (d.playerSpawn) d.playerSpawn.x = Math.max(this.TILE / 2, Math.min(maxX, d.playerSpawn.x));
    d.hazards = d.hazards.filter((h) => h.c < n && (h.c2 == null || h.c2 < n));
    d.trees = d.trees.filter((t) => t.c < n);
    this._syncSizeLabels();
    this._clampCam();
    this._autosave();
    this.draw();
  },

  setRows(n) {
    if (!this.draft) return;
    n = Math.max(MapEdit.MIN_ROWS, Math.min(MapEdit.MAX_ROWS, Math.round(n)));
    const d = this.draft, old = d.grid.length;
    if (n === old) return;
    this._pushUndo();
    const delta = n - old;
    if (delta > 0) {
      const add = Array.from({ length: delta }, () => Array(d.grid[0].length).fill('.'));
      d.grid = add.concat(d.grid);
    } else {
      d.grid = d.grid.slice(-delta);
    }
    const dy = delta * this.TILE;
    const maxY = n * this.TILE;
    for (const arr of [d.spawnsA, d.spawnsB]) {
      for (const s of arr) s[1] = Math.max(this.TILE, Math.min(maxY, s[1] + dy));
    }
    if (d.playerSpawn) d.playerSpawn.y = Math.max(this.TILE, Math.min(maxY, d.playerSpawn.y + dy));
    this._syncSizeLabels();
    this._clampCam();
    this._autosave();
    this.draw();
  },

  /* ═════════ vẽ / xoá ═════════ */
  _floorRow(d, c) {
    for (let r = d.grid.length - 1; r >= 0; r--) if (d.grid[r][c] === '#') return r;
    return d.grid.length - 1;
  },

  _addSpawn(arr, c, r, erase) {
    const x = c * this.TILE + this.TILE / 2;
    const y = (r + 1) * this.TILE;
    if (erase) {
      let best = -1, bd = 30;
      arr.forEach((s, i) => {
        const dd = Math.hypot(s[0] - x, s[1] - y);
        if (dd < bd) { bd = dd; best = i; }
      });
      if (best >= 0) arr.splice(best, 1);
    } else if (!arr.some((s) => Math.hypot(s[0] - x, s[1] - y) < 18)) {
      arr.push([x, y]);
    }
  },

  _eraseHazardAt(d, c) {
    d.hazards = d.hazards.filter((h) => {
      if (h.kind === 'gas') return h.c !== c;
      if (h.kind === 'zap') return !(c >= h.c && c <= h.c2);
      return true;
    });
  },

  _paint(c, r, erase) {
    const d = this.draft;
    if (!d) return;
    const cols = d.grid[0].length, rows = d.grid.length;
    if (c < 0 || c >= cols || r < 0 || r >= rows) return;
    const tool = erase ? (this.tool === 'pan' ? 'erase' : this.tool) : this.tool;

    if (tool === 'solid') { d.grid[r][c] = '#'; return; }
    if (tool === 'grate') { d.grid[r][c] = '-'; return; }
    if (tool === 'erase') { d.grid[r][c] = '.'; return; }

    if (tool === 'spawnA') { this._addSpawn(d.spawnsA, c, r, erase); return; }
    if (tool === 'spawnB') { this._addSpawn(d.spawnsB, c, r, erase); return; }
    if (tool === 'pspawn') {
      d.playerSpawn = erase ? null : { x: c * this.TILE + this.TILE / 2, y: (r + 1) * this.TILE };
      return;
    }
    if (tool === 'gas') {
      if (erase) this._eraseHazardAt(d, c);
      else if (!d.hazards.some((h) => h.kind === 'gas' && h.c === c)) d.hazards.push({ kind: 'gas', c });
      return;
    }
    if (tool === 'tree') {
      const i = d.trees.findIndex((t) => t.c === c);
      if (erase) { if (i >= 0) d.trees.splice(i, 1); }
      else if (i < 0) d.trees.push({ c, h: 6 });
      else d.trees[i].h = d.trees[i].h >= 10 ? 4 : d.trees[i].h + 2;
      return;
    }
    if (tool === 'zap') {
      if (erase) this._eraseHazardAt(d, c);
      return;
    }
  },

  _zapClick(c, r) {
    const d = this.draft;
    if (!d) return;
    if (this._zapStart == null) {
      this._zapStart = c;
      this._status('⚡ Đã chọn cột ' + c + ' — bấm cột thứ 2 để nối tia điện (chuột phải/ESC = huỷ)', false, true);
      return;
    }
    const a = Math.min(this._zapStart, c), b = Math.max(this._zapStart, c);
    this._zapStart = null;
    if (b - a < 2) {
      this._status('⚡ 2 cột quá gần — chọn lại cột thứ 2 cách ít nhất 2 ô', true);
      return;
    }
    d.hazards = d.hazards.filter((h) => !(h.kind === 'zap' && h.c === a && h.c2 === b));
    d.hazards.push({ kind: 'zap', c: a, c2: b });
    this._status('⚡ Đã đặt cột điện cột ' + a + ' → ' + b + '. Nhớ chừa chỗ trống trên mặt đất!', false, true);
    this._autosave();
  },

  clearAll() {
    if (!this.draft) return;
    if (window.confirm && !window.confirm('Xoá toàn bộ tường/bậc/hazard/cây? (giữ spawn)')) return;
    this._pushUndo();
    this.draft.grid = this.draft.grid.map((row) => row.map(() => '.'));
    this.draft.hazards = [];
    this.draft.trees = [];
    this._autosave();
    this._status('🧹 Đã xoá toàn bộ ô — spawn vẫn giữ nguyên', false, true);
    this.draw();
  },

  newMap() {
    if (window.confirm && !window.confirm('Tạo map mới? Bản đang sửa sẽ bị thay (bản nháp tự lưu vẫn còn).')) return;
    this.draft = this._fromTemplate();
    this.history = []; this.future = []; this._zapStart = null;
    const n = document.getElementById('edName');
    if (n) n.value = this.draft.name;
    this._syncSizeLabels();
    this.fit();
    this._autosave();
    this._status('🆕 Map trống đã sẵn sàng — bắt đầu tô thôi!', false, true);
    this.draw();
  },

  /* ═════════ undo / redo ═════════ */
  _snapshot() {
    const d = this.draft;
    return JSON.stringify({
      grid: d.grid.map((r) => r.join('')),
      spawnsA: d.spawnsA, spawnsB: d.spawnsB, playerSpawn: d.playerSpawn,
      hazards: d.hazards, trees: d.trees,
    });
  },

  _pushUndo() {
    if (!this.draft) return;
    const s = this._snapshot();
    if (this.history[this.history.length - 1] === s) return;
    this.history.push(s);
    if (this.history.length > 60) this.history.shift();
    this.future.length = 0;
  },

  _restore(s) {
    const o = JSON.parse(s);
    this.draft.grid = o.grid.map((r) => r.split(''));
    this.draft.spawnsA = o.spawnsA;
    this.draft.spawnsB = o.spawnsB;
    this.draft.playerSpawn = o.playerSpawn;
    this.draft.hazards = o.hazards;
    this.draft.trees = o.trees;
    this._syncSizeLabels();
    this._autosave();
  },

  undo() {
    if (!this.history.length) { this._status('Không còn gì để hoàn tác', true); return; }
    this.future.push(this._snapshot());
    this._restore(this.history.pop());
    this._status('↶ Đã hoàn tác', false, true);
    this.draw();
  },

  redo() {
    if (!this.future.length) { this._status('Không còn gì để làm lại', true); return; }
    this.history.push(this._snapshot());
    this._restore(this.future.pop());
    this._status('↷ Đã làm lại', false, true);
    this.draw();
  },

  /* ═════════ lưu / chơi thử / xuất nhập ═════════ */
  save(silent) {
    const d = this.draft;
    if (!d) return null;
    const nameEl = document.getElementById('edName');
    const name = ((nameEl ? nameEl.value : d.name) || '').trim() || '🗺️ Map của tôi';
    d.name = name.slice(0, 40);

    const raw = {
      format: 'stickstrike-map', version: 1,
      name: d.name,
      rows: d.grid.map((r) => r.join('')),
      spawns: { A: d.spawnsA.map((s) => s.slice()), B: d.spawnsB.map((s) => s.slice()) },
      hazards: d.hazards.map((h) => Object.assign({}, h)),
      trees: d.trees.map((t) => Object.assign({}, t)),
    };
    if (d.playerSpawn) raw.playerSpawn = { x: Math.round(d.playerSpawn.x), y: Math.round(d.playerSpawn.y) };

    const r = MapEdit._norm(raw, d.id || undefined);
    if (!r.ok) {
      this._status('❌ ' + r.error, true);
      if (!silent && window.showToast) window.showToast('❌ ' + r.error);
      return null;
    }
    MapEdit.upsert(r.def);
    d.id = r.def.id;
    this._autosave();
    const warns = MapEdit.warn(r.def);
    this._status(warns.length
      ? '⚠️ Đã lưu "' + r.def.name + '" — ' + warns[0]
      : '💾 Đã lưu "' + r.def.name + '" — map đã có trong ô chọn map ở menu',
      warns.length > 0, warns.length === 0);
    if (!silent && window.showToast) {
      window.showToast(warns.length ? '⚠️ Đã lưu map — ' + warns[0] : '💾 Đã lưu map "' + r.def.name + '"');
    }
    return r.def;
  },

  test(mode) {
    const def = this.save(true);
    if (!def) return;
    this.close();
    if (!window.Menu || !Menu.game) return;
    Menu.hideAll();
    if (mode === 'wave') Menu.game.startWave(def.id);
    else Menu.game.startDM(def.id);
    if (window.showToast) {
      window.showToast('▶ Chơi thử "' + def.name + '" — bấm ESC rồi 🏠 Về menu để sửa tiếp');
    }
  },

  exportJson() {
    const def = this.save(true);
    if (!def) return;
    const obj = MapEdit.exportCurrent(def.id);
    if (!obj) { this._status('❌ Không xuất được map', true); return; }
    MapEdit.download(obj, 'stickstrike-' + def.id + '.json');
    this._status('📤 Đã tải file "' + def.name + '.json"', false, true);
  },

  _importFile(e) {
    const file = e.target.files && e.target.files[0];
    if (!file || !window.MapEdit) return;
    const rd = new FileReader();
    rd.onload = () => {
      const r = MapEdit.importText(String(rd.result));
      if (!r.ok) { this._status('❌ ' + r.error, true); return; }
      this._adopt(r.def);
      this._status('📥 Đã nhập "' + r.def.name + '" — sửa tiếp rồi 💾 LƯU', false, true);
    };
    rd.onerror = () => this._status('❌ Không đọc được file', true);
    rd.readAsText(file);
  },

  /* ═════════ 🔗 CHIA SẺ MÃ (copy/paste, không cần mạng) ═════════ */
  /* Lưu trước (để map có id) rồi sinh mã ngắn → hiện ô copy */
  share() {
    const def = this.save(true);
    if (!def) return;
    const code = MapEdit.shareCode(def);
    if (!code) { this._status('❌ Không tạo được mã chia sẻ cho map này', true); return; }
    const box = document.getElementById('edShareBox');
    const inp = document.getElementById('edShareCode');
    if (inp) inp.value = code;
    if (box) box.classList.remove('hidden');
    this._status('🔗 Mã chia sẻ đã sẵn sàng — bấm 📋 COPY rồi gửi cho bạn bè (' + code.length + ' ký tự)', false, true);
    if (inp && !this._shareTipShown) {
      this._shareTipShown = true;
      if (window.showToast) window.showToast('🔗 Gửi mã cho bạn — bạn dán vào ô rồi bấm 📥 NHẬP MÃ');
    }
  },

  shareCopy() {
    const inp = document.getElementById('edShareCode');
    const code = inp ? inp.value : '';
    if (!code) { this._status('❌ Chưa có mã — bấm 🔗 CHIA SẺ trước', true); return; }
    const done = () => {
      this._status('📋 Đã copy mã chia sẻ — dán vào chat/gửi bạn bè', false, true);
      if (window.showToast) window.showToast('📋 Đã copy mã chia sẻ map');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(done, () => {
        if (inp) inp.select();
        this._status('⚠️ Trình duyệt chặn copy — mã đã bôi đen, bấm Ctrl+C', true);
      });
    } else if (inp) {
      inp.select();
      this._status('⚠️ Trình duyệt không cho copy tự động — mã đã bôi đen, bấm Ctrl+C', true);
    }
  },

  /* Dán mã vào ô rồi bấm = nạp map thành bản nháp (CHƯA lưu — bấm 💾 LƯU mới lưu) */
  shareLoad() {
    const inp = document.getElementById('edShareCode');
    const code = inp ? inp.value : '';
    if (!code) { this._status('❌ Dán mã chia sẻ vào ô trước đã', true); return; }
    const r = MapEdit.importShare(code);
    if (!r.ok) { this._status('❌ ' + r.error, true); return; }
    this._adopt(r.def);
    this._status('📥 Đã nhập "' + r.def.name + '" — bấm 💾 LƯU nếu muốn giữ trong máy', false, true);
    if (window.showToast) window.showToast('📥 Đã nhập map "' + r.def.name + '"');
  },

  /* Nạp mapDef (đã chuẩn hoá) thành bản nháp đang sửa — dùng chung cho NHẬP MÃ */
  _adopt(def) {
    const d = this._fromDef(def.id);
    if (!d) {
      // map vừa nhập chưa có trong Maps → dựng bản nháp trực tiếp từ def
      const rows = (def.rows || []).slice();
      const maxLen = rows.length ? Math.max(...rows.map((r) => String(r).length)) : 0;
      const grid = rows.map((r) => (String(r) + '.'.repeat(maxLen - String(r).length)).split(''));
      this.draft = {
        id: null, name: def.name, grid,
        spawnsA: (def.spawns && def.spawns.A ? def.spawns.A : []).map((s) => [s[0], s[1]]),
        spawnsB: (def.spawns && def.spawns.B ? def.spawns.B : []).map((s) => [s[0], s[1]]),
        playerSpawn: def.playerSpawn ? { x: def.playerSpawn.x, y: def.playerSpawn.y } : null,
        hazards: (def.hazards || []).map((h) => Object.assign({}, h)),
        trees: (def.trees || []).map((t) => Object.assign({}, t)),
      };
    } else {
      this.draft = d;
    }
    this.history = []; this.future = []; this._zapStart = null;
    const n = document.getElementById('edName');
    if (n) n.value = this.draft.name;
    this._syncSizeLabels();
    this.fit();
    this._autosave();
    this.draw();
  },

  /* ═════════ canvas / chuột ═════════ */
  _resize() {
    const cv = this.cv;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(320, Math.round(cv.clientWidth || 800));
    const h = Math.max(220, Math.round(cv.clientHeight || 420));
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    this.cw = w; this.ch = h;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  },

  _pos(e) {
    const r = this.cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  },

  _tileAt(sx, sy) {
    return {
      c: Math.floor(sx / this.z + this.camC),
      r: Math.floor(sy / this.z + this.camR),
    };
  },

  _clampCam() {
    if (!this.draft) return;
    const cols = this.draft.grid[0].length, rows = this.draft.grid.length;
    const vw = this.cw / this.z, vh = this.ch / this.z;
    if (cols <= vw) this.camC = (cols - vw) / 2;
    else this.camC = Math.max(-1, Math.min(cols - vw + 1, this.camC));
    if (rows <= vh) this.camR = (rows - vh) / 2;
    else this.camR = Math.max(-1, Math.min(rows - vh + 1, this.camR));
  },

  _down(e) {
    if (!this.isOpen || !this.draft) return;
    try { this.cv.setPointerCapture(e.pointerId); } catch (err) { /* bỏ qua */ }
    const p = this._pos(e);
    const t = this._tileAt(p.x, p.y);

    // kéo map: chuột giữa · Space + chuột trái · công cụ 🖐
    if (e.button === 1 || this._space || (e.button === 0 && this.tool === 'pan')) {
      this._panning = true;
      this._panStart = { x: e.clientX, y: e.clientY, camC: this.camC, camR: this.camR };
      e.preventDefault();
      return;
    }

    if (e.button === 2) { // chuột phải = xoá
      this._pushUndo();
      this._paint(t.c, t.r, true);
      this._autosave();
      this.draw();
      return;
    }
    if (e.button !== 0) return;

    this._pushUndo();
    if (this.tool === 'zap') {
      this._zapClick(t.c, t.r);
    } else {
      this._painting = true;
      this._lastPaint = '';
      this._paint(t.c, t.r, false);
      this._autosave();
    }
    this._mouse.c = t.c; this._mouse.r = t.r;
    this._hint();
    this.draw();
  },

  _move(e) {
    if (!this.isOpen || !this.draft) return;
    const p = this._pos(e);
    const t = this._tileAt(p.x, p.y);
    this._mouse.c = t.c; this._mouse.r = t.r; this._mouse.x = p.x; this._mouse.y = p.y;

    if (this._panning && this._panStart) {
      this.camC = this._panStart.camC - (e.clientX - this._panStart.x) / this.z;
      this.camR = this._panStart.camR - (e.clientY - this._panStart.y) / this.z;
      this._clampCam();
      this.draw();
      return;
    }

    if (this._painting) {
      const key = t.c + ',' + t.r;
      if (key !== this._lastPaint) {
        this._lastPaint = key;
        this._paint(t.c, t.r, false);
        this._autosave();
        this._hint();
      }
    } else {
      this._hint();
    }
    this.draw();
  },

  _up(e) {
    this._painting = false;
    this._panning = false;
    this._panStart = null;
    try { this.cv.releasePointerCapture(e.pointerId); } catch (err) { /* bỏ qua */ }
  },

  _wheel(e) {
    if (!this.isOpen || !this.draft) return;
    e.preventDefault();
    const p = this._pos(e);
    const beforeC = p.x / this.z + this.camC;
    const beforeR = p.y / this.z + this.camR;
    const f = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    this.z = Math.max(4, Math.min(48, this.z * f));
    this.camC = beforeC - p.x / this.z;
    this.camR = beforeR - p.y / this.z;
    this._clampCam();
    this.draw();
  },

  _key(e) {
    if (!this.isOpen) return;
    const tag = (e.target && e.target.tagName) || '';
    // đang gõ trong ô nhập (tên map / mã chia sẻ) → chỉ nhận ESC để bỏ focus
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      if (e.key === 'Escape' && e.target.blur) e.target.blur();
      return;
    }

    if (e.code === 'Space') { this._space = true; e.preventDefault(); return; }
    if (e.key === 'Escape') {
      if (this._zapStart != null) {
        this._zapStart = null;
        this._status('Đã huỷ đặt cột điện', false);
        this.draw();
      } else {
        this.back();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) this.redo(); else this.undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault(); this.redo(); return;
    }
    if (e.key === '=' || e.key === '+') { e.preventDefault(); this.zoomBy(1.15); return; }
    if (e.key === '-' || e.key === '_') { e.preventDefault(); this.zoomBy(1 / 1.15); return; }

    const keys = {
      '1': 'solid', '2': 'grate', '3': 'erase', '4': 'spawnA', '5': 'spawnB',
      '6': 'pspawn', '7': 'gas', '8': 'zap', '9': 'tree', '0': 'pan',
    };
    if (keys[e.key]) { e.preventDefault(); this.setTool(keys[e.key]); }
  },

  /* ═════════ chữ trạng thái ═════════ */
  _status(txt, bad, ok) {
    const el = document.getElementById('edStatus');
    if (!el) return;
    el.textContent = txt || '';
    el.style.color = bad ? '#f43f5e' : ok ? '#4ade80' : '#9fb4d8';
  },

  _hint() {
    const el = document.getElementById('edHint');
    if (!el) return;
    const m = this._mouse;
    const at = (m.c >= 0 && this.draft && m.c < this.draft.grid[0].length && m.r >= 0 && m.r < this.draft.grid.length)
      ? ' · ô ' + m.c + ',' + m.r : '';
    el.textContent = (this.TOOL_NAMES[this.tool] || '') + at + ' · zoom ' + Math.round(this.z) + 'px/ô';
  },

  /* ═════════ VẼ ═════════ */
  draw() {
    if (!this.isOpen || !this.draft || !this.ctx) return;
    if (!this.cw) this._resize();
    const ctx = this.ctx, d = this.draft, z = this.z;
    const cols = d.grid[0].length, rows = d.grid.length;
    const cw = this.cw, ch = this.ch;

    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = '#05080f';
    ctx.fillRect(0, 0, cw, ch);

    const c0 = Math.max(0, Math.floor(this.camC));
    const c1 = Math.min(cols - 1, Math.floor(this.camC + cw / z));
    const r0 = Math.max(0, Math.floor(this.camR));
    const r1 = Math.min(rows - 1, Math.floor(this.camR + ch / z));
    const sx = (c) => (c - this.camC) * z;
    const sy = (r) => (r - this.camR) * z;
    const wx = (x) => (x / this.TILE - this.camC) * z;
    const wy = (y) => (y / this.TILE - this.camR) * z;

    // nền map
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(sx(0), sy(0), cols * z, rows * z);

    // ô
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const ch2 = d.grid[r][c];
        if (ch2 === '.') continue;
        const x = sx(c), y = sy(r);
        if (ch2 === '#') {
          ctx.fillStyle = '#2a3346';
          ctx.fillRect(x, y, z, z);
          if (r === 0 || d.grid[r - 1][c] !== '#') {
            ctx.fillStyle = '#56688a';
            ctx.fillRect(x, y, z, Math.max(1, z * 0.16));
            ctx.fillStyle = '#8fa3c4';
            ctx.fillRect(x, y, z, Math.max(1, z * 0.06));
          }
          ctx.strokeStyle = 'rgba(0,0,0,0.28)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, z - 1, z - 1);
        } else if (ch2 === '-') {
          ctx.fillStyle = '#8b98b3';
          ctx.fillRect(x, y + z * 0.18, z, Math.max(2, z * 0.22));
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.fillRect(x, y + z * 0.18, z, Math.max(1, z * 0.07));
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fillRect(x + z * 0.18, y + z * 0.40, Math.max(1, z * 0.10), Math.max(2, z * 0.28));
          ctx.fillRect(x + z * 0.72, y + z * 0.40, Math.max(1, z * 0.10), Math.max(2, z * 0.28));
        }
      }
    }

    // lưới
    if (z >= 9) {
      ctx.strokeStyle = 'rgba(90,130,180,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = c0; c <= c1 + 1; c++) {
        const x = Math.round(sx(c)) + 0.5;
        ctx.moveTo(x, sy(r0));
        ctx.lineTo(x, sy(r1 + 1));
      }
      for (let r = r0; r <= r1 + 1; r++) {
        const y = Math.round(sy(r)) + 0.5;
        ctx.moveTo(sx(c0), y);
        ctx.lineTo(sx(c1 + 1), y);
      }
      ctx.stroke();
    }

    // viền map
    ctx.strokeStyle = 'rgba(34,211,238,0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx(0), sy(0), cols * z, rows * z);

    // hazard + cây
    for (const h of d.hazards) this._drawHazard(ctx, h, d, sx, sy, z);
    for (const t of d.trees) this._drawTree(ctx, t, d, sx, sy, z);

    // spawn
    for (const s of d.spawnsA) this._drawSpawn(ctx, s, 'A', '#22d3ee', wx, wy, z);
    for (const s of d.spawnsB) this._drawSpawn(ctx, s, 'B', '#f43f5e', wx, wy, z);
    if (d.playerSpawn) this._drawSpawn(ctx, [d.playerSpawn.x, d.playerSpawn.y], 'P', '#facc15', wx, wy, z);

    // cột điện đang chờ nối
    if (this._zapStart != null) {
      const c = this._zapStart;
      ctx.strokeStyle = 'rgba(250,204,21,0.9)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(sx(c) + z / 2, sy(0));
      ctx.lineTo(sx(c) + z / 2, sy(rows));
      ctx.stroke();
      if (this._mouse.c >= 0) {
        ctx.strokeStyle = 'rgba(255,80,80,0.85)';
        ctx.beginPath();
        ctx.moveTo(sx(c) + z / 2, sy(this._mouse.r) + z / 2);
        ctx.lineTo(sx(this._mouse.c) + z / 2, sy(this._mouse.r) + z / 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // ô đang trỏ
    const m = this._mouse;
    if (m.c >= 0 && m.c < cols && m.r >= 0 && m.r < rows) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx(m.c) + 1, sy(m.r) + 1, Math.max(2, z - 2), Math.max(2, z - 2));
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(sx(m.c), sy(m.r), z, z);
    }
  },

  _drawHazard(ctx, h, d, sx, sy, z) {
    if (h.kind === 'gas') {
      const fr = this._floorRow(d, h.c);
      const x = sx(h.c) + z / 2, base = sy(fr);
      const w = Math.max(4, z * 0.34), hh = Math.max(10, z * 0.9);
      const g = ctx.createRadialGradient(x, base - hh / 2, 1, x, base - hh / 2, Math.max(10, z * 1.3));
      g.addColorStop(0, 'rgba(74,222,128,0.30)');
      g.addColorStop(1, 'rgba(74,222,128,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, base - hh / 2, Math.max(10, z * 1.3), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2f6b46';
      ctx.fillRect(x - w / 2, base - hh, w, hh);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(x - w / 2, base - hh, w, Math.max(2, z * 0.18));
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(x - w / 2 + 1, base - hh * 0.55, Math.max(1, w - 2), Math.max(1, z * 0.12));
    } else if (h.kind === 'zap') {
      const f1 = this._floorRow(d, h.c), f2 = this._floorRow(d, h.c2);
      const x1 = sx(h.c) + z / 2, x2 = sx(h.c2) + z / 2;
      const y1 = sy(f1), y2 = sy(f2);
      const postH = Math.max(12, z * 0.9);
      ctx.strokeStyle = 'rgba(255,90,90,0.55)';
      ctx.lineWidth = Math.max(1, z * 0.08);
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(x1, y1 - postH);
      ctx.lineTo(x2, y2 - postH);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const [x, y] of [[x1, y1], [x2, y2]]) {
        ctx.fillStyle = '#7f1d1d';
        ctx.fillRect(x - Math.max(2, z * 0.12), y - postH, Math.max(4, z * 0.24), postH);
        ctx.fillStyle = '#f87171';
        ctx.fillRect(x - Math.max(2, z * 0.12), y - postH, Math.max(4, z * 0.24), Math.max(2, z * 0.16));
      }
    }
  },

  _drawTree(ctx, t, d, sx, sy, z) {
    const fr = this._floorRow(d, t.c);
    const x = sx(t.c) + z / 2, base = sy(fr);
    const hh = Math.max(z, (t.h || 6) * z);
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = Math.max(2, z * 0.16);
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.lineTo(x, base - hh);
    ctx.stroke();
    const r = Math.max(5, z * 0.75);
    ctx.fillStyle = 'rgba(34,197,94,0.28)';
    ctx.beginPath();
    ctx.arc(x, base - hh, r * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f9e5a';
    ctx.beginPath();
    ctx.arc(x, base - hh, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5ee08a';
    ctx.beginPath();
    ctx.arc(x - r * 0.25, base - hh - r * 0.25, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  },

  _drawSpawn(ctx, s, label, color, wx, wy, z) {
    const x = wx(s[0]), y = wy(s[1]);
    const r = Math.max(5, z * 0.42);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(x, y - r, r * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y - r, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (z >= 12) {
      ctx.fillStyle = '#04121c';
      ctx.font = '700 ' + Math.round(Math.max(8, z * 0.55)) + 'px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x, y - r + 1);
    }
  },
};
