/* =========================================================
 * TEST — Net: mã phòng (client) + URL nối đúng phòng
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

function load() {
  const G = loadGame(['js/net/net.js']);
  class FakeWS {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.sent = [];
      FakeWS.last = this;
    }
    send(s) { this.sent.push(s); }
    close() { this.readyState = 3; }
  }
  G.setGlobal('WebSocket', FakeWS);
  return { G, Net: G.Net, FakeWS };
}

test('host mở phòng tự động (?room=AUTO)', () => {
  const { Net, FakeWS } = load();
  assert.strictEqual(Net.host(), true);
  assert.strictEqual(FakeWS.last.url, 'ws://localhost:7331?room=AUTO');
  assert.strictEqual(Net.mode, 'host');
});

test('join gửi mã phòng đã chuẩn hoá + join=1', () => {
  const { Net, FakeWS } = load();
  Net.join('192.168.1.5', 'ab-cd');
  assert.strictEqual(FakeWS.last.url, 'ws://192.168.1.5:7331?room=ABCD&join=1');
  assert.strictEqual(Net.mode, 'guest');
});

test('join không mã → phòng MAIN (tương thích bản cũ)', () => {
  const { Net, FakeWS } = load();
  Net.join('ws://100.1.2.3:9000', '');
  assert.strictEqual(FakeWS.last.url, 'ws://100.1.2.3:9000?room=MAIN');
});

test('nhận role → lưu mã phòng + trạng thái', () => {
  const { Net, FakeWS } = load();
  Net.host();
  FakeWS.last.onmessage({ data: JSON.stringify({ t: 'role', role: 'host', code: 'K7QP' }) });
  assert.strictEqual(Net.room, 'K7QP');
  assert.match(Net.status, /K7QP/);

  Net.join('127.0.0.1', 'K7QP');
  FakeWS.last.onmessage({ data: JSON.stringify({ t: 'role', role: 'guest', code: 'K7QP' }) });
  assert.strictEqual(Net.room, 'K7QP');
  assert.match(Net.status, /K7QP/);
});

test('no-room / full → báo lỗi, tắt chế độ mạng', () => {
  const { Net, FakeWS } = load();
  Net.join('127.0.0.1', 'ZZZZ');
  FakeWS.last.onmessage({ data: JSON.stringify({ t: 'no-room', code: 'ZZZZ' }) });
  assert.strictEqual(Net.mode, 'off');
  assert.match(Net.status, /ZZZZ/);

  Net.host();
  FakeWS.last.onmessage({ data: JSON.stringify({ t: 'full', code: 'K7QP' }) });
  assert.strictEqual(Net.mode, 'off');
  assert.match(Net.status, /K7QP/);
});

test('off() xoá mã phòng', () => {
  const { Net, FakeWS } = load();
  Net.host();
  FakeWS.last.onmessage({ data: JSON.stringify({ t: 'role', role: 'host', code: 'K7QP' }) });
  Net.off();
  assert.strictEqual(Net.room, '');
  assert.strictEqual(Net.mode, 'off');
});

/* ── nội suy vị trí giữa 2 snapshot (20Hz → mượt) ── */
function withLists() {
  const { G, Net } = load();
  const player = { x: 0, y: 0, w: 20, h: 52 };
  const monster = { x: 0, y: 0, w: 26, h: 26 };
  const bot = { x: 0, y: 0, w: 20, h: 52 };
  G.setGlobal('Player', { list: [player] });
  G.setGlobal('Monsters', { list: [monster] });
  G.setGlobal('Bots', { list: [bot] });
  // lần đầu thấy entity → đặt thẳng (from = to)
  for (const e of [player, monster, bot]) Net._trackMotion(e, { x: 0, y: 0 });
  return { Net, player, monster, bot };
}

test('nội suy: trượt dần rồi tới đúng đích trong SNAP_DT', () => {
  const { Net, player } = withLists();
  Net._trackMotion(player, { x: 100, y: 40 });
  Net._interpolate(0.025);
  assert.ok(Math.abs(player.x - 50) < 1e-9, 'giữa đường: ' + player.x);
  assert.ok(Math.abs(player.y - 20) < 1e-9);
  Net._interpolate(0.025);
  assert.strictEqual(player.x, 100);
  assert.strictEqual(player.y, 40);
});

test('nội suy: nhảy xa (hồi sinh/dịch map) đặt thẳng', () => {
  const { Net, player } = withLists();
  Net._trackMotion(player, { x: 1000, y: 0 });
  Net._interpolate(0.001);
  assert.strictEqual(player.x, 1000);
});

test('copyFields smooth bỏ x/y, giữ trường khác', () => {
  const { Net } = load();
  const dst = { x: 1, y: 2, hp: 10 };
  Net._copyFields(dst, { x: 9, y: 8, hp: 3 }, true);
  assert.strictEqual(dst.x, 1);
  assert.strictEqual(dst.y, 2);
  assert.strictEqual(dst.hp, 3);
  Net._copyFields(dst, { x: 9, y: 8 }, false);
  assert.strictEqual(dst.x, 9);
  assert.strictEqual(dst.y, 8);
});
