/* =========================================================
 * TESTS — Level: nạp tilemap, nới map theo khung nhìn, map vòng tròn
 * Đọc thẳng js/world/*.js trong `vm` (canvas giả, không cần trình duyệt).
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

test('Level: map vòng tròn — wrapDx chọn hướng NGẮN NHẤT', () => {
  const { Level, Maps, Config } = loadGame();
  Level.load(Maps.deck, 1280); // nới map theo khung nhìn 1280

  assert.ok(Level.pxW >= 1280, 'map phải rộng ít nhất bằng khung nhìn');
  assert.strictEqual(Level.rows, Level.baseRows, 'đắp cột không được đổi số hàng');
  for (const r of Level.tiles) assert.strictEqual(r.length, Level.cols);
  // khung nhìn RẤT rộng → phải đắp thêm cột so với map gốc
  Level.refit(4000);
  assert.ok(Level.cols > Level.baseCols, 'khung nhìn rất rộng → phải đắp thêm cột');
  assert.ok(Level.pxW >= 4000 + (Config.VIEW.SIDE_ROOM || 0) - Level.T,
    'map phải đủ rộng cho khung nhìn + SIDE_ROOM (sai số 1 ô)');
  Level.refit(1280);

  const W = Level.pxW;
  assert.strictEqual(Level.wrapDx(10), 10);
  assert.strictEqual(Level.wrapDx(-10), -10);
  assert.strictEqual(Level.wrapDx(W + 10), 10, 'vượt biên phải → về trái');
  assert.strictEqual(Level.wrapDx(-W - 10), -10, 'vượt biên trái → về phải');
  // đi ngược lại mới gần hơn → wrap thành số âm
  assert.strictEqual(Level.wrapDx(W / 2 + 10), -W / 2 + 10);
  for (const d of [0, 100, -100, W - 1, -W + 1, W * 2, -W * 3, 1234.5]) {
    assert.ok(Math.abs(Level.wrapDx(d)) <= W / 2, 'wrapDx(' + d + ') vượt phạm vi');
  }
  // ⚠️ bội số CHÍNH XÁC của W rơi về 0 → rơi đúng chỗ (không kẹp vô hạn)
  assert.strictEqual(Level.wrapDx(W), 0, 'đi đúng 1 vòng = 0');
  assert.strictEqual(Level.wrapDx(-W), 0, 'đi đúng 1 vòng ngược = 0');
  assert.strictEqual(Level.wrapDx(W * 3), 0, 'đi đúng 3 vòng = 0');
  // lệch 1 chút khỏi 1 vòng vẫn về đúng phía ngắn
  assert.strictEqual(Level.wrapDx(W * 3 + 10), 10);
  assert.strictEqual(Level.wrapDx(W * 3 - 10), -10);
});

test('Level: tileAt vòng mép + hàng ngoài biên an toàn', () => {
  const { Level, Maps } = loadGame();
  Level.load(Maps.deck, 0); // không nới
  const cols = Level.cols;

  // cột vòng qua mép: -1 === cột cuối, cols === cột 0
  assert.strictEqual(Level.tileAt(-1, 2), Level.tileAt(cols - 1, 2));
  assert.strictEqual(Level.tileAt(cols, 2), Level.tileAt(0, 2));
  assert.strictEqual(Level.tileAt(cols * 3 + 5, 2), Level.tileAt(5, 2));
  // trên nóc map = tường (không thì rơi tự do) · dưới đáy = rỗng
  assert.strictEqual(Level.tileAt(0, -1), '#');
  assert.strictEqual(Level.tileAt(0, Level.rows), '.');
  assert.strictEqual(Level.isSolid('#'), true);
  assert.strictEqual(Level.isSolid('-'), false, 'bậc thềm 1 chiều KHÔNG phải tường đặc');
  assert.strictEqual(Level.isOneWay('-'), true);
});

test('Level: refit trả dx đúng để main.js dời thế giới, spawn bám theo', () => {
  const { Level, Maps } = loadGame();
  Level.load(Maps.deck, 1280);
  const spawnX = Level.spawn.x;
  const padL = Level.padL;

  const dx = Level.refit(2000); // khung nhìn rộng hơn → đắp thêm bên trái
  assert.strictEqual(dx, Level.padL - padL, 'dx phải bằng chênh lệch phần đắp trái');
  assert.ok(Level.padL >= padL, 'khung nhìn rộng hơn không được bớt cột');
  assert.strictEqual(Level.spawn.x, spawnX + dx, 'spawn phải dời đúng dx');

  const dx2 = Level.refit(1280); // thu hẹp lại
  assert.strictEqual(dx2, Level.padL - (padL + dx), 'thu hẹp cũng phải trả dx đúng');
  assert.strictEqual(Level.spawn.x, spawnX, 'về khung nhìn cũ → spawn về chỗ cũ');
});

test('Level: nền sao dùng Rng.mulberry32 (không còn gọi hàm trần đã xoá)', () => {
  const { Level, Maps } = loadGame();
  Level.load(Maps.deck, 1280);
  const G = loadGame();
  const ctx = G.document.createElement('canvas').getContext('2d');
  // vẽ nền 2 lớp sao: đây chính là chỗ từng ném "mulberry32 is not defined"
  assert.doesNotThrow(() => G.Level.drawBackground(ctx, 1280, 720, 1.5),
    'drawBackground phải chạy được — mulberry32 đã chuyển sang Rng.mulberry32');
});

test('Toàn bộ js/: không gọi hàm trần mulberry32 (chỉ Rng.mulberry32)', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const ROOT = path.resolve(__dirname, '..');
  const bad = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!e.name.endsWith('.js')) continue;
      const src = fs.readFileSync(p, 'utf8');
      src.split('\n').forEach((line, i) => {
        // bỏ comment rồi mới soi
        const code = line.replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, '');
        if (/(?<![.\w])mulberry32\s*\(/.test(code)
          && !/function\s+mulberry32/.test(code)
          && !/^\s*mulberry32\s*\(/.test(code)) {   // bỏ qua ĐỊNH NGHĨA method trong object
          bad.push(path.relative(ROOT, p) + ':' + (i + 1) + ' → ' + line.trim());
        }
      });
    }
  };
  walk(path.join(ROOT, 'js'));
  assert.deepStrictEqual(bad, [], 'phải dùng Rng.mulberry32, không gọi trần:\n' + bad.join('\n'));
});

test('Level: dòng ngắn trong mapDef được đắp cho đủ (không crash khi tileAt)', () => {
  const { Level } = loadGame();
  // map cố tình lệch độ dài: hàng 2 ngắn hơn hàng 1
  Level.load({ id: 'test', name: 'test', rows: ['#####', '#...#', '#.#', '##P##'] }, 0);
  assert.strictEqual(Level.baseCols, 5, 'phải lấy độ dài hàng DÀI NHẤT');
  for (const r of Level.baseTiles) assert.strictEqual(r.length, 5, 'mọi hàng phải đủ 5 cột');
  assert.strictEqual(Level.tileAt(3, 2), '.', 'ô thiếu phải thành rỗng, không undefined');
  // spawn lấy từ ký tự 'P'
  assert.strictEqual(Level.baseSpawn.x, 2 * Level.T);
  assert.strictEqual(Level.baseSpawn.y, 3 * Level.T);
});
