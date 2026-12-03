/* =========================================================
 * TESTS — C2: 🧱 tường phá được + 🌀 phòng không trọng lực
 *
 * Kiểm tra LOGIC (không cần trình duyệt): ô 'x' có máu, đạn bào mòn,
 * nổ khoét lỗ nhiều ô, map nới 2 bên vẫn đục đúng cột gốc, và vùng
 * gravZones chỉ tắt trọng lực khi sự kiện lò phản ứng đang chạy.
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

const FILES = [
  'js/engine/rng.js',
  'js/config.js',
  'js/engine/save.js',
  'js/world/maps.js',
  'js/world/level.js',
];

/* môi trường tối thiểu: hiệu ứng/âm thanh giả (Node không có WebAudio) */
function harness() {
  const G = loadGame(FILES);
  G.setGlobal('AudioFX', { _tone: () => {}, hitSurface: () => {} });
  G.setGlobal('Particles', { sparks: () => {}, text: () => {}, add: () => {} });
  G.setGlobal('showToast', () => {});
  return G;
}

/* map nhỏ 8×5: 1 dải tường phá được hàng 2, cột 2-4 */
const ROWS = [
  '........',
  '........',
  '..xxx...',
  '........',
  '..P.....',
];

test('C2: tile x là tường đặc + phá được, máu mặc định = Config.DESTRUCT.HP', () => {
  const G = harness();
  G.Level.load({ id: 't', name: 't', rows: ROWS }, 0);

  assert.strictEqual(G.Level.isSolid('x'), true, "'x' phải chặn đi");
  assert.strictEqual(G.Level.breakableAt(2 * 32 + 1, 2 * 32 + 1), true);
  assert.strictEqual(G.Level.breakableAt(0, 0), false);
  assert.strictEqual(G.Level.tileHpAt(2, 2), G.Config.DESTRUCT.HP);
  assert.strictEqual(G.Level.tileHpAt(0, 0), null, 'ô thường không có máu');
});

test('C2: damageTileAt bào máu rồi vỡ — ô thành trống, phá được 1 lần', () => {
  const G = harness();
  G.Level.load({ id: 't', name: 't', rows: ROWS }, 0);
  const HP = G.Config.DESTRUCT.HP;
  const cx = 2 * 32 + 16, cy = 2 * 32 + 16;

  let r = G.Level.damageTileAt(cx, cy, HP - 1);
  assert.strictEqual(r.hit, true);
  assert.strictEqual(r.destroyed, false);
  assert.strictEqual(G.Level.tileHpAt(2, 2), 1, 'còn đúng 1 máu');

  r = G.Level.damageTileAt(cx, cy, 1);
  assert.strictEqual(r.hit, true);
  assert.strictEqual(r.destroyed, true);
  assert.strictEqual(G.Level.tileAt(2, 2), '.', 'ô vỡ thành trống');
  assert.strictEqual(G.Level.isSolid(G.Level.tileAt(2, 2)), false);

  r = G.Level.damageTileAt(cx, cy, 999);
  assert.strictEqual(r.hit, false);
  assert.strictEqual(r.destroyed, false, 'ô đã vỡ → không trúng nữa');
});

test('C2: carve (vụ nổ) khoét NHIỀU ô trong bán kính', () => {
  const G = harness();
  G.Level.load({ id: 't', name: 't', rows: ROWS }, 0);
  // nổ ngay giữa dải 3 ô, bán kính đủ lớn → cả 3 ô vỡ
  const n = G.Level.carve(3 * 32 + 16, 2 * 32 + 16, 96, G.Config.DESTRUCT.HP);
  assert.strictEqual(n, 3, 'phải phá cả 3 ô của dải');
  for (let c = 2; c <= 4; c++) assert.strictEqual(G.Level.tileAt(c, 2), '.');
});

test('C2: map nới 2 bên — đục cột gốc thì mọi cột sao chép cùng vỡ', () => {
  const G = harness();
  G.Level.load({ id: 't', name: 't', rows: ROWS }, 1280); // nới rộng → đắp cột 2 bên
  assert.ok(G.Level.padL > 0, 'khung nhìn rộng phải đắp thêm cột trái');

  // đục ô 'x' nằm ở cột gốc (bỏ qua phần đắp trái)
  const col = G.Level.colOffset + 2;
  const x = col * 32 + 16, y = 2 * 32 + 16;
  assert.strictEqual(G.Level.tileAt(col, 2), 'x');
  G.Level.damageTileAt(x, y, 9999);

  // mọi cột cùng trỏ về cột gốc 2 đều phải vỡ
  for (let c = 0; c < G.Level.cols; c++) {
    if (G.Level._baseCol(c) !== 2) continue;
    assert.strictEqual(G.Level.tileAt(c, 2), '.', 'cột sao chép ' + c + ' phải vỡ theo');
  }
  // refit lại vẫn KHÔNG mọc lại (baseTiles đã bị đục)
  G.Level.refit(0);
  const col2 = G.Level.colOffset + 2;
  assert.strictEqual(G.Level.tileAt(col2, 2), '.', 'đổi khung nhìn không hồi tường');
});

