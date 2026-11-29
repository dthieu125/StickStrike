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
const { start } = require('../server.js');

/* ── tiện ích: bật server riêng cho từng test, tự tắt sau khi xong ── */
function withServer(fn) {
  return async () => {
    const srv = start(0);
    await new Promise((res) => srv.once('listening', res));
    const port = srv.address().port;
    try { await fn(port); }
    finally { await new Promise((res) => srv.close(res)); }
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
function wsClient(port) {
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
      'GET / HTTP/1.1\r\nHost: 127.0.0.1:' + port + '\r\nUpgrade: websocket\r\n' +
      'Connection: Upgrade\r\nSec-WebSocket-Key: ' + key + '\r\nSec-WebSocket-Version: 13\r\n\r\n'
    );
  });
}

test('WS: 2 máy nhận role host/guest, host thấy peer, tin nhắn chuyển tiếp nguyên văn',
  withServer(async (port) => {
    const host = await wsClient(port);
    assert.deepStrictEqual(JSON.parse(await host.next()), { t: 'role', role: 'host' });

    const guest = await wsClient(port);
    assert.deepStrictEqual(JSON.parse(await guest.next()), { t: 'role', role: 'guest' });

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

test('WS: người thứ 3 bị báo phòng đầy, guest thoát thì host nhận bye',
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
    assert.strictEqual(JSON.parse(await host.next()).t, 'bye');
    host.close();
    await new Promise((res) => setTimeout(res, 60));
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

