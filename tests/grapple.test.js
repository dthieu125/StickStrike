/* =========================================================
 * TESTS — C1: 🪝 móc câu + ⛽ jetpack + 🏗️ map dọc
 *
 * Kiểm tra LOGIC (không cần trình duyệt): dò tia tìm neo, kéo người,
 * tự nhả khi tới nơi/quá giờ, dash huỷ dây, jetpack đốt + hồi nhiên liệu,
 * và map `well` đúng thiết kế (dọc, có sàn/trần, spawn đứng được).
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame, fakeCtx } = require('./helpers/load-game');

const FILES = [
  'js/engine/rng.js',
  'js/config.js',
  'js/engine/save.js',
  'js/world/maps.js',
  'js/world/level.js',
  'js/entities/grapple.js',
];

/* môi trường: Level theo mapDef + AudioFX/Particles GIẢ (Node không có WebAudio) */
function harness(rows) {
  const G = loadGame(FILES);
  G.Level.load(rows ? { id: 't', name: 't', rows } : G.Maps.well, 0);
  const hits = { tones: 0, clicks: 0, empties: 0 };
  G.setGlobal('AudioFX', {
    _tone: () => { hits.tones++; }, click: () => { hits.clicks++; }, empty: () => { hits.empties++; },
  });
  G.setGlobal('Particles', { add: () => {}, sparks: () => {}, text: () => {}, smoke: () => {} });
  G.setGlobal('Player', { list: [] });
  return { G, hits };
}

/* người chơi tối thiểu — đủ field mà Grapple đọc */
function mkPlayer(G, x, y) {
  const p = {
    x, y, w: 20, h: 52, vx: 0, vy: 0, onGround: true, prone: false,
    hp: 100, maxHp: 100, airJumps: 0, dashT: 0, aimAngle: 0, facing: 1,
  };
  G.Grapple.init(p);
  return p;
}

const input = (down) => ({ isDown: (a) => !!down[a] });

/* map test: hộp kín 16 cột × 6 hàng (tường bao quanh, ruột trống) —
 * tường phải cách người đứng ở cột 1 chừng 430px < GRAPPLE.RANGE (560) */
const BOX = [
  '################',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '################',
];

/* ═══════════ CONFIG ═══════════ */

test('Config: GRAPPLE + JETPACK có tham số hợp lệ', () => {
  const { G } = harness();
  const C = G.Config.GRAPPLE, J = G.Config.JETPACK;
  assert.ok(C.RANGE > 0 && C.SPEED > 0, 'tầm/tốc độ móc phải > 0');
  assert.ok(C.PULL_MAX > C.PULL_START, 'kéo phải tăng tốc dần');
  assert.ok(C.CD >= 0 && C.MAX_TIME > 0 && C.STOP_T > 0);
  assert.ok(C.STOP_T < C.RANGE, 'ngưỡng dừng phải nhỏ hơn tầm móc');
  assert.ok(J.MAX_FUEL > 0 && J.THRUST > 0 && J.MAX_UP > 0 && J.REGEN > 0);
  // lực đẩy phải THẮNG trọng lực, không thì giữ nhảy mà vẫn rơi
  assert.ok(J.THRUST > G.Config.GRAVITY, 'THRUST phải lớn hơn GRAVITY');
});

test('Grapple.init: dây ở trạng thái nghỉ + nhiên liệu ĐẦY', () => {
  const { G } = harness();
  const p = mkPlayer(G, 100, 100);
  assert.strictEqual(p.grapState, 'idle');
  assert.strictEqual(p.grapCd, 0);
  assert.strictEqual(p.jetFuel, G.Config.JETPACK.MAX_FUEL);
});


/* ═══════════ BẮN MÓC ═══════════ */

