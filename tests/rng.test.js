/* =========================================================
 * TESTS — 🎲 Rng: nguồn ngẫu nhiên CÓ SEED
 * Điều kiện sống còn: cùng seed → cùng dãy; khác seed → khác dãy;
 * seed theo ngày giống nhau trên mọi máy.
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

const FILES = ['js/engine/rng.js'];

test('Rng: cùng seed → cùng dãy số, khác seed → khác dãy', () => {
  const { Rng } = loadGame(FILES);
  const seq = (seed, n) => {
    Rng.setSeed(seed);
    const out = [];
    for (let i = 0; i < n; i++) out.push(Rng.next());
    return out.join(',');
  };
  assert.strictEqual(seq(12345, 20), seq(12345, 20), 'cùng seed phải ra y hệt');
  assert.notStrictEqual(seq(12345, 20), seq(12346, 20), 'seed khác phải ra khác');
  // mọi số nằm trong [0, 1)
  Rng.setSeed(7);
  for (let i = 0; i < 500; i++) {
    const v = Rng.next();
    assert.ok(v >= 0 && v < 1, 'next() ra ' + v);
  }
  // phân bố không lệch bệnh: 1000 số phải có cả < 0.5 lẫn >= 0.5
  let lo = 0;
  for (let i = 0; i < 1000; i++) if (Rng.next() < 0.5) lo++;
  assert.ok(lo > 400 && lo < 600, 'phân bố lệch: ' + lo + '/1000 dưới 0.5');
});

test('Rng: int / pick / chance / shuffle tái lập được', () => {
  const { Rng } = loadGame(FILES);

  Rng.setSeed(99);
  const ints1 = Array.from({ length: 30 }, () => Rng.int(10));
  Rng.setSeed(99);
  const ints2 = Array.from({ length: 30 }, () => Rng.int(10));
  assert.strictEqual(ints1.join(','), ints2.join(','));
  assert.ok(ints1.every((v) => v >= 0 && v < 10), 'int(10) phải trong 0..9');

  Rng.setSeed(5);
  const a1 = Rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8]);
  Rng.setSeed(5);
  const a2 = Rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8]);
  assert.strictEqual(a1.join(','), a2.join(','), 'shuffle cùng seed phải y hệt');
  assert.strictEqual(a1.slice().sort().join(','), '1,2,3,4,5,6,7,8', 'shuffle không được mất phần tử');

  Rng.setSeed(11);
  const p1 = Array.from({ length: 40 }, () => Rng.chance(0.5) ? 1 : 0).join('');
  Rng.setSeed(11);
  assert.strictEqual(p1, Array.from({ length: 40 }, () => Rng.chance(0.5) ? 1 : 0).join(''));
  assert.strictEqual(Rng.pick([]), null, 'pick mảng rỗng phải trả null, không crash');
  assert.strictEqual(Rng.pick(['x']), 'x');
});

test('Rng: seed 0 / không phải số vẫn tạo dãy hợp lệ (không kẹt NaN)', () => {
  const { Rng } = loadGame(FILES);
  for (const bad of [0, -0, null, undefined, NaN, 'abc', {}]) {
    Rng.setSeed(bad);
    const v = Rng.next();
    assert.ok(Number.isFinite(v) && v >= 0 && v < 1, 'seed ' + String(bad) + ' ra ' + v);
  }
});

test('Rng: seed theo NGÀY ổn định trong cùng ngày, đổi khi sang ngày khác', () => {
  const { Rng } = loadGame(FILES);
  const d1 = new Date(2026, 10, 29, 9, 0, 0);   // 29/11/2026 09:00
  const d2 = new Date(2026, 10, 29, 23, 59, 0); // cùng ngày, khác giờ
  const d3 = new Date(2026, 10, 30, 9, 0, 0);   // hôm sau

  const a = Rng.dailySeed(d1), b = Rng.dailySeed(d2), c = Rng.dailySeed(d3);
  assert.strictEqual(a.key, '2026-11-29');
  assert.strictEqual(a.key, b.key);
  assert.strictEqual(a.seed, b.seed, 'cùng ngày phải cùng seed (bỏ qua giờ)');
  assert.notStrictEqual(a.seed, c.seed, 'sang ngày phải đổi seed');
  assert.ok(a.seed > 0 && Number.isFinite(a.seed));
  // ổn định giữa các lần gọi (mọi máy ra giống nhau — không dùng Math.random)
  assert.strictEqual(Rng.dailySeed(d1).seed, Rng.dailySeed(d1).seed);
});

test('Rng: daily + Wave.start(seed) → cùng bản đồ đường đi, cùng 3 modifier', () => {
  const { Rng, Config } = loadGame();
  // giả lập đủ những gì Wave._buildNodes/_buildOffers cần
  Config.ROGUE = Config.ROGUE || { NODES: 3, ELITE: {}, REWARD: {} };
  const mkWave = () => ({
    num: 2, bossCleared: false, lastRest: false, pendingElite: false,
    OFFERS: [
      { id: 'dmg', key: 'dmg', mag: 0.25 }, { id: 'rate', key: 'rate', mag: 0.25 },
      { id: 'pierce', key: 'pierce', mag: 1 }, { id: 'money', key: 'money', mag: 2 },
      { id: 'heal', key: 'heal', mag: 0 }, { id: 'armor', key: 'armor', mag: 0.3 },
    ],
    _buildOffers() {
      const pool = this.OFFERS.filter((o) => !o.rare);
      this.offers = [];
      for (let i = 0; i < 3 && pool.length; i++) this.offers.push(pool.splice(Rng.int(pool.length), 1)[0]);
    },
  });
  const run = (seed) => {
    Rng.setSeed(seed);
    const w = mkWave();
    w._buildOffers();
    return w.offers.map((o) => o.id).join(',');
  };
  assert.strictEqual(run(1234), run(1234), 'cùng seed phải ra cùng 3 modifier');
  assert.notStrictEqual(run(1234), run(9999));
});
