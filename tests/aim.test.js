/* =========================================================
 * TESTS — 🎯 đường ngắm: tia vòng mép map phải vẽ 2 đoạn RỜI
 * (trước đây vẽ 1 nét từ đầu tới cuối → kẻ ngang cả map, nhìn như
 *  "đường ngắm bị dội ngược" khi có tường/đồng đội cản giữa đường).
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

function setup(opts) {
  const O = opts || {};
  const G = loadGame(['js/entities/bullet.js']);
  G.setGlobal('Combatants', { hostiles: () => O.enemies || [] });
  G.setGlobal('Level', {
    pxW: O.pxW || 1000,
    blocksShotAt: (x) => !!(O.block && O.block(x)),
  });
  return G;
}

test('aim: tia thẳng thường → 1 đoạn từ đầu tới cuối', () => {
  const G = setup({ pxW: 1000 });
  const r = G.Bullets.previewEnd(100, 200, 0, { range: 300 }, 'P');
  assert.strictEqual(r.x, 400);
  assert.strictEqual(r.y, 200);
  assert.strictEqual(r.segs.length, 1, 'không vòng mép → 1 đoạn');
  assert.strictEqual(r.segs[0][0].x, 100);
  assert.strictEqual(r.segs[0][0].y, 200);
  assert.strictEqual(r.segs[0][1].x, 400);
  assert.strictEqual(r.segs[0][1].y, 200);
});

test('aim: tia vòng mép PHẢI → 2 đoạn rời, không kẻ ngang cả map', () => {
  const G = setup({ pxW: 1000 });
  // bắn sang phải từ x=900, tầm 300 → vượt mép 1000, vòng về 0 rồi tới 200
  const r = G.Bullets.previewEnd(900, 200, 0, { range: 300 }, 'P');
  assert.strictEqual(r.x, 200, 'điểm cuối nằm ở nửa trái map');
  assert.strictEqual(r.segs.length, 2, 'phải tách 2 đoạn');
  // đoạn 1: 900 → mép phải 1000; đoạn 2: mép trái 0 → 200
  assert.strictEqual(r.segs[0][r.segs[0].length - 1].x, 1000, 'đoạn 1 kết ở mép phải');
  assert.strictEqual(r.segs[1][0].x, 0, 'đoạn 2 bắt đầu từ mép trái');
  // không đoạn nào dài bằng nửa map
  for (const seg of r.segs) {
    for (let i = 1; i < seg.length; i++) {
      const d = Math.hypot(seg[i].x - seg[i - 1].x, seg[i].y - seg[i - 1].y);
      assert.ok(d < 300, 'đoạn quá dài (' + d.toFixed(0) + 'px)');
    }
  }
});

test('aim: tia vòng mép TRÁI → cũng tách 2 đoạn đúng chiều', () => {
  const G = setup({ pxW: 1000 });
  const r = G.Bullets.previewEnd(100, 200, Math.PI, { range: 300 }, 'P');
  assert.ok(Math.abs(r.x - 800) < 1e-6, 'vòng sang phải: 100 - 300 = -200 → 800');
  assert.strictEqual(r.segs.length, 2);
  assert.strictEqual(r.segs[0][r.segs[0].length - 1].x, 0, 'đoạn 1 kết ở mép trái');
  assert.strictEqual(r.segs[1][0].x, 1000, 'đoạn 2 bắt đầu từ mép phải');
});

test('aim: tường chặn → dừng đúng chỗ, tia không xuyên', () => {
  const G = setup({ pxW: 1000, block: (x) => x >= 300 });
  const r = G.Bullets.previewEnd(100, 200, 0, { range: 500 }, 'P');
  assert.ok(r.x >= 294 && r.x <= 306, 'dừng sát tường x=300, thực tế ' + r.x);
  assert.strictEqual(r.segs.length, 1);
});

test('aim: đồng đội KHÔNG chặn tia (đạn xuyên qua bạn — chỉ địch mới chặn)', () => {
  const G = setup({ pxW: 1000 });
  // hostiles() rỗng = không có địch; đồng đội không nằm trong hostiles
  const r = G.Bullets.previewEnd(100, 200, 0, { range: 300 }, 'P');
  assert.strictEqual(r.x, 400, 'tia đi hết tầm, không dừng ở đồng đội');
});