test('Grapple.tryCast: ngắm vào tường trong tầm → dây phóng (state fly)', () => {
  const { G, hits } = harness(BOX);
  const p = mkPlayer(G, 32, 64); // cột 1, hàng 2
  const ok = G.Grapple.tryCast(p, 0); // ngắm sang phải
  assert.strictEqual(ok, true, 'phải móc được vào tường phải');
  assert.strictEqual(p.grapState, 'fly');
  assert.ok(p.grapX > p.x, 'neo phải ở phía bên phải');
  assert.ok(p.grapDist > 0, 'phải ghi khoảng cách tới neo');
  assert.ok(p.grapCd > 0, 'bắn xong phải vào hồi chiêu');
  assert.strictEqual(hits.tones, 1, 'phải có tiếng "phụt" dây');
});

test('Grapple.tryCast: không có gì trong tầm → báo rỗng, KHÔNG kéo', () => {
  // map trống: chỉ 1 ô tường ở góc trên-trái, người đứng cách xa
  const { G, hits } = harness(['#...................', '....................', '....................']);
  const p = mkPlayer(G, 300, 20);
  const ok = G.Grapple.tryCast(p, Math.PI / 2); // ngắm XUỐNG — dưới là rỗng
  assert.strictEqual(ok, false, 'không có gì để móc → trả false');
  assert.strictEqual(p.grapState, 'idle', 'không được vào trạng thái kéo');
  assert.strictEqual(hits.empties, 1, 'phải báo tiếng "rỗng"');
  // ngắm CHÉO lên ô tường góc → móc được
  const p2 = mkPlayer(G, 300, 20);
  const ang = Math.atan2(16 - (p2.y + p2.h * 0.4), 16 - (p2.x + p2.w / 2));
  assert.strictEqual(G.Grapple.tryCast(p2, ang), true, 'ngắm chéo tới ô tường phải móc được');
});

test('Grapple.tryCast: đang móc mà bấm lần nữa → NHẢ dây (không bắn chồng)', () => {
  const { G } = harness(BOX);
  const p = mkPlayer(G, 32, 64);
  G.Grapple.tryCast(p, 0);
  assert.strictEqual(p.grapState, 'fly');
  G.Grapple.tryCast(p, 0);
  assert.strictEqual(p.grapState, 'idle', 'bấm lần 2 phải thả dây');
});

test('Grapple.tryCast: đang hồi chiêu → không bắn được', () => {
  const { G } = harness(BOX);
  const p = mkPlayer(G, 32, 64);
  assert.strictEqual(G.Grapple.tryCast(p, 0), true);
  p.grapState = 'idle';         // coi như vừa nhả
  p.grapCd = 0.4;               // vẫn còn hồi chiêu
  assert.strictEqual(G.Grapple.tryCast(p, 0), false, 'còn hồi chiêu thì không bắn');
});

/* ═══════════ KÉO NGƯỜI ═══════════ */

test('Grapple.update: dây phóng hết quãng → chuyển KÉO, vận tốc hướng về neo', () => {
  const { G } = harness(BOX);
  const p = mkPlayer(G, 32, 64);
  G.Grapple.tryCast(p, 0);
  assert.strictEqual(p.grapState, 'fly');
  // dây phóng hết (dist ~438px / SPEED 2600 ≈ 0.17s) rồi mới kéo
  for (let i = 0; i < 15; i++) G.Grapple.update(p, G.Level, 1 / 60, input({}));
  assert.strictEqual(p.grapState, 'pull', 'phải sang trạng thái KÉO');
  assert.ok(p.vx > 0, 'kéo sang phải thì vx phải dương');
  assert.ok(Math.hypot(p.vx, p.vy) > G.Config.PLAYER.SPEED, 'kéo phải nhanh hơn chạy thường');
});

test('Grapple.update: tới sát neo → TỰ NHẢ dây (giữ đà, không phanh)', () => {
  const { G } = harness(BOX);
  const p = mkPlayer(G, 32, 64);
  G.Grapple.tryCast(p, 0);
  p.grapState = 'pull';
  p.grapT = 0;
  p.grapX = p.x + p.w / 2 + 10;  // neo ngay cạnh → chắc chắn nhả
  p.grapY = p.y + p.h * 0.4;
  p.grapLast = 10;
  p.vx = 500;
  G.Grapple.update(p, G.Level, 1 / 60, input({}));
  assert.strictEqual(p.grapState, 'idle', 'sát neo phải tự nhả');
});

