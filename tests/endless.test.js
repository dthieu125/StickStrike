/* =========================================================
 * TESTS — 🧱 MAP VÔ TẬN (tính năng 10)
 *
 * Kiểm tra: phòng ghép nối bằng cửa thông được, sàn liền mạch,
 * cùng seed sinh y hệt (chia sẻ mã END-XXXX), checkpoint mỗi
 * 5 phòng vào lại đúng chỗ, độ khó tăng theo phòng, hết dải
 * sinh dải kế tiếp (vô tận).
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

const FILES = ['js/engine/rng.js', 'js/config.js', 'js/engine/save.js', 'js/world/level.js', 'js/game/endless.js'];

function harness() {
  const G = loadGame(FILES);
  const toasts = [];
  G.setGlobal('showToast', (t) => toasts.push(t));
  G.setGlobal('AudioFX', { _tone() {} });
  return { G, E: G.Endless, toasts };
}

test('endless: cùng seed sinh y hệt nhau, khác seed thì khác', () => {
  const { G, E } = harness();
  const a = E.gen(12345);
  const b = E.gen(12345);
  const c = E.gen(54321);
  assert.deepStrictEqual(a.rows, b.rows);
  assert.deepStrictEqual(a.endless, b.endless);
  assert.notDeepStrictEqual(a.rows, c.rows);
  assert.ok(a.rows.length === 24, 'map 24 hàng như map thường');
  assert.ok(a.rows[0].length > a.endless.rooms * G.Config.ENDLESS.MIN_W,
    'map dài hơn tổng bề rộng tối thiểu của các phòng');
});

test('endless: cửa giữa 2 phòng CAO 4 ô, sàn dưới vẫn liền', () => {
  const { G, E } = harness();
  const def = E.gen(777);
  const m = def.endless;
  const T = G.Config.TILE;
  assert.strictEqual(m.doors.length, m.rooms - 1, 'mỗi khe giữa 2 phòng có 1 cửa');

  for (const dx of m.doors) {
    const col = Math.round(dx / T);
    for (let r = 18; r <= 21; r++) {
      assert.strictEqual(def.rows[r][col], '.', 'cửa hàng ' + r + ' phải trống để đi qua');
    }
    assert.strictEqual(def.rows[22][col], '#', 'sàn dưới cửa liền');
    assert.strictEqual(def.rows[23][col], '#');
    assert.strictEqual(def.rows[17][col], '#', 'trên cửa là tường — buộc đi qua cửa');
  }
  /* toàn bộ sàn hàng 22-23 không có lỗ */
  for (let c = 0; c < def.rows[22].length; c++) {
    assert.strictEqual(def.rows[22][c], '#', 'sàn liền cột ' + c);
    assert.strictEqual(def.rows[23][c], '#');
  }
  assert.strictEqual(m.cols, def.rows[0].length);
});

test('endless: mã seed chia sẻ đọc lại ra đúng số', () => {
  const { E } = harness();
  const seed = 987654321;
  const code = E.code(seed);
  assert.match(code, /^END-[0-9A-Z]+$/);
  assert.strictEqual(E.seedNum(code), seed);
  assert.strictEqual(E.seedNum(String(seed)), seed);
  /* chuỗi chữ băm ổn định, phân biệt hoa/thường */
  assert.strictEqual(E.seedNum('xin-chao'), E.seedNum('xin-chao'));
  assert.notStrictEqual(E.seedNum('xin-chao'), E.seedNum('Xin-chao'));
  assert.strictEqual(E.seedNum(''), 0);
});

test('endless: phòng chứa điểm spawn + người chơi đứng trên sàn', () => {
  const { G, E } = harness();
  const def = E.gen(2024);
  const T = G.Config.TILE;
  const floorY = (24 - 2) * T;
  assert.strictEqual(def.playerSpawn.y, floorY - 52);
  const all = def.spawns.A.concat(def.spawns.B);
  assert.ok(all.length >= def.endless.rooms * 3 - 1);
  for (const s of all) assert.strictEqual(s[1], floorY, 'quái trồi ngay trên sàn');
});

