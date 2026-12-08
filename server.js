/* =========================================================
 * SERVER.JS — vừa phục vụ GAME (file tĩnh) vừa làm relay 2 người
 *   > node server.js        (hoặc: npm start)
 * Máy 2 chỉ cần mở http://IP:7331 là chơi — không phải copy thư mục.
 * Cùng port 7331: HTTP trả file tĩnh, WebSocket chuyển tiếp phím/snapshot.
 * ========================================================= */
'use strict';
const http = require('http');
const crypto = require('crypto');
const os = require('os');
const fs = require('fs');
const path = require('path');
const PORT = Number(process.env.PORT) || 7331;
const ROOT = __dirname;

/* ── 🏆 BẢNG XẾP HẠNG SERVER (tính năng 6) ──
 * 1 file JSON nhỏ: { "<board>": [ {name,wave,score,at}, ... ] }
 * board = hash tổ hợp mutator (client tự băm) — tách bảng công bằng. */
const SCORE_LIMIT = 100;     // mỗi bảng giữ tối đa 100 dòng
const SCORE_TOP = 20;        // trả top 20
const SCORE_BODY_MAX = 32 * 1024;
let scoresFile = process.env.SCORES_FILE || path.join(ROOT, 'scores.json');

function readScores() {
  try {
    const d = JSON.parse(fs.readFileSync(scoresFile, 'utf8'));
    return (d && typeof d === 'object' && !Array.isArray(d)) ? d : {};
  } catch (e) { return {}; }
}

function writeScores(all) {
  const dir = path.dirname(scoresFile);
  try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { /* đã có */ }
  fs.writeFileSync(scoresFile, JSON.stringify(all, null, 2));
}

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function validBoard(b) {
  return typeof b === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(b);
}

