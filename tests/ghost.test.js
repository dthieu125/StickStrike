/* =========================================================
 * TESTS — C6: 👻 bóng ma kỷ lục (ghi + phát lại + chia sẻ)
 *
 * Kiểm tra LOGIC (không cần trình duyệt): ghi mẫu theo nhịp, lưu bản
 * tốt hơn theo map, nội suy đường chạy (kể cả map vòng tròn), HUD
 * hơn/kém điểm, bật/tắt, chia sẻ mã và chặn mã hỏng.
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
  'js/game/ghost.js',
];

const ROWS = [
  '##########',
  '..........',
  '..........',
  '..........',
  '##########',
];

function harness() {
  const G = loadGame(FILES);
  G.Level.load({ id: 't', name: 't', rows: ROWS }, 320);
  const p = {
    x: 100, y: 100, w: 24, h: 48, vx: 0, facing: 1, runPhase: 0,
    onGround: true, crouch: false, prone: false, wi: 2, hp: 100,
  };
  G.setGlobal('Player', { obj: p, list: [p] });
  G.setGlobal('Wave', { num: 1, score: 120, state: 'active' });
  G.setGlobal('drawStickman', () => {});
  G.Ghost.init();
  G.Ghost.reset();
  return { G, p };
}

/* ───────────────────────── GHI + LƯU ───────────────────────── */

test('C6 ghost: mặc định BẬT, toggle lưu vào ss_ghostOn', () => {
  const { G } = harness();
  assert.strictEqual(G.Ghost.enabled, true);
  assert.strictEqual(G.Ghost.toggle(), false);
  assert.strictEqual(G.Save.get('ss_ghostOn', ''), '0');
  assert.strictEqual(G.Ghost.toggle(), true);
  assert.strictEqual(G.Save.get('ss_ghostOn', ''), '1');
});

test('C6 ghost: start() ghi mẫu đầu bằng toạ độ GỐC (trừ offset)', () => {
  const { G, p } = harness();
  G.Level.offsetX = 96;
  p.x = 100;
  assert.strictEqual(G.Ghost.start('deck', 12345), true);
  const s = G.Ghost.rec.samples[0];
  assert.strictEqual(s[1], Math.round(100 + 12 - 96), 'phải trừ Level.offsetX');
  assert.strictEqual(G.Ghost.rec.seed, 12345);
  assert.strictEqual(G.Ghost.rec.map, 'deck');
});

test('C6 ghost: update() ghi thêm mẫu đúng nhịp + cập nhật wave/điểm', () => {
  const { G, p } = harness();
  G.Ghost.start('deck', 1);
  const n0 = G.Ghost.rec.samples.length;
  G.Wave.num = 3; G.Wave.score = 400;
  G.Ghost.update(0.16, G.Wave); // > SAMPLE_DT 0.15
  assert.strictEqual(G.Ghost.rec.samples.length, n0 + 1);
  assert.strictEqual(G.Ghost.rec.wave, 3);
  assert.strictEqual(G.Ghost.rec.score, 400);
  assert.strictEqual(G.Ghost.rec.samples.at(-1)[12], 400);
  // chưa tới nhịp → không thêm
  G.Ghost.update(0.01, G.Wave);
  assert.strictEqual(G.Ghost.rec.samples.length, n0 + 1);
});

test('C6 ghost: stop() lưu bản đầu tiên vào đúng map', () => {
  const { G } = harness();
  G.Ghost.start('deck', 1);
  G.Ghost.update(0.2, { num: 4, score: 900 });
  assert.strictEqual(G.Ghost.stop({ num: 4, score: 900 }), true);
  const best = G.Ghost.bestFor('deck');
  assert.ok(best);
  assert.strictEqual(best.wave, 4);
  assert.strictEqual(best.score, 900);
  assert.strictEqual(G.Ghost.lastResult.saved, true);
  assert.strictEqual(G.Ghost.rec, null);
});

test('C6 ghost: trận điểm thấp hơn KHÔNG ghi đè kỷ lục', () => {
  const { G } = harness();
  G.Ghost.start('deck', 1);
  G.Ghost.update(0.2, { num: 8, score: 2000 });
  G.Ghost.stop({ num: 8, score: 2000 });
  G.Ghost.start('deck', 2);
  G.Ghost.update(0.2, { num: 3, score: 300 });
  assert.strictEqual(G.Ghost.stop({ num: 3, score: 300 }), false);
  assert.strictEqual(G.Ghost.bestFor('deck').score, 2000);
});

test('C6 ghost: cùng điểm → wave cao hơn thắng', () => {
  const { G } = harness();
  G.Ghost.start('deck', 1);
  G.Ghost.update(0.2, { num: 5, score: 1000 });
  G.Ghost.stop({ num: 5, score: 1000 });
  G.Ghost.start('deck', 2);
  G.Ghost.update(0.2, { num: 7, score: 1000 });
  assert.strictEqual(G.Ghost.stop({ num: 7, score: 1000 }), true);
  assert.strictEqual(G.Ghost.bestFor('deck').wave, 7);
});

