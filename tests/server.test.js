/* =========================================================
 * TESTS — server.js: phục vụ file tĩnh + relay WebSocket 2 người
 *
 * Chạy: npm test        (node --test, không cần thư viện ngoài)
 * Mỗi test mở server ở cổng 0 (hệ điều hành tự chọn) rồi gọi HTTP/WS thật.
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const net = require('node:net');
const crypto = require('node:crypto');
const path = require('node:path');
const { start, setGraceMs } = require('../server.js');

/* ── tiện ích: bật server riêng cho từng test, tự tắt sau khi xong ── */
function withServer(fn) {
  return async () => {
    const srv = start(0);
    await new Promise((res) => srv.once('listening', res));
    const port = srv.address().port;
    try { await fn(port); }
    finally {
      // test fail giữa chừng → đóng cả socket WS đã upgrade (closeAllConnections bỏ sót)
      const { rooms } = require('../server.js');
      for (const room of rooms.values()) {
        for (const slot of [room.host, room.guest]) {
          if (slot && slot.sock) { try { slot.sock.destroy(); } catch (e) { /* bỏ qua */ } }
        }
      }
      if (srv.closeAllConnections) srv.closeAllConnections();
      await new Promise((res) => srv.close(res));
    }
  };
}

/* ── gọi HTTP thô, trả { status, headers, body } ── */
function req(port, urlPath, method = 'GET') {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: '127.0.0.1', port, path: urlPath, method }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    r.on('error', reject);
    r.end();
  });
}

test('GET / trả index.html (text/html)', withServer(async (port) => {
  const r = await req(port, '/');
  assert.strictEqual(r.status, 200);
  assert.match(r.headers['content-type'], /text\/html/);
  assert.match(r.body, /<title>/);
  assert.match(r.body, /js\/config\.js/);
  assert.strictEqual(r.headers['content-length'], String(Buffer.byteLength(r.body)));
}));

test('phục vụ đúng MIME cho js / css / manifest / icon', withServer(async (port) => {
  const js = await req(port, '/js/config.js');
  assert.strictEqual(js.status, 200);
  assert.match(js.headers['content-type'], /text\/javascript/);
  assert.match(js.body, /window\.Config/);

  const css = await req(port, '/css/style.css');
  assert.strictEqual(css.status, 200);
  assert.match(css.headers['content-type'], /text\/css/);

  const mf = await req(port, '/manifest.webmanifest');
  assert.strictEqual(mf.status, 200);
  assert.match(mf.headers['content-type'], /application\/manifest\+json/);

  const ico = await req(port, '/icons/icon-192.png');
  assert.strictEqual(ico.status, 200);
  assert.match(ico.headers['content-type'], /image\/png/);
}));

test('có nosniff + no-cache (sửa code là thấy ngay)', withServer(async (port) => {
  const r = await req(port, '/index.html');
  assert.strictEqual(r.headers['x-content-type-options'], 'nosniff');
  assert.strictEqual(r.headers['cache-control'], 'no-cache');
}));

test('/healthz trả ok', withServer(async (port) => {
  const r = await req(port, '/healthz');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body, 'ok');
}));

test('HEAD trả header mà không có body', withServer(async (port) => {
  const r = await req(port, '/index.html', 'HEAD');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body, '');
  assert.ok(Number(r.headers['content-length']) > 1000);
}));

test('không cho thoát khỏi thư mục game (path traversal)', withServer(async (port) => {
  for (const bad of ['/../package.json', '/..%2fpackage.json', '/js/../../package.json']) {
    const r = await req(port, bad);
    assert.ok(r.status === 403 || r.status === 404, bad + ' → ' + r.status);
    assert.doesNotMatch(r.body, /"scripts"/); // không lộ nội dung ngoài ROOT
  }
}));

test('file không tồn tại → 404', withServer(async (port) => {
  const r = await req(port, '/khong-co-file-nay.js');
  assert.strictEqual(r.status, 404);
}));


/* ═══════════ WebSocket: bắt tay + chuyển tiếp 2 người ═══════════ */

