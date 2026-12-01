/* =========================================================
 * 🎯 DAILIES — 3 NHIỆM VỤ MỖI NGÀY → THƯỞNG VÀNG
 *
 * • Nhiệm vụ bốc theo seed NGÀY (Rng.dailySeed) → mọi máy cùng ngày
 *   nhận đúng 3 nhiệm vụ giống nhau, hết ngày tự đổi bộ mới.
 * • Tiến độ cộng dồn qua nhiều trận trong ngày (ss_missions), chỉ tính
 *   trên máy mô phỏng trận (host / chơi đơn) — giống 📊 Stats.
 * • Hoàn thành → bấm NHẬN trong menu để lấy vàng (Gold.add → ví vĩnh viễn).
 *
 * Khác với 📅 Daily (thử thách seed hằng ngày): đây là nhiệm vụ thưởng.
 * ========================================================= */
window.Dailies = {
  KEY: 'ss_missions',

  /* pool nhiệm vụ — mỗi ngày bốc 3 cái khác nhau */
  POOL: [
    { id: 'kills',  icon: '☠️', name: 'Săn quái',      metric: 'kills',     target: 45,   reward: 130 },
    { id: 'heads',  icon: '🎯', name: 'Bắn đầu',       metric: 'headshots', target: 15,   reward: 150 },
    { id: 'dmg',    icon: '💥', name: 'Sát thương',    metric: 'damage',    target: 3500, reward: 120 },
    { id: 'waves',  icon: '🌊', name: 'Dọn wave',      metric: 'waves',     target: 5,    reward: 180 },
    { id: 'gold',   icon: '💰', name: 'Kiếm vàng',     metric: 'gold',      target: 600,  reward: 110 },
  ],

  state: null, // { day: 'YYYY-MM-DD', list: [{ id, target, reward, p, done, claimed }] }

  day() { return Rng.dailySeed(new Date()).key; },

  load() {
    let s = null;
    try { s = Save.getJSON(this.KEY, null); } catch (e) { s = null; }
    const ok = s && s.day === this.day() && Array.isArray(s.list) && s.list.length === 3
      && s.list.every((m) => this.poolDef(m.id));
    if (ok) {
      this.state = s;
      // dữ liệu cũ thiếu cờ → suy ra lại (không bao giờ mất tiến độ)
      for (const m of s.list) {
        m.p = Math.max(0, Math.min(m.target, +m.p || 0));
        m.done = m.p >= m.target;
        m.claimed = !!m.claimed;
      }
    } else {
      this.state = this._roll();
      this.save();
    }
  },

  save() { if (this.state) Save.setJSON(this.KEY, this.state); },

  poolDef(id) { return this.POOL.find((x) => x.id === id) || null; },

  /* bốc 3 nhiệm vụ theo seed của NGÀY — tất định, không trùng nhau */
  _roll() {
    const seed = Rng.dailySeed(new Date()).seed;
    const f = Rng.mulberry32(seed ^ 0x5bd1e995);
    const pool = this.POOL.slice();
    const list = [];
    for (let i = 0; i < 3 && pool.length; i++) {
      const def = pool.splice(Math.floor(f() * pool.length), 1)[0];
      list.push({ id: def.id, target: def.target, reward: def.reward, p: 0, done: false, claimed: false });
    }
    return { day: this.day(), list };
  },

  /* ghép định nghĩa + tiến độ để vẽ */
  items() {
    if (!this.state) return [];
    return this.state.list.map((m) => {
      const d = this.poolDef(m.id) || { icon: '❔', name: m.id, metric: '', target: m.target };
      return {
        id: m.id, icon: d.icon, name: d.name, target: m.target, reward: m.reward,
        metric: d.metric, p: m.p, done: m.done, claimed: m.claimed,
      };
    });
  },

  descOf(it) {
    const f = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    switch (it.metric) {
      case 'kills': return 'Hạ gục ' + f(it.target) + ' quái trong ngày';
      case 'headshots': return 'Bắn ' + f(it.target) + ' phát headshot';
      case 'damage': return 'Gây ' + f(it.target) + ' sát thương';
      case 'waves': return 'Dọn sạch ' + f(it.target) + ' wave';
      case 'gold': return 'Kiếm ' + f(it.target) + ' vàng trong trận';
      default: return 'Hoàn thành ' + f(it.target) + ' lần';
    }
  },

  /* cộng tiến độ — gọi từ Stats/Wave (chỉ máy đang mô phỏng trận) */
  progress(metric, n) {
    if (!this.state || !metric || !(n > 0)) return;
    if (this.state.day !== this.day()) this.load(); // qua ngày mới → bộ nhiệm vụ mới
    let changed = false;
    for (const m of this.state.list) {
      if (m.claimed || m.done) continue;
      const d = this.poolDef(m.id);
      if (!d || d.metric !== metric) continue;
      m.p = Math.min(m.target, m.p + n);
      changed = true;
      if (m.p >= m.target) {
        m.done = true;
        window.showToast && showToast('🎯 HOÀN THÀNH NHIỆM VỤ: ' + d.icon + ' ' + d.name + ' — vào menu NHẬN ' + m.reward + '💰!');
        if (window.AudioFX) AudioFX.heal();
      }
    }
    if (changed) this.save();
  },

  /* nhận thưởng — trả về số vàng nhận được (0 = chưa xong / đã nhận) */
  claim(id) {
    if (!this.state) return 0;
    const m = this.state.list.find((x) => x.id === id);
    if (!m || !m.done || m.claimed) return 0;
    m.claimed = true;
    this.save();
    const d = this.poolDef(id);
    if (window.Gold) Gold.add(m.reward);
    window.showToast && showToast('💰 NHẬN ' + m.reward + ' vàng — ' + (d ? d.icon + ' ' + d.name : id));
    if (window.AudioFX) AudioFX.reloadEnd();
    return m.reward;
  },

  doneCount() { return this.items().filter((x) => x.done).length; },
  claimable() { return this.items().filter((x) => x.done && !x.claimed).length; },

  /* ── bảng DOM trong menu ── */
  render() {
    if (!this.state) this.load();
    const sum = document.getElementById('missionSummary');
    const box = document.getElementById('missionList');
    if (!box) return;
    const items = this.items();
    const ready = items.filter((x) => x.done && !x.claimed).length;
    if (sum) {
      sum.innerHTML = '<div class="ach-sum">' +
        '<div><b>' + this.doneCount() + '/3</b><span>nhiệm vụ xong</span></div>' +
        '<div><b>' + ready + '</b><span>chờ nhận thưởng</span></div>' +
        '<div><b>' + this.day() + '</b><span>ngày (giờ máy)</span></div>' +
        '</div>';
    }
    box.innerHTML = items.map((it) => {
      const pct = Math.max(0, Math.min(100, Math.round((it.p / it.target) * 100)));
      const num = it.p >= it.target ? '✅' : this._fmt(it.p) + ' / ' + this._fmt(it.target);
      let right;
      if (it.claimed) right = '<span class="ach-badge">💰 ĐÃ NHẬN</span>';
      else if (it.done) right = '<button class="btn small primary" data-mclaim="' + it.id + '">NHẬN ' + it.reward + ' 💰</button>';
      else right = '<span class="ach-pct">+' + it.reward + ' 💰</span>';
      return '<div class="ach-row' + (it.done ? ' unlocked' : '') + '">' +
        '<span class="ach-icon">' + it.icon + '</span>' +
        '<div class="ach-main">' +
          '<div class="ach-name"><span>' + it.name + '</span>' + (it.done && !it.claimed ? '<span class="ach-badge">SẴN SÀNG</span>' : '') + '</div>' +
          '<div class="ach-desc">' + this.descOf(it) + '</div>' +
          '<div class="ach-track"><i style="width:' + pct + '%"></i></div>' +
        '</div>' +
        '<span class="ach-num">' + right + '</span>' +
      '</div>';
    }).join('') + '<p class="market-note" style="margin:10px 2px 0">Tiến độ tính trên máy này (chơi đơn / máy chủ co-op). Nhiệm vụ đổi mới mỗi ngày theo giờ máy — bấm NHẬN để cộng vàng vào ví.</p>';

    box.querySelectorAll('[data-mclaim]').forEach((btn) => {
      btn.onclick = () => {
        if (window.AudioFX) AudioFX.click();
        if (this.claim(btn.getAttribute('data-mclaim'))) this.render();
      };
    });
  },

  _fmt(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); },
};
