/* =========================================================
 * TESTS — 📅 Daily: thử thách hằng ngày (seed theo ngày, kỷ lục riêng)
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

test('Daily: cùng ngày → cùng seed, khác ngày → khác seed', () => {
  const { Daily, Rng } = loadGame();
  const t1 = Daily.today();
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(t1.key), 'key phải dạng YYYY-MM-DD, được ' + t1.key);
  assert.ok(t1.seed > 0);
  // gọi lại vẫn y hệt trong ngày
  assert.deepStrictEqual(Daily.today(), t1);
  // ngày khác phải khác seed
  const d2 = Rng.dailySeed(new Date(Date.now() + 86400000));
  assert.notStrictEqual(d2.seed, t1.seed, 'ngày mai phải khác seed (nếu không thì trùng tình cờ, chạy lại)');
});

test('Daily: submit giữ kỷ lục TỐT NHẤT trong ngày + báo better đúng', () => {
  const { Daily } = loadGame();
  Daily.prune();
  const t = Daily.today();

  let r = Daily.submit(3, 100);
  assert.deepStrictEqual([r.wave, r.score, r.better], [3, 100, true], 'lần đầu là kỷ lục');
  r = Daily.submit(2, 900);          // wave THẤP hơn → không phải kỷ lục (giữ trận tốt nhất)
  assert.deepStrictEqual([r.wave, r.score, r.better], [3, 100, false]);
  r = Daily.submit(3, 900);          // cùng wave, điểm cao hơn → kỷ lục mới
  assert.deepStrictEqual([r.wave, r.score, r.better], [3, 900, true]);
  r = Daily.submit(1, 10);           // tệ hơn hẳn → không ghi đè
  assert.deepStrictEqual([r.wave, r.score, r.better], [3, 900, false]);
  r = Daily.submit(3, 900);          // y hệt → không "better"
  assert.strictEqual(r.better, false);

  const b = Daily.best(t.key);
  assert.strictEqual(b.wave, 3);
  assert.strictEqual(b.score, 900);
  // ngày không có dữ liệu → 0/0, không crash (so qua JSON: object tạo trong vm khác realm)
  const empty = Daily.best('2000-01-01');
  assert.strictEqual(JSON.stringify(empty), JSON.stringify({ wave: 0, score: 0 }));
});

test('Daily: prune chỉ giữ KEEP_DAYS ngày gần nhất', () => {
  const G = loadGame();
  const { Daily, Config } = G;
  const all = {};
  for (let i = 0; i < 10; i++) all['2026-01-' + String(i + 1).padStart(2, '0')] = { wave: i, score: i * 10 };
  G.localStorage.setItem('ss_dailyBest', JSON.stringify(all));
  Config.DAILY = { KEEP_DAYS: 4 };
  const dropped = Daily.prune();
  assert.strictEqual(dropped, 6, 'phải xoá 6 ngày cũ');
  const keys = Object.keys(JSON.parse(G.localStorage.getItem('ss_dailyBest'))).sort();
  assert.strictEqual(keys.length, 4);
  assert.strictEqual(keys[0], '2026-01-07', 'giữ lại các ngày GẦN NHẤT');
});

test('Daily: shareText có ngày + wave + điểm, không lỗi', () => {
  const { Daily } = loadGame();
  const s = Daily.shareText(7, 1234);
  assert.ok(s.includes(Daily.today().key));
  assert.ok(s.includes('Wave 7'));
  assert.ok(s.includes('1234'));
  assert.strictEqual(s.split('\n').length >= 2, true);
});