/* client WebSocket tối giản (chỉ TEXT) — đủ để test relay, không cần thư viện */
function wsClient(port, urlPath = '/') {
  return new Promise((resolve, reject) => {
    const key = crypto.randomBytes(16).toString('base64');
    const sock = net.connect(port, '127.0.0.1');
    let buf = Buffer.alloc(0), upgraded = false;
    const inbox = [], waiters = [];

    sock.on('error', reject);
    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (!upgraded) {
        const end = buf.indexOf('\r\n\r\n');
        if (end < 0) return;
        const head = buf.slice(0, end).toString('latin1');
        buf = buf.slice(end + 4);
        if (!/101/.test(head.split('\r\n')[0])) return reject(new Error('handshake lỗi: ' + head));
        const expect = crypto.createHash('sha1')
          .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
        if (!head.includes(expect)) return reject(new Error('Sec-WebSocket-Accept sai'));
        upgraded = true;
        resolve(api);       // ⚠️ KHÔNG return: frame đầu (role) có thể nằm cùng gói TCP
      }
      for (;;) {                       // gỡ frame TEXT server gửi xuống
        if (buf.length < 2) break;
        let len = buf[1] & 0x7f, off = 2;
        if (len === 126) { if (buf.length < 4) break; len = buf.readUInt16BE(2); off = 4; }
        else if (len === 127) { if (buf.length < 10) break; len = Number(buf.readBigUInt64BE(2)); off = 10; }
        if (buf.length < off + len) break;
        const payload = buf.slice(off, off + len).toString('utf8');
        buf = buf.slice(off + len);
        const w = waiters.shift();
        if (w) w(payload); else inbox.push(payload);
      }
    });

    const api = {
      next(timeoutMs = 2000) {
        if (inbox.length) return Promise.resolve(inbox.shift());
        return new Promise((res, rej) => {
          const t = setTimeout(() => rej(new Error('hết giờ chờ tin nhắn')), timeoutMs);
          waiters.push((msg) => { clearTimeout(t); res(msg); });
        });
      },
      send(str) {
        const data = Buffer.from(str, 'utf8');
        const mask = crypto.randomBytes(4);
        let head;
        if (data.length < 126) head = Buffer.from([0x81, 0x80 | data.length]);
        else {
          head = Buffer.alloc(4);
          head[0] = 0x81; head[1] = 0x80 | 126; head.writeUInt16BE(data.length, 2);
        }
        const masked = Buffer.alloc(data.length);
        for (let i = 0; i < data.length; i++) masked[i] = data[i] ^ mask[i % 4];
        sock.write(Buffer.concat([head, mask, masked]));
      },
      close() { try { sock.destroy(); } catch (e) { /* bỏ qua */ } },
    };

    sock.write(
      'GET ' + urlPath + ' HTTP/1.1\r\nHost: 127.0.0.1:' + port + '\r\nUpgrade: websocket\r\n' +
      'Connection: Upgrade\r\nSec-WebSocket-Key: ' + key + '\r\nSec-WebSocket-Version: 13\r\n\r\n'
    );
  });
}

test('WS: 2 máy nhận role host/guest, host thấy peer, tin nhắn chuyển tiếp nguyên văn',
  withServer(async (port) => {
    const host = await wsClient(port);
    const hRole = JSON.parse(await host.next());
    assert.strictEqual(hRole.t, 'role');
    assert.strictEqual(hRole.role, 'host');
    assert.strictEqual(hRole.code, 'MAIN'); // không ?room → phòng mặc định

    const guest = await wsClient(port);
    const gRole = JSON.parse(await guest.next());
    assert.strictEqual(gRole.t, 'role');
    assert.strictEqual(gRole.role, 'guest');
    assert.strictEqual(gRole.code, 'MAIN');

    assert.deepStrictEqual(JSON.parse(await host.next()), { t: 'peer' });

    // guest gửi → host nhận y nguyên (tiếng Việt + payload > 125 byte)
    const msg = JSON.stringify({ t: 'in', note: 'xin chào máy chủ ✓', pad: 'x'.repeat(400) });
    guest.send(msg);
    assert.strictEqual(await host.next(), msg);

    // host gửi → guest nhận
    const back = JSON.stringify({ t: 'snap', n: 42 });
    host.send(back);
    assert.strictEqual(await guest.next(), back);

    host.close(); guest.close();
  }));

