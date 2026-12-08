/* =========================================================
 * TESTS — 🎛️ CHẠY TÙY CHỈNH (tính năng 6)
 *
 * Kiểm tra: kẹp mutator, lưu/nạp ss_custom, hệ số điểm tăng theo độ khó,
 * seed số/chữ ổn định, board key tách theo tổ hợp, cờ active/pistol/gadget.
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

const FILES = ['js/config.js', 'js/engine/save.js', 'js/game/custom.js'];

function harness() {
  const G = loadGame(FILES);
  G.setGlobal('Game', { _customRun: null });
  G.CustomRun._opts = null;
  return G;
}

test('custom: validate kẹp máu/tốc 0.5–2, bỏ cờ lạ, cắt seed/tên', () => {
  const G = harness();
  const o = G.CustomRun.validate({
    hpMul: 9, speedMul: 0.01, noGadgets: 1, bossEarly: 'yes', pistolOnly: true,
    seed: 'abc<def> ghi/123456789012345678901234567890', name: '  <BẠN>\u0001 rất dài dài dài  ',
  });
  assert.strictEqual(o.hpMul, 2);
  assert.strictEqual(o.speedMul, 0.5);
  assert.strictEqual(o.noGadgets, false, 'chỉ nhận đúng boolean true');
  assert.strictEqual(o.bossEarly, false);
  assert.strictEqual(o.pistolOnly, true);
  assert.ok(o.seed.length <= G.Config.CUSTOM.SEED_MAX);
  assert.strictEqual(o.seed.indexOf('<'), -1);
  assert.ok(o.name.length <= 14);
  assert.strictEqual(o.name.indexOf('<'), -1);
  // rác hoàn toàn → mặc định
  const d = G.CustomRun.validate({ hpMul: 'x', speedMul: null, name: '' });
  assert.strictEqual(d.hpMul, 1);
  assert.strictEqual(d.speedMul, 1);
  assert.strictEqual(d.name, 'BẠN');
});

test('custom: lưu/nạp ss_custom giữ đúng lựa chọn', () => {
  const G = harness();
  G.CustomRun.save({ hpMul: 1.6, speedMul: 1.3, bossEarly: true, seed: 'vui', name: 'An' });
  const raw = G.Save.getJSON('ss_custom', null);
  assert.strictEqual(raw.hpMul, 1.6);
  assert.strictEqual(raw.speedMul, 1.3);
  assert.strictEqual(raw.bossEarly, true);
  assert.strictEqual(raw.seed, 'vui');
  assert.strictEqual(raw.name, 'An');
  G.CustomRun._opts = null;
  const back = G.CustomRun.load();
  assert.strictEqual(back.hpMul, 1.6);
  assert.strictEqual(back.bossEarly, true);
});

test('custom: hệ số điểm tăng theo mutator, sàn 0.5', () => {
  const G = harness();
  const C = G.CustomRun;
  assert.strictEqual(C.scoreMul({}), 1);
  const hard = C.scoreMul({ hpMul: 2, speedMul: 2, noGadgets: true, bossEarly: true, pistolOnly: true });
  assert.ok(hard > 2, 'full mutator > ×2, thực tế ' + hard);
  const easy = C.scoreMul({ hpMul: 0.5, speedMul: 0.5 });
  assert.ok(easy >= 0.5 && easy < 1, 'dễ hơn → hệ số dưới 1 (thực tế ' + easy + ')');
  assert.strictEqual(C.finalScore(1000, { hpMul: 2 }), Math.round(1000 * C.scoreMul({ hpMul: 2 })));
});

test('custom: seed số giữ nguyên, seed chữ băm ổn định, rỗng = 0', () => {
  const G = harness();
  const C = G.CustomRun;
  assert.strictEqual(C.seedNum({ seed: '12345' }), 12345);
  assert.strictEqual(C.seedNum({ seed: '' }), 0);
  const a = C.seedNum({ seed: 'xin chào' });
  const b = C.seedNum({ seed: 'xin chào' });
  assert.ok(a > 0);
  assert.strictEqual(a, b, 'cùng chữ → cùng seed');
  assert.notStrictEqual(a, C.seedNum({ seed: 'xin chao' }));
});

test('custom: board key tách theo tổ hợp, không phụ thuộc tên/seed', () => {
  const G = harness();
  const C = G.CustomRun;
  const k1 = C.boardKey({ hpMul: 1.5, seed: 'a', name: 'An' });
  const k2 = C.boardKey({ hpMul: 1.5, seed: 'b', name: 'Bình' });
  const k3 = C.boardKey({ hpMul: 1.6, seed: 'a', name: 'An' });
  assert.match(k1, /^custom-[a-z0-9]+$/);
  assert.strictEqual(k1, k2, 'cùng mutator → cùng bảng');
  assert.notStrictEqual(k1, k3, 'khác mutator → bảng khác');
});

test('custom: cờ active điều khiển pistolOnly / blocksGadgets', () => {
  const G = harness();
  assert.strictEqual(G.CustomRun.pistolOnly(), false);
  G.Game._customRun = { pistolOnly: true, noGadgets: true };
  assert.strictEqual(G.CustomRun.active(), true);
  assert.strictEqual(G.CustomRun.pistolOnly(), true);
  assert.strictEqual(G.CustomRun.blocksGadgets(), true);
  G.Game._customRun = { pistolOnly: false, noGadgets: false };
  assert.strictEqual(G.CustomRun.pistolOnly(), false);
  assert.strictEqual(G.CustomRun.blocksGadgets(), false);
});
