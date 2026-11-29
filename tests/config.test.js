/* =========================================================
 * TESTS — logic thuần của game (chạy thẳng js/*.js trong `vm`)
 *
 * Không cần trình duyệt: `tests/helpers/load-game.js` dựng window/document giả.
 * Mục tiêu: bắt lỗi kiểu gõ sai tên thuộc tính / quên field — loại lỗi đã
 * làm hỏng console ở `hazards.js` (bot không có takeDamage).
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame, fakeWindow } = require('./helpers/load-game');

/* ═══════════ CONFIG ═══════════ */

test('Config: mọi mức nâng cấp / AI / boss đều có tham số hợp lệ', () => {
  const { Config } = loadGame();
  const U = Config.UPGRADE;
  assert.ok(U.MAX_LV > U.PERK_LV, 'PERK_LV phải thấp hơn MAX_LV');
  assert.ok(U.PERK_LV > U.ALT_LV, 'ALT_LV phải thấp hơn PERK_LV');
  assert.ok(U.ALT_LV >= 1 && U.COST_MUL > 0 && U.COST_BASE_MIN > 0);

  assert.strictEqual(Config.AI.LEVELS.length, 4, 'phải đủ 4 độ khó bot');
  assert.strictEqual(Config.AI.TACTICS.length, 4, 'phải đủ 4 bộ chiến thuật');
  // DỄ không dash / không lựu đạn / không alt — đúng "quyết định mặc định"
  assert.strictEqual(Config.AI.TACTICS[0].dash, 0);
  assert.strictEqual(Config.AI.TACTICS[0].grenade, false);
  assert.strictEqual(Config.AI.TACTICS[0].alt, false);
  // SIÊU KHÓ dùng full bộ
  assert.ok(Config.AI.TACTICS[3].dash > 0);
  assert.strictEqual(Config.AI.TACTICS[3].grenade, true);
  assert.strictEqual(Config.AI.TACTICS[3].alt, true);
  // độ chính xác tăng dần
  for (let i = 1; i < Config.AI.LEVELS.length; i++) {
    assert.ok(Config.AI.LEVELS[i].acc >= Config.AI.LEVELS[i - 1].acc, 'acc phải tăng dần');
  }
});

test('Config: mỗi BOSS KIND đủ trường mà monster.js đọc', () => {
  const { Config } = loadGame();
  const B = Config.WAVE.BOSS;
  for (const id of B.ORDER) {
    const K = B.KINDS[id];
    assert.ok(K, 'thiếu KINDS.' + id);
    assert.ok(K.w > 0 && K.h > 0, id + ': w/h phải > 0');
    assert.ok(K.hpMul > 0 && K.speedMul > 0, id + ': hpMul/speedMul phải > 0');
    assert.ok(typeof K.name === 'string' && K.name.length > 0, id + ': thiếu name');
  }
  // trường riêng từng kind phải tồn tại (monster.js đọc trực tiếp)
  assert.ok(B.KINDS.drone.hoverY > 0 && B.KINDS.drone.bombCd > 0 && B.KINDS.drone.diveCd > 0);
  assert.ok(B.KINDS.worm.burrow > 0 && B.KINDS.worm.emergeR > 0 && B.KINDS.worm.spitCd > 0);
  assert.ok(B.KINDS.shield.frontReduce > 0 && B.KINDS.shield.frontReduce <= 1);
  assert.ok(B.KINDS.cannon);
});

test('Config: kindForWave xoay vòng cannon → drone → worm → shield', () => {
  const { Config } = loadGame();
  const B = Config.WAVE.BOSS;
  assert.strictEqual(B.kindForWave(5), 'cannon');
  assert.strictEqual(B.kindForWave(10), 'drone');
  assert.strictEqual(B.kindForWave(15), 'worm');
  assert.strictEqual(B.kindForWave(20), 'shield');
  assert.strictEqual(B.kindForWave(25), 'cannon');
  assert.strictEqual(B.kindForWave(30), 'drone');
  // wave KHÔNG phải mốc boss vẫn trả 1 kind hợp lệ (không crash, không undefined)
  for (const n of [0, 1, 4, 7, 13, 99]) {
    assert.ok(B.ORDER.includes(B.kindForWave(n)), 'wave ' + n + ' trả kind lạ');
  }
});

test('Config: affix elite có đúng 4 loại + tham số dương', () => {
  const { Config } = loadGame();
  const A = Config.WAVE.ELITE_AFFIX;
  /* so sánh qua chuỗi: mảng tạo trong `vm` khác realm nên deepStrictEqual sẽ trượt */
  assert.strictEqual(A.LIST.slice().sort().join(','), 'healer,reflect,stealth,volatile');
  assert.ok(A.CHANCE > 0 && A.CHANCE <= 1);
  for (const k of ['VOLATILE', 'HEALER', 'REFLECT', 'STEALTH']) {
    assert.ok(A[k] && typeof A[k] === 'object', 'thiếu ' + k);
    for (const [name, val] of Object.entries(A[k])) {
      assert.ok(typeof val === 'number' && val >= 0, k + '.' + name + ' phải là số ≥ 0');
    }
  }
  assert.ok(A.STEALTH.ALPHA > 0 && A.STEALTH.ALPHA < 1, 'alpha tàng hình phải trong (0,1)');
  assert.ok(A.REFLECT.REDUCE > 0 && A.REFLECT.REDUCE <= 1);
});

test('Config.AI: tactics() bám đúng LEVEL, kể cả LEVEL lạ', () => {
  const { Config } = loadGame();
  Config.AI.LEVEL = 2;
  assert.strictEqual(Config.AI.tactics(), Config.AI.TACTICS[2]);
  assert.strictEqual(Config.AI.accuracy(), Config.AI.LEVELS[2].acc);
  Config.AI.LEVEL = 99; // giá trị hỏng → rơi về VỪA (không undefined)
  assert.ok(Config.AI.tactics());
  assert.ok(typeof Config.AI.accuracy() === 'number');
});