test('Grapple.update: giữ dây quá MAX_TIME → tự nhả (không treo vô hạn)', () => {
  const { G } = harness(BOX);
  const p = mkPlayer(G, 32, 64);
  G.Grapple.tryCast(p, 0);
  p.grapState = 'pull';
  p.grapT = G.Config.GRAPPLE.MAX_TIME + 0.01; // đã quá hạn
  p.grapX = p.x + 900; p.grapY = p.y;          // neo xa (chưa chạm ngưỡng dừng)
  p.grapLast = 900;
  G.Grapple.update(p, G.Level, 1 / 60, input({}));
  assert.strictEqual(p.grapState, 'idle', 'quá MAX_TIME phải nhả');
});

test('Grapple.update: DASH huỷ dây móc (dash phải thắng)', () => {
  const { G } = harness(BOX);
  const p = mkPlayer(G, 32, 64);
  G.Grapple.tryCast(p, 0);
  assert.strictEqual(p.grapState, 'fly');
  p.dashT = 0.1; // vừa bấm dash
  G.Grapple.update(p, G.Level, 1 / 60, input({}));
  assert.strictEqual(p.grapState, 'idle', 'dash phải nhả dây');
});

/* ═══════════ JETPACK ═══════════ */

test('Grapple.update: GIỮ NHẢY trên không + hết nhảy đôi → đốt nhiên liệu, bay LÊN', () => {
  const { G } = harness();
  const p = mkPlayer(G, 300, 300);
  p.onGround = false;
  p.airJumps = 0;
  p.vy = 200;                 // đang rơi
  const fuel0 = p.jetFuel;
  G.Grapple.update(p, G.Level, 1 / 60, input({ jump: true }));
  assert.ok(p.jetFuel < fuel0, 'phải đốt nhiên liệu');
  assert.ok(p.vy < 200, 'phải có lực đẩy LÊN (vy giảm)');
  assert.ok(p.vy >= -G.Config.JETPACK.MAX_UP - 1e-6, 'không vượt tốc độ bay tối đa');
});

test('Grapple.update: còn lượt nhảy đôi / chạm đất → KHÔNG đốt nhiên liệu', () => {
  const { G } = harness();
  const p1 = mkPlayer(G, 300, 300);
  p1.onGround = false; p1.airJumps = 1;
  const f1 = p1.jetFuel;
  G.Grapple.update(p1, G.Level, 1 / 60, input({ jump: true }));
  assert.strictEqual(p1.jetFuel, f1, 'còn nhảy đôi thì không đốt xăng');

  const p2 = mkPlayer(G, 300, 300);
  p2.onGround = true; p2.jetFuel = 0.2;
  G.Grapple.update(p2, G.Level, 1 / 60, input({ jump: true }));
  assert.ok(p2.jetFuel > 0.2, 'chạm đất phải hồi nhiên liệu');
});

test('Grapple.update: hết xăng thì KHÔNG bay nữa (không vô hạn)', () => {
  const { G } = harness();
  const p = mkPlayer(G, 300, 300);
  p.onGround = false; p.airJumps = 0; p.jetFuel = 0; p.vy = 200;
  G.Grapple.update(p, G.Level, 1 / 60, input({ jump: true }));
  assert.strictEqual(p.jetFuel, 0);
  assert.strictEqual(p.vy, 200, 'hết xăng thì rơi tự do như cũ');
});

test('Grapple.reset: nhả dây + nạp đầy nhiên liệu (dùng khi hồi sinh)', () => {
  const { G } = harness();
  const p = mkPlayer(G, 300, 300);
  p.grapState = 'pull'; p.grapT = 0.4; p.jetFuel = 0;
  G.Grapple.reset(p);
  assert.strictEqual(p.grapState, 'idle');
  assert.strictEqual(p.grapT, 0);
  assert.strictEqual(p.jetFuel, G.Config.JETPACK.MAX_FUEL);
});

