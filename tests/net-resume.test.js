/* =========================================================
 * TESTS — 🔌 GIỮ KẾT NỐI LAN (tính năng 8)
 *
 * Kiểm tra phía trình duyệt: token phiên guest lưu vào `ss_net*`,
 * tự vào lại bằng token sau khi F5, token sai bị xoá, peer-gone
 * xoá input cũ nhưng KHÔNG kết thúc trận, resume bật peer lại.
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

function harness() {
  const G = loadGame(['js/net/net.js']);
  function FakeWS(url) {
    this.url = url;
    this.readyState = 0;
    this.sent = [];
    FakeWS.last = this;
  }
  FakeWS.prototype.send = function (s) {
    this.sent.push(typeof s === 'string' ? JSON.parse(s) : s);
  };
  FakeWS.prototype.close = function () { this.readyState = 3; };
  G.setGlobal('WebSocket', FakeWS);
  G.Net._clearSession();
  return { G, FakeWS };
}

function deliver(ws, obj) {
  ws.onmessage({ data: JSON.stringify(obj) });
}

test('net: join gửi hello; role cấp token → lưu ss_netRoom/ss_netToken', () => {
  const { G, FakeWS } = harness();
  assert.strictEqual(G.Net.join('10.0.0.5', 'Abcd'), true);
  const ws = FakeWS.last;
  assert.match(ws.url, /room=ABCD&join=1/);
  assert.strictEqual(G.window.localStorage.getItem('ss_netHost'), '10.0.0.5');

  ws.readyState = 1;
  ws.onopen();
  assert.deepStrictEqual(ws.sent[0], { t: 'hello', role: 'guest' });

  deliver(ws, { t: 'role', role: 'guest', code: 'ABCD', token: 'tok1234567890' });
  assert.strictEqual(G.Net.room, 'ABCD');
  assert.strictEqual(G.Net.token, 'tok1234567890');
  assert.strictEqual(G.window.localStorage.getItem('ss_netRoom'), 'ABCD');
  assert.strictEqual(G.window.localStorage.getItem('ss_netToken'), 'tok1234567890');
  assert.ok(+G.window.localStorage.getItem('ss_netAt') > 0);
});

test('net: peer-gone báo mất kết nối nhưng giữ mode + xoá input cũ', () => {
  const { G, FakeWS } = harness();
  G.Net.join('127.0.0.1', 'MAIN');
  G.Net.mode = 'host';
  G.Net.peer = true;
  G.Net.initRemoteInp();
  G.Net.remoteInp._down.left = true;
  G.Net.remoteInp._prev.left = true;
  G.Net.remoteInp.mouse.down = true;

  deliver(FakeWS.last, { t: 'peer-gone', grace: 45 });
  assert.strictEqual(G.Net.mode, 'host', 'host phải ở lại trận chờ');
  assert.strictEqual(G.Net.peer, false);
  assert.strictEqual(G.Net._peerGrace, 45);
  assert.strictEqual(G.Net.remoteInp._down.left, false);
  assert.strictEqual(G.Net.remoteInp.mouse.down, false);
});

test('net: resume → peer bật lại và chuyển tin cho main.js dựng lại màn', () => {
  const { G, FakeWS } = harness();
  G.Net.join('127.0.0.1', 'MAIN');
  const ws = FakeWS.last;
  let got = null;
  G.Net.onMsg = (m) => { got = m; };
  G.Net.peer = false;

  deliver(ws, { t: 'resume' });
  assert.strictEqual(G.Net.peer, true);
  assert.strictEqual(got && got.t, 'resume');
});

test('net: tự vào lại bằng token đã lưu (F5) — URL đúng phòng + token', () => {
  const { G, FakeWS } = harness();
  G.Net.join('127.0.0.1', 'ABCD');
  const ws1 = FakeWS.last;
  deliver(ws1, { t: 'role', role: 'guest', code: 'ABCD', token: 'tok-abc' });

  // giả lập mở lại trang: mất socket cũ
  G.Net.mode = 'off'; G.Net.ws = null;
  assert.strictEqual(G.Net.resume(), true);
  const ws2 = FakeWS.last;
  assert.notStrictEqual(ws2, ws1);
  assert.match(ws2.url, /room=ABCD&join=1&token=tok-abc/);
  assert.strictEqual(G.Net.mode, 'guest');

  deliver(ws2, { t: 'role', role: 'guest', code: 'ABCD', token: 'tok-abc', resume: true });
  assert.match(G.Net.status, /vào lại/i);
});

test('net: token sai (bad-token) → ngắt + xoá phiên đã lưu', () => {
  const { G, FakeWS } = harness();
  G.Net.join('127.0.0.1', 'ABCD');
  const ws = FakeWS.last;
  deliver(ws, { t: 'role', role: 'guest', code: 'ABCD', token: 'tok-abc' });
  assert.ok(G.window.localStorage.getItem('ss_netToken'));

  deliver(ws, { t: 'bad-token', code: 'ABCD' });
  assert.strictEqual(G.Net.mode, 'off');
  assert.match(G.Net.status, /Phiên cũ/);
  assert.strictEqual(G.window.localStorage.getItem('ss_netToken'), null);
});

test('net: phiên quá 10 phút → không tự vào lại, xoá token', () => {
  const { G, FakeWS } = harness();
  G.Net.join('127.0.0.1', 'ABCD');
  deliver(FakeWS.last, { t: 'role', role: 'guest', code: 'ABCD', token: 'tok-abc' });
  G.window.localStorage.setItem('ss_netAt', String(Date.now() - 11 * 60 * 1000));
  G.Net.mode = 'off'; G.Net.ws = null;

  assert.strictEqual(G.Net.resume(), false);
  assert.strictEqual(G.window.localStorage.getItem('ss_netToken'), null);
});

test('net: chủ động thoát xoá phiên, rớt mạng thì GIỮ phiên để vào lại', () => {
  const { G, FakeWS } = harness();
  G.Net.join('127.0.0.1', 'ABCD');
  deliver(FakeWS.last, { t: 'role', role: 'guest', code: 'ABCD', token: 'tok-abc' });

  // rớt mạng → onDisconnect giữ token
  G.Net.peer = true;
  G.Net.onDisconnect();
  assert.strictEqual(G.window.localStorage.getItem('ss_netToken'), 'tok-abc',
    'F5 sau khi rớt phải còn token để vào lại');
  assert.strictEqual(G.Net.mode, 'off');

  // vào lại rồi bấm thoát → xoá hẳn
  G.Net.join('127.0.0.1', 'ABCD');
  deliver(FakeWS.last, { t: 'role', role: 'guest', code: 'ABCD', token: 'tok-abc' });
  G.Net.ws.readyState = 1;
  G.Net.off();
  assert.strictEqual(G.window.localStorage.getItem('ss_netToken'), null);
  assert.strictEqual(G.Net.token, '');
});