function cleanName(n) {
  if (typeof n !== 'string') return '';
  return n.replace(/[\u0000-\u001f<>&"'`]/g, '').trim().slice(0, 16);
}

function cleanInt(v, max) {
  return Number.isInteger(v) && v >= 0 && v <= max ? v : null;
}

/* GET /api/scores?board=…  ·  POST /api/scores {board,name,wave,score} */
function handleScores(req, res, query) {
  if (req.method === 'GET' || req.method === 'HEAD') {
    const board = query.get('board') || 'normal';
    if (!validBoard(board)) return sendJson(res, 400, { error: 'board không hợp lệ' });
    const top = (readScores()[board] || []).slice(0, SCORE_TOP);
    if (req.method === 'HEAD') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end();
    }
    return sendJson(res, 200, { ok: true, board, top });
  }
  if (req.method !== 'POST') {
    res.writeHead(405, { Allow: 'GET, HEAD, POST' });
    return res.end('Method Not Allowed');
  }

  let size = 0, tooBig = false;
  const chunks = [];
  req.on('data', (c) => {
    if (tooBig) return;
    size += c.length;
    if (size > SCORE_BODY_MAX) {
      tooBig = true;
      sendJson(res, 413, { error: 'payload quá lớn' });
      req.destroy();
      return;
    }
    chunks.push(c);
  });
  req.on('end', () => {
    if (tooBig || res.writableEnded) return;
    let d;
    try { d = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch (e) { return sendJson(res, 400, { error: 'JSON không hợp lệ' }); }
    if (!d || typeof d !== 'object' || Array.isArray(d)) {
      return sendJson(res, 400, { error: 'payload phải là object' });
    }
    const board = d.board == null ? 'normal' : d.board;
    const name = cleanName(d.name);
    const wave = cleanInt(d.wave, 1e6);
    const score = cleanInt(d.score, 1e9);
    if (!validBoard(board)) return sendJson(res, 400, { error: 'board không hợp lệ' });
    if (!name) return sendJson(res, 400, { error: 'tên không hợp lệ' });
    if (wave === null || score === null) return sendJson(res, 400, { error: 'wave/score không hợp lệ' });

    const all = readScores();
    const arr = Array.isArray(all[board]) ? all[board] : [];
    arr.push({ name, wave, score, at: Date.now() });
    arr.sort((a, b) => (b.score - a.score) || (b.wave - a.wave) || (a.at - b.at));
    all[board] = arr.slice(0, SCORE_LIMIT);
    try { writeScores(all); }
    catch (e) { return sendJson(res, 500, { error: 'không ghi được điểm' }); }
    return sendJson(res, 200, { ok: true, board, top: all[board].slice(0, SCORE_TOP) });
  });
  req.on('error', () => { /* client rớt giữa chừng → bỏ */ });
}


/* ── in ra các IP LAN để máy 2 gõ vào ô "VÀO PHÒNG" ── */
function lanIPs() {
  const out = [];
  const nets = os.networkInterfaces();
  for (const name in nets) {
    for (const n of nets[name]) {
      if (n.family === 'IPv4' && !n.internal) out.push(n.address);
    }
  }
  return out;
}

/* ── MIME cho file tĩnh (đủ dùng cho game, không cần thư viện) ── */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

/* ── HTTP: phục vụ file tĩnh của game (máy 2 mở thẳng http://IP:7331) ── */
const server = http.createServer((req, res) => {
  let urlPath, query;
  try {
    const u = new URL(req.url || '/', 'http://localhost');
    query = u.searchParams;
    // giữ NGUYÊN đường dẫn thô để còn chặn '../' (URL sẽ tự chuẩn hoá mất dấu vết)
    urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch (e) {
    res.writeHead(400); return res.end('Bad Request');
  }
  // 🏆 API bảng điểm — nhận GET/POST, xử lý TRƯỚC khi chặn method tĩnh
  if (urlPath === '/api/scores') return handleScores(req, res, query);

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end('Method Not Allowed');
  }

  if (urlPath === '/') urlPath = '/index.html';
  if (urlPath === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('ok');
  }

  // chặn ../ thoát khỏi thư mục game
  const filePath = path.resolve(ROOT, '.' + path.sep + urlPath.replace(/^[/\\]+/, ''));
  const rootWithSep = ROOT.toLowerCase() + path.sep;
  if (filePath.toLowerCase() !== ROOT.toLowerCase()
    && !filePath.toLowerCase().startsWith(rootWithSep)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 — không tìm thấy file');
    }
    const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': st.size,
      // dev: không cache để sửa file là máy 2 thấy ngay; SW vẫn tự cập nhật
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(filePath).on('error', () => res.end()).pipe(res);
  });
});
server.on('upgrade', onUpgrade);

/* ── PHÒNG: mỗi phòng 2 slot — người nối đầu tiên = HOST, thứ hai = GUEST ──
 * Nhiều phòng chạy song song: mỗi phòng có mã riêng (4 ký tự).
 *   · ?room=AUTO          → server tạo phòng mới, trả mã trong tin 'role'
 *   · ?room=ABCD          → vào phòng ABCD (chưa có ai → làm host)
 *   · ?room=ABCD&join=1   → CHỈ vào phòng đã có host (sai mã → 'no-room')
 *   · không có ?room      → phòng mặc định 'MAIN' (tương thích bản cũ)
 */
const rooms = new Map(); // code -> { code, host, guest }
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // bỏ I/O/0/1 dễ nhầm

