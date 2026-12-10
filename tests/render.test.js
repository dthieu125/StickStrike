/* =========================================================
 * TESTS — B5: tối ưu render (nền/tile pre-render, cache gradient)
 * + fixed timestep của GameLoop.
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame, fakeCtx } = require('./helpers/load-game');

test('Level: vị trí sao tính 1 lần, đúng dãy Rng cũ (ảnh nền không đổi)', () => {
  const { Level, Maps, Rng, Config } = loadGame();
  Level.load(Maps.deck, 1280);
  const ctx = fakeCtx();
  Level.drawBackground(ctx, 1280, 720, 1.5);

  const S = Level._stars;
  assert.ok(S, '_stars phải được dựng sau lần vẽ đầu');
  assert.strictEqual(S.base.n, Config.STAR_COUNT);
  assert.strictEqual(S.layers[0].n, 90);
  assert.strictEqual(S.layers[1].n, 70);

  // dãy RNG giống hệt bản cũ: sx, sy, size, speed cho từng ngôi sao
  const rng = Rng.mulberry32(1337);
  for (let i = 0; i < 5; i++) {
    const sx = rng() * 2200, sy = rng() * 1300;
    const size = rng() < 0.85 ? 1 : 2;
    const spd = 0.5 + rng();
    assert.ok(Math.abs(S.base.sx[i] - sx) < 1e-9, 'sx sao #' + i);
    assert.ok(Math.abs(S.base.sy[i] - sy) < 1e-9, 'sy sao #' + i);
    assert.strictEqual(S.base.size[i], size, 'cỡ sao #' + i);
    assert.ok(Math.abs(S.base.spd[i] - spd) < 1e-9, 'tốc độ nhấp nháy sao #' + i);
  }
  assert.strictEqual(S.base.cols.length, 101, 'bảng màu 0.00 → 1.00 có 101 mức');
  assert.strictEqual(S.base.cols[35], 'rgba(200, 220, 255, 0.35)');
});

test('Level: drawBackground chỉ tạo gradient 1 lần rồi tái dùng', () => {
  const { Level, Maps } = loadGame();
  Level.load(Maps.deck, 1280);
  const ctx = fakeCtx();
  let gradients = 0, fillRects = 0;
  const mk = () => ({ addColorStop: () => {} });
  ctx.createRadialGradient = () => { gradients++; return mk(); };
  ctx.fillRect = () => { fillRects++; };

  Level.drawBackground(ctx, 1280, 720, 0.5);
  const g1 = gradients, f1 = fillRects;
  assert.strictEqual(g1, 4, 'lần đầu: 3 tinh vân + 1 hành tinh');
  assert.strictEqual(f1, 1 + 220 + 90 + 70 + 3, 'nền + 380 sao + 3 tinh vân');

  Level.drawBackground(ctx, 1280, 720, 0.6);
  assert.strictEqual(gradients - g1, 0, 'lần sau KHÔNG tạo gradient mới');
  assert.strictEqual(fillRects - f1, f1, 'số lệnh vẽ y hệt lần đầu (hình ảnh giữ nguyên)');
});

test('Level: tilemap pre-render — dựng 1 lần, vẽ bằng 1 drawImage, đổi map thì dựng lại', () => {
  const { Level, Maps } = loadGame();
  Level.load(Maps.deck, 1280);
  const ctx = fakeCtx();
  let images = 0, rects = 0;
  ctx.drawImage = () => { images++; };
  ctx.fillRect = () => { rects++; };

  Level.draw(ctx, 0, 0, 1280, 720, 0);
  assert.ok(Level._tileLayer, 'phải dựng canvas tile tĩnh');
  assert.strictEqual(Level._tileLayer.width, Level.pxW);
  assert.strictEqual(Level._tileLayer.height, Level.pxH);
  assert.ok(images >= 1, 'phải vẽ lớp tile bằng drawImage');
  assert.strictEqual(rects, 0, 'KHÔNG còn fillRect từng ô mỗi frame');

  const layer = Level._tileLayer;
  const before = images;
  Level.draw(ctx, 0, 0, 1280, 720, 0);
  assert.strictEqual(Level._tileLayer, layer, 'frame sau dùng lại canvas cũ');
  assert.ok(images > before, 'vẫn vẽ phần nhìn thấy');

  Level.refit(2400); // đổi khung nhìn → map nới → phải dựng lại
  assert.strictEqual(Level._tileLayer, null, 'refit phải xoá cache tile');
  Level.draw(ctx, 0, 0, 1280, 720, 0);
  assert.notStrictEqual(Level._tileLayer, layer, 'dựng canvas mới đúng kích thước mới');
  assert.strictEqual(Level._tileLayer.width, Level.pxW);
});

test('GameLoop: fixed timestep 1/60 — frame 60Hz = 1 bước, 30Hz = 2 bước', () => {
  const G = loadGame(['js/engine/gameLoop.js']);
  const dts = [];
  let renders = 0;
  let endFrames = 0;
  G.Input = { endFrame: () => { endFrames++; }, mouse: {}, wasPressed: () => false };
  const update = (dt) => dts.push(dt);
  const render = () => { renders++; };

  G.GameLoop._acc = 0;
  G.GameLoop.advance(1 / 60, update, render);
  assert.strictEqual(dts.length, 1, '60Hz → 1 bước');
  assert.ok(dts.every((d) => Math.abs(d - 1 / 60) < 1e-12), 'mỗi bước đúng 1/60s');
  assert.strictEqual(renders, 1, 'chỉ render 1 lần/frame');
  assert.ok(Math.abs(G.GameLoop.frameDt - 1 / 60) < 1e-12, 'frameDt = thời gian frame thật');
  assert.strictEqual(endFrames, 1, '1 bước thì chỉ xoá cạnh cuối frame');

  dts.length = 0;
  G.GameLoop._acc = 0;
  G.GameLoop.advance(1 / 30, update, render);
  assert.strictEqual(dts.length, 2, '30Hz → 2 bước');

  // frame dài bất thường: tối đa MAX_STEPS, phần dư bị bỏ (không dồn vô hạn)
  dts.length = 0;
  G.GameLoop._acc = 0;
  G.GameLoop.advance(5, update, render);
  assert.strictEqual(dts.length, G.GameLoop.MAX_STEPS, 'chặn ở MAX_STEPS');
  assert.strictEqual(G.GameLoop._acc, 0, 'bỏ phần dư sau frame quá dài');
});

test('GameLoop: 1 lần bấm phím không bị chạy 2 lần trong frame nhiều bước', () => {
  const G = loadGame(['js/engine/gameLoop.js']);
  let pressed = true;
  const seen = [];
  G.Input = { endFrame: () => { pressed = false; }, mouse: {}, wasPressed: () => pressed };
  G.GameLoop._acc = 0;
  G.GameLoop.advance(1 / 30, () => seen.push(pressed), () => {});
  assert.deepStrictEqual(seen, [true, false], 'bước 1 thấy phím, bước 2 đã bị xoá cạnh');
});

test('GameLoop: frame ngắn hơn 1/60 (144Hz) KHÔNG nuốt phím — bấm W là nhảy', () => {
  const G = loadGame(['js/engine/gameLoop.js']);
  let pressed = true; // vừa bấm W đúng frame không có bước mô phỏng nào
  const seen = [];
  G.Input = { endFrame: () => { pressed = false; }, mouse: {}, wasPressed: () => pressed };
  G.GameLoop._acc = 0;

  // frame 144Hz (~0.00694s) nhỏ hơn bước 1/60 (~0.01667s) → frame đầu n = 0
  let steps = 0;
  for (let i = 0; i < 10 && steps === 0; i++) {
    G.GameLoop.advance(1 / 144, () => { steps++; seen.push(pressed); }, () => {});
  }
  assert.strictEqual(steps, 1, 'phải tới được bước mô phỏng đầu tiên');
  assert.strictEqual(seen[0], true, 'cạnh phím không bị xoá ở frame 0 bước');

  // sang frame sau: cạnh đã được xoá → không bấm lại thì không nhảy lần nữa
  let more = 0;
  G.Input = { endFrame: () => { pressed = false; }, mouse: {}, wasPressed: () => pressed };
  G.GameLoop.advance(1 / 60, () => { more++; seen.push(pressed); }, () => {});
  assert.strictEqual(more, 1);
  assert.strictEqual(seen[1], false, '1 lần bấm chỉ ăn 1 lần');
});

test('Mobile.clearPressed: xoá cạnh ảo (tap/bắn) giữa các bước, giữ phím đang giữ', () => {
  const G = loadGame(['js/engine/save.js', 'js/ui/mobile.js']);
  const M = G.Mobile;
  M._pressed = { jump: true };
  M._firePressed = true;
  M.pose._down = true;
  M.mouse.pressed = true;
  M.mouse.rpressed = true;
  M.mouse.wheel = 1;
  M.clearPressed();
  assert.deepStrictEqual(Object.keys(M._pressed), [], 'cạnh phím ảo đã xoá');
  assert.strictEqual(M._firePressed, false);
  assert.strictEqual(M.mouse.pressed, false);
  assert.strictEqual(M.mouse.rpressed, false);
  assert.strictEqual(M.mouse.wheel, 0);
  assert.strictEqual(M.pose._down, true, 'trạng thái ĐANG GIỮ không bị xoá');
});
