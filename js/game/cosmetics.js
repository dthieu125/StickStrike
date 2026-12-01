/* =========================================================
 * 🎨 COSMETICS — ĐỒ TRANG TRÍ mua bằng vàng, KHÔNG tăng sức mạnh
 *
 * 5 nhóm (mỗi nhóm dùng 1 món):
 *   trail — vệt chạy sau chân      flash — màu loé nòng
 *   death — hiệu ứng khi hạ gục    hat   — mũ vẽ thêm
 *   skin  — bộ màu sơn súng
 *
 * Mua 1 lần dùng MÃI (ss_cosmetics). Đang mặc gì thì ghi vào
 * `p.cos` (dữ liệu trần) để main.js tự vẽ và snapshot co-op gửi được.
 * Không có món nào đổi sát thương/máu/tốc độ — chỉ để đẹp.
 * ========================================================= */
window.Cosmetics = {
  KEY: 'ss_cosmetics',
  CATS: ['trail', 'flash', 'death', 'hat', 'skin'],

  /* 12 món — vừa đúng 3 hàng × 4 ô của lưới chợ */
  LIST: [
    { id: 'trail_fire', cat: 'trail', icon: '🔥', name: 'Vệt lửa', price: 320,
      desc: 'Vệt lửa cam bốc lên sau mỗi bước chạy', colors: ['#ff8a3c', '#ffd166', '#ff5a1f'] },
    { id: 'trail_ice', cat: 'trail', icon: '❄️', name: 'Vệt băng', price: 320,
      desc: 'Bụi băng xanh lấp lánh đọng lại sau chân', colors: ['#7dd3fc', '#d8fbff', '#38bdf8'] },
    { id: 'trail_void', cat: 'trail', icon: '🌀', name: 'Vệt hư không', price: 380,
      desc: 'Tàn tro tím trôi ngược lên như xé không gian', colors: ['#c084fc', '#7c3aed', '#a855f7'] },

    { id: 'flash_gold', cat: 'flash', icon: '✨', name: 'Loé hoàng kim', price: 280,
      desc: 'Chớp nòng vàng rực — giàu sang từ phát đạn đầu',
      stops: ['rgba(255,246,210,0.95)', 'rgba(255,209,64,0.8)', 'rgba(255,170,40,0)'] },
    { id: 'flash_toxic', cat: 'flash', icon: '☢️', name: 'Loé độc tố', price: 280,
      desc: 'Chớp nòng xanh axit, nhìn là biết đạn có độc',
      stops: ['rgba(230,255,235,0.95)', 'rgba(93,255,155,0.8)', 'rgba(30,200,90,0)'] },

    { id: 'death_pixel', cat: 'death', icon: '💥', name: 'Vỡ pixel', price: 420,
      desc: 'Hạ gục → nạn nhân vỡ thành ô vuông nhiều màu', mode: 'pixel',
      colors: ['#ff5c5c', '#ffd166', '#7df3ff', '#c084fc'] },
    { id: 'death_soul', cat: 'death', icon: '👻', name: 'Linh hồn bay', price: 460,
      desc: 'Hạ gục → linh hồn tím bốc lên rồi tan', mode: 'soul',
      colors: ['#c084fc', '#e9d5ff', '#8b5cf6'] },

    { id: 'hat_crown', cat: 'hat', icon: '👑', name: 'Vương miện', price: 500,
      desc: 'Mũ miện vàng — vua của boong tàu', hat: 'crown' },
    { id: 'hat_horns', cat: 'hat', icon: '😈', name: 'Sừng quỷ', price: 450,
      desc: 'Cặp sừng đỏ cong — chơi game theo phong cách ác', hat: 'horns' },
    { id: 'hat_halo', cat: 'hat', icon: '😇', name: 'Hào quang', price: 450,
      desc: 'Vòng sáng thiên thần lơ lửng trên đầu', hat: 'halo' },

    { id: 'skin_gold', cat: 'skin', icon: '🥇', name: 'Sơn hoàng kim', price: 600,
      desc: 'Toàn bộ súng phủ vàng — bắn đạn cũng thấy sang',
      palette: { metal: '#ffd76b', dark: '#8a6a1f', wood: '#b8860b', olive: '#c9a227' } },
    { id: 'skin_neon', cat: 'skin', icon: '💠', name: 'Sơn neon', price: 600,
      desc: 'Súng neon cyan phát sáng trong khoang tàu tối',
      palette: { metal: '#7df3ff', dark: '#1b4b5a', wood: '#2a6a7d', olive: '#3a8fa0' } },
  ],

  state: {
    owned: {},                                        // id → true
    equipped: { trail: null, flash: null, death: null, hat: null, skin: null },
  },

  /* ─────────── LƯU / NẠP ─────────── */
  load() {
    try {
      const s = Save.getJSON(this.KEY, null);
      if (s && typeof s === 'object') {
        const owned = {};
        if (s.owned && typeof s.owned === 'object') {
          for (const id in s.owned) {
            if (s.owned[id] && this.def(id)) owned[id] = true;
          }
        }
        this.state.owned = owned;
        for (const cat of this.CATS) {
          const id = s.equipped && s.equipped[cat];
          const d = id ? this.def(id) : null;
          this.state.equipped[cat] = (d && d.cat === cat && owned[id]) ? id : null;
        }
      }
    } catch (e) { /* file lưu hỏng → dùng mặc định */ }
  },

  save() { Save.setJSON(this.KEY, this.state); },

  def(id) { return this.LIST.find((x) => x.id === id) || null; },
  owned(id) { return !!this.state.owned[id]; },
  equippedId(cat) { return this.state.equipped[cat] || null; },
  equippedDef(cat) { const id = this.equippedId(cat); return id ? this.def(id) : null; },

  /* MUA — tự mặc luôn cho thấy hiệu quả ngay */
  buy(id) {
    const d = this.def(id);
    if (!d || this.owned(id)) return false;
    if (!window.Gold || !Gold.spend(d.price)) return false;
    this.state.owned[id] = true;
    this.state.equipped[d.cat] = id;
    this.save();
    this.applyAll();
    return true;
  },

  /* MẶC món đã mua (đổi qua lại không mất vàng) */
  equip(id) {
    const d = this.def(id);
    if (!d || !this.owned(id)) return false;
    this.state.equipped[d.cat] = id;
    this.save();
    this.applyAll();
    return true;
  },

  /* BỎ món đang mặc của nhóm (mũ trở về mũ ở ⚙️ Cài đặt) */
  unequip(cat) {
    if (!this.state.equipped[cat]) return false;
    this.state.equipped[cat] = null;
    this.save();
    this.applyAll();
    return true;
  },

  /* gói "đang mặc" thành dữ liệu trần — gửi mạng + vẽ + snapshot đều dùng */
  worn() {
    const tr = this.equippedDef('trail');
    const fl = this.equippedDef('flash');
    const de = this.equippedDef('death');
    const ha = this.equippedDef('hat');
    const sk = this.equippedDef('skin');
    return {
      trail: tr ? tr.id : null, trailCol: tr ? tr.colors : null,
      flash: fl ? fl.id : null, flashCol: fl ? fl.stops : null,
      death: de ? de.id : null, deathMode: de ? de.mode : null, deathCol: de ? de.colors : null,
      hat: ha ? ha.hat : null,
      skin: sk ? sk.id : null, skinPal: sk ? sk.palette : null,
    };
  },

  /* gắn bộ đang mặc lên 1 người chơi */
  apply(p) {
    if (!p) return;
    p.cos = this.worn();
    p.hat = p.cos.hat || Config.PLAYER.HAT;
  },

  /* gắn bộ của NGƯỜI KHÁC (co-op: nhận từ gói input) */
  applyCos(p, cos) {
    if (!p) return;
    p.cos = cos || null;
    p.hat = (cos && cos.hat) || Config.PLAYER.HAT;
  },

  applyAll() {
    if (!window.Player || !Player.list) return;
    for (const p of Player.list) {
      if (p.idx === 0 || p === Player.obj) this.apply(p);
    }
  },

  /* 💨 vệt chân — Player.update gọi mỗi bước, tự giới hạn tần số */
  trailTick(p, dt) {
    const c = p.cos;
    if (!c || !c.trailCol) return;
    if (!p.onGround || Math.abs(p.vx) < 40 || p.hp <= 0) return;
    p._cosT = (p._cosT || 0) - dt;
    if (p._cosT > 0) return;
    p._cosT = 0.045;
    const col = c.trailCol[Math.floor(Math.random() * c.trailCol.length)];
    Particles.add({
      type: 'dot',
      x: p.x + p.w / 2 + (Math.random() - 0.5) * p.w * 0.5,
      y: p.y + p.h - 2,
      vx: -p.vx * 0.10 + (Math.random() - 0.5) * 24,
      vy: -18 - Math.random() * 26,
      life: 0.26 + Math.random() * 0.18,
      size: 1.6 + Math.random() * 1.8,
      color: col, gravity: -14,
    });
  },

  /* 💀 hiệu ứng khi hạ gục — đọc món của NGƯỜI BẮN (owner), không có thì thôi */
  killFx(m, owner) {
    const c = owner && owner.cos;
    if (!c || !c.deathMode || !m) return;
    const x = m.x + m.w / 2, y = m.y + m.h / 2;
    const cols = c.deathCol || ['#ff5c5c'];
    if (c.deathMode === 'soul') {
      Particles.add({ type: 'ring', x, y, vx: 0, vy: 0, life: 0.42, size: 14, color: cols[2] || cols[0] });
      for (let i = 0; i < 10; i++) {
        Particles.add({
          type: 'dot', x: x + (Math.random() - 0.5) * m.w,
          y: y + (Math.random() - 0.5) * m.h,
          vx: (Math.random() - 0.5) * 26, vy: -40 - Math.random() * 60,
          life: 0.7 + Math.random() * 0.5, size: 2 + Math.random() * 2.4,
          color: cols[i % cols.length], gravity: -8,
        });
      }
      Particles.text(x, y - m.h * 0.7, '👻', cols[1] || cols[0], 15, true);
    } else { // pixel
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 70 + Math.random() * 130;
        Particles.add({
          type: 'dot', x, y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 50,
          life: 0.32 + Math.random() * 0.3, size: 2.6 + Math.random() * 2.4,
          color: cols[i % cols.length], gravity: 260,
        });
      }
    }
  },
};
