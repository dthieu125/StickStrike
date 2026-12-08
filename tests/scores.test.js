/* =========================================================
 * TESTS — 🏆 API BẢNG ĐIỂM SERVER (tính năng 6)
 *
 * Kiểm tra: POST lưu điểm + trả top 20, GET đọc đúng board,
 * bảng tách nhau, chặn payload rác (thiếu tên, wave âm, JSON hỏng,
 * board lạ, quá dung lượng), sắp xếp điểm → wave.
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const srvMod = require('../server.js');

const TMP = path.join(os.tmpdir(), 'ss-scores-test-' + process.pid + '-' + Date.now() + '.json');
srvMod.setScoresFile(TMP);
const { start } = srvMod;

function withServer(fn) {
  return async () => {
    const srv = start(0);
    await new Promise((res) => srv.once('listening', res));
    const port = srv.address().port;
    try { await fn(port); }
    finally {
      await new Promise((res) => srv.close(res));
      try { fs.unlinkSync(TMP); } catch (e) { /* chưa có file */ }
    }
  };
}

function req(port, urlPath, method, body) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : Buffer.from(
      typeof body === 'string' ? body : JSON.stringify(body), 'utf8');
    const r = http.request({
      host: '127.0.0.1', port, path: urlPath, method,
      headers: data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {},
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({
        status: res.statusCode, headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

const post = (port, body) => req(port, '/api/scores', 'POST', body);
const get = (port, board) => req(port, '/api/scores' + (board ? '?board=' + board : ''), 'GET');

test('scores: POST lưu điểm rồi GET trả top, sắp xếp điểm → wave', withServer(async (port) => {
  let r = await post(port, { board: 'custom-abc', name: 'An', wave: 7, score: 700 });
  assert.strictEqual(r.status, 200);
  const d = JSON.parse(r.body);
  assert.strictEqual(d.ok, true);
  assert.strictEqual(d.top.length, 1);
  assert.strictEqual(d.top[0].name, 'An');

  await post(port, { board: 'custom-abc', name: 'Bình', wave: 9, score: 700 });
  await post(port, { board: 'custom-abc', name: 'Chi', wave: 12, score: 999 });
  r = await get(port, 'custom-abc');
  const top = JSON.parse(r.body).top;
  assert.strictEqual(top[0].name, 'Chi');
  assert.strictEqual(top[1].wave, 9, 'cùng điểm → wave cao hơn đứng trước');
  assert.strictEqual(top[2].wave, 7);
  assert.ok(top[0].at > 0);
}));

test('scores: bảng khác nhau không lẫn điểm', withServer(async (port) => {
  await post(port, { board: 'custom-a', name: 'A', wave: 1, score: 10 });
  await post(port, { board: 'custom-b', name: 'B', wave: 2, score: 20 });
  assert.strictEqual(JSON.parse((await get(port, 'custom-a')).body).top[0].name, 'A');
  assert.strictEqual(JSON.parse((await get(port, 'custom-b')).body).top[0].name, 'B');
  assert.deepStrictEqual(JSON.parse((await get(port, 'normal')).body).top, []);
}));

test('scores: top chỉ trả 20 dòng dù gửi nhiều hơn', withServer(async (port) => {
  for (let i = 0; i < 25; i++) {
    await post(port, { board: 'normal', name: 'P' + i, wave: i, score: i });
  }
  const top = JSON.parse((await get(port, 'normal')).body).top;
  assert.strictEqual(top.length, 20);
  assert.strictEqual(top[0].score, 24, 'điểm cao nhất đứng đầu');
  assert.strictEqual(top[19].score, 5);
}));

test('scores: chặn payload rác (thiếu tên, wave âm, JSON hỏng, board lạ)', withServer(async (port) => {
  let r = await post(port, { board: 'normal', name: '   ', wave: 1, score: 1 });
  assert.strictEqual(r.status, 400);
  r = await post(port, { board: 'normal', name: 'An', wave: -1, score: 1 });
  assert.strictEqual(r.status, 400);
  r = await post(port, { board: 'normal', name: 'An', wave: 1, score: 1.5 });
  assert.strictEqual(r.status, 400);
  r = await post(port, { board: 'bad board!', name: 'An', wave: 1, score: 1 });
  assert.strictEqual(r.status, 400);
  r = await req(port, '/api/scores', 'POST', '{hỏng json');
  assert.strictEqual(r.status, 400);
  r = await req(port, '/api/scores?board=bad%20board!', 'GET');
  assert.strictEqual(r.status, 400);
  // không có gì được lưu
  assert.deepStrictEqual(JSON.parse((await get(port, 'normal')).body).top, []);
}));

test('scores: tên bị lọc ký tự điều khiển/thẻ, cắt 16 ký tự', withServer(async (port) => {
  const r = await post(port, {
    board: 'normal', name: '<b>Siêu Dài Tên Người Chơi</b>\u0000', wave: 3, score: 30,
  });
  const e = JSON.parse(r.body).top[0];
  assert.strictEqual(e.name.indexOf('<'), -1);
  assert.strictEqual(e.name.indexOf('>'), -1);
  assert.ok(e.name.length <= 16);
}));

test('scores: body quá lớn → 413', withServer(async (port) => {
  const big = JSON.stringify({ board: 'normal', name: 'x'.repeat(40000), wave: 1, score: 1 });
  const r = await req(port, '/api/scores', 'POST', big);
  assert.ok(r.status === 413 || r.status === 400, 'nhận ' + r.status);
}));

test('scores: method khác GET/POST → 405', withServer(async (port) => {
  const r = await req(port, '/api/scores', 'PUT', {});
  assert.strictEqual(r.status, 405);
  assert.match(r.headers.allow || '', /POST/);
}));
