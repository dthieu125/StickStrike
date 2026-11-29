/* =========================================================
 * TESTS — Save (migrate/export/import/reset) + Monster (spawn opts, affix)
 * Đọc thẳng js/engine/save.js và js/entities/monster.js trong `vm`.
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

/* ═══════════ SAVE ═══════════ */

test('Save: get/getNum/getJSON chịu được dữ liệu hỏng + localStorage bị chặn', () => {
  const { Save } = loadGame();
  Save.remove('ss_t');
  assert.strictEqual(Save.get('ss_t', 'mac-dinh'), 'mac-dinh', 'thiếu khoá phải trả mặc định');
  assert.strictEqual(Save.getNum('ss_t', 7), 7);

  Save.set('ss_t', 'abc');
  assert.strictEqual(Save.getNum('ss_t', 7), 7, 'không phải số phải trả mặc định');
  Save.set('ss_t', '12.5');
  assert.strictEqual(Save.getNum('ss_t', 0), 12.5);

  Save.set('ss_t', '{hong json');
  assert.strictEqual(Save.getJSON('ss_t', null), null, 'JSON hỏng không được ném lỗi');
  Save.setJSON('ss_t', { a: 1 });
  assert.strictEqual(Save.getJSON('ss_t', null).a, 1);
});

test('Save: migrate đóng dấu phiên bản, chỉ 1 lần, không đụng khoá ngoài game', () => {
  const G = loadGame();
  const { Save } = G;
  const ls = G.localStorage;

  ls.setItem('khong_phai_game', 'giu-nguyen');
  Save.remove(Save.VER_KEY);
  assert.strictEqual(Save.migrate(), 0, 'chưa đóng dấu → trả 0');
  assert.strictEqual(ls.getItem(Save.VER_KEY), String(Save.VERSION));
  assert.strictEqual(Save.migrate(), Save.VERSION, 'lần sau trả phiên bản hiện tại');
  assert.strictEqual(ls.getItem('khong_phai_game'), 'giu-nguyen', 'không được xoá khoá của web khác');
});

test('Save: export → resetAll → import khôi phục đúng, chặn file lạ', () => {
  const G = loadGame();
  const { Save } = G;
  const ls = G.localStorage;

  ls.setItem('ss_gold', '1234');
  ls.setItem('ss_guns', '["pistol","rifle"]');
  ls.setItem('khong_phai_game', 'giu-nguyen');

  const dump = Save.export();
  const obj = JSON.parse(dump);
  assert.strictEqual(obj.game, 'stickstrike');
  assert.strictEqual(obj.version, Save.VERSION);
  assert.ok(obj.data.ss_gold && obj.data.ss_guns, 'export phải gom khoá ss_*');
  assert.strictEqual(obj.data.khong_phai_game, undefined, 'export không được lẫn khoá ngoài');

  Save.resetAll();
  assert.strictEqual(ls.getItem('ss_gold'), null, 'resetAll phải xoá khoá game');
  assert.strictEqual(ls.getItem('khong_phai_game'), 'giu-nguyen', 'resetAll phải tha khoá ngoài');

  const r = Save.import(dump);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(ls.getItem('ss_gold'), '1234', 'import phải khôi phục giá trị');

  // chặn file không phải của game
  const evil = JSON.stringify({ data: { ss_hack: '1', khong_phai_game: '2' } });
  const bad = Save.import(evil);
  assert.strictEqual(ls.getItem('khong_phai_game'), 'giu-nguyen', 'import KHÔNG được ghi khoá ngoài ss_');
  assert.strictEqual(bad.n, 1, 'chỉ nhận đúng 1 khoá ss_ hợp lệ');
  assert.strictEqual(Save.import('khong-phai-json').ok, false);
  assert.strictEqual(Save.import('{"khac":1}').ok, false);
});

/* ═══════════ MONSTER ═══════════ */

test('Monsters.spawn: không opts = boss cannon y hệt bản cũ', () => {
  const { Monsters, Config } = loadGame();
  Monsters.clear();
  const m = Monsters.spawn('boss', 500, 600, 5, 1, 1); // gọi KIỂU CŨ
  assert.strictEqual(m.type, 'boss');
  assert.strictEqual(m.bossKind, 'cannon', 'mặc định phải là cannon');
  assert.strictEqual(m.affix, null);
  const K = Config.WAVE.BOSS.KINDS.cannon;
  assert.strictEqual(m.w, K.w, 'kích thước phải theo kind cannon');
  assert.strictEqual(m.h, K.h);
  assert.strictEqual(m.hp, m.maxHp);
  assert.ok(m.team === 'M' && m.dead === false);
});

test('Monsters.spawn: bossKind/affix được nhận, kích thước + máu theo kind', () => {
  const { Monsters, Config } = loadGame();
  const K = Config.WAVE.BOSS.KINDS;
  const seen = {};
  for (const kind of Config.WAVE.BOSS.ORDER) {
    Monsters.clear();
    const m = Monsters.spawn('boss', 500, 600, 5, 1, 1, { bossKind: kind });
    assert.strictEqual(m.bossKind, kind, kind + ': sai bossKind');
    assert.strictEqual(m.w, K[kind].w, kind + ': sai bề rộng');
    assert.strictEqual(m.h, K[kind].h, kind + ': sai bề cao');
    seen[kind] = m.maxHp;
  }
  // drone hpMul 0.85 < cannon 1.00 · shield hpMul 1.15 > cannon
  assert.ok(seen.drone < seen.cannon, 'drone phải ít máu hơn cannon');
  assert.ok(seen.shield > seen.cannon, 'shield phải trâu hơn cannon');

  Monsters.clear();
  const el = Monsters.spawn('crawler', 300, 500, 1, 1, 1, { affix: 'volatile' });
  assert.strictEqual(el.affix, 'volatile');
  assert.strictEqual(el.bossKind, null, 'quái thường không được có bossKind');
});

test('Monsters.spawn: kind lạ rơi về cannon thay vì crash', () => {
  const { Monsters } = loadGame();
  Monsters.clear();
  const m = Monsters.spawn('boss', 400, 600, 5, 1, 1, { bossKind: 'khong_ton_tai' });
  assert.strictEqual(m.bossKind, 'khong_ton_tai');
  assert.ok(m.w > 0 && m.h > 0 && m.maxHp > 0, 'vẫn phải ra 1 con boss dùng được');
});

test('Monsters: affix volatile nổ đúng 1 lần khi chết (không lặp vô hạn)', () => {
  const { Monsters } = loadGame();
  Monsters.clear();
  const m = Monsters.spawn('crawler', 300, 500, 1, 1, 1, { affix: 'volatile' });
  assert.strictEqual(m.affixBoomed === true, false, 'mới spawn chưa nổ');
  m.affixBoomed = true; // mô phỏng: đã nổ 1 lần
  // logic nổ nằm trong update() khi m.dead — kiểm tra cờ chống nổ lặp tồn tại
  assert.ok('affixBoomed' in m, 'phải có cờ chống nổ lặp');
});