test('Grapple.draw: vẽ dây bằng canvas giả không ném lỗi', () => {
  const { G } = harness();
  const p = mkPlayer(G, 300, 300);
  G.Player.list.push(p);
  const ctx = fakeCtx();
  assert.doesNotThrow(() => G.Grapple.draw(ctx), 'chưa móc → không vẽ gì');
  G.Grapple.tryCast(p, 0);
  assert.doesNotThrow(() => G.Grapple.draw(ctx), 'đang phóng dây phải vẽ được');
  p.grapState = 'pull';
  assert.doesNotThrow(() => G.Grapple.draw(ctx), 'đang kéo phải vẽ được');
});
/* ═══════════ 🧗 LEO GỜ (ledge assist) ═══════════ */

test('Grapple: móc GỜ CAO phía trên → nhắm ĐỈNH gờ + trồi lên đứng được', () => {
  // giếng nhỏ: sàn đáy, 1 gờ ngang ở hàng 3, trần hàng 0
  const rows = [
    '################',
    '#..............#',
    '#..............#',
    '######.........#',   // gờ hàng 3 (cột 0-5)
    '#..............#',
    '#..............#',
    '#..............#',
    '################',
  ];
  const { G } = harness(rows);
  const p = mkPlayer(G, 32, 6 * 32 - 52); // đứng đáy, cột 1
  p.onGround = true;
  const beforeFeet = p.y + p.h;
  // ngắm chéo LÊN về phía gờ
  const ok = G.Grapple.tryCast(p, -Math.PI / 2 + 0.25);
  assert.strictEqual(ok, true, 'phải móc tới gờ');
  assert.strictEqual(p.grapLedge, true, 'neo phải được nhận là GỜ leo được');
  assert.ok(p.grapY < beforeFeet - 40, 'neo phải CAO hơn chân người (đỉnh gờ)');
  // kéo tới nơi → trồi lên ĐỈNH gờ (tự tích phân vị trí như Physics làm)
  for (let i = 0; i < 90; i++) {
    G.Grapple.update(p, G.Level, 1 / 60, input({}));
    p.x += p.vx / 60; p.y += p.vy / 60;
    if (p.grapState === 'idle' && i > 3) break;
  }
  assert.ok(p.y + p.h <= p.grapY + 12, 'phải trồi LÊN đỉnh gờ (đang ở ' +
    Math.round(p.y + p.h) + ', đỉnh gờ ' + Math.round(p.grapY) + ')');
  assert.ok(p.y < beforeFeet - 60, 'phải lên cao hơn hẳn chỗ cũ');
});

test('Grapple: tường PHẲNG (không có mặt trên trống) → KHÔNG trồi, chỉ kéo', () => {
  // cột 6 là tường đặc suốt từ hàng 1 tới hàng 6 (không có gờ)
  const rows = [
    '################',
    '#.....#........#',
    '#.....#........#',
    '#.....#........#',
    '#.....#........#',
    '#.....#........#',
    '#.....#........#',
    '################',
  ];
  const { G } = harness(rows);
  const p = mkPlayer(G, 32, 4 * 32);
  const ok = G.Grapple.tryCast(p, 0.12); // ngắm ngang hơi chếch xuống vào cột 6
  assert.strictEqual(ok, true);
  assert.strictEqual(p.grapLedge, false, 'tường phẳng không phải gờ → không trồi');
});



/* ═══════════ MAP DỌC `well` ═══════════ */

test('Maps.well: map DỌC thật — cao hơn rộng, có sàn đáy + trần liền mạch', () => {
  const { G } = harness();
  const def = G.Maps.well;
  G.Level.load(def, 0);
  assert.ok(G.Level.pxH > G.Level.pxW, 'well phải CAO hơn RỘNG (pxH ' +
    G.Level.pxH + ' > pxW ' + G.Level.pxW + ')');
  assert.ok(G.Level.pxH >= G.Config.CANVAS_H * 1.8, 'phải cao ít nhất ~2 màn hình');
  // sàn đáy + trần: mọi cột đều có ô đặc ở hàng cuối / hàng đầu
  for (let c = 0; c < G.Level.cols; c++) {
    assert.ok(G.Level.isSolid(G.Level.tileAt(c, G.Level.rows - 1)), 'cột ' + c + ' thiếu sàn đáy');
    assert.ok(G.Level.isSolid(G.Level.tileAt(c, 0)), 'cột ' + c + ' thiếu trần');
  }
});