test('endless: checkpoint mỗi 5 phòng + vào lại đúng phòng đã qua', () => {
  const { G, E } = harness();
  const seed = 424242;
  const def = E.gen(seed);
  E.begin(seed, { def });
  const T = G.Config.TILE;

  E.tick(def.endless.roomX[2] * T + 10); // phòng 3 → chưa lưu
  assert.strictEqual(E.checkpoint(), null);
  assert.strictEqual(E.best().room, 3);

  const r5x = def.endless.roomX[4] * T + 10; // phòng 5 → LƯU
  const ev = E.tick(r5x);
  assert.strictEqual(ev.room, 5);
  assert.strictEqual(ev.checkpoint, true);
  const cp = E.checkpoint();
  assert.ok(cp, 'đã lưu checkpoint phòng 5');
  assert.strictEqual(cp.seed, seed);
  assert.strictEqual(cp.room, 4, 'chỉ số phòng 0-based');

  /* chết → vào lại: sinh map bắt đầu đúng phòng 5 */
  const resume = E.gen(cp.seed, { batch: cp.batch, startRoom: cp.room % G.Config.ENDLESS.ROOMS });
  const room0 = resume.endless.roomX[4] * T;
  assert.ok(resume.playerSpawn.x >= room0 && resume.playerSpawn.x < room0 + resume.endless.widths[4] * T,
    'người chơi spawn trong phòng checkpoint');

  E.clearCheckpoint();
  assert.strictEqual(E.checkpoint(), null, 'xoá được checkpoint');
});

test('endless: độ khó tăng theo phòng + chỉ tick tiến chứ không lùi', () => {
  const { E } = harness();
  const seed = 99;
  const def = E.gen(seed);
  E.begin(seed, { def });
  assert.strictEqual(E.mult().hp, 1);
  const T = 32;
  E.tick(def.endless.roomX[6] * T + 5);
  const m6 = E.mult();
  assert.ok(m6.hp > 1.5, 'máu quái tăng theo phòng');
  assert.ok(m6.speed > 1.1, 'tốc quái tăng theo phòng');
  const maxBefore = E.maxRoom;
  E.tick(0); // lùi về đầu map → không hạ mốc/kỷ lục
  assert.strictEqual(E.maxRoom, maxBefore);
  assert.strictEqual(E.best().room, 7);
});

test('endless: map sinh ra nạp được bằng Level.load như map thường', () => {
  const { G, E } = harness();
  const def = E.gen(123);
  G.Level.load(def, 1280);
  assert.ok(G.Level.cols >= def.endless.cols, 'map đủ số cột');
  assert.strictEqual(G.Level.pxH, 24 * G.Config.TILE);
  assert.ok(G.Level.spawn.x >= def.playerSpawn.x, 'spawn dời theo phần đắp khung nhìn');
  assert.ok(G.Level.baseCols > 100, 'dải phòng dài hơn map thường');
});

test('endless: hết dải → sinh dải kế tiếp, vẫn đúng seed (vô tận)', () => {
  const { G, E } = harness();
  const seed = 31415;
  const def = E.gen(seed);
  E.begin(seed, { def });
  const T = G.Config.TILE;
  const end = def.endless.cols * T;
  assert.strictEqual(E.needsNext(end - 10), true);
  assert.strictEqual(E.needsNext(end - 3 * T - 200), false);

  const next = E.nextBatch();
  assert.strictEqual(E.batch, 1);
  assert.strictEqual(next.endless.batch, 1);
  assert.strictEqual(next.endless.rooms, def.endless.rooms);
  assert.ok(next.endless.cols > 40);
  assert.notDeepStrictEqual(next.rows, def.rows, 'dải mới là phòng mới');
  assert.strictEqual(E.maxRoom, E.batch * G.Config.ENDLESS.ROOMS - 1,
    'mốc phòng đặt lại đầu dải mới để tick bắt đầu đếm tiếp');
});