function normCode(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

function newRoomCode() {
  for (let tries = 0; tries < 100; tries++) {
    let code = '';
    for (let i = 0; i < 4; i++) code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
    if (code !== 'AUTO' && code !== 'MAIN' && !rooms.has(code)) return code;
  }
  return 'R' + crypto.randomBytes(3).toString('hex').toUpperCase(); // gần như không xảy ra
}

function getRoom(code) {
  let room = rooms.get(code);
  if (!room) { room = { code, host: null, guest: null }; rooms.set(code, room); }
  return room;
}

/* 🔌 GIỮ SLOT 45s khi guest rớt (tính năng 8)
 * Trong 45s đó server KHÔNG nhận người mới, chỉ nhận đúng token cũ vào lại.
 * Tests rút ngắn bằng setGraceMs(). */
let graceMs = Number(process.env.NET_GRACE_MS) > 0 ? Number(process.env.NET_GRACE_MS) : 45000;
function setGraceMs(ms) { graceMs = Number(ms) > 0 ? Number(ms) : 45000; return graceMs; }
function getGraceMs() { return graceMs; }

function newToken() {
  return crypto.randomBytes(12).toString('hex'); // 24 ký tự hex
}

function onUpgrade(req, sock) {
  const key = req.headers['sec-websocket-key'];
  if (!key) { sock.destroy(); return; }
  // RFC 6455: trả lời bắt tay WebSocket
  const accept = crypto.createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\nConnection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n'
  );
  sock.setNoDelay(true);
  sock.setKeepAlive(true, 15000);
  // máy ngủ / rút mạng không gửi FIN → tự dọn slot sau 90s im lặng
  sock.setTimeout(90000, () => {
    console.log('[' + new Date().toLocaleTimeString() + '] timeout — ngắt kết nối treo');
    sock.destroy();
  });

  /* ── chọn phòng + token theo query string ── */
  let code = 'MAIN', wantsJoin = false, token = '';
  try {
    const u = new URL(req.url || '/', 'http://localhost');
    const raw = u.searchParams.get('room');
    wantsJoin = u.searchParams.get('join') === '1';
    token = u.searchParams.get('token') || '';
    if (raw !== null) {
      const norm = normCode(raw);
      code = norm === 'AUTO' ? newRoomCode() : (norm || 'MAIN');
    }
  } catch (e) { /* URL lạ → phòng mặc định */ }
  const room = getRoom(code);

  /* khách gõ mã phòng không tồn tại → báo rõ, không để họ thành host nhầm */
  if (wantsJoin && !room.host) {
    wsSend(sock, JSON.stringify({ t: 'no-room', code }));
    sock.end();
    return;
  }

  /* 🔌 RESUM: slot guest đang giữ (đã rớt) + đúng token → nhận lại, KHÔNG tạo trận mới */
  if (wantsJoin && room.guest && room.guest.gone) {
    if (!token) {
      // người mới không có token → phòng đang giữ chỗ, báo ĐẦY như cũ
      wsSend(sock, JSON.stringify({ t: 'full', code }));
      sock.end();
      return;
    }
    if (token !== room.guest.token) {
      wsSend(sock, JSON.stringify({ t: 'bad-token', code }));
      sock.end();
      return;
    }
    const old = room.guest;
    if (old.timer) { clearTimeout(old.timer); old.timer = null; }
    const me = { sock, role: 'guest', room, buf: Buffer.alloc(0), token, gone: false };
    room.guest = me;
    wsSend(sock, JSON.stringify({ t: 'role', role: 'guest', code, token, resume: true }));
    if (room.host && room.host.sock && room.host.sock.writable) {
      wsSend(room.host.sock, JSON.stringify({ t: 'resume' })); // host dựng lại màn cho bạn 2
    }
    attachSocket(me);
    console.log('[' + new Date().toLocaleTimeString() + '] GUEST vào lại phòng ' + code + ' (resume)');
    return;
  }

  /* chặn phòng quá đông (2 người là tối đa — slot đang giữ cũng tính) */
  if (room.host && room.guest) {
    wsSend(sock, JSON.stringify({ t: 'full', code }));
    sock.end();
    return;
  }
  const role = room.host ? 'guest' : 'host';
  const me = { sock, role, room, buf: Buffer.alloc(0), token: newToken(), gone: false };
  if (role === 'host') room.host = me; else room.guest = me;

  wsSend(sock, JSON.stringify({ t: 'role', role, code, token: me.token }));
  console.log('[' + new Date().toLocaleTimeString() + '] ' + role.toUpperCase()
    + ' đã kết nối phòng ' + code + ' (' + sock.remoteAddress + ')');
  if (room.host && room.guest && room.guest.sock) {
    wsSend(room.host.sock, JSON.stringify({ t: 'peer' })); // báo host: bạn 2 đã vào
    console.log('→ PHÒNG ' + code + ' ĐỦ 2 NGƯỜI! Host bấm SINH TỔN để bắt đầu.');
  }
  attachSocket(me);
}

