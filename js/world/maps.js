/* =========================================================
 * MAPS — bộ sưu tập bản đồ
 * Map "Boong tàu" viết bằng chữ (dễ đọc), còn lại SINH BẰNG CODE
 * qua các lệnh vẽ khối — không sợ lệch dòng như gõ tay.
 *
 * ═══ QUY TẮC THIẾT KẾ MAP (bắt buộc, có test kiểm tra) ═══
 * 1. Khối chắn chạm sàn cao TỐI ĐA 5 ô (160px) — đúng tầm nhảy đôi.
 * 2. Khối cao hơn 3 ô phải có BẬC THỀM/kệ kế bên, mỗi bậc chênh ≤ 3 ô
 *    (96px) để leo lên đỉnh — không có "bức tường chết".
 * 3. Luôn có đường đi trên cao nối 2 bên map → nhìn thấy nhau được.
 * 4. Map DM không có hố rơi xuyên map (chỉ map Wave được, vì có hồi sinh).
 * Nhảy đơn ≈ 3 ô · Nhảy đôi ≈ 5 ô (đã tính trong test).
 * ========================================================= */

/* Dựng map bằng code: tô khối đặc / bệ một chiều vào lưới trống */
function buildMap(cols, rows, paint) {
  const g = Array.from({ length: rows }, () => Array(cols).fill('.'));
  paint({
    solid(x, y, w, h) { // tường kim loại
      for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) g[r][c] = '#';
    },
    grate(x, y, w) { // bệ một chiều
      for (let c = x; c < x + w; c++) g[y][c] = '-';
    },
    breakable(x, y, w, h) { // 🧱 tường phá được (C2)
      for (let r = y; r < y + (h || 1); r++) for (let c = x; c < x + (w || 1); c++) g[r][c] = 'x';
    },
  });
  return g.map((r) => r.join(''));
}

