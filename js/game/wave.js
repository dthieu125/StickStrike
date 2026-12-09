/* =========================================================
 * WAVE — bộ máy chế độ SINH TỔN (ROGUELITE)
 * Đếm ngược → quái trồi lên theo đợt → dọn sạch → 🗺️ CHỌN ĐƯỜNG ĐI
 * (⚔️ thường / 👹 elite / 🏪 tiệm / ❤️ ôasis) → modifier 1/2/3 → lặp lại.
 * 👑 BOSS theo chu kỳ trận ĐÁNH. Chết = game over.
 * ========================================================= */
window.Wave = {
  num: 0, state: 'idle', // idle | countdown | active | intermission
  over: false,           // true = game đã kết thúc (đóng băng mọi thứ, chỉ còn hiệu ứng)
  timer: 0,
  queue: [],           // danh sách quái chờ trồi lên [{type, delay}]
  spawnPoints: null,   // ☠️ điểm trồi quái THEO MAP (mặc định = Config.WAVE.SPAWNS)
  score: 0, kills: 0,
  seed: 1,             // 🎲 seed của trận (tái lập được — thử thách hằng ngày)

  /* ── MODIFIER chọn 1/3 giữa wave (kế hoạch chuyên gia) ──
   * Hết 1 wave: hiện 3 lựa chọn random → bấm 1/2/3 (hoặc tự chọn sau 2s).
   * Modifier áp dụng cho WAVE KẾ TIẾP rồi bị xoá khi wave đó dọn sạch.
   * `mag` = ĐỘ MẶN thật của modifier (mods lưu số, không phải cờ on/off):
   *   thường +25% · HIẾM (rare: chỉ boss rơi ra) +50%.
   * `key` = ô trong Wave.mods mà nó áp vào. */
  OFFERS: [
    { id: 'dmg',    key: 'dmg',    mag: 0.25, name: '🔥 HOẢ LỰC +25%',   desc: 'Đạn của bạn mạnh hơn 25% trong wave tới' },
    { id: 'rate',   key: 'rate',   mag: 0.25, name: '⚡ BẮN NHANH +25%', desc: 'Tốc độ bắn nhanh hơn 25% trong wave tới' },
    { id: 'pierce', key: 'pierce', mag: 1,    name: '🎯 ĐẠN XUYÊN +1',   desc: 'Đạn xuyên thêm 1 mục tiêu trong wave tới' },
    { id: 'money',  key: 'money',  mag: 2,    name: '💰 THƯỞNG ×2',      desc: 'Tiền giết quái ×2 trong wave tới' },
    { id: 'heal',   key: 'heal',   mag: 0,    name: '❤️ HỒI ĐẦY MÁU',    desc: 'Hồi đầy máu NGAY LẬP TỨC' },
    { id: 'armor',  key: 'armor',  mag: 0.3,  name: '🛡️ GIÁP NẸP',       desc: 'Sát thương bạn nhận −30% trong wave tới' },
    /* modifier HIẾM — chỉ xuất hiện trong phần thưởng dọn BOSS */
    { id: 'dmg2',    key: 'dmg',    mag: 0.5, rare: true, name: '🌋 HOẢ LỰC +50%',   desc: 'Đạn mạnh hơn 50% (HIẾM — boss rơi ra)' },
    { id: 'rate2',   key: 'rate',   mag: 0.5, rare: true, name: '⚡ BẮN NHANH +50%', desc: 'Nhanh hơn 50% (HIẾM)' },
    { id: 'pierce2', key: 'pierce', mag: 2,   rare: true, name: '🎯 ĐẠN XUYÊN +2',   desc: 'Xuyên thêm 2 mục tiêu (HIẾM)' },
    { id: 'armor2',  key: 'armor',  mag: 0.5, rare: true, name: '🛡️ GIÁP NẸP 50%',   desc: 'Sát thương nhận −50% (HIẾM)' },
    { id: 'money3',  key: 'money',  mag: 3,   rare: true, name: '💎 THƯỞNG ×3',      desc: 'Tiền giết quái ×3 (HIẾM)' },
  ],
  mods: {},    // modifier ĐANG áp dụng (xoá khi wave dọn sạch)
  offers: null, // 3 lựa chọn đang hiện (null = không có gì để chọn)
  bossCleared: false, // vừa dọn xong wave CÓ BOSS → modifier hiếm xuất hiện

  /* ── 🗺️ ROGUELITE MAP/NODE — mỗi wave xong CHỌN ĐƯỜNG ĐI (kiểu Slay the Spire) ──
   * Dọn 1 wave → hiện 2-3 LÁ (node) → bấm 1/2/3 (hoặc click) chọn đường:
   *   ⚔️ battle — trận thường · 👹 elite — quái trâu/nhiều hơn nhưng VÀNG ×1.6
   *   🏪 shop   — vào tiệm KHÔNG đếm ngược · ❤️ reward — hồi 50% máu + 60-120💰 ngay
   * 👑 BOSS đến hạn (mỗi BOSS.EVERY trận ĐÁNH) → lá BOSS xuất hiện bắt buộc.
   * Quy tắc: lá đầu luôn là lá ĐÁNH · không 2 lá NGHỈ liền nhau trên đường đi.
   * Đồng hồ nghỉ ĐÓNG BĂNG khi đang chọn lá / đang ở tiệm — thư giãn mà chọn. */
  nextNodes: null,  // các lá đangOffer trên bản đồ (null = không có gì để chọn)
  nodeOpen: false,  // bảng chọn đường đang mở (đóng băng đồng hồ nghỉ)
  resting: false,   // đang NGHỈ ở tiệm (chờ cửa hàng đóng → chọn lại đường)
  lastRest: false,  // lá vừa chọn có phải lá NGHỈ? → hàng kế không cho nghỉ nữa
  nodeType: null,   // loại của TRẬN ĐANG ĐÁNH: 'battle' | 'elite' | 'boss'
  pendingElite: false, // trận KẾ là elite (đút vào _buildQueue khi dựng hàng đợi)

  /* ── 🎲 EVENT NGẪU NHIÊN — 30% sau khi dọn 1 wave, wave kế dính 1 "biến số" ── */
  EVENTS: [
    { id: 'rain', name: '🌧️ MƯA AXIT', desc: 'Giọt axit rơi từ trời trúng ai đứa dính — nhìn chớp đỏ né!' },
    { id: 'fog',  name: '🌫️ SƯƠNG MÙ', desc: 'Tầm nhìn MỌI bên (kể cả quái) còn ~300px — sníp khó ăn!' },
    { id: 'fast', name: '🏃 QUÁI CUỒNG TỐC', desc: 'Quái wave này nhanh hơn 25% — giữ khoảng cách!' },
    { id: 'rich', name: '💰 MÙA VÀNG', desc: 'Tiền giết quái +50% — săn cho đã!' },
    { id: 'zerog', name: '🌀 MẤT TRỌNG LỰC', desc: '15 giây lơ lửng — đạn vẫn bay, nhớ bám tường!' },
  ],
  event: null,        // event ĐANG chạy trong wave hiện tại
  pendingEvent: null, // event bốc cho wave KẾ TIẾP
  rainT: 0,           // đồng hồ giọt axit rơi

  _rollEvent() {
    if (Rng.next() >= Config.EVENT.CHANCE) { this.pendingEvent = null; return; }
    const ev = Rng.pick(this.EVENTS);
    this.pendingEvent = ev;
    window.showToast && showToast('🎲 EVENT wave tới: ' + ev.name + ' — ' + ev.desc);
  },

  start(seed) {
    /* 🎲 SEED: có seed → trận tái lập được (thử thách hằng ngày); không có → seed mới */
    this.seed = (typeof seed === 'number' && seed) ? Rng.setSeed(seed) : Rng.randomSeed();
    this.num = 0; this.score = 0; this.kills = 0;
    this.over = false;
    this.mods = {}; this.offers = null;
    this.event = null; this.pendingEvent = null; this.rainT = 0;
    this.bossCleared = false;
    if (window.Level) Level.stopZeroG();
    this.nextNodes = null; this.nodeOpen = false; this.resting = false;
    this.lastRest = false; this.nodeType = null; this.pendingElite = false;
    this.spawnPoints = null; // main.js gán điểm trồi theo map trước khi start
    window.Nodes && Nodes.hide();
    this.state = 'countdown';
    this.timer = Config.WAVE.COUNTDOWN;
    // 👻 C6: bắt đầu ghi bóng ma của trận (tắt/guest/custom thì Ghost tự bỏ qua)
    if (window.Ghost && !(window.Game && Game._customRun) && !(window.Game && Game._endlessMode)) {
      Ghost.start((window.Game && Game._waveMap) || 'deck', this.seed);
    }
  },

  reset() {
    this.state = 'idle'; this.over = false; this.mods = {}; this.offers = null;
    this.event = null; this.pendingEvent = null;
    this.nextNodes = null; this.nodeOpen = false; this.resting = false;
    this.lastRest = false; this.nodeType = null; this.pendingElite = false;
    window.Nodes && Nodes.hide();
    Monsters.clear();
  },

  /* random 3 lựa chọn KHÁC nhau — vừa dọn BOSS thì có 2 HIẾM + 1 thường */
  _buildOffers() {
    const rares = this.OFFERS.filter((o) => o.rare);
    let pool;
    if (this.bossCleared) {
      pool = [];
      // 2 HIẾM random
      const r = [...rares];
      for (let i = 0; i < 2 && r.length; i++) pool.push(r.splice(Rng.int(r.length), 1)[0]);
      // + 1 thường random (khác id với 2 ô hiếm cho đỡ trùng key)
      const normals = this.OFFERS.filter((o) => !o.rare && !pool.some((p) => p.key === o.key));
      if (normals.length) pool.push(Rng.pick(normals));
      window.showToast && showToast('👑 THƯỞNG BOSS: 2 lựa chọn HIẾM xuất hiện!');
    } else {
      pool = [...this.OFFERS.filter((o) => !o.rare)];
    }
    this.offers = [];
    for (let i = 0; i < 3 && pool.length; i++) {
      this.offers.push(pool.splice(Rng.int(pool.length), 1)[0]);
    }
    if (!this.bossCleared) window.showToast && showToast('⚡ Chọn 1 trong 3 cho wave tới (phím 1/2/3)!');
  },

  chooseOffer(i) {
    if (!this.offers || !this.offers[i]) return false;
    const o = this.offers[i];
    if (o.key === 'heal') {
      for (const p of Player.list) p.hp = p.maxHp; // 🤝 co-op: hồi đầy cho CẢ 2 người
    } else {
      this.mods[o.key] = o.mag; // lưu ĐỘ MẶN (dmg 0.25/0.5 · pierce 1/2 · money 2/3...)
    }
    this.offers = null;
    window.showToast && showToast('✅ Đã chọn: ' + o.name);
    return true;
  },

  /* 🤝 co-op: cộng tiền vào túi RIÊNG của người được thưởng
   * • người 1 (máy host) hoặc chơi đơn → cộng thẳng + vào ví Market máy mình
   * • người 2 (host giữ hộ) → gửi sự kiện 'gold' về máy guest để guest tự cộng vào Market CỦA NÓ */
  _credit(p, gain) {
    p.money += gain;
    if (window.Net && Net.mode === 'host' && p.idx !== 0) {
      Net.fx({ k: 'gold', v: gain });
      return;
    }
    if (window.Gold) Gold.add(gain); // vàng tích luỹ vĩnh viễn → xài ở 🏪 Market
  },

  /* ── 🗺️ dựng các LÁ trên bản đồ cho lần chọn đường kế ──
   * next battle = num + 1 (num CHỈ tăng khi ĐÁNH thật — tiệm/ôasis không đếm,
   * nên chu kỳ BOSS "mỗi 5 trận đánh" vẫn đúng như cũ). */
  _buildNodes() {
    const N = Config.ROGUE.NODES;
    const next = this.num + 1;
    const B = Config.WAVE.BOSS;
    const bossDue = next >= B.FROM && next % B.EVERY === 0;
    const BATTLE = { t: 'battle', icon: '⚔️', name: 'GẶP ĐỘI QUÂN',
      desc: 'Trận đánh thường — an toàn, vàng chuẩn' };
    const ELITE = { t: 'elite', icon: '👹', name: 'ĐỘI ELITE',
      desc: 'Quái TRÂU ×1.35 · nhanh ×1.15 · +40% số lượng — đổi lại VÀNG ×1.6, ĐIỂM ×1.5' };
    const SHOP = { t: 'shop', icon: '🏪', name: 'TIỆM NGHỈ ĐƯỜNG',
      desc: 'Vào cửa hàng KHÔNG đếm ngược — mua đồ thảnh thơi rồi chọn đường tiếp' };
    const REWARD = { t: 'reward', icon: '❤️', name: 'Ổ OÁSIS',
      desc: 'Hồi NGAY 50% máu + vàng 60-120💰 — rồi chọn đường tiếp' };
    // vừa nghỉ xong → hàng này CẤM lá nghỉ (không nghỉ 2 lần liền)
    const restPool = this.lastRest ? [] : [SHOP, REWARD];
    const cards = [];
    if (bossDue) {
      // 👑 BOSS đến hạn: lá đầu BẮT BUỘC là boss — còn lại chỉ lá NGHỈ
      // (không cho chọn trận thường để "lách" mất chu kỳ boss)
      cards.push({ t: 'boss', icon: '👑', name: 'BOSS CỘT MỐC',
        desc: 'Trận BOSS theo chu kỳ — lính ít hơn 40%, chuẩn bị tinh thần!' });
      if (restPool.length) cards.push(Rng.pick(restPool));
    } else {
      // lá đầu luôn là LÁ ĐÁNH — 30% là elite (nguy hiểm hơn nhưng béo hơn)
      cards.push(Rng.chance(0.3) ? ELITE : BATTLE);
      const fightPool = [BATTLE, ELITE];
      let restLeft = restPool.length ? 1 : 0; // mỗi hàng tối đa 1 lá nghỉ
      while (cards.length < N && (fightPool.length || restLeft)) {
        if (restLeft && Rng.chance(0.35)) {
          cards.push(Rng.pick(restPool));
          restLeft = 0;
        } else {
          cards.push(Rng.pick(fightPool));
        }
      }
    }
    this.nextNodes = cards;
    this.nodeOpen = true;
  },

  /* 🗺️ chọn 1 lá trên bản đồ (phím 1/2/3 hoặc click) */
  chooseNode(i) {
    if (!this.nodeOpen || !this.nextNodes || !this.nextNodes[i]) return false;
    const n = this.nextNodes[i];
    this.nodeOpen = false;
    this.nextNodes = null;
    window.Nodes && Nodes.hide();
    if (n.t === 'battle' || n.t === 'elite' || n.t === 'boss') {
      this.nodeType = n.t;
      this.pendingElite = n.t === 'elite';
      this.lastRest = false;
      window.showToast && showToast(n.t === 'elite'
        ? '👹 ELITE! Quái mạnh hơn nhưng vàng ×1.6 — liều ăn nhiều!'
        : (n.t === 'boss' ? '👑 Vào trận BOSS — chuẩn bị súng đạn!' : '⚔️ Trận thường — chuẩn bị!'));
      this.state = 'countdown';
      this.timer = Config.WAVE.COUNTDOWN;
      this._buildOffers(); // chọn modifier 1/2/3 CHO TRẬN NÀY (trong lúc đếm ngược)
    } else if (n.t === 'shop') {
      // 🏪 nghỉ: vào tiệm KHÔNG có đồng hồ — đóng tiệm (B) để chọn lại đường
      this.lastRest = true;
      this.resting = true;
      window.Shop && Shop.setOpen(true);
      window.showToast && showToast('🏪 Nghỉ ở tiệm — mua thoải mái, bấm B đóng tiệm để chọn đường tiếp!');
    } else if (n.t === 'reward') {
      // ❤️ ôasis: hồi 50% máu + 60-120💰 cho MỖI người (co-op), xong chọn đường tiếp luôn
      this.lastRest = true;
      const RG = Config.ROGUE.REWARD;
      const gold = RG.GOLD_MIN + Rng.int(RG.GOLD_MAX - RG.GOLD_MIN + 1);
      for (const p of Player.list) {
        const heal = Math.round(p.maxHp * Config.ROGUE.REWARD.HEAL);
        p.hp = Math.min(p.maxHp, p.hp + heal);
        this._credit(p, gold);
        Particles.text(p.x + p.w / 2, p.y - 12, '+' + heal + '❤️ +' + gold + '💰', '#7ef27a', 14);
      }
      window.showToast && showToast('❤️ Ổ oasis: mỗi người +' + Math.round(Player.list[0].maxHp * Config.ROGUE.REWARD.HEAL) + ' máu, +' + gold + '💰!');
      this._buildNodes(); // chọn đường tiếp ngay
      window.Nodes && Nodes.show();
    }
    return true;
  },

  /* 🎲 BẬT event đã bốc cho wave này (gọi khi chuyển sang 'active') */
  _activateEvent() {
    this.event = this.pendingEvent || null;
    this.pendingEvent = null;
    this.rainT = 0.4; // giọt đầu rơi nhanh thôi cho có cảm giác ngay
    if (this.event) {
      window.showToast && showToast('🎲 ' + this.event.name + ': ' + this.descOf(this.event));
      AudioFX._tone(300, 150, 0.3, 'square', 0.12);
      // 🌀 C2: event lò phản ứng → bật vùng không trọng lực 15 giây
      if (this.event.id === 'zerog' && window.Level) {
        const D = (Config.EVENT.ZEROG && Config.EVENT.ZEROG.DURATION) || Config.GRAV.DURATION;
        Level.startZeroG(D);
      }
    }
  },

  descOf(ev) { return ev ? ev.desc : ''; },

  onMonsterKilled(m) {
    if (window.Stats) Stats.onKill(m); // 📊 hạ gục + boss (dùng lastHitBy của con quái)
    /* 🤝 co-op: tiền về túi AI BẮN CHẾT (bullet nhớ lastHitBy) — không có thì người gần nhất */
    let credit = (m.lastHitBy && m.lastHitBy.money != null && !(m.lastHitBy.dead))
      ? m.lastHitBy : Player.nearest(m.x + m.w / 2, m.y + m.h / 2);
    if (!credit) credit = Player.obj;
    if (window.Cosmetics) Cosmetics.killFx(m, m.lastHitBy || credit); // 💀 hiệu ứng chết của người hạ gục
    let gain = Math.round(m.money * (this.mods.money || 1)); // modifier THƯỞNG (×2/×3)
    if (this.event && this.event.id === 'rich') gain = Math.round(gain * Config.EVENT.RICH); // 🎲 MÙA VÀNG +50%
    if (this.nodeType === 'elite') gain = Math.round(gain * Config.ROGUE.ELITE.GOLD); // 👹 ELITE vàng ×1.6
    this._credit(credit, gain);
    this.kills++;
    this.score += Math.round((m.score + this.num)
      * (this.nodeType === 'elite' ? Config.ROGUE.ELITE.SCORE : 1)); // 👹 elite điểm ×1.5
    Particles.text(m.x + m.w / 2, m.y - 6, '+' + gain + '💰', '#ffe066', 13);
  },

  /* 🤝 CO-OP cứu đồng đội: người gục nằm im, đồng đội CHẠY ĐẾN CẠNH đứng ~3s → hồi sinh 50% máu.
   * Cả 2 cùng gục mới thua. Gọi mỗi frame khi wave đang chơi. */
  REVIVE_NEED: 3,
  _reviveTick(dt) {
    const humans = Player.list;
    if (humans.length < 2) return; // chơi đơn: không có ai để cứu
    for (const d of humans) {
      if (!d.dead && d.hp > 0) continue;
      const mate = humans.find((q) => q !== d && !q.dead && q.hp > 0);
      if (!mate) continue; // cả 2 gục → game over đã xử lý
      const dist = Math.hypot(
        Level.wrapDx((mate.x + mate.w / 2) - (d.x + d.w / 2)),
        (mate.y + mate.h / 2) - (d.y + d.h / 2),
      );
      if (dist < 70) {
        const before = Math.floor(d.reviveT / this.REVIVE_NEED * 100);
        d.reviveT += dt;
        if (Math.floor(d.reviveT / this.REVIVE_NEED * 100) !== before || d.reviveT <= dt) {
          Particles.text(d.x + d.w / 2, d.y - 16,
            'Đang cứu… ' + Math.min(99, Math.round(d.reviveT / this.REVIVE_NEED * 100)) + '%', '#7ef27a', 11);
        }
        if (d.reviveT >= this.REVIVE_NEED) Player.reviveCoop(d, mate);
      } else if (d.reviveT > 0) {
        d.reviveT = Math.max(0, d.reviveT - dt * 2); // bỏ đi → thanh cứu tụt nhanh
      }
    }
  },

  /* dựng danh sách quái cho wave tiếp theo — theo GIAI (kế hoạch chuyên gia):
   * early: swarm crawler · mid: + tank giáp / kamikaze · muộn: + sniper xa
   * 👑 mỗi 5 wave (từ BOSS.FROM): BOSS CỘT MỐC trồi CUỐI CÙNG — lính thường giảm còn 60% */
  /* ── 👑 trận này có phải wave BOSS? (custom "boss sớm" đổi lịch) ── */
  _isBossWave(n) {
    const W = Config.WAVE;
    const CR = (window.Game && Game._customRun) || null;
    const from = (CR && CR.bossEarly) ? 1 : W.BOSS.FROM;
    const every = (CR && CR.bossEarly) ? 3 : W.BOSS.EVERY;
    return n >= from && n % every === 0;
  },

  _buildQueue() {
    this.num++;
    const W = Config.WAVE;
    const isBossWave = this._isBossWave(this.num);
    const bossMul = isBossWave ? 0.6 : 1; // wave boss: ít lính thường hơn để tập trung boss
    const q = [];
    const crawlers = Math.round((W.CRAWLER_BASE + (this.num - 1) * W.CRAWLER_PER_WAVE) * bossMul);
    const spitters = this.num >= W.SPITTER_FROM ? Math.floor((this.num - 1) * 0.8 * bossMul) : 0;
    const brutes = this.num % W.BRUTE_EVERY === 0 ? Math.floor(this.num / W.BRUTE_EVERY * bossMul) : 0;
    const tanks = this.num >= W.TANK_FROM ? Math.floor(((this.num - W.TANK_FROM) / W.TANK_EVERY + 1) * bossMul) : 0;
    const kamikazes = this.num >= W.KAMIKAZE_FROM ? Math.floor(((this.num - W.KAMIKAZE_FROM) / W.KAMIKAZE_EVERY + 1) * bossMul) : 0;
    const snipers = this.num >= W.SNIPER_FROM ? Math.floor(((this.num - W.SNIPER_FROM) / W.SNIPER_EVERY + 1) * bossMul) : 0;
    for (let i = 0; i < crawlers; i++) q.push('crawler');
    for (let i = 0; i < spitters; i++) q.push('spitter');
    for (let i = 0; i < brutes; i++) q.push('brute');
    for (let i = 0; i < tanks; i++) q.push('tank');
    for (let i = 0; i < kamikazes; i++) q.push('kamikaze');
    for (let i = 0; i < snipers; i++) q.push('sniper');
    // 👹 ELITE: thêm +40% lính (làm tròn lên) — đội đông hơn hẳn
    if (this.pendingElite) {
      const extra = Math.ceil(crawlers * Config.ROGUE.ELITE.EXTRA);
      for (let i = 0; i < extra; i++) q.push('crawler');
    }
    // xáo trộn + rải đều thời gian trồi lên
    Rng.shuffle(q);
    const interval = 1.6 - Math.min(0.9, this.num * 0.08);
    this.queue = q.map((type, i) => ({ type, delay: 0.4 + i * interval }));
    // 👑 BOSS trồi SAU CÙNG — dọn lính trước, nghỉ tay chút rồi boss ló mặt
    // 🎭 kiểu boss xoay vòng: 5→cannon · 10→drone · 15→worm · 20→shield · 25→cannon...
    if (isBossWave) {
      this.queue.push({
        type: 'boss',
        delay: 0.4 + q.length * interval + 1.6,
        bossKind: Config.WAVE.BOSS.kindForWave(this.num),
      });
    }
    // 👹 BOSS NHỎ: wave thường đủ hạn (3, 6, 9... trừ wave boss lớn) → trồi CUỐI CÙNG
    const isMiniWave = !isBossWave && this.num >= W.ELITE_MINI.FROM && this.num % W.ELITE_MINI.EVERY === 0;
    if (isMiniWave) this.queue.push({ type: 'elite_mini', delay: 0.4 + q.length * interval + 1.2 });
    this.spawnT = 0;
  },

  update(dt) {
    const p = Player.obj;
    switch (this.state) {
      case 'countdown':
        this.timer -= dt;
        // modifier 1/2/3 cho trận này (đã chọn lá xong) — tự chọn random nếu lơ là
        if (this.offers) {
          // 📱 mobile: nút ⟳/số cũng chọn modifier được — đọc input ĐANG HOẠT ĐỘNG
          const inp = (window.Mobile && Mobile.active()) ? Mobile.input : window.Input;
          if (inp) {
            if (inp.wasPressed('slot0')) this.chooseOffer(0);
            else if (inp.wasPressed('slot1')) this.chooseOffer(1);
            else if (inp.wasPressed('slot2')) this.chooseOffer(2);
          }
          if (this.offers && this.timer <= 2) this.chooseOffer(Rng.int(this.offers.length));
        }
        // 🎯 PERK ĐẦU RUN: chọn bằng 1/2/3 trong lúc đếm ngược; hết giờ tự bốc
        if (window.RunPerk && RunPerk.offers) {
          const pin = (window.Mobile && Mobile.active()) ? Mobile.input : window.Input;
          if (pin) {
            if (pin.wasPressed('slot0')) RunPerk.choose(0);
            else if (pin.wasPressed('slot1')) RunPerk.choose(1);
            else if (pin.wasPressed('slot2')) RunPerk.choose(2);
          }
        }
        if (this.timer <= 0) {
          if (window.RunPerk && RunPerk.offers) RunPerk.choose(Rng.int(RunPerk.offers.length));
          this._buildQueue();
          this.state = 'active';
          this._activateEvent(); // 🎲 event bốc từ lần nghỉ trước (nếu có)
        }
        break;

      case 'active':
        // trồi dần từng con
        this.spawnT -= dt;
        if (this.queue.length > 0 && this.spawnT <= 0) {
          const item = this.queue.shift();
          const spots = this.spawnPoints || Config.WAVE.SPAWNS; // điểm trồi THEO MAP đang chơi
          const sp = Rng.pick(spots);
          // 🎲 event QUÁI CUỒNG TỐC: quái wave này nhanh hơn (đút mult vào lúc spawn)
          // 👹 ELITE: nhanh hơn ×1.15 + TRÂU hơn ×1.35 (hpMul)
          let spdMul = (this.event && this.event.id === 'fast') ? (1 + Config.EVENT.FAST) : 1;
          let hpMul = 1;
          if (this.nodeType === 'elite') {
            spdMul *= Config.ROGUE.ELITE.SPEED;
            hpMul = Config.ROGUE.ELITE.HP;
          }
          // 🎛️ CUSTOM: máu/tốc quái × theo mutator đã chọn
          const CR = (window.Game && Game._customRun) || null;
          if (CR) { hpMul *= CR.hpMul || 1; spdMul *= CR.speedMul || 1; }
          // 🧱 VÔ TẬN: độ khó tăng theo số phòng đã đi qua
          if (window.Game && Game._endlessMode && window.Endless) {
            const em = Endless.mult();
            hpMul *= em.hp;
            spdMul *= em.speed;
          }
          // 🧬 ELITE AFFIX: node elite (theo tỉ lệ) + boss nhỏ (luôn có) — boss lớn KHÔNG affix
          let affix = null;
          const AF = Config.WAVE.ELITE_AFFIX;
          if (item.type !== 'boss') {
            if (item.type === 'elite_mini') affix = Rng.pick(AF.LIST);
            else if (this.nodeType === 'elite' && Rng.chance(AF.CHANCE)) {
              affix = Rng.pick(AF.LIST);
            }
          }
          Monsters.spawn(item.type, sp[0], sp[1], this.num, spdMul, hpMul,
            { bossKind: item.bossKind, affix });
          if (item.type === 'boss') {
            const BK = Config.WAVE.BOSS.KINDS[item.bossKind] || { icon: '👑', name: 'BOSS' };
            window.showToast && showToast(`${BK.icon} ${BK.name} XUẤT HIỆN! Bắn vào chấm vàng = ×2 sát thương!`);
            AudioFX._tone(90, 60, 0.8, 'sawtooth', 0.18);
          }
          if (item.type === 'elite_mini') {
            window.showToast && showToast('👹 BOSS NHỎ xuất hiện! Máu cạn nửa là nó CUỒNG NỘ!');
            AudioFX._tone(110, 70, 0.6, 'sawtooth', 0.16);
          }
          this.spawnT = 0.35;
        }
        // 🎲 event MƯA AXIT: giọt axit rơi ngẫu nhiên quanh người chơi
        if (this.event && this.event.id === 'rain') {
          this.rainT -= dt;
          if (this.rainT <= 0) {
            this.rainT = Config.EVENT.RAIN.EVERY;
            for (let i = 0; i < Config.EVENT.RAIN.DROPS; i++) {
              const rx = p.x + (Math.random() - 0.5) * 2 * (160 + Math.random() * 320); // quanh người ±160-480
              Bullets.fireProjectile(rx, Math.max(60, p.y - 420), Math.PI / 2, {
                id: 'rain-acid', acid: true, kind: 'proj', damage: Config.EVENT.RAIN.DMG,
                explodeRadius: Config.EVENT.RAIN.RADIUS, projSpeed: Config.EVENT.RAIN.SPEED,
                shakeOnBoom: 1.2,
              }, 'M');
            }
          }
        }
        // hết quái + sạch màn → wave hoàn thành!
        if (this.queue.length === 0 && Monsters.list.every((m) => m.dead)) {
          const bonus = Config.WAVE.CLEAR_BONUS + this.num * Config.WAVE.CLEAR_BONUS_PER_WAVE;
          // 🤝 co-op: thưởng dọn wave cho CẢ 2 người (tiền riêng túi từng người)
          for (const pl of Player.list) {
            this._credit(pl, bonus);
            Particles.text(pl.x + pl.w / 2, pl.y - 6, '+' + bonus + '💰', '#ffe066', 13);
          }
          this.score += bonus;
          // 🏆 BẤT BẠI: dọn tới Wave 10 mà chưa gục lần nào → tiến độ tăng dần
          if (window.Stats && window.Achievements && Stats.deaths === 0) {
            Achievements.best('flawless10', this.num);
          }
          // vừa dọn wave BOSS → modifier HIẾM xuất hiện ở lần chọn kế
          this.bossCleared = this._isBossWave(this.num);
          this.mods = {};   // modifier cũ hết hạn khi wave dọn sạch
          this.event = null; // 🎲 event cũng hết hiệu lực khi wave dọn
          if (window.Level) Level.stopZeroG(); // 🌀 hết mất trọng lực
          this.offers = null;
          this.nodeType = null; this.pendingElite = false; // 👹/👑 hết hiệu lực khi wave dọn
          this.state = 'intermission';
          if (window.Dailies) Dailies.progress('waves', 1); // 🎯 nhiệm vụ ngày
          this.timer = Config.WAVE.INTERMISSION;
          this._buildNodes(); // 🗺️ hiện BẢN ĐỒ chọn đường (modifier chọn SAU khi chọn lá)
          window.Nodes && Nodes.show();
          window.showToast && showToast('🗺️ Dọn sạch! Chọn đường đi tiếp — bấm 1/2/3 hoặc click thẻ');
          this._rollEvent();   // 🎲 30% bốc 1 event bất ngờ cho wave tới
          // 💾 lưu checkpoint để có thể TIẾP TỤC sau (chỉ chơi đơn — trận mạng không lưu)
          if (window.RunSave && !(window.Net && Net.mode !== 'off')) RunSave.save();
          AudioFX.reloadEnd(); // tiếng "hoành thành" tạm
        }
        break;

      case 'intermission':
        // 🏪 đang NGHỈ ở tiệm: đồng hồ đóng băng — chờ cửa hàng đóng → hiện lại bản đồ
        if (this.resting) {
          if (window.Shop && !Shop.open) {
            this.resting = false;
            this._buildNodes();
            window.Nodes && Nodes.show();
          }
          break;
        }
        // 🗺️ bảng chọn ĐƯỜNG mở → đồng hồ ĐÓNG BĂNG, chọn lá 1/2/3 thoải mái
        if (this.nodeOpen) {
          const inp = window.Input;
          if (inp) {
            if (inp.wasPressed('slot0')) this.chooseNode(0);
            else if (inp.wasPressed('slot1')) this.chooseNode(1);
            else if (inp.wasPressed('slot2')) this.chooseNode(2);
          }
          break;
        }
        break;
    }

    // 🤝 co-op: tick cứu đồng đội (đang chơi, chưa thua) — cả 2 gục hết mới game over
    if (this.state !== 'idle' && !this.over) this._reviveTick(dt);

    // 🤝 co-op: CHỈ THUA khi CẢ 2 người gục (1 gục thì đồng đội chạy đến cứu)
    const allDead = Player.list.length > 0
      && Player.list.every((q) => q.dead || q.hp <= 0);
    if (allDead && this.state !== 'idle') {
      this.gameOver();
    }
  },

  gameOver() {
    this.state = 'idle';
    this.over = true; // trận đã xong — main.js đóng băng mọi nhân vật (góp ý người chơi)
    this.nodeOpen = false; this.resting = false;
    this.nextNodes = null;
    window.Nodes && Nodes.hide();
    // 💀 gục = hết lượt → xoá checkpoint (không cho "tiếp tục" trận đã thua)
    const endless = !!(window.Game && Game._endlessMode);
    if (window.RunSave && !endless) RunSave.clear();
    // 🎛️ CHẠY TÙY CHỈNH: điểm × hệ số khó, bảng riêng, không lẫn kỷ lục thường
    const CR = (window.Game && Game._customRun) || null;
    let shownScore = this.score, recW = false, recS = false;
    if (CR && window.CustomRun) {
      shownScore = CustomRun.finalScore(this.score, CR);
      if (window.Game) Game._customWaveScore = this.score;
      CustomRun.submit(this.num, shownScore, CR); // lỗi mạng thì bỏ qua
    } else if (endless) {
      /* 🧱 VÔ TẬN: kỷ lục là SỐ PHÒNG (Endless.best) + checkpoint riêng —
       * không ghi lẫn kỷ lục wave/ngày thường. */
      shownScore = this.score;
    } else {
      // lưu kỷ lục
      const bestWave = Save.getNum('ss_bestWave', 0);
      const bestScore = Save.getNum('ss_bestScore', 0);
      if (this.num > bestWave) Save.set('ss_bestWave', this.num);
      if (this.score > bestScore) Save.set('ss_bestScore', this.score);
      recW = Math.max(bestWave, this.num) === this.num;
      recS = Math.max(bestScore, this.score) === this.score;
      // 📅 trận THỬ THÁCH NGÀY → ghi vào bảng riêng (không lẫn kỷ lục thường)
      if (window.Daily && window.Game && Game._dailyKey) {
        const r = Daily.submit(this.num, this.score);
        if (r.better) Save.set('ss_dailyBeat', Game._dailyKey);
      }
    }
    // 👻 C6: chốt bóng ma (lưu nếu trận này tốt hơn kỷ lục của map)
    if (window.Ghost && !CR && !endless) Ghost.stop(this);
    Menu.showGameOver(this.num, shownScore, recW, recS);
  },
};
