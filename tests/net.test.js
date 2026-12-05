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
