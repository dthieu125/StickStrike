/* =========================================================
 * CONFIG — MỌI SỐ LIỆU CỦA GAME NẰM Ở ĐÂY
 * Muốn chỉnh cảm giác game chỉ cần sửa số ở file này.
 * ========================================================= */
window.Config = {
  // Kích thước cửa sổ game
  CANVAS_W: 1280,
  CANVAS_H: 720,

  /* ── 🪟 KHUNG NHÌN CO GIÃN THEO CỬA SỔ ──
   * Kéo cửa sổ rộng ra → thấy nhiều map hơn theo chiều ngang; map được
   * NỚI THÊM ở hai bên (Level.refit) để không lộ khoảng trống.
   * Chiều cao thế giới giữ nguyên 720px, bề ngang tính theo tỉ lệ cửa sổ. */
  VIEW: {
    MIN_W: 1024,     // hẹp nhất (cửa sổ dọc / mobile) — đủ chỗ cho bảng Cửa Hàng 960px
    MAX_W: 2880,     // rộng nhất (ultrawide) — chặn map phình vô hạn
    MIN_ASPECT: 1.25,
    MAX_ASPECT: 3.2,
    SIDE_ROOM: 640,  // map rộng hơn khung nhìn ít nhất chừng này (2 bên cộng lại)
  },

  // Kích thước 1 ô tilemap (px)
  TILE: 32,

  // Vật lý chung
  GRAVITY: 2200,
  MAX_FALL: 1200,

  // Đường ngắm mờ giúp canh đạn (bật/tắt trong game bằng phím T)
  AIM_GUIDE: true,
  // 🎯 ĐƯỜNG NGẮM — user chỉnh ở ⚙️ CÀI ĐẶT (menu.js lưu localStorage 'ss_aim')
  // WIDTH: độ dày nét · ALPHA: độ đậm 0-1 · COLOR: màu hex · DASH: 'a,b' nét đứt, '0' = liền
  AIM: { WIDTH: 2, ALPHA: 0.35, COLOR: '#a0f0ff', DASH: '4,7' },

  // Vụ NỔ xuyên chướng ngại: nổ BÊN KIA tường (không nhìn thẳng) vẫn làm mất
  // một PHẦN TRĂM MÁU; nổ ngay DƯỚI sàn mỏng (1 ô) dưới chân địch thì nặng hơn
  EXPLODE: {
    THROUGH_WALL: 0.5,   // nổ bị tường chặn → trúng 50% máu tối đa
    THROUGH_FLOOR: 0.75, // nổ dưới sàn mỏng 1 ô đang đứng → trúng 75% máu tối đa
  },

  // HỘP ĐẠN rải trên map: lượng đạn random 50%-100% băng đầy, dự trữ tối đa 2 băng
  AMMO: {
    BOX_MIN: 0.5,        // ít nhất 50% băng đầy
    SPARE_CAP: 2,        // dự trữ tối đa = 2 × băng đầy (không tích trữ vô hạn)
    BOXES_PER_MAP: 4,    // số hộp đạn rải xen kẽ với súng
    /* 🔫 hộp đạn GATLING (khẩu độc quyền chợ): chỉ 10% số hộp là của Gatling,
     *    hộp nào trúng thì +100 viên và PHÁT ÁNH SÁNG VÀNG để dễ nhận ra */
    GAT_CHANCE: 0.1,
    GAT_AMOUNT: 100,
  },

  /* ── 🔫 SÚNG ĐỘC QUYỀN CHỢ — bán duy nhất ở 🏪 MARKET bằng vàng tích luỹ ──
   * price    = giá mua khẩu (mua 1 lần, SỞ HỮU VĨNH VIỄN — lưu ss_guns)
   * startAmmo= đạn dự trữ nhận khi vừa mua / vào trận (GIỚI HẠN — hết phải kiếm)
   * maxMag   = băng đạn ở nâng cấp MAX
   * upgBase  = mốc giá nâng cấp (nhân ×2 rồi làm tròn bội số mult8) */
  MARKET_GUNS: {
    gatling: { price: 8888, startAmmo: 100, maxMag: 500, upgBase: 500, upgX2: 2, mult8: 8 },
  },

  /* ── 🛒 CỬA HÀNG giữa wave (vẽ bằng canvas, bấm bằng chuột/touch) ── */
  SHOP: {
    REFILL: 50,         // nạp đầy đạn mọi khẩu thường
    MEDKIT: 75,         // hồi 50 máu
    GAT_AMMO_PRICE: 88, // 🔫 100 viên đạn Gatling (đạn giới hạn của khẩu độc quyền)
  },

  // Vũ trụ nền
  STAR_COUNT: 220,

  // Người chơi
  PLAYER: {
    W: 20, H: 52, CROUCH_H: 34, PRONE_H: 24,
    SPEED: 231, ACCEL: 2800, FRICTION: 2400, // 231 = 330 giảm ~30% (giao tranh chậm rãi hơn)
    AIR_ACCEL: 1700, AIR_FRICTION: 300,
    JUMP_VEL: -823, MAX_JUMPS: 2, // -823 = nhảy cao ~154px (+50% so với -672/~103px)
    COYOTE: 0.09, JUMP_BUF: 0.12, CROUCH_SPEED: 0.5, PRONE_SPEED: 0.3,
    PRONE_SPREAD: 0.55, // nằm bắn TĨNH hơn: tản đạn còn 55%
    MAX_HP: 100,
    COLOR: '#22d3ee', // áo người chơi (đổi được ở menu)
    HAT: 'cap',
  },

  /* ── 🏃 DASH (phím Shift) — né đạn: vọt nhanh 1 nhịp, bất tử 0.12s ── */
  DASH: {
    SPEED: 840,  // tốc độ vụ lướt (px/s) — ~110px mỗi lần
    TIME: 0.13,  // kéo dài vụ lướt (giây)
    CD: 0.85,    // hồi chiêu giữa 2 lần dash
    IFRAME: 0.12, // giây bất tử trong lúc lướt (đạn/lao văng qua người)
  },

  /* ── 💣 LỰU ĐẠN (phím Q) — ném theo chuột, nổ chạm đất/tường/quái ── */
  GRENADE: {
    CD: 6,       // hồi chiêu ném (giây)
    DAMAGE: 55,  // sát thương tâm nổ (giảm dần theo cự ly như rocket)
    RADIUS: 110, // bán kính nổ
    THROW_MIN: 180, THROW_MAX: 640, // tầm ném theo khoảng cách chuột (px/s)
    LIFT: 150,   // độ cong quỹ đạo (đẩy lên lúc mới ném)
    GRAV: 900,   // trọng lực riêng của lựu đạn (nhẹ hơn người — ném được xa)
  },

  /* ── 🧱 TƯỜNG PHÁ ĐƯỢC (C2) — ô tile 'x' có máu riêng.
   * Đạn thường bào mòn, đạn nổ KHOÉT LỖ nhanh hơn (EXPLODE_MUL).
   * Vỡ rồi thì ô thành trống — mở đường đi / lỗ bắn qua.
   * Máu đặt theo ô, KHÔNG hồi lại trong trận (đổi map mới dựng lại). */
  DESTRUCT: {
    HP: 140,          // máu 1 ô tường phá được
    EXPLODE_MUL: 2.2, // đạn nổ trừ máu ô nhanh gấp 2.2 lần
    CARVE_MIN: 0.55,  // bán kính nổ còn hiệu lực tối thiểu (× bán kính nổ)
  },

  /* ── 🌀 KHÔNG TRỌNG LỰC (C2) — sự kiện lò phản ứng 15 giây.
   * Map có gravZones → chỉ vùng đó mất trọng lực; map không có zone
   * (event ngẫu nhiên) → cả map lơ lửng cho vui. */
  GRAV: {
    DURATION: 15,     // giây mất trọng lực
    WARN: 2.5,        // giây cuối nhấp nháy cảnh báo
  },

  /* ── 🪝 MÓC CÂU (C1) — bắn móc vào TƯỜNG/BẬC, kéo người về điểm neo.
   * RANGE     : tầm bắn móc (px) — xa hơn thì không móc tới
   * SPEED     : tốc độ móc bay tới tường (px/s) — thấy rõ dây phóng ra
   * PULL_START/MAX/ACCEL : tốc độ kéo lúc đầu → tối đa, tăng dần theo thời gian
   * STOP_T    : tới gần điểm neo chừng này thì tự nhả (px)
   * MAX_TIME  : giữ dây tối đa (giây) — không treo lơ lửng vô hạn
   * RELEASE   : cú bật thêm khi nhả dây (px/s) — chuỗi móc → nhảy → móc
   * CD        : hồi chiêu bắn móc (giây)
   * STUCK_T   : kẹt (không tiến gần neo thêm) bao lâu thì tự nhả */
  GRAPPLE: {
    RANGE: 560,
    SPEED: 2600,
    PULL_START: 260, PULL_MAX: 980, PULL_ACCEL: 1400,
    STOP_T: 42, MAX_TIME: 1.6, RELEASE: 210, CD: 0.55, STUCK_T: 0.3,
    /* 🧗 LEO GỜ (ledge assist): móc tới gờ phía TRÊN thì trồi lên ĐỈNH gờ
     * thay vì kéo vào mặt dưới (không leo được gì). Cần thiết để móc câu
     * dùng được như công cụ leo — không có nó thì móc trần = đứng im. */
    LEDGE: true, CLIMB_POP: 130,
  },

  /* ── ⛽ JETPACK (C1) — GIỮ NHẢY giữa không trung khi đã hết nhảy đôi.
   * MAX_FUEL : số giây đốt liên tục từ bình đầy
   * THRUST   : lực đẩy LÊN (px/s²) — phải lớn hơn GRAVITY mới bay được
   * MAX_UP   : tốc độ bay lên tối đa (px/s)
   * REGEN    : nhiên liệu hồi mỗi giây (khi chạm đất) · REGEN_DELAY: chờ bao lâu mới hồi */
  JETPACK: {
    MAX_FUEL: 1.5, THRUST: 3900, MAX_UP: 520, REGEN: 0.85, REGEN_DELAY: 0.25,
  },

  /* ── 🛠️ GADGET ĐẶT ĐƯỢC (C3) — 4 món, đặt tại chỗ đứng, tự hết giờ.
   * Mỗi người có hồi chiêu riêng từng món; tối đa MAX_ACTIVE món cùng loại
   * trên MỖI ĐỘI (đặt quá trần → món cũ nhất tự gỡ).
   *   turret : trụ súng tự bắn mục tiêu gần nhất trong tầm
   *   shield : màn chắn năng lượng hấp thụ đạn của ĐỊCH (đồng đội bắn xuyên)
   *   heal   : trạm hồi máu cho người cùng đội đứng gần
   *   drone  : drone bay quanh người đặt, quét + bắn tia yếu */
  GADGET: {
    ORDER: ['turret', 'shield', 'heal', 'drone'],
    MAX_ACTIVE: { turret: 2, shield: 2, heal: 1, drone: 1 },
    turret: {
      name: '🔫 TRỤ SÚNG', short: 'TRỤ SÚNG', hp: 90, life: 26, cd: 14,
      w: 26, h: 30, range: 420, fireCd: 0.55, dmg: 13, color: '#7df3ff',
    },
    shield: {
      name: '🛡️ KHIÊN NĂNG LƯỢNG', short: 'KHIÊN', hp: 220, life: 20, cd: 16,
      w: 96, h: 72, color: '#7df3ff',
    },
    heal: {
      name: '➕ TRẠM HỒI MÁU', short: 'HỒI MÁU', hp: 70, life: 18, cd: 18,
      w: 26, h: 26, radius: 110, hps: 6, color: '#7ef27a',
    },
    drone: {
      name: '🛸 DRONE TRINH SÁT', short: 'DRONE', hp: 50, life: 24, cd: 20,
      w: 20, h: 20, radius: 460, fireCd: 1.3, dmg: 7, orbit: 54, color: '#c084fc',
    },
  },

  /* ── 🛡️ GIỮ LÕI (C3) — bảo vệ lõi năng lượng trước các đợt quái ──
   * Quái đợt này KHÔNG đuổi người chơi mà lao thẳng vào lõi; người chơi
   * đặt gadget + bắn tỉa để giữ lõi. Hết đợt cuối mà lõi còn sống = thắng. */
  CORED: {
    WAVES: 6,          // tổng số đợt phải giữ
    CORE_HP: 1600,     // máu lõi
    CORE_W: 64, CORE_H: 78,
    COUNTDOWN: 5,      // giây đếm ngược trước đợt 1
    WAVE_GAP: 6,       // giây nghỉ giữa 2 đợt
    SPAWN_GAP: 0.45,   // giây giãn cách giữa 2 con quái trồi lên
    PLAYER_RESPAWN: 4, // giây hồi sinh người chơi gục (giữ lõi không bị "chết đứng")
    AGGRO_RADIUS: 280, // quái giữ lõi vẫn quay sang đánh người chơi ở gần; xa hơn thì bỏ qua, lao vào lõi
  },

  /* ── 👻 BÓNG MA KỶ LỤC (C6) — ghi đường đi trận tốt nhất để đua lại.
   * Mẫu ~6,7 lần/giây; tối đa 10 phút hoặc 4000 mẫu (giữ localStorage gọn). */
  GHOST: {
    SAMPLE_DT: 0.15,
    MAX_T: 600,
    MAX_SAMPLES: 4000,
  },

  /* ── 🗡️ CẬN CHIẾN + ĐỠ ĐẠN (tính năng 2) — phím J ── */
  MELEE: {
    DMG: 35,
    RANGE: 70,          // tâm người chơi → tâm địch
    ARC: 0.9,           // nửa góc nón chém (~52°)
    CD: 0.6,            // hồi chiêu chém
    PARRY: 0.18,        // cửa sổ đỡ đạn đầu mỗi cú bấm
    REFLECT: 0.75,      // đạn dội lại 75% sát thương gốc
    STUN: 0.6,          // quái trúng đòn trong lúc đỡ → choáng
    SWING: 0.12,        // thời gian hiện vệt chém
    COLOR: '#ffe066',
  },

  /* ── 🤖 BOT ĐỒNG ĐỘI (tính năng 4) — bật ở Cài đặt, chỉ SINH TỒN / GIỮ LÕI ── */
  COMPANION: {
    KEY: 'ss_companion',
    HP: 120,
    RESPAWN: 8,              // giây hồi sinh cạnh người chơi
    LEASH: 360,              // xa hơn → tự chạy về (lệnh THEO TÔI)
    HOLD_RADIUS: 90,         // lệnh GIỮ VỊ TRÍ: quanh mốc này
    WEAPON: 'smg',
    COLOR: '#4ade80',
    COMMANDS: [
      { id: 'follow', icon: '🚶', name: 'THEO TÔI', hint: 'bám sát và bắn địch gần bạn' },
      { id: 'hold', icon: '🛡️', name: 'GIỮ VỊ TRÍ', hint: 'đứng chốt chỗ được lệnh' },
      { id: 'free', icon: '🎯', name: 'TỰ DO', hint: 'tự săn địch khắp map' },
    ],
  },

  /* ── 🌳 CÂY KỸ NĂNG META (tính năng 5) — tiêu vàng VĨNH VIỄN ngoài trận ──
   * 3 nhánh × 4 node × 3 cấp. Mỗi cấp cộng dồn chỉ số; mua bằng vàng tích luỹ.
   * `per` là mức cộng MỖI CẤP (dmg/speed/reload… là phân số 0.05 = +5%). */
  META: {
    KEY: 'ss_meta',
    RESPEC: 0.7,       // hoàn 70% vàng đã tiêu khi đổi hướng
    BRANCHES: [
      { id: 'atk', icon: '⚔️', name: 'CÔNG', color: '#ff8a65', nodes: [
        { id: 'dmg', icon: '💥', name: 'Sát thương', per: 0.06, desc: '+6% sát thương mọi súng', costs: [150, 260, 400] },
        { id: 'crit', icon: '🎯', name: 'Chí mạng', per: 0.05, desc: '+5% tỉ lệ chí mạng (×2 dame)', costs: [180, 300, 450] },
        { id: 'pierce', icon: '➡️', name: 'Xuyên thấu', per: 1, desc: '+1 mục tiêu xuyên mỗi phát', costs: [220, 360, 520] },
        { id: 'ult', icon: '⚡', name: 'Nạp thần kỹ', per: 0.15, desc: '+15% tốc nạp thần kỹ', costs: [160, 280, 420] },
      ] },
      { id: 'def', icon: '🛡️', name: 'THỦ', color: '#4dd0e1', nodes: [
        { id: 'hp', icon: '❤️', name: 'Máu tối đa', per: 15, desc: '+15 máu tối đa', costs: [140, 240, 380] },
        { id: 'dr', icon: '🧱', name: 'Giảm sát thương', per: 0.05, desc: '−5% sát thương nhận vào', costs: [170, 290, 430] },
        { id: 'regen', icon: '💚', name: 'Hồi máu', per: 0.5, desc: '+0.5 máu/giây', costs: [200, 330, 480] },
        { id: 'shield', icon: '🔵', name: 'Khiên khởi đầu', per: 20, desc: 'Mỗi mạng có 20 khiên hấp thụ', costs: [190, 320, 470] },
      ] },
      { id: 'mob', icon: '🏃', name: 'CƠ ĐỘNG', color: '#aed581', nodes: [
        { id: 'speed', icon: '👟', name: 'Tốc chạy', per: 0.05, desc: '+5% tốc chạy', costs: [130, 220, 350] },
        { id: 'dash', icon: '💨', name: 'Hồi lướt', per: 0.1, desc: '−10% hồi chiêu lướt', costs: [150, 250, 390] },
        { id: 'reload', icon: '🔄', name: 'Nạp đạn', per: 0.08, desc: '−8% thời gian nạp đạn', costs: [160, 270, 410] },
        { id: 'jump', icon: '🦘', name: 'Nhảy cao', per: 0.06, desc: '+6% lực nhảy', costs: [140, 230, 360] },
      ] },
    ],
  },

  /* ── ⚡ THẦN KỸ (ultimate) — nạp bằng SÁT THƯƠNG GÂY RA, phím Y ──
   * Mỗi người nạp riêng 0→100. Đầy 100 → bấm Y dùng chiêu đã chọn.
   *   timestop: quái/bot chậm 85% trong 3s (người chơi giữ tốc độ)
   *   strike  : 3 vụ nổ quanh con trỏ, mỗi quả 120 sát thương
   *   frenzy  : 5s +60% dame · +30% tốc bắn · hồi 15% máu */
  ULT: {
    MAX: 100,
    CHARGE_DMG: 0.9,     // mỗi 1 sát thương gây ra nạp 0.9 điểm (≈111 dmg là đầy)
    DEFAULT: 'timestop',
    SKILLS: [
      { id: 'timestop', icon: '⏳', name: 'NGỪNG THỜI GIAN', color: '#7df3ff',
        desc: 'Quái và bot chậm 85% trong 3 giây — bạn vẫn chạy/bắn bình thường.',
        dur: 3, slow: 0.15 },
      { id: 'strike', icon: '💥', name: 'OANH KÍCH', color: '#ff9f43',
        desc: 'Gọi 3 vụ nổ quanh con trỏ, mỗi quả 120 sát thương.',
        count: 3, damage: 120, radius: 130, offset: 110 },
      { id: 'frenzy', icon: '🔥', name: 'CUỒNG NỘ', color: '#ff6b6b',
        desc: '5 giây +60% sát thương, +30% tốc bắn, hồi 15% máu.',
        dur: 5, dmg: 0.6, rate: 0.7, heal: 0.15 },
    ],
  },

  /* ── 📢 PING + MARKER CO-OP (tính năng 3) ──
   * Giữ phím ping → bánh 4 lựa chọn, thả = gửi marker tại vị trí ngắm.
   * Marker sống LIFE giây, hồi chiêu CD giữa 2 lần ping, tối đa MAX cái. */
  PING: {
    CD: 2,          // hồi chiêu giữa 2 lần ping (giây)
    LIFE: 4,        // marker tồn tại bao lâu
    MAX: 6,         // tối đa marker cùng lúc (cũ nhất bị xoá)
    MAX_HOLD: 2.5,  // giữ bánh quá lâu → tự gửi mục đang chọn
    RADIUS: 28,     // bán kính vùng vẽ marker trong thế giới
    EDGE: 46,       // lề màn hình cho mũi tên chỉ hướng khi marker ngoài khung
    TYPES: [
      { id: 'here',   icon: '📍', label: 'ĐẾN ĐÂY', color: '#7df3ff', ang: 0 },
      { id: 'ammo',   icon: '📦', label: 'CẦN ĐẠN', color: '#ffe066', ang: Math.PI / 2 },
      { id: 'help',   icon: '🆘', label: 'CỨU TÔI', color: '#ff6b6b', ang: Math.PI },
      { id: 'danger', icon: '⚠️', label: 'NGUY HIỂM', color: '#ff9f43', ang: -Math.PI / 2 },
    ],
  },

  /* ── 🏪 MARKET — trang bị mua bằng VÀNG tích luỹ từ Sinh tồn ──
   * Định giá theo sát thương súng (lục 16 · AK 23 · shotgun 72/phát ·
   * sniper 95 · rocket 85) và đòn quái (cắn 12 · brute 25 · kamikaze 45):
   *   giáp   −15% MOI đòn  → 1 ván wave 5-6 đã "lãi" lại cái giáp
   *   nón    headshot vào bạn ×2 → ×1.3 (giảm 35% đòn đầu)
   *   giày   +12% tốc chạy (sống lâu hơn = kiếm nhiều hơn)
   *   bao tay nạp đạn nhanh 30% (ít giây khô đạn = ít máu mất)
   *   khiên  HẤP THỤ 100 sát thương rồi vỡ — giá bằng ~1 mạng (100 máu) */
  MARKET: {
    armor:  { name: '🦺 Giáp chiến thuật', desc: 'Sát thương nhận vào −15% (mọi đòn)', price: 600, kind: 'perm' },
    helmet: { name: '🪖 Nón thép',         desc: 'Headshot vào bạn chỉ còn ×1.3 thay vì ×2', price: 450, kind: 'perm' },
    boots:  { name: '👟 Giày phản lực',    desc: 'Chạy nhanh hơn +12%', price: 300, kind: 'perm' },
    gloves: { name: '🥊 Bao tay chiến thuật', desc: 'Nạp đạn nhanh hơn 30%', price: 300, kind: 'perm' },
    shield: { name: '🛡️ Khiên ánh sáng',   desc: 'Hấp thụ 100 sát thương rồi tự vỡ (xài 1 lần)', price: 250, kind: 'use' },
  },

  // Bảng màu áo + kiểu mũ để tuỳ biến ở menu
  TEAM_COLORS: ['#22d3ee', '#f43f5e', '#facc15', '#a78bfa', '#4ade80', '#fb923c'],
  HATS: ['cap', 'helmet', 'space', 'none'],

  /* ── 🔧 NÂNG CẤP SÚNG — mua bằng vàng ở 🏪 Market, lưu vĩnh viễn (ss_gunLv) ──
   * Mỗi khẩu 10 cấp: mỗi cấp +5% dame · +5% băng · nạp nhanh thêm 2.5%.
   * (lv10 = +50% dame/băng, nạp nhanh 25% — mạnh nhưng không phá cân bằng)
   * Cấp 3 mở ALT-FIRE (bắn phụ chuột phải / E) · cấp 6 mở PERK riêng từng khẩu. */
  UPGRADE: {
    MAX_LV: 10,
    DMG_PER_LV: 0.05,     // +5% sát thương mỗi cấp (lv10 = +50%)
    MAG_PER_LV: 0.05,     // +5% băng đạn mỗi cấp
    RELOAD_PER_LV: 0.025, // nạp nhanh thêm 2.5% mỗi cấp (lv10 = −25%)
    ALT_LV: 3,            // cấp 3 = mở alt-fire
    PERK_LV: 6,           // cấp 6 = mở perk riêng
    // giá lên cấp = giá súng (súng miễn phí tính 220) × 0.3 × (cấp hiện tại + 1)
    // súng miễn phí: 66 → 132 → ... → 660 (tổng ~3.6k💰 lên max — đường dài, có mục tiêu)
    COST_BASE_MIN: 220, COST_MUL: 0.3,
  },

  /* ── 🛢️ VẬT THỂ PHÁ ĐƯỢC — rải ngẫu nhiên trên map, che đạn như cover động ── */
  PROPS: {
    PER_MAP: 9,          // số vật thể mỗi map
    MIN_GAP: 90,         // không đặt 2 vật quá gần nhau (px)
    SPAWN_CLEAR: 150,    // tránh chỗ xuất phát (px)
    TYPES: {
      barrel: { hp: 30, w: 26, h: 34, chance: 0.35 }, // 🛢️ thùng nổ TO — vỡ là nổ lớn, dãn nổ dây chuyền
      crate:  { hp: 60, w: 30, h: 26, chance: 0.45 }, // 📦 thùng gỗ — vỡ rơi vàng 20-35💰
      pipe:   { hp: 40, w: 14, h: 46, chance: 0.20 }, // 🔧 ống ga — vỡ nổ nhỏ hơi ga
    },
    BOOM: {
      barrel: { damage: 60, radius: 95 }, // nổ như nửa trái rocket
      pipe:   { damage: 35, radius: 65 }, // nổ nhỏ
    },
    LOOT: { crate: [20, 35] }, // thùng gỗ vỡ rơi vàng random
  },

  /* ── 📱 ĐIỀU KHIỂN MOBILE — nút cảm ứng (bật ở ⚙️ Cài Đặt → 📱 Thiết bị) ── */
  MOBILE: {
    AIM_MIN: 120,   // kéo joystick ngắn nhất → ngắm cách người 120px
    AIM_MAX: 300,   // kéo hết cỡ → ngắm cách người 300px
    JOY_R: 52,      // bán kính núm joystick tối đa (px màn hình)
    PRONE_HOLD: 0.35, // giữ nút ⏬ bao lâu thì NẰM (giây)
    DOUBLE_TAP: 0.3,  // 2 lần nhấn cách nhau < 0.3s = NẰM KÉO DÀI
  },

  /* ── 🎲 EVENT NGẪU NHIÊN GIỮA WAVE — 30% cơ hội sau khi dọn 1 wave ── */
  EVENT: {
    CHANCE: 0.3,     // 30% wave kế có event bất ngờ
    FOG_RANGE: 300,  // 🌫️ sương mù: tầm nhìn mọi bên capped còn 300px
    RAIN: { EVERY: 2.2, DROPS: 3, DMG: 9, RADIUS: 46, SPEED: 430 }, // 🌧️ mưa axit
    FAST: 0.25,      // 🏃 quái cuồng tốc +25%
    RICH: 1.5,       // 💰 mùa vàng: tiền quái +50%
    ZEROG: { DURATION: 15 }, // 🌀 mất trọng lực 15 giây (dùng Config.GRAV nếu muốn đổi chung)
  },

  /* ── 🗺️ ROGUELITE MAP/NODE — mỗi wave xong chọn ĐƯỜNG ĐI kiểu Slay the Spire ── */
  ROGUE: {
    NODES: 3,        // số lá trên bản đồ mỗi lần chọn
    ELITE: {
      HP: 1.35,      // quái elite TRÂU hơn ×1.35
      SPEED: 1.15,   // ...và nhanh hơn ×1.15
      EXTRA: 0.4,    // thêm +40% số lính (làm tròn lên)
      GOLD: 1.6,     // tiền quái ×1.6 — cái giá của cái rủi ro
      SCORE: 1.5,    // điểm wave ×1.5
    },
    REWARD: {
      HEAL: 0.5,     // ôasis: hồi ngay 50% máu tối đa
      GOLD_MIN: 60, GOLD_MAX: 120, // + vàng 60-120💰
    },
  },

  /* ── Chế độ SINH TỔN (Wave) ── */
  WAVE: {
    COUNTDOWN: 4,          // giây đếm ngược trước wave đầu
    INTERMISSION: 12,      // giây nghỉ giữa các wave (mở cửa hàng)
    CRAWLER_BASE: 4,       // wave 1 có 4 con crawler
    CRAWLER_PER_WAVE: 2,   // mỗi wave thêm 2 con
    SPITTER_FROM: 2,       // từ wave 2 có spitter
    BRUTE_EVERY: 3,        // mỗi 3 wave có brute (wave 3, 6, 9...)
    // Quái mới theo giai (kế hoạch chuyên gia): mid có tank/kamikaze, sau đó sniper
    TANK_FROM: 3,          // từ wave 3 có tank GIÁP TRƯỚC (bắn lưng mới đau)
    TANK_EVERY: 2,         // thêm 1 tank mỗi 2 wave
    KAMIKAZE_FROM: 4,      // từ wave 4 có kamikaze lao nổ
    KAMIKAZE_EVERY: 2,
    SNIPER_FROM: 5,        // từ wave 5 có sniper đứng xa bắn tỉa
    SNIPER_EVERY: 2,
    KAMIKAZE: { BOOM_R: 85, BOOM_DMG: 45 }, // vụ nổ kamikaze: bán kính + sát thương
    HP_SCALE: 0.09,        // máu quái +9% mỗi wave
    SPEED_SCALE: 0.015,    // nhanh hơn 1.5% mỗi wave
    CLEAR_BONUS: 25,       // tiền thưởng dọn sạch wave
    CLEAR_BONUS_PER_WAVE: 5,
    /* ── 👑 BOSS CỘT MỐC — xuất hiện mỗi 5 wave (5, 10, 15...) ──
     * 3 PHASE theo MÁU CÒN LẠI, mỗi phase đổi CÁCH CHIẾN + ĐIỂM YẾU:
     *   P1 PHÁO THỦ (máu > 2/3): giữ xa, ném loạt 3 viên có báo trước → điểm yếu ĐẦU
     *   P2 GỌI QUÂN  (máu 2/3 → 1/3): trồi crawler liên tục → điểm yếu NGỰC
     *   P3 CUỒNG NỘ  (máu < 1/3): lao nhanh nhảy đè, đập mạnh → điểm yếu CHÂN
     * Đổi phase: choáng STUN giây (đứng im trắng xóa) — dồn đạn ngay là lãi!
     * Bắn trúng ĐIỂM YẾU vàng nhấp nháy → ×2 sát thương. Thưởng: vàng lớn + modifier HIẾM. */
    BOSS: {
      FROM: 5, EVERY: 5,        // boss tại wave 5, 10, 15, 20...
      HP: 700,                  // máu gốc (× hệ số scale theo wave như quái thường)
      SPEED: 55, DMG: 30,       // tốc đi gốc · đòn đập cận chiến
      MINION_CAP: 6,            // tối đa lính dưới trướng sống cùng lúc
      MINIONS_PER_CALL: 3,      // mỗi lần gọi trồi bao nhiêu con
      MINION_CD: 4.5,           // giây giữa 2 lần gọi quân (P2)
      VOLLEY_SHOTS: 3,          // P1: mỗi loạt bắn mấy viên
      VOLLEY_CD: 2.6,           // giây giữa 2 loạt
      TELEGRAPH: 0.8,           // giây BÁO TRƯỚC trước khi ném loạt (vòng đỏ chớp)
      STUN: 1.2,                // giây choáng khi ĐỔI PHASE — cơ hội dồn damage
      WEAK_MULT: 2,             // đạn trúng điểm yếu ×2 sát thương
      WEAK_R: 13,               // bán kính điểm yếu (px)
      PHASE2_AT: 2 / 3,         // máu ≤ 2/3 → phase 2
      PHASE3_AT: 1 / 3,         // máu ≤ 1/3 → phase 3
      /* ── 4 KIỂU BOSS — xoay vòng theo wave (5/10/15/20 rồi lặp) ──
       * cannon: bản gốc 3 phase (pháo thủ)
       * drone : bay lượn, thả bom, P3 bổ nhào
       * worm  : chui đất, trồi lên phun axit, P3 lao húc
       * shield: khiên trước giảm 80% sát thương, phải bắn lưng */
      KINDS: {
        cannon: { icon: '👑', name: 'PHÁO THỦ',   w: 56, h: 92, hpMul: 1.00, speedMul: 1.00 },
        drone:  { icon: '🛸', name: 'ONG BAY',    w: 72, h: 54, hpMul: 0.85, speedMul: 1.30,
                  hoverY: 150, bombCd: 1.8, bombDmg: 16, diveCd: 4.5 },
        worm:   { icon: '🪱', name: 'GIUN ĐẤT',   w: 52, h: 96, hpMul: 0.95, speedMul: 0.90,
                  burrow: 2.2, emergeR: 80, spitCd: 1.8 },
        shield: { icon: '🛡️', name: 'KHIÊN GIÁP', w: 66, h: 96, hpMul: 1.15, speedMul: 0.80,
                  frontReduce: 0.20, breakAt: 1 / 3 },
      },
      ORDER: ['cannon', 'drone', 'worm', 'shield'],
      /* wave 5 → cannon · 10 → drone · 15 → worm · 20 → shield · 25 → cannon... */
      kindForWave(n) {
        const idx = Math.floor(n / this.EVERY) - 1;
        const L = this.ORDER.length;
        return this.ORDER[((idx % L) + L) % L];
      },
    },
    /* ── 👹 BOSS NHỎ (elite_mini) — "mini boss theo phase" giữa wave thường ──
     * Trồi CUỐI CÙNG của queue, mỗi 3 wave (từ wave 3) trừ wave BOSS.
     * Phase 1: xông lên như brute. Máu ≤ 50% → CUỒNG NỘ: nhanh ×1.6 + NHẢY ĐÈ
     * người chơi (leap) mỗi ~3.2s. Không có điểm yếu / không gọi quân — gọn nhẹ. */
    ELITE_MINI: {
      FROM: 3, EVERY: 3,        // wave 3, 6, 9, 12... (wave BOSS thì nhường boss lớn)
      ENRAGE_AT: 0.5,           // máu ≤ 50% → cuồng nộ
      ENRAGE_SPEED: 1.6,        // tốc độ khi cuồng ×1.6
      LEAP_CD: 3.2,             // giây giữa 2 cú nhảy đè
      LEAP_MIN: 130,            // xa hơn cỡ này mới nhảy (gần thì đập thường)
    },
    /* ── 🧬 ELITE AFFIX — quái trong node ELITE (và boss nhỏ) có thêm 1 cơ chế ──
     * volatile: nổ khi chết · healer: hồi máu đồng bọn · reflect: phản đòn
     * khi bắn trước mặt · stealth: tàng hình ngắn theo chu kỳ. */
    ELITE_AFFIX: {
      CHANCE: 0.55,                 // tỉ lệ mỗi quái trong node elite có affix
      LIST: ['volatile', 'healer', 'reflect', 'stealth'],
      VOLATILE: { R: 70, DMG: 20 },
      HEALER: { R: 200, HEAL: 9, CD: 2.6 },
      REFLECT: { REDUCE: 0.5, BACK: 0.25, CD: 0.5 },
      STEALTH: { ON: 2.0, OFF: 4.5, ALPHA: 0.18 },
    },
    // các điểm quái trồi lên trong map Boong tàu (px)
    SPAWNS: [[64, 652], [1856, 652], [1500, 236], [400, 236], [900, 236]],
  },

  /* ── ☠️ HAZARD — nguy hiểm CỐ ĐỊNH trên map (đọc từ mapDef.hazards) ──
   * gas: ống ga rò rỉ → mây độc quanh ống, đốt máu DẦN theo tích luỹ 0.5s.
   * zap: 2 cột điện → tích điện 1.1s (tia lửa báo trước) rồi PHÓNG tia 0.55s,
   *      dính tia ăn đòn ngay lập tức (mỗi lần phóng trúng 1 lần).
   * ALARM_AT: từ wave này đèn cảnh báo ĐỎ nhấp nháy + còi báo — biết là map đang nguy hiểm */
  HAZARD: {
    GAS: { RADIUS: 95, DMG: 7, TICK: 0.5, PERIOD: 6, EMIT: 3.2 }, // bán kính mây · dmg/giây · chu kỳ phóng · thời gian phóng
    ZAP: { DMG: 18, PERIOD: 4.5, CHARGE: 1.1, ON: 0.55, BEAM_HALF: 16 }, // đòn tia · chu kỳ · tích điện · thời gian phóng · nửa bề dày tia (px)
    ALARM_AT: 8,             // wave từ này có đèn ĐỎ cảnh báo hazard
  },

  /* ── Chế độ DEATHMATCH (đội) — chỉnh được ở menu chính ── */
  DM: {
    TEAM_SIZE: 5,      // số người mỗi đội (1-10): bạn + (TEAM_SIZE-1) bot vs TEAM_SIZE bot
    WIN_KILLS: 30,     // đội nào đạt số kill này trước là thắng (5-100, bước 5)
    RESPAWN: 3,        // giây hồi sinh
  },

  /* ── 🎲 FFA / 🔫 GUN GAME — chế độ "mọi người là kẻ địch" (chơi đơn với bot) ── */
  FFA: {
    COLORS: ['#facc15', '#a78bfa', '#fb923c', '#f472b6', '#34d399', '#f87171', '#38bdf8', '#eab308', '#c084fc'],
  },
  GGUN: {
    /* Thứ tự 11 khẩu: hạ gục 1 địch → tự động lên khẩu kế tiếp.
     * Hạ gục bằng khẩu CUỐI (Gatling) = VÔ ĐỊCH. */
    LADDER: ['pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'plasma', 'minigun', 'sniper', 'rail', 'rocket', 'gatling'],
  },
  /* ── ⏱️ BOSS RUSH — đấu trùm liên tục, tính giờ, bảng xếp hạng local ── */
  BOSSRUSH: {
    COUNT: 5,                 // tổng số boss phải hạ
    READY: 3,                 // giây "chuẩn bị" trước khi tính giờ
    GAP: 1.4,                 // nghỉ ngắn giữa 2 boss
    WAVE: [2, 5, 8, 11, 14],  // "wave giả" để scale máu/tốc boss
    HP_MUL: [1, 1.35, 1.7, 2.1, 2.5],
    SPEED_MUL: [1, 1.08, 1.16, 1.24, 1.32],
    TOP: 5,                   // lưu bao nhiêu thời gian vào bảng xếp hạng
    KEY: 'ss_bossRush',       // localStorage
  },

  /* ── 🐲 RAID BOSS 2 NGƯỜI (tính năng 7) ──
   * Bắn sập 2 khiên phụ trong 8s → lõi mở 4s để dồn sát thương.
   * Boss có 3 đòn: quét tia, mưa bom, gọi lính. Cả 2 gục = thua. */
  RAID: {
    BOSS_HP: 4600,          // máu lõi (chỉ ăn được khi lõi mở)
    BOSS_W: 150, BOSS_H: 150,
    SHIELD_HP: 520,
    SHIELD_W: 40, SHIELD_H: 40,
    SHIELD_ORBIT: 132,      // khoảng cách 2 khiên so với tâm boss
    SYNC: 8,                // giây phải sập nốt khiên thứ 2
    OPEN: 4,                // giây lõi mở
    COUNTDOWN: 4,
    ATTACK_GAP: 4.2,        // giãn cách giữa 2 đòn
    BEAM: { TELE: 0.9, SWEEP: 1.3, DMG: 13, TICK: 0.25, WIDTH: 18 },
    BOMB: { COUNT: 6, SPREAD: 42, FALL: 1.1, RADIUS: 58, DMG: 24 },
    SUMMON: { COUNT: 4 },
    RESPAWN: 5,             // một người gục → hồi sinh sau 5s nếu đồng đội còn sống
    TOP: 5,
    KEY: 'ss_raid',
  },

  /* ── 🧱 MAP VÔ TẬN (tính năng 10) — ghép phòng bằng cửa ──
   * Mỗi dải = ROOMS phòng nối tiếp; hết dải sinh dải kế (vô tận).
   * Độ khó quái tăng theo số phòng đã vào; mỗi CHECKPOINT phòng
   * lưu `ss_endless` để chết vẫn vào lại đúng chỗ. */
  ENDLESS: {
    ROOMS: 8,               // số phòng mỗi dải
    MIN_W: 20, MAX_W: 26,   // bề rộng phòng (ô)
    CHECKPOINT: 5,          // cứ 5 phòng lưu 1 lần
    HP_PER_ROOM: 0.12,      // +12% máu quái mỗi phòng
    SPEED_PER_ROOM: 0.04,   // +4% tốc độ mỗi phòng
    MAX_HP: 3.0,
    MAX_SPEED: 1.8,
    KEY: 'ss_endless',      // { cp: {seed,batch,room}, best: {room,seed} }
  },

  /* ── 📅 THỬ THÁCH HẰNG NGÀY — cùng ngày = cùng seed trên MỌI máy ──
   * Dùng seed theo ngày (Rng.dailySeed) nên bản đồ đường đi, event, modifier
   * và thứ tự quái GIỐNG NHAU cho mọi người chơi trong cùng ngày.
   * Kỷ lục lưu RIÊNG (không lẫn với kỷ lục thường). */
  DAILY: {
    KEY: 'ss_dailyBest',      // { '<YYYY-MM-DD>': { wave, score } }
    KEEP_DAYS: 60,            // dọn kỷ lục cũ hơn chừng này ngày
    READY: 3,                 // (dự phòng) giây đếm trước khi vào
  },

  /* ── Chế độ 1 vs NHIỀU — MỘT mình bạn vs cả đội bot đỏ trên map ĐẤU TRƯỜNG rộng ── */
  SOLO: {
    ENEMIES: 6,        // số bot địch (đội B) — một mình bạn phải đỡ hết
  },

  /* ── 🎯 ĐỘ CHÍNH XÁC CỦA NPC (bot) — chỉnh ở ⚙️ Cài Đặt ──
   * acc = tỉ lệ bắn TRÚNG mục tiêu ở khoảng cách thường:
   * sai số ngắm được tính theo NỬA GÓC thân mục tiêu (nửa bề rộng / khoảng
   * cách) chia cho acc → 50% = sai số trải ±2 nửa góc (chỉ ~1/2 phát trúng),
   * 100% = sai số ≤ nửa góc = ngắm chuẩn xác hoàn toàn.
   * Áp dụng cho MỌI bot: Đấu Đội, 1 vs Nhiều, bot đi kèm trận mạng. */
  AI: {
    LEVEL: 1, // 0 DỄ · 1 VỪA · 2 KHÓ · 3 SIÊU KHÓ (lưu localStorage 'ss_aiLv')
    LEVELS: [
      { name: '😌 DỄ',       acc: 0.50, desc: 'NPC bắn trượt một nửa — thở phào mà đánh' },
      { name: '🙂 VỪA',      acc: 0.75, desc: 'cân bằng — ló mặt là phải núp' },
      { name: '😠 KHÓ',      acc: 0.90, desc: 'bắn rất chuẩn — kiếm cover NGAY' },
      { name: '💀 SIÊU KHÓ', acc: 1.00, desc: 'ngắm chuẩn 100% — đừng đứng yên một chỗ' },
    ],
    /* ── 🧠 CHIẾN THUẬT BOT theo độ khó ──
     * dash   : 0 = không dash · >0 = hệ số cho phép dash (rút/áp sát/né)
     * grenade: có ném lựu đạn khi địch nấp không
     * alt    : có dùng bắn phụ (mở ở cấp 3) không */
    TACTICS: [
      { dash: 0,    grenade: false, alt: false }, // DỄ
      { dash: 0.35, grenade: false, alt: false, retreatOnly: true }, // VỪA — chỉ dash khi rút
      { dash: 0.7,  grenade: true,  alt: true  }, // KHÓ
      { dash: 1,    grenade: true,  alt: true  }, // SIÊU KHÓ
    ],
    CALLOUTS: true, // bong bóng thoại ngắn trên đầu bot
    GRENADE: { CD: 6.5, MIN: 190, MAX: 520, CHANCE: 0.35 },
    tactics() { return this.TACTICS[this.LEVEL] || this.TACTICS[1]; },
    accuracy() {
      const L = this.LEVELS[this.LEVEL] || this.LEVELS[1];
      return L.acc;
    },
    load() {
      let i = 1;
      const v = Save.getNum('ss_aiLv', 1);
      if (v >= 0 && v < this.LEVELS.length) i = Math.floor(v);
      this.LEVEL = i;
    },
    save() {
      Save.set('ss_aiLv', this.LEVEL);
    },
  },

  /* ── 🎛️ CHẠY TÙY CHỈNH (tính năng 6) — mutator + seed + hệ số điểm ──
   * hpMul/speedMul: 0.5–2.0 (bước 0.1). Điểm cuối trận nhân scoreMul. */
  CUSTOM: {
    KEY: 'ss_custom',
    HP_MIN: 0.5, HP_MAX: 2, SPEED_MIN: 0.5, SPEED_MAX: 2, STEP: 0.1,
    W: { HP: 0.35, SPEED: 0.30, NO_GADGET: 0.15, BOSS_EARLY: 0.25, PISTOL: 0.15 },
    SEED_MAX: 24,
  },
};