/* ── gắn handler cho 1 socket đã vào phòng ── */
function attachSocket(me) {
  const sock = me.sock;
  sock.on('data', (chunk) => {
    me.buf = Buffer.concat([me.buf, chunk]);
    /* gỡ frame WebSocket và CHUYỂN TIẾP nguyên văn tin nhắn sang máy kia */
    let msg;
    while ((msg = readFrame(me)) !== null) {
      // guest bấm thoát (gửi bye) → đánh dấu để close dọn slot NGAY, không giữ 45s
      try { const j = JSON.parse(msg); if (j && j.t === 'bye') me.leaving = true; } catch (e) { /* không phải JSON */ }
      const r = me.room;
      const other = me.role === 'host' ? r.guest : r.host;
      if (other && other.sock && other.sock.writable) {
        try { wsSend(other.sock, msg); } catch (e) { /* đứt dây → onclose xử lý */ }
      }
    }
  });

  sock.on('close', () => {
    // 🔧 chỉ dọn 1 lần (error → close có thể bắn 2 lần)
    if (me.gone) return;
    me.gone = true;
    const r = me.room;
    console.log('[' + new Date().toLocaleTimeString() + '] ' + me.role.toUpperCase()
      + ' đã ngắt kết nối phòng ' + r.code);

    if (me.role === 'host') {
      r.host = null;
      const g = r.guest;
      if (g) {
        if (g.timer) { clearTimeout(g.timer); g.timer = null; }
        if (g.sock && g.sock.writable) wsSend(g.sock, JSON.stringify({ t: 'bye' }));
      }
      r.guest = null;
      if (r.code !== 'MAIN') rooms.delete(r.code);
      return;
    }

    const host = r.host;
    if (me.leaving) { // guest CHỦ ĐỘNG rời → 'bye' đã chuyển tiếp rồi, chỉ trả slot
      if (r.guest === me) r.guest = null;
      if (!r.host && !r.guest && r.code !== 'MAIN') rooms.delete(r.code);
      return;
    }

    /* guest RỚT ĐỘT NGỘT → giữ slot graceMs, host ở lại trận chờ */
    me.sock = null;
    me.goneAt = Date.now();
    me.timer = setTimeout(() => {
      me.timer = null;
      if (r.guest !== me || !me.gone) return;
      r.guest = null;
      if (host && host.sock && host.sock.writable) {
        wsSend(host.sock, JSON.stringify({ t: 'peer-expire' }));
      }
      if (!r.host && !r.guest && r.code !== 'MAIN') rooms.delete(r.code);
    }, graceMs);
    if (me.timer.unref) me.timer.unref(); // đừng giữ process test sống 45s
    if (host && host.sock && host.sock.writable) {
      wsSend(host.sock, JSON.stringify({
        t: 'peer-gone', grace: Math.max(1, Math.round(graceMs / 1000)),
      }));
    }
  });

  /* 🔧 máy kia đóng tab / rút mạng (gửi FIN) → PHẢI đáp lại FIN thì socket mới
   * 'close' thật: trả phòng trống cho người khác vào, báo 'bye' cho máy còn lại
   * và server.close() mới kết thúc (trước đây treo tới 90s → "phòng đầy" ảo). */
  sock.on('end', () => { try { sock.end(); } catch (e) { /* bỏ qua */ } });
  sock.on('error', () => { try { sock.destroy(); } catch (e) { /* bỏ qua */ } });
}