test('WS: guest rớt đột ngột → host nhận peer-gone (giữ slot chờ vào lại)',
  withServer(async (port) => {
    const host = await wsClient(port);
    await host.next();                       // role host
    const guest = await wsClient(port);
    await guest.next();                      // role guest
    await host.next();                       // peer

    const third = await wsClient(port);
    const full = await Promise.race([
      third.next().catch(() => 'closed'),
      new Promise((res) => setTimeout(() => res('im-lang'), 500)),
    ]);
    // phải nhận 'full' rồi bị đóng (hoặc đóng luôn) — không được im lặng cho vào
    assert.ok(full === 'closed' || (full !== 'im-lang' && JSON.parse(full).t === 'full'), 'nhận: ' + full);
    third.close();                       // dọn socket người thứ 3 (đừng để treo tới 90s)

    await new Promise((res) => setTimeout(res, 60));
    guest.close();
    const gone = JSON.parse(await host.next());
    assert.strictEqual(gone.t, 'peer-gone');
    assert.ok(gone.grace >= 1, 'phải báo số giây giữ chỗ');
    host.close();
    await new Promise((res) => setTimeout(res, 60));
  }));

test('WS: nhiều phòng song song — mã riêng, không lẫn tin nhắn',
  withServer(async (port) => {
    // phòng A: host xin mã tự động
    const hostA = await wsClient(port, '/?room=AUTO');
    const roleA = JSON.parse(await hostA.next());
    assert.strictEqual(roleA.role, 'host');
    assert.match(roleA.code, /^[A-Z0-9]{4}$/);
    assert.notStrictEqual(roleA.code, 'AUTO');

    // phòng B: host xin mã khác
    const hostB = await wsClient(port, '/?room=AUTO');
    const roleB = JSON.parse(await hostB.next());
    assert.strictEqual(roleB.role, 'host');
    assert.notStrictEqual(roleB.code, roleA.code, 'mỗi phòng một mã riêng');

    // guest vào đúng phòng A bằng mã
    const guestA = await wsClient(port, '/?room=' + roleA.code + '&join=1');
    const gA = JSON.parse(await guestA.next());
    assert.strictEqual(gA.role, 'guest');
    assert.strictEqual(gA.code, roleA.code);
    assert.strictEqual(JSON.parse(await hostA.next()).t, 'peer');

    // tin nhắn phòng A KHÔNG sang phòng B
    guestA.send(JSON.stringify({ t: 'in', only: 'A' }));
    assert.strictEqual(JSON.parse(await hostA.next()).only, 'A');

    // phòng A đầy → người thứ 3 bị chặn
    const thirdA = await wsClient(port, '/?room=' + roleA.code + '&join=1');
    const full = await Promise.race([
      thirdA.next().catch(() => 'closed'),
      new Promise((res) => setTimeout(() => res('im-lang'), 500)),
    ]);
    assert.ok(full === 'closed' || (full !== 'im-lang' && JSON.parse(full).t === 'full'), 'nhận: ' + full);
    thirdA.close();

    hostA.close(); guestA.close(); hostB.close();
    await new Promise((res) => setTimeout(res, 60));
  }));

test('WS: gõ sai mã phòng → no-room, không chiếm slot host', withServer(async (port) => {
  const guest = await wsClient(port, '/?room=ZZZZ&join=1');
  const msg = JSON.parse(await guest.next());
  assert.strictEqual(msg.t, 'no-room');
  assert.strictEqual(msg.code, 'ZZZZ');
  guest.close();
  await new Promise((res) => setTimeout(res, 60));
  // phòng ZZZZ không được tạo → người sau vào làm host bình thường
  const host = await wsClient(port, '/?room=ZZZZ');
  assert.strictEqual(JSON.parse(await host.next()).role, 'host');
  host.close();
  await new Promise((res) => setTimeout(res, 60));
}));

test('WS: host thoát → guest nhận bye, phòng trống được dọn', withServer(async (port) => {
  const host = await wsClient(port, '/?room=AUTO');
  const code = JSON.parse(await host.next()).code;
  const guest = await wsClient(port, '/?room=' + code + '&join=1');
  await guest.next();      // role
  await host.next();       // peer
  host.close();
  assert.strictEqual(JSON.parse(await guest.next()).t, 'bye');
  guest.close();
  await new Promise((res) => setTimeout(res, 80));
  const { rooms } = require('../server.js');
  assert.strictEqual(rooms.has(code), false, 'phòng trống phải bị xoá');
}));