test('C6 ghost: bóng ma tắt thì không ghi', () => {
  const { G } = harness();
  G.Ghost.toggle(false);
  assert.strictEqual(G.Ghost.start('deck', 1), false);
  assert.strictEqual(G.Ghost.rec, null);
  G.Ghost.update(0.2, { num: 1, score: 1 });
  assert.strictEqual(G.Ghost.rec, null);
});

test('C6 ghost: máy guest không ghi bóng ma', () => {
  const { G } = harness();
  G.setGlobal('Net', { mode: 'guest' });
  assert.strictEqual(G.Ghost.start('deck', 1), false);
  assert.strictEqual(G.Ghost.rec, null);
});

/* ───────────────────────── PHÁT LẠI ───────────────────────── */

test('C6 ghost: sampleAt() nội suy giữa 2 mẫu', () => {
  const { G } = harness();
  G.Ghost.best = {
    map: 'deck', seed: 1, score: 10, wave: 1, t: 1,
    samples: [
      [0, 100, 200, 1, 0, 0, 1, 0, 0, 0, 100, 1, 10],
      [1, 140, 240, 1, 2, 1, 1, 0, 0, 3, 80, 2, 20],
    ],
  };
  const s = G.Ghost.sampleAt(0.5);
  assert.strictEqual(s.x, 120);
  assert.strictEqual(s.y, 220);
  assert.strictEqual(s.runPhase, 1);
  assert.strictEqual(s.wi, 3);
  assert.strictEqual(s.hp, 90);
  assert.strictEqual(s.wave, 2);
});

test('C6 ghost: sampleAt() xử lý map vòng tròn (không chạy ngang cả map)', () => {
  const { G } = harness();
  G.Ghost.best = {
    map: 'deck', seed: 1, score: 0, wave: 1, t: 1,
    samples: [
      [0, 310, 200, 1, 0, 0, 1, 0, 0, 0, 100, 1, 0],
      [1, 10, 200, 1, 0, 0, 1, 0, 0, 0, 100, 1, 0],
    ],
  };
  const s = G.Ghost.sampleAt(0.5);
  // 310 → 330 (vượt 320) → quy về 10; giữa đường = 0 (hoặc 320)
  assert.ok(s.x < 20 || s.x > 300, 'phải nội suy qua mép map, x = ' + s.x);
});

test('C6 ghost: HUD báo HƠN/KÉM so với bóng ma tại cùng thời điểm', () => {
  const { G } = harness();
  G.Ghost.best = {
    map: 'deck', seed: 1, score: 500, wave: 4, t: 1,
    samples: [
      [0, 100, 200, 1, 0, 0, 1, 0, 0, 0, 100, 2, 200],
      [1, 100, 200, 1, 0, 0, 1, 0, 0, 0, 100, 4, 500],
    ],
  };
  G.Ghost.playT = 1;
  G.Wave.score = 700;
  const h = G.Ghost.hudInfo();
  assert.strictEqual(h.delta, 200);
  assert.match(h.text, /HƠN 200/);
});

/* ───────────────────────── CHIA SẺ ───────────────────────── */

test('C6 ghost: shareCode/importShare round-trip sang map khác', () => {
  const { G } = harness();
  G.Ghost.start('deck', 42);
  G.Ghost.update(0.2, { num: 6, score: 1500 });
  G.Ghost.stop({ num: 6, score: 1500 });
  const code = G.Ghost.shareCode('deck');
  assert.ok(code.indexOf('SSG1:') === 0);
  // xoá kho rồi nhập lại
  G.Save.remove('ss_ghost');
  const r = G.Ghost.importShare(code);
  assert.strictEqual(r.ok, true);
  const best = G.Ghost.bestFor('deck');
  assert.ok(best);
  assert.strictEqual(best.score, 1500);
  assert.strictEqual(best.wave, 6);
});

test('C6 ghost: importShare chặn mã hỏng / map id lạ', () => {
  const { G } = harness();
  assert.strictEqual(G.Ghost.importShare('').ok, false);
  assert.strictEqual(G.Ghost.importShare('ABC:123').ok, false);
  const bad = 'SSG1:' + encodeURIComponent(JSON.stringify({ map: '../evil', samples: [[0, 1, 2]] }));
  assert.strictEqual(G.Ghost.importShare(bad).ok, false);
});

test('C6 ghost: reset() dừng ghi nhưng giữ kỷ lục đã lưu', () => {
  const { G } = harness();
  G.Ghost.start('deck', 1);
  G.Ghost.update(0.2, { num: 2, score: 50 });
  G.Ghost.stop({ num: 2, score: 50 });
  G.Ghost.start('deck', 2);
  G.Ghost.reset();
  assert.strictEqual(G.Ghost.rec, null);
  assert.strictEqual(G.Ghost.best, null);
  assert.strictEqual(G.Ghost.bestFor('deck').score, 50);
});