/* ── đọc 1 frame TEXT từ buffer (trả về chuỗi hoặc null nếu chưa đủ) ── */
function readFrame(me) {
  const buf = me.buf;
  if (buf.length < 2) return null;
  const fin = (buf[0] & 0x80) !== 0;
  const opcode = buf[0] & 0x0f;
  const masked = (buf[1] & 0x80) !== 0;
  let len = buf[1] & 0x7f;
  let off = 2;
  if (len === 126) { if (buf.length < 4) return null; len = buf.readUInt16BE(2); off = 4; }
  else if (len === 127) { if (buf.length < 10) return null; len = Number(buf.readBigUInt64BE(2)); off = 10; }
  if (buf.length < off + (masked ? 4 : 0) + len) return null;

  let payload;
  if (masked) {
    const mask = buf.slice(off, off + 4);
    payload = buf.slice(off + 4, off + 4 + len);
    for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
    off += 4 + len;
  } else {
    payload = buf.slice(off, off + len);
    off += len;
  }
  me.buf = buf.slice(off); // phần còn lại cho frame sau

  if (opcode === 0x8) { me.sock.end(); return null; }  // close frame
  if (opcode === 0x9) { wsSend(me.sock, '', 0xA); return null; } // ping → pong
  if (opcode !== 0x1) return null; // chỉ nhận TEXT
  if (!fin) return null; // frame rời mảnh — bỏ qua (tin nhắn của ta luôn gọn)
  return payload.toString('utf8');
}

/* ── đóng gói 1 frame TEXT gửi đi ── */
function wsSend(sock, str, opcode) {
  const op = opcode || 0x1;
  const data = Buffer.from(str, 'utf8');
  let head;
  if (data.length < 126) {
    head = Buffer.from([0x80 | op, data.length]);
  } else if (data.length < 65536) {
    head = Buffer.alloc(4);
    head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(data.length, 2);
  } else {
    head = Buffer.alloc(10);
    head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(data.length), 2);
  }
  sock.write(Buffer.concat([head, data]));
}

/* Chạy trực tiếp (`node server.js` / `npm start`) mới mở cổng —
 * `require('./server.js')` từ tests chỉ lấy server ra, không chiếm cổng. */
function start(portWanted, cb) {
  rooms.clear();    // phòng luôn bắt đầu TRỐNG (tests mở/đóng server nhiều lần)
  server.listen(portWanted === undefined ? PORT : portWanted, () => {
    const port = server.address().port;
    banner(port);
    if (cb) cb(port);
  });
  return server;
}

/* PORT=0 → hệ điều hành tự chọn cổng trống (tests dùng) → đọc lại cổng THẬT */
function banner(port) {
  console.log('');
  console.log('  ╔══════════════════════════════════════════════════╗');
  console.log('  ║   STICKSTRIKE — SERVER GAME + RELAY 2 NGƯỜI       ║');
  console.log('  ╠══════════════════════════════════════════════════╣');
  console.log('  ║  Máy 2 mở TRÌNH DUYỆT, vào địa chỉ:              ║');
  for (const ip of lanIPs()) console.log('  ║    ▸ http://' + (ip + ':' + port).padEnd(37, ' ') + ' ║');
  console.log('  ║  rồi 🌐 2 NGƯỜI → VÀO PHÒNG, gõ IP trên          ║');
  console.log('  ║  (không tắt cửa sổ này trong lúc chơi!)          ║');
  console.log('  ╚══════════════════════════════════════════════════╝');
  console.log('  ▸ đang chạy tại http://localhost:' + port + '  (cổng ' + port + ')');
  console.log('');
}

module.exports = {
  server, start, PORT, ROOT, lanIPs, MIME, rooms,
  setScoresFile(p) { scoresFile = p; },
  getScoresFile() { return scoresFile; },
  setGraceMs(ms) { return setGraceMs(ms); },
  getGraceMs,
};

/* chạy trực tiếp mới mở cổng (require từ tests thì không) */
if (require.main === module) start();