test('WS: 🔌 guest rớt giữ slot, token đúng vào lại, token sai bị chặn',
  withServer(async (port) => {
    const host = await wsClient(port, '/?room=AUTO');
    const code = JSON.parse(await host.next()).code;
    const g1 = await wsClient(port, '/?room=' + code + '&join=1');
    const r1 = JSON.parse(await g1.next());
    assert.strictEqual(r1.role, 'guest');
    assert.ok(r1.token && r1.token.length >= 16, 'phải cấp token lúc join');
    assert.strictEqual(JSON.parse(await host.next()).t, 'peer');

    g1.close(); // rớt đột ngột
    const gone = JSON.parse(await host.next());
    assert.strictEqual(gone.t, 'peer-gone');

    // slot đang giữ: người lạ không token vẫn bị chặn
    const stranger = await wsClient(port, '/?room=' + code + '&join=1');
    assert.strictEqual(JSON.parse(await stranger.next()).t, 'full');
    stranger.close();

    // token sai → bad-token, KHÔNG chiếm slot
    const bad = await wsClient(port, '/?room=' + code + '&join=1&token=sai-token');
    assert.strictEqual(JSON.parse(await bad.next()).t, 'bad-token');
    bad.close();

    // token đúng → vào lại, host nhận 'resume' (không tạo trận mới)
    const g2 = await wsClient(port, '/?room=' + code + '&join=1&token=' + r1.token);
    const r2 = JSON.parse(await g2.next());
    assert.strictEqual(r2.role, 'guest');
    assert.strictEqual(r2.resume, true);
    assert.strictEqual(r2.token, r1.token, 'giữ nguyên token phiên');
    assert.strictEqual(JSON.parse(await host.next()).t, 'resume');

    // relay hoạt động lại bình thường
    g2.send(JSON.stringify({ t: 'in', back: true }));
    assert.strictEqual(JSON.parse(await host.next()).back, true);

    host.close(); g2.close();
    await new Promise((res) => setTimeout(res, 60));
  }));

test('WS: 🔌 guest chủ động thoát (bye) → host nhận bye, slot mở ngay',
  withServer(async (port) => {
    const host = await wsClient(port, '/?room=AUTO');
    const code = JSON.parse(await host.next()).code;
    const guest = await wsClient(port, '/?room=' + code + '&join=1');
    await guest.next(); // role
    await host.next();  // peer

    guest.send(JSON.stringify({ t: 'bye' })); // bấm thoát
    assert.strictEqual(JSON.parse(await host.next()).t, 'bye');
    guest.close();
    await new Promise((res) => setTimeout(res, 80));

    // không giữ 45s: người mới vào được NGAY
    const guest2 = await wsClient(port, '/?room=' + code + '&join=1');
    assert.strictEqual(JSON.parse(await guest2.next()).role, 'guest');
    assert.strictEqual(JSON.parse(await host.next()).t, 'peer');
    host.close(); guest2.close();
    await new Promise((res) => setTimeout(res, 60));
  }));

test('WS: 🔌 hết grace → peer-expire + trả slot trống', withServer(async (port) => {
  setGraceMs(120);
  try {
    const host = await wsClient(port, '/?room=AUTO');
    const code = JSON.parse(await host.next()).code;
    const guest = await wsClient(port, '/?room=' + code + '&join=1');
    await guest.next();
    await host.next(); // peer

    guest.close();
    assert.strictEqual(JSON.parse(await host.next()).t, 'peer-gone');
    assert.strictEqual(JSON.parse(await host.next(1500)).t, 'peer-expire');

    const guest2 = await wsClient(port, '/?room=' + code + '&join=1');
    assert.strictEqual(JSON.parse(await guest2.next()).role, 'guest');
    assert.strictEqual(JSON.parse(await host.next()).t, 'peer');
    host.close(); guest2.close();
    await new Promise((res) => setTimeout(res, 60));
  } finally {
    setGraceMs(45000);
  }
}));

test('không có header Sec-WebSocket-Key → huỷ kết nối', withServer(async (port) => {
  const closed = await new Promise((resolve) => {
    const s = net.connect(port, '127.0.0.1', () => {
      s.write('GET / HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n');
    });
    s.on('close', () => resolve(true));
    s.on('error', () => resolve(true));
    setTimeout(() => { s.destroy(); resolve(false); }, 1500);
  });
  assert.strictEqual(closed, true);
}));

test('server.js trỏ ROOT đúng thư mục game', () => {
  const { ROOT } = require('../server.js');
  assert.strictEqual(path.basename(ROOT), 'game_ban_sung_nguoi_que');
});

