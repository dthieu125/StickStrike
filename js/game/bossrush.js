/* =========================================================
 * BOSS RUSH — ⏱️ THỬ THÁCH THỜI GIAN (đấu trùm liên tục)
 * • Hạ COUNT boss liên tiếp trên Đấu Trường; đồng hồ chạy từ boss đầu.
 * • Xong hết (hoặc gục) → lưu thời gian vào BẢNG XẾP HẠNG LOCAL
 *   (localStorage['ss_bossRush'], giữ TOP 5 thời gian nhanh nhất).
 * • Player chết = thất bại (không hồi sinh).
 * ========================================================= */
window.BossRush = {
  KEY: Config.BOSSRUSH.KEY,

  state: 'idle',   // idle | ready | run | done
  total: 0, idx: 0, time: 0, readyT: 0, gapT: 0,
  boss: null, mapDef: null, won: false, result: null,
  _bestCache: undefined, // 🚀 cache kỷ lục — HUD gọi mỗi frame, KHÔNG đọc localStorage liên tục

  /* ── bảng xếp hạng local ── */
  load() {
    try {
      const a = JSON.parse(localStorage.getItem(this.KEY) || '[]');
      if (Array.isArray(a)) {
        const list = a.filter((v) => typeof v === 'number' && isFinite(v) && v > 0);
        this._bestCache = list.length ? list[0] : null;
        return list;
      }
    } catch (e) { /* hỏng → rỗng */ }
    this._bestCache = null;
    return [];
  },

  save(list) {
    try { localStorage.setItem(this.KEY, JSON.stringify(list)); } catch (e) { /* bỏ qua */ }
    this._bestCache = list.length ? list[0] : null;
  },

  board() { return this.load(); },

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

  /* lưu 1 thời gian vào top N — trả về { best, isRecord, rank } */
  record(t) {
    const list = this.load();
    const before = list.length ? list[0] : null;
    const arr = list.concat([t]).sort((a, b) => a - b).slice(0, Config.BOSSRUSH.TOP);
    this.save(arr);
    const best = arr.length ? arr[0] : null;
    return {
      best,
      isRecord: before == null || t < before,
      rank: arr.indexOf(t) + 1,
    };
  },

  /* ── vòng đời 1 lượt chơi ── */
  start(mapDef) {
    this.mapDef = mapDef || (window.Maps && Maps.colosseum) || null;
    this.total = Config.BOSSRUSH.COUNT;
    this.idx = 0;
    this.time = 0;
    this.readyT = Config.BOSSRUSH.READY;
    this.gapT = 0;
    this.boss = null;
    this.won = false;
    this.result = null;
    this.state = 'ready';
  },

  reset() {
    this.state = 'idle';
    this.boss = null;
    this.result = null;
    this.mapDef = null;
  },

  update(dt) {
    if (this.state === 'ready') {
      this.readyT -= dt;
      if (this.readyT <= 0) {
        this.readyT = 0;
        this.state = 'run';
        this._spawnBoss();
      }
      return;
    }
    if (this.state !== 'run') return;

    this.time += dt;

    // boss vừa gục → chuyển boss kế / kết thúc
    if (this.boss && this.boss.dead) {
      this.boss = null;
      this.idx++;
      if (this.idx >= this.total) { this._finish(true); return; }
      this.gapT = Config.BOSSRUSH.GAP;
    }
    if (!this.boss) {
      this.gapT -= dt;
      if (this.gapT <= 0) this._spawnBoss();
    }
  },

  /* người chơi gục → thất bại ngay (không hồi sinh) */
  fail() {
    if (this.state !== 'run' && this.state !== 'ready') return;
    this._finish(false);
  },

  _spawnBoss() {
    const i = Math.min(this.idx, this.total - 1);
    const md = this.mapDef;
    const s = (md && md.spawns && (md.spawns.B || md.spawns.A)) || [[1400, 650]];
    const sp = s[Math.floor(Math.random() * s.length)];
    const ox = Level.offsetX || 0;
    const kind = Config.WAVE.BOSS.ORDER[i % Config.WAVE.BOSS.ORDER.length];
    this.boss = Monsters.spawn(
      'boss',
      sp[0] + ox, sp[1],
      Config.BOSSRUSH.WAVE[i] != null ? Config.BOSSRUSH.WAVE[i] : 4 + i * 3,
      Config.BOSSRUSH.SPEED_MUL[i] || 1,
      Config.BOSSRUSH.HP_MUL[i] || 1,
      { bossKind: kind }
    );
    if (this.boss) this.boss.bossRushNo = i + 1;
    const BK = Config.WAVE.BOSS.KINDS[kind] || { icon: '👑', name: 'BOSS' };
    window.showToast && showToast(`${BK.icon} ${BK.name} — BOSS ` + (i + 1) + '/' + this.total + ' XUẤT HIỆN!');
    AudioFX._tone(120, 60, 0.5, 'sawtooth', 0.14);
  },

  _finish(won) {
    this.state = 'done';
    this.won = won;
    const time = won ? this.time : null;
    let rec = { best: this.best(), isRecord: false, rank: 0 };
    if (won) rec = this.record(time);
    this.result = {
      won, time, best: rec.best, isRecord: rec.isRecord,
      rank: rec.rank, list: this.load(),
    };
    if (window.Menu) Menu.showBossRushEnd(this.result);
  },

  /* ── UI: bảng xếp hạng trong menu (panel mở rộng) ── */
  boardHtml() {
    const list = this.load();
    if (!list.length) {
      return '<div class="br-empty">Chưa có kỷ lục — hãy là người đầu tiên! ⏱️</div>';
    }
    return '<div class="br-list">' + list.map((t, i) =>
      '<div class="br-row' + (i === 0 ? ' top' : '') + '">' +
        '<span class="br-rank">' + (i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '#' + (i + 1)) + '</span>' +
        '<span class="br-time">' + this.fmt(t) + '</span>' +
      '</div>').join('') + '</div>';
  },

  renderBoard(id) {
    const el = document.getElementById(id || 'brBoard');
    if (el) el.innerHTML = this.boardHtml();
  },
};