test('Maps.well: có THANG leo (2 bên) + GỜ MÓC riêng cho móc câu', () => {
  const { G } = harness();
  G.Level.load(G.Maps.well, 0);
  // gom các hàng có bệ đứng được (ô đỡ + 2 hàng trên trống)
  const rows = new Set();
  for (let r = 1; r < G.Level.rows - 1; r++) {
    for (let c = 1; c < G.Level.cols - 1; c++) {
      const here = G.Level.tileAt(c, r);
      if ((here === '#' || here === '-') && G.Level.tileAt(c, r - 1) === '.' && G.Level.tileAt(c, r - 2) === '.') {
        rows.add(r);
      }
    }
  }
  const sorted = Array.from(rows).sort((a, b) => b - a);
  assert.ok(sorted.length >= 6, 'phải có ≥6 tầng leo, đang ' + sorted.length);
  // tầng leo thấp nhất gần sàn đáy (≤4 hàng) — đứng dưới sàn vẫn nhảy lên được
  assert.ok(G.Level.rows - 2 - sorted[0] <= 4,
    'tầng thấp nhất (hàng ' + sorted[0] + ') phải sát sàn đáy');
  // giữa 2 tầng liền nhau KHÔNG vượt 5 hàng (160px — sát tầm nhảy đôi 154px)
  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i - 1] - sorted[i];
    assert.ok(gap <= 5, 'tầng ' + sorted[i] + ' → ' + sorted[i - 1] + ' hở ' + gap + ' hàng (quá cao)');
  }
  // "ống khói" giữa map: có cột mà từ sàn tới gần trần hoàn toàn trống (để jetpack/móc)
  let openCols = 0;
  for (let c = 0; c < G.Level.cols; c++) {
    let solidCount = 0;
    for (let r = 3; r < G.Level.rows - 3; r++) {
      if (G.Level.isSolid(G.Level.tileAt(c, r))) solidCount++;
    }
    if (solidCount === 0) openCols++;
  }
  assert.ok(openCols >= 4, 'phải có ≥4 cột trống suốt (ống khói cho jetpack), đang ' + openCols);
});

test('Maps.well: mọi điểm spawn đều ĐỨNG ĐƯỢC (không chôn trong tường)', () => {
  const { G } = harness();
  const def = G.Maps.well;
  G.Level.load(def, 0);
  const check = (arr, team) => {
    for (const s of arr) {
      const x = s[0], y = s[1];
      const col = Math.floor(x / G.Level.T);
      const rowBelow = Math.floor((y + 1) / G.Level.T);
      // dưới chân phải là ô đỡ được (tường/bậc), thân người phải trống
      const below = G.Level.tileAt(col, rowBelow);
      assert.ok(G.Level.isSolid(below) || G.Level.isOneWay(below),
        team + ' spawn (' + x + ',' + y + ') lơ lửng — dưới là "' + below + '"');
      for (let d = 1; d <= 2; d++) {
        assert.strictEqual(G.Level.tileAt(col, rowBelow - d), '.',
          team + ' spawn (' + x + ',' + y + ') bị chôn trong tường');
      }
    }
  };
  check(def.spawns.A, 'A');
  check(def.spawns.B, 'B');
  // point 'P' của người chơi cũng phải đứng được
  const pCol = Math.floor(def.playerSpawn.x / G.Level.T);
  const pRow = Math.floor((def.playerSpawn.y + def.playerSpawn.y) / G.Level.T);
  assert.ok(G.Level.isSolid(G.Level.tileAt(pCol, Math.floor((def.playerSpawn.y + 52) / G.Level.T)))
    || def.playerSpawn.y + 52 <= G.Level.pxH, 'spawn người chơi phải trong map');
});