window.Maps = {
  /* ── BOONG TÀU (map sinh tồn — phiên bản đầu tiên, viết tay) ── */
  deck: {
    id: 'deck', name: '🚀 Boong tàu — Khoang lái', mode: 'wave',
    rows: [
      '............................................................',
      '............................................................',
      '............................................................',
      '............................................................',
      '............................................................',
      '............................................................',
      '............................................................',
      '............................................................',
      '............................................................',
      '......................------.........................-----..',
      '............................................................',
      '............------..........................................',
      '.................................------...........------....',
      '............................................................',
      '................------......................................',
      '............................................------..........',
      '..............................------........................',
      '..........------............................................',
      '..................................##........................',
      '..................................##........................',
      '........................####......##........................',
      '....P...................####......##........................',
      '##################...#######################################',
      '##################...#######################################',
    ],
    playerSpawn: { x: 4 * 32, y: 20 * 32 - 52 },
    /* đội spawn cho ĐẤU ĐỘI trên map này + làm điểm trồi quái cho SINH TỒN
     * (sàn chính trái/phải né hố kẹt cột 18-20 + điểm cao rơi xuống như bộ điểm gốc) */
    spawns: {
      A: [[64, 652], [185, 652], [300, 652], [400, 236], [900, 236]],
      B: [[1856, 652], [1741, 652], [1626, 652], [1500, 236]],
    },
    /* ☠️ HAZARD — cột ô của ống ga/cột điện (né tháp bê tông cột 24-27 & 34-35,
     * né điểm spawn P cột 4): ống ga cột 8 (trên dầm trái) · cột 47 (gần mép phải);
     * cặp cột điện 40-44 phóng tia ngang trên sàn phải */
    hazards: [
      { kind: 'gas', c: 8 },
      { kind: 'gas', c: 47 },
      { kind: 'zap', c: 40, c2: 44 },
    ],
    /* 🧱 TƯỜNG PHÁ ĐƯỢC (C2): ụ chắn bê tông bào mòn được trên sàn trái —
     * [cột, hàng, rộng, cao]. Bắn/nổ đủ thì vỡ, mở lối tắt. */
    breakables: [[13, 20, 3, 2]],
  },

  /* ── BUỒNG CHỨA HÀNG (deathmatch) ──
     Leo vòng: sàn → bậc 2 ô → container cao 5 ô → giàn giáo hàng 13
     → cầu đi giữa hàng 10 → sang giàn giáo bên kia. Hai bên thấy nhau
     qua tầng trên; tầng giữa dùng làm ẩn nấp. */
  hangar: {
    id: 'hangar', name: '📦 Buồng chứa hàng', mode: 'dm',
    build: () => buildMap(60, 24, (m) => {
      m.solid(0, 22, 60, 2);                    // sàn
      // ── bên trái ──
      m.solid(8, 21, 2, 1);                     // bậc 1 ô
      m.solid(10, 19, 5, 3);                    // container thấp (3 ô)
      m.solid(17, 20, 3, 2);                    // bậc 2 ô → bước lên container cao
      m.solid(20, 17, 5, 5);                    // container cao (5 ô)
      m.solid(0, 16, 7, 1);                     // kệ treo trái
      m.grate(12, 13, 10);                      // giàn giáo trên trái
      // ── bên phải (đối xứng) ──
      m.solid(50, 21, 2, 1);                    // bậc 1 ô
      m.solid(45, 19, 5, 3);                    // container thấp phải
      m.solid(40, 20, 3, 2);                    // bậc 2 ô
      m.solid(35, 17, 5, 5);                    // container cao phải
      m.solid(53, 16, 7, 1);                    // kệ treo phải
      m.grate(38, 13, 10);                      // giàn giáo trên phải
      // ── giữa map ──
      m.grate(25, 10, 10);                      // cầu đi giữa không trung
      m.breakable(28, 20, 4, 2);                // 🧱 ụ chắn phá được giữa sàn
    }),
    spawns: {
      A: [[96, 652], [200, 652], [128, 460], [352, 556], [320, 416]],
      B: [[1808, 652], [1704, 652], [1776, 460], [1536, 556], [1728, 416]],
    },
    /* ☠️ HAZARD (chỉ deathmatch): ống ga giữa map + cặp cột điện giữa — canh phóng tia mà rời chỗ! */
    hazards: [
      { kind: 'gas', c: 15 },
      { kind: 'gas', c: 44 },
      { kind: 'zap', c: 26, c2: 33 },
    ],
  },

  /* ── KHOANG PHẢN ỨNG (deathmatch) ──
     Lõi lò chỉ 5 ô (hạ từ 8 ô — trước đây chặn tầm nhìn 2 bên!) +
     bậc 2 ô hai bên: leo lên đỉnh lõi bắn sang đội bạn, hoặc chạy
     vành đai hàng 13 nhìn thẳng qua map. */
  reactor: {
    id: 'reactor', name: '☢️ Khoang phản ứng', mode: 'dm',
    build: () => buildMap(60, 24, (m) => {
      m.solid(0, 22, 60, 2);                    // sàn
      m.solid(8, 20, 4, 2);                     // bo-check trái (2 ô)
      m.solid(48, 20, 4, 2);                    // bo-check phải (2 ô)
      m.solid(26, 20, 2, 2);                    // bậc trái lên lõi
      m.solid(28, 17, 4, 5);                    // lõi lò phản ứng (5 ô — leo được!)
      m.solid(32, 20, 2, 2);                    // bậc phải lên lõi
      m.grate(22, 13, 6);                       // vành đai quanh lò (trái)
      m.grate(33, 13, 6);                       // vành đai quanh lò (phải)
      m.grate(18, 9, 8);                        // tầng trên trái
      m.grate(35, 9, 8);                        // tầng trên phải
      m.solid(0, 6, 10, 1);                     // hành lang cao trái
      m.solid(50, 6, 10, 1);                    // hành lang cao phải
      m.grate(11, 7, 6);                        // bậc trung gian lên hành lang
      m.grate(43, 7, 6);                        // bậc trung gian bên phải
      m.breakable(20, 20, 3, 2);                // 🧱 ụ chắn phá được trái
      m.breakable(37, 20, 3, 2);                // 🧱 ụ chắn phá được phải
    }),
    glows: [{ x: 30 * 32, y: 19 * 32, r: 90, color: '80,255,120' }], // hào quang lò
    /* 🌀 KHÔNG TRỌNG LỰC (C2): khoang lò phản ứng — event 'zerog' bật thì
     * vùng GIỮA map (quanh lõi, từ sàn lên trần) mất trọng lực 15 giây;
     * hai mép map vẫn có trọng lực bình thường. */
    gravZones: [{ x: 12 * 32, y: 0, w: 36 * 32, h: 22 * 32 }],
    spawns: {
      A: [[96, 652], [160, 652], [128, 140], [256, 588], [96, 460]],
      B: [[1856, 652], [1792, 652], [1800, 140], [1664, 588], [1808, 460]],
    },
  },

  /* ── KHO HÀNG GỖ (deathmatch) ──
     Cầu thang thùng hàng 2-4-5 ô LIỀN NHAU bên phải, bậc giữa 3 ô +
     giàn giáo leo dần lên cầu đi dài trên cao. */
  cargo: {
    id: 'cargo', name: '🗄️ Kho hàng tầng tầng', mode: 'dm',
    build: () => buildMap(60, 24, (m) => {
      m.solid(0, 22, 60, 2);                    // sàn
      m.solid(4, 18, 10, 1);                    // kệ trái 1
      m.solid(6, 14, 8, 1);                     // kệ trái 2
      m.solid(4, 10, 8, 1);                     // kệ trái 3
      m.solid(0, 6, 8, 1);                      // sào huyệt trên trái
      m.solid(40, 20, 3, 2);                    // thùng 2 ô ┐
      m.solid(43, 18, 3, 4);                    // thùng 4 ô ├ cầu thang liền nhau
      m.solid(46, 17, 3, 5);                    // thùng 5 ô ┘ (đỉnh ngắm toàn map)
      m.solid(21, 19, 3, 3);                    // thùng 3 ô giữa — bậc lên cầu đi
      m.grate(24, 16, 6);                       // bậc giữa dưới
      m.grate(30, 12, 8);                       // bậc giữa trên
      m.grate(24, 10, 4);                       // bậc phụ
      m.grate(20, 7, 20);                       // cầu đi dài trên cao
      m.breakable(30, 20, 4, 2);                // 🧱 ụ chắn phá được giữa sàn
    }),
    spawns: {
      A: [[96, 652], [200, 652], [192, 268], [256, 524], [128, 140]],
      B: [[1808, 652], [1664, 652], [1472, 524], [1120, 172], [1760, 652]],
    },
  },

  /* ── RỪNG TRONG KHOANG (deathmatch) ──
     Khoang sinh học của tàu trồng cây thật 🌲 — cây CHẶN ĐẠN + che mắt
     nhưng đi len được (xem js/game/trees.js): bắn nhiều thì cây cụt dần
     từ ngọn xuống còn gốc, dính tên lửa là bay màu cả cây.
     Địa hình theo đúng quy tắc: mô đất ≤2 ô, cành cây là bậc thềm leo
     tầng (sàn 704 → cành 544 → tán cao 384, mỗi nhịp ≤2 ô nhảy). */
  forest: {
    id: 'forest', name: '🌲 Rừng trong khoang', mode: 'dm',
    build: () => buildMap(60, 24, (m) => {
      m.solid(0, 22, 60, 2);                    // sàn
      m.solid(28, 20, 4, 2);                    // mô đất giữa (2 ô — nhảy lên được)
      m.grate(17, 17, 4);                       // cành cây trái (bậc lên tầng trên)
      m.grate(40, 17, 4);                       // cành cây phải
      m.grate(24, 12, 12);                      // giàn leo giữa tầng cao (tán phủ)
      m.grate(10, 8, 6);                        // giàn cao trái
      m.grate(44, 8, 6);                        // giàn cao phải
      m.breakable(34, 20, 3, 2);                // 🧱 ụ chắn phá được (né cây)
    }),
    /* 10 cây hai bên + giữa — né chỗ spawn, né mô đất (cột 28-31) */
    trees: [
      { c: 6, h: 5 }, { c: 11, h: 6 }, { c: 16, h: 4 }, { c: 22, h: 7 }, { c: 27, h: 5 },
      { c: 33, h: 7 }, { c: 38, h: 4 }, { c: 44, h: 6 }, { c: 49, h: 5 }, { c: 54, h: 6 },
    ],
    spawns: {
      A: [[96, 652], [180, 652], [560, 492], [900, 588], [700, 652]],
      B: [[1824, 652], [1740, 652], [1360, 492], [1020, 588], [1220, 652]],
    },
  },

  /* ── ĐẤU TRƯỜNG COLOSSEUM (deathmatch · map CHÍNH của chế độ 1 vs NHIỀU) ──
     RỘNG GẤP ĐÔI map thường (120 cột = 3840px): sàn LIỀN MẠCH không hố,
     dàn chướng ngại dày — container 3-5 ô, trụ đá, thùng hàng rải khắp
     3 vùng (trái / giữa / phải) + giàn giáo một-chiều vòng quanh map
     (leo bằng container, nhảy qua khe). Đội B spawn DÃI khắp map nên
     bot không dồn về 1 góc — một mình bạn phải luồn lách trong đám đông. */
  colosseum: {
    id: 'colosseum', name: '🏟️ Đấu Trường Colosseum', mode: 'dm',
    build: () => buildMap(120, 24, (m) => {
      m.solid(0, 22, 120, 2);                   // sàn LIỀN MẠCH toàn map — KHÔNG hố rơi xuyên
      /* ── vùng TRÁI (cột 5-30) ── */
      m.solid(6, 21, 2, 1);                     // bậc 1 ô
      m.solid(9, 19, 4, 3);                     // container 3 ô
      m.solid(14, 20, 3, 2);                    // bậc 2 ô lên container cao
      m.solid(18, 17, 5, 5);                    // container cao 5 ô (bắn khống chế trái)
      m.solid(24, 20, 4, 2);                    // thùng 2 ô giữa vùng
      m.solid(28, 21, 2, 1);                    // bậc 1 ô
      /* ── vùng GIỮA (cột 50-72) ── */
      m.solid(51, 21, 2, 1);                    // bậc 1 ô
      m.solid(54, 19, 4, 3);                    // khối 3 ô
      m.solid(60, 17, 3, 5);                    // trụ đá giữa 5 ô (lấp lóng giữa map)
      m.solid(64, 20, 3, 2);                    // bậc 2 ô
      m.solid(68, 18, 4, 4);                    // khối 4 ô
      /* ── vùng PHẢI (cột 88-114) ── */
      m.solid(89, 21, 2, 1);                    // bậc 1 ô
      m.solid(92, 20, 4, 2);                    // thùng 2 ô
      m.solid(97, 17, 5, 5);                    // container cao 5 ô
      m.solid(103, 20, 3, 2);                   // bậc 2 ô
      m.solid(107, 19, 4, 3);                   // container 3 ô
      m.solid(112, 21, 2, 1);                   // bậc 1 ô
      /* ── giàn giáo MỘT CHIỀU vòng quanh map (nhảy từ dưới lên, rơi tự do xuống) ──
       * leo lên: bậc → container 3-5 ô (đỉnh hàng 17) → giàn giáo hàng 13
       * (chênh 4 ô = tầm NHẢY ĐÔI) — các đoạn cách nhau khe 3-4 ô để rơi xuống chạy */
      m.grate(10, 13, 14);                      // giàn trái
      m.grate(27, 13, 10);                      // giàn trái-đến-giữa
      m.grate(40, 13, 12);                      // giàn giữa-trái
      m.grate(55, 13, 12);                      // giàn giữa (bám trụ đá)
      m.grate(70, 13, 12);                      // giàn giữa-phải
      m.grate(85, 13, 10);                      // giàn phải-đến-giữa
      m.grate(98, 13, 14);                      // giàn phải
      /* ── hành lang cao 2 MÉP (row 8) — đứng đầu xem toàn map ── */
      m.solid(0, 8, 12, 1);                     // hành lang cao trái
      m.solid(108, 8, 12, 1);                   // hành lang cao phải
      m.grate(14, 10, 6);                       // bậc trung gian lên hành lang trái
      m.grate(100, 10, 6);                      // bậc trung gian lên hành lang phải
      m.breakable(40, 20, 4, 2);                // 🧱 ụ chắn phá được giữa-trái
      m.breakable(74, 20, 4, 2);                // 🧱 ụ chắn phá được giữa-phải
    }),
    spawns: {
      /* đội A (bạn) — góc TRÁI · đội B (bot đỏ) spawn DÃI khắp map 3840px */
      A: [[96, 652], [220, 652], [160, 416]],
      B: [[3680, 652], [3760, 652], [3560, 652], [3260, 652], [2960, 652],
          [2600, 652], [2180, 652], [1620, 652], [1160, 652], [880, 652]],
    },
    /* ☠️ HAZARD: ống ga ở các khoảng trống + cặp cột điện phóng tia NGANG giữa map
     * (né chướng ngại — cột 60-71 có trụ/khối, né giàn giáo hàng 13/10) */
    hazards: [
      { kind: 'gas', c: 15 },
      { kind: 'gas', c: 46 },
      { kind: 'gas', c: 104 },
      { kind: 'zap', c: 74, c2: 82 },
    ],
  },

  /* ── 🏗️ GIẾNG TRỌNG LỰC (C1) — map DỌC đầu tiên ──
     Giếng đứng 34×46 ô (1088×1472px) — CAO GẤP ĐÔI map thường nên camera
     phải BÁM DỌC. Trần (hàng 0-1) + sàn đáy (hàng 44-45) liền mạch.

     Ba lối lên, cố ý khác nhau:
       • THANG TRÁI  (cột 2-13)  : bậc 1 chiều mỗi 4 hàng — nhảy đôi leo được.
       • THANG PHẢI (cột 21-32)  : như trên nhưng lệch nhịp (so le với trái).
       • ỐNG KHÓI   (cột 15-20)  : TRỐNG SUỐT từ sàn lên trần — đây là chỗ
         🪝 MÓC CÂU (bắn thẳng lên rồi kéo) và ⛽ JETPACK toả sáng; nhảy
         thường KHÔNG lên nổi vì không có điểm bám nào.

     Chú ý: bậc gần đáy để CHỪA khoảng trống trên đầu chỗ spawn (≥3 hàng) —
     đứng sát dưới bậc thì không nhảy/móc lên được. */
  well: {
    id: 'well', name: '🏗️ Giếng trọng lực — map dọc', mode: 'dm',
    build: () => buildMap(34, 46, (m) => {
      m.solid(0, 0, 34, 2);                     // trần giếng
      m.solid(0, 44, 34, 2);                    // sàn đáy
      /* ── THANG TRÁI (cột 2-13): bậc 1 chiều, mỗi 4 hàng ── */
      for (let r = 41; r >= 5; r -= 4) m.grate(2, r, 12);
      /* ── THANG PHẢI (cột 21-32): lệch 2 hàng so với trái ── */
      for (let r = 39; r >= 7; r -= 4) m.grate(21, r, 12);
      /* ── ỐNG KHÓI (cột 14-20): giữa TRỐNG, chỉ có GỜ MÓC nhô ra mỗi 9 hàng
       * (3 ô rộng) — đây là "điểm neo" cho 🪝 MÓC CÂU: đứng ở đáy ngắm chéo
       * lên gờ gần nhất (~290px < RANGE 560) rồi kéo, lặp lại tới trần.
       * Nhảy thường KHÔNG lên nổi vì gờ hẹp + cách nhau 9 hàng (288px). */
      for (let r = 41; r >= 5; r -= 9) m.grate(15, r, 3);
      /* ── cover trên cao: 2 trụ TREO từ trần ── */
      m.solid(7, 2, 2, 2);                      // trụ treo TRÁI
      m.solid(27, 2, 2, 2);                     // trụ treo PHẢI
    }),
    /* lõi lò phát sáng dưới đáy — mốc nhìn khi đứng trên cao */
    glows: [{ x: 16 * 32, y: 43 * 32, r: 110, color: '80,255,120' }],
    /* 🌀 KHÔNG TRỌNG LỰC (C2): miệng giếng trên cao — event 'zerog' bật thì
     * nửa trên map lơ lửng, dễ bay qua lại giữa hai thang. */
    gravZones: [{ x: 0, y: 0, w: 34 * 32, h: 10 * 32 }],
    /* người chơi đứng GIỮA ống khói: trên đầu trống tới gờ móc hàng 41 (140px) */
    playerSpawn: { x: 16 * 32, y: 44 * 32 - 52 },
    spawns: {
      /* bậc leo: TRÁI hàng 41/37/33… (y 1312/1184/1056…) · PHẢI hàng 39/35/31…
       * (y 1248/1120/992…). Mọi điểm chừa trống phía trên để nhảy/móc lên. */
      A: [[96, 1408], [224, 1408], [352, 1408], [192, 1312], [288, 1184]],
      B: [[992, 1408], [864, 1408], [736, 1408], [704, 1248], [800, 1120]],
    },
    /* ☠️ hazard dưới đáy: 2 ống ga + cặp cột điện phóng tia NGANG giữa ống khói —
     * leo lên cao là né được, đứng dưới sàn thì phải canh nhịp */
    hazards: [
      { kind: 'gas', c: 9 },
      { kind: 'gas', c: 24 },
      { kind: 'zap', c: 16, c2: 20 },
    ],
  },

  /* ── 🛡️ PHÁO ĐÀI GIỮ LÕI (map riêng của mode GIỮ LÕI) ──
     Sàn LIỀN MẠCH, không hố, không tường cao: quái từ 2 đầu map luôn có
     đường chạy thẳng tới lõi giữa map. Hai bệ một chiều 2 bên chỉ để người
     chơi đứng bắn — quái đi xuyên qua vì bệ một chiều không chặn ngang. */
  cored: {
    id: 'cored', name: '🛡️ Pháo đài giữ lõi', mode: 'cored',
    build: () => buildMap(64, 24, (m) => {
      m.solid(0, 22, 64, 2);                    // sàn liền mạch — không hố, không kẹt
      /* bệ ngắm một chiều cho người chơi (quái chạy xuyên qua bên dưới) */
      m.grate(5, 18, 9);                        // bệ trái
      m.grate(50, 18, 9);                       // bệ phải
      m.grate(12, 19, 4);                       // bậc lên bệ trái
      m.grate(48, 19, 4);                       // bậc lên bệ phải
    }),
    playerSpawn: { x: 24 * 32, y: 22 * 32 - 52 }, // đứng gần lõi, hơi lệch trái
    spawns: {
      /* quái trồi ở 2 đầu map, NGANG MẶT SÀN — chạy thẳng vào lõi giữa map */
      A: [[64, 704], [160, 704], [256, 704], [352, 704]],
      B: [[1984, 704], [1888, 704], [1792, 704], [1696, 704]],
    },
  },

  /* ── 🐲 ĐẤU TRƯỜNG RAID BOSS (tính năng 7) ──
     Sàn phẳng rộng, 2 bệ né hai bên; boss khổng lồ đứng giữa. */
  raid: {
    id: 'raid', name: '🐲 Hang Ổ Raid Boss', mode: 'raid',
    build: () => buildMap(64, 24, (m) => {
      m.solid(0, 22, 64, 2);                    // sàn liền mạch
      m.grate(4, 18, 10);                       // bệ né trái
      m.grate(50, 18, 10);                      // bệ né phải
      m.grate(11, 19, 4);                       // bậc lên bệ trái
      m.grate(49, 19, 4);                       // bậc lên bệ phải
    }),
    playerSpawn: { x: 18 * 32, y: 22 * 32 - 52 },
    spawns: {
      A: [[6 * 32, 704], [10 * 32, 704]],
      B: [[58 * 32, 704], [54 * 32, 704]],
    },
  },

  /* ── 🎯 TRƯỜNG BẮN TẬP (map riêng của PHÒNG TẬP) ──
     80×24 ô (2560px): sàn liền mạch, 2 bệ ngắm cao dần, bia vòng đồng tâm,
     bù nhìn tự dựng lại, boss giả lập tự hồi máu + rừng cây tự mọc lại.
     Không hazard, không quái — chỉ có súng và bia. */
  practice: {
    id: 'practice', name: '🎯 Trường bắn tập', mode: 'practice',
    build: () => buildMap(80, 24, (m) => {
      m.solid(0, 22, 80, 2);                    // sàn bắn liền mạch
      /* bệ ngắm thấp: leo bậc 3 ô → bệ 5 ô */
      m.solid(14, 19, 4, 1);                    // bậc lên bệ thấp
      m.solid(18, 17, 8, 1);                    // bệ bia tầm trung
      /* bệ ngắm cao: bậc phụ 2 ô rồi lên bệ 5 ô */
      m.solid(20, 15, 4, 1);                    // bậc giữa
      m.solid(26, 12, 8, 1);                    // bệ bia tầm xa
    }),
    playerSpawn: { x: 4 * 32, y: 22 * 32 - 52 },
    /* Bia: x = tâm (px map gốc) · bottom = mặt đứng · lift = cột nâng bia */
    practiceTargets: [
      { kind: 'ring', x: 620, bottom: 704, r: 54 },              // bia lớn tầm gần
      { kind: 'ring', x: 790, bottom: 704, r: 40 },              // bia nhỏ tầm gần
      { kind: 'ring', x: 704, bottom: 544, r: 44, lift: 56 },    // bia trên bệ thấp
      { kind: 'ring', x: 960, bottom: 384, r: 40, lift: 60 },    // bia trên bệ cao
      { kind: 'scare', x: 1120, bottom: 704 },                   // bù nhìn 1
      { kind: 'scare', x: 1290, bottom: 704 },                   // bù nhìn 2
      { kind: 'boss', x: 1530, bottom: 704, hp: 2400 },          // boss giả lập
    ],
    /* 🌲 rừng bên phải: bắn đổ rồi TỰ MỌC LẠI (xem js/game/trees.js) */
    trees: [{ c: 58, h: 6 }, { c: 62, h: 7 }, { c: 66, h: 5 }, { c: 70, h: 6 }, { c: 74, h: 7 }],
    treeRegrow: true,
    treeRegrowDelay: 2.2,
  },
};
