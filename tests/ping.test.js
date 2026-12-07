/* =========================================================
 * TESTS — 📢 PING + MARKER CO-OP (tính năng 3)
 *
 * Kiểm tra LOGIC thuần: 4 loại ping, thêm/giới hạn/hết hạn marker,
 * hồi chiêu, chọn hướng theo chuột, bánh chọn khi giữ phím và
 * gói tin host/guest gửi qua mạng.
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

const FILES = ['js/config.js', 'js/game/ping.js'];

function harness() {
  const G = loadGame(FILES);
  G.Ping.reset();
  const p = { x: 100, y: 100, w: 24, h: 48, hp: 100 };
  G.setGlobal('Player', { obj: p, list: [p] });
  return { G, p };
}

function fakeInput(down, pressed, mx, my) {
  return {
    isDown: (a) => !!down[a],
    wasPressed: (a) => !!pressed[a],
    mouse: { x: mx || 0, y: my || 0 },
  };
}

test('ping: có đủ 4 loại và tra theo id', () => {
  const { G } = harness();
  assert.strictEqual(G.Ping.types().length, 4);
  assert.strictEqual(G.Ping.typeById('danger').icon, '⚠️');
  assert.strictEqual(G.Ping.typeById('ammo').label, 'CẦN ĐẠN');
  // id lạ → rơi về loại đầu, không crash
  assert.strictEqual(G.Ping.typeById('khong-co').id, 'here');
});

test('ping: thêm marker + giới hạn MAX (đẩy cái cũ nhất)', () => {
  const { G } = harness();
  const max = G.Config.PING.MAX;
  for (let i = 0; i < max + 2; i++) G.Ping.add('here', i * 10, 0);
  assert.strictEqual(G.Ping.list.length, max);
  assert.strictEqual(G.Ping.list[0].x, 20, 'marker cũ nhất phải bị xoá');
  assert.strictEqual(G.Ping.list.at(-1).x, (max + 1) * 10);
});

test('ping: marker hết hạn sau LIFE giây khi update', () => {
  const { G, p } = harness();
  G.Ping.add('here', 200, 200);
  const idle = fakeInput({}, {});
  G.Ping.update(1, p, idle, { x: 0, y: 0 });
  assert.strictEqual(G.Ping.list.length, 1);
  G.Ping.update(G.Config.PING.LIFE, p, idle, { x: 0, y: 0 });
  assert.strictEqual(G.Ping.list.length, 0);
});

test('ping: sendAt tôn trọng hồi chiêu CD', () => {
  const { G } = harness();
  assert.strictEqual(G.Ping.sendAt('here', 50, 50), true);
  assert.strictEqual(G.Ping.sendAt('danger', 60, 60), false);
  assert.strictEqual(G.Ping.list.length, 1);
  G.Ping.update(G.Config.PING.CD, { hp: 100 }, fakeInput({}, {}), { x: 0, y: 0 });
  assert.strictEqual(G.Ping.sendAt('ammo', 70, 70), true);
  assert.strictEqual(G.Ping.list.length, 2);
});

test('ping: chọn đúng mục theo góc chuột', () => {
  const { G } = harness();
  // here = 0 rad (phải), ammo = PI/2 (xuống), help = PI (trái), danger = -PI/2 (lên)
  assert.strictEqual(G.Ping.types()[G.Ping._pickByAngle(0.1)].id, 'here');
  assert.strictEqual(G.Ping.types()[G.Ping._pickByAngle(Math.PI / 2)].id, 'ammo');
  assert.strictEqual(G.Ping.types()[G.Ping._pickByAngle(Math.PI)].id, 'help');
  assert.strictEqual(G.Ping.types()[G.Ping._pickByAngle(-Math.PI / 2)].id, 'danger');
});

test('ping: giữ phím mở bánh, thả nhanh gửi NGUY HIỂM tại chỗ ngắm', () => {
  const { G, p } = harness();
  const heldInp = fakeInput({ ping: true }, { ping: true }, 400, 300);
  G.Ping.update(0.016, p, heldInp, { x: 400, y: 300 });
  assert.strictEqual(G.Ping.open, true, 'đang giữ phím phải mở bánh');
  const upInp = fakeInput({}, {}, 400, 300);
  G.Ping.update(0.016, p, upInp, { x: 400, y: 300 });
  assert.strictEqual(G.Ping.open, false);
  assert.strictEqual(G.Ping.list.length, 1);
  assert.strictEqual(G.Ping.list[0].id, 'danger');
  assert.strictEqual(G.Ping.list[0].x, 400);
  assert.strictEqual(G.Ping.list[0].y, 300);
});

test('ping: bấm số 1-4 trong bánh chọn đúng loại và gửi ngay', () => {
  const { G, p } = harness();
  G.Ping.update(0.016, p, fakeInput({ ping: true }, { ping: true }), { x: 300, y: 100 });
  G.Ping.update(0.016, p, fakeInput({ ping: true }, { ping: true, slot1: true }), { x: 300, y: 100 });
  assert.strictEqual(G.Ping.list.length, 1);
  assert.strictEqual(G.Ping.list[0].id, 'ammo', 'phím 2 = CẦN ĐẠN');
  // bánh đóng ở frame kế (giữ frame này để Player không đổi súng)
  G.Ping.update(0.02, p, fakeInput({}, {}), { x: 300, y: 100 });
  assert.strictEqual(G.Ping.open, false);
});

test('ping: host gửi Net.fx, guest gửi Net.send kèm toạ độ', () => {
  const { G } = harness();
  const sent = [];
  G.setGlobal('Net', {
    mode: 'host', peer: true,
    fx: (ev) => sent.push(ev), send: (m) => sent.push(m),
  });
  G.Ping.sendAt('here', 120, 80);
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(sent[0].k, 'ping');
  assert.strictEqual(sent[0].x, 120);

  G.Ping.reset();
  G.Net.mode = 'guest';
  G.Ping.sendAt('help', 33, 44);
  const msg = sent.at(-1);
  assert.strictEqual(msg.t, 'ping');
  assert.strictEqual(msg.id, 'help');
  assert.strictEqual(msg.x, 33);
  assert.strictEqual(msg.y, 44);
});

test('ping: remoteAt thêm marker và quick() dùng vị trí người chơi', () => {
  const { G, p } = harness();
  G.Ping.remoteAt('ammo', 500, 400, 'BẠN 2');
  assert.strictEqual(G.Ping.list.length, 1);
  assert.strictEqual(G.Ping.list[0].name, 'BẠN 2');

  G.Ping.reset();
  assert.strictEqual(G.Ping.quick('here'), true);
  assert.strictEqual(G.Ping.list[0].x, p.x + p.w / 2);
  assert.strictEqual(G.Ping.list[0].y, p.y - 6);
  assert.strictEqual(G.Ping.quick('help'), false, 'đang hồi chiêu thì không gửi');
});