test('C2: gravityAt — 0 trong vùng khi event chạy, 1 ngoài vùng / khi hết', () => {
  const G = harness();
  const rows = ['..........', '..........', '..........', '..........', '..........'];
  G.Level.load({
    id: 't', name: 't', rows,
    gravZones: [{ x: 2 * 32, y: 1 * 32, w: 4 * 32, h: 2 * 32 }],
  }, 0);

  assert.strictEqual(G.Level.gravityAt(3 * 32, 2 * 32), 1, 'chưa bật event → trọng lực bình thường');

  G.Level.startZeroG(15);
  assert.strictEqual(G.Level.zeroGActive(), true);
  assert.strictEqual(G.Level.gravityAt(3 * 32, 2 * 32), 0, 'trong vùng → mất trọng lực');
  assert.strictEqual(G.Level.gravityAt(0, 2 * 32), 1, 'ngoài vùng → vẫn có trọng lực');

  G.Level.update(5);
  assert.ok(Math.abs(G.Level.gravT - 10) < 1e-6, 'đếm ngược đúng');
  G.Level.update(20);
  assert.strictEqual(G.Level.gravT, 0, 'hết giờ tự tắt');
  assert.strictEqual(G.Level.gravityAt(3 * 32, 2 * 32), 1);
});

test('C2: map không có gravZones — event tắt trọng lực TOÀN map', () => {
  const G = harness();
  G.Level.load({ id: 't', name: 't', rows: ROWS }, 0);
  G.Level.startZeroG(5);
  assert.strictEqual(G.Level.gravityAt(0, 0), 0);
  assert.strictEqual(G.Level.gravityAt(9999, 9999), 0);
});

test('C2: mapDef.breakables tô được ô x lên map viết tay', () => {
  const G = harness();
  const rows = ['......', '......', '......', '......'];
  G.Level.load({ id: 't', name: 't', rows, breakables: [[1, 1, 2, 2]] }, 0);
  assert.strictEqual(G.Level.tileAt(1, 1), 'x');
  assert.strictEqual(G.Level.tileAt(2, 2), 'x');
  assert.strictEqual(G.Level.tileAt(3, 1), '.');
});

test('C2: applyTileState (co-op) — guest nhận máu nứt + ô đã vỡ', () => {
  const G = harness();
  G.Level.load({ id: 't', name: 't', rows: ROWS }, 0);
  G.Level.applyTileState({ hp: { '2:4': 40 }, broken: { '2:2': 1, '2:3': 1 } });

  assert.strictEqual(G.Level.tileAt(2, 2), '.', 'ô 2 vỡ theo host');
  assert.strictEqual(G.Level.tileAt(3, 2), '.', 'ô 3 vỡ theo host');
  assert.strictEqual(G.Level.tileAt(4, 2), 'x', 'ô 4 còn nhưng nứt');
  assert.strictEqual(G.Level.tileHpAt(4, 2), 40, 'máu nứt đồng bộ đúng');

  // áp lại y nguyên không được phát hiệu ứng/nhân đôi gì
  assert.doesNotThrow(() => G.Level.applyTileState({ hp: { '2:4': 40 }, broken: { '2:2': 1, '2:3': 1 } }));
  assert.strictEqual(G.Level.tileAt(4, 2), 'x');
});

test('C2: map thật có tường phá được + vùng không trọng lực', () => {
  const G = harness();
  const hasBreakable = (def) => {
    G.Level.load(def, 0);
    for (const r of G.Level.tiles) if (r.indexOf('x') !== -1) return true;
    return false;
  };
  for (const id of ['deck', 'hangar', 'reactor', 'cargo', 'forest', 'colosseum']) {
    assert.ok(hasBreakable(G.Maps[id]), id + ' phải có ít nhất 1 ô tường phá được');
  }
  assert.ok((G.Maps.reactor.gravZones || []).length > 0, 'reactor phải có vùng không trọng lực');
  assert.ok((G.Maps.well.gravZones || []).length > 0, 'well phải có vùng không trọng lực');
});

test('C2: không điểm spawn nào nằm trong ô tường phá được', () => {
  const G = harness();
  const T = 32;
  for (const id of ['deck', 'hangar', 'reactor', 'cargo', 'forest', 'colosseum']) {
    const def = G.Maps[id];
    G.Level.load(def, 0);
    const groups = def.spawns || {};
    for (const team of Object.keys(groups)) {
      groups[team].forEach(([x, y], i) => {
        const x0 = Math.floor((x - 10) / T), x1 = Math.floor((x + 10 - 0.01) / T);
        const y0 = Math.floor((y - 52) / T), y1 = Math.floor((y - 0.01) / T);
        for (let r = y0; r <= y1; r++) {
          for (let c = x0; c <= x1; c++) {
            assert.notStrictEqual(G.Level.tileAt(c, r), 'x',
              id + ' spawn ' + team + '[' + i + '] chôn trong tường phá được');
          }
        }
      });
    }
  }
});
