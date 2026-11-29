/* =========================================================
 * TESTS — 💾 RunSave: checkpoint trận SINH TỒN (TIẾP TỤC)
 * Lưu ý dữ liệu save: hỏng/xoá nửa vời KHÔNG được làm crash hay làm
 * người chơi mất tiến trình vĩnh viễn (vàng ở ss_gold là save khác).
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

const FILES = [
  'js/engine/rng.js',
  'js/config.js',
  'js/engine/save.js',
  'js/weapons/weapons.js',
  'js/game/runsave.js',
];

/* dựng tối thiểu những global mà RunSave._payload() đọc */
function harness() {
  const G = loadGame(FILES);
  const { RunSave, Weapons } = G;
  const mags = Weapons.list.map(() => 0);
  const spare = Weapons.list.map(() => 0);
  const owned = new Set(['pistol']);
  const p = { hp: 80, maxHp: 100, money: 250, wi: 0, mags, spare, owned };
  // ⚠️ phải gán TRONG context vm (setGlobal) — RunSave đọc global trần
  G.setGlobal('Player', { obj: p, list: [p] });
  G.setGlobal('Game', { _waveMap: 'deck' });
  G.setGlobal('Wave', {
    seed: 424242, num: 3, score: 999, kills: 7, nodeType: null,
    lastRest: false, bossCleared: false, mods: { dmg: 0.25 }, over: false,
  });
  return { G, RunSave, Weapons, p };
}

test('RunSave: save() ghi checkpoint, load()/has()/label() đọc lại được', () => {
  const { G, RunSave, Weapons, p } = harness();
  p.owned.add('rifle');
  const ri = Weapons.list.findIndex((w) => w.id === 'rifle');
  p.mags[ri] = 21; p.spare[ri] = 60; p.wi = ri;

  assert.strictEqual(RunSave.has(), false, 'chưa lưu thì chưa có');
  assert.strictEqual(RunSave.save(), true);

  const d = RunSave.load();
  assert.ok(d, 'load() phải có dữ liệu');
  assert.strictEqual(d.seed, 424242);
  assert.strictEqual(d.num, 3);
  assert.strictEqual(d.score, 999);
  assert.strictEqual(d.hp, 80);
  assert.strictEqual(d.money, 250);
  assert.strictEqual(d.wi, ri);
  const rifle = d.weapons.find((x) => x.id === 'rifle');
  assert.ok(rifle, 'phải lưu khẩu rifle');
  assert.strictEqual(rifle.mag, 21);
  assert.strictEqual(rifle.spare, 60);
  assert.ok(RunSave.label().indexOf('Wave 3') === 0, 'label: ' + RunSave.label());
});

test('RunSave: không lưu khi đã gục hoặc trận đã kết thúc', () => {
  const { RunSave, p } = harness();
  RunSave.clear();
  p.hp = 0;
  assert.strictEqual(RunSave.save(), false, 'máu 0 thì không lưu');
  p.hp = 50;
  // Wave.over = true
  const G2 = harness();
  G2.G.Wave.over = true;
  assert.strictEqual(G2.RunSave.save(), false, 'trận over thì không lưu');
});

test('RunSave: dữ liệu hỏng bị từ chối, không crash', () => {
  const { G, RunSave } = harness();
  const ls = G.localStorage;
  for (const bad of ['', 'null', '{', '{"v":1}', '{"seed":"x","num":1}', '{"seed":1}', '[]', '123']) {
    ls.setItem('ss_run', bad);
    assert.strictEqual(RunSave.load(), null, 'dữ liệu hỏng "' + bad + '" phải bị từ chối');
    assert.strictEqual(RunSave.has(), false);
  }
  // num = 0 vẫn là checkpoint HỢP LỆ (dọn wave đầu tiên)
  ls.setItem('ss_run', JSON.stringify({ seed: 5, num: 0, score: 10 }));
  assert.ok(RunSave.load(), 'num 0 là hợp lệ');
});

test('RunSave: restore() chuẩn hoá map lạ về deck, giữ nguyên phần còn lại', () => {
  const { G, RunSave } = harness();
  const ls = G.localStorage;
  ls.setItem('ss_run', JSON.stringify({
    seed: 77, num: 4, score: 500, kills: 3, map: 'khong_ton_tai',
    mods: { rate: 0.5 }, weapons: [{ id: 'smg', mag: 5, spare: -1 }], wi: 2, hp: 40,
  }));
  const r = RunSave.restore();
  assert.strictEqual(r.map, 'deck', 'map lạ phải rơi về deck');
  assert.strictEqual(r.seed, 77);
  assert.strictEqual(r.num, 4);
  assert.strictEqual(r.hp, 40);
  assert.strictEqual(r.mods.rate, 0.5);
  assert.strictEqual(r.weapons[0].spare, -1, 'spare -1 = vô hạn (giữ nguyên)');
});

test('RunSave: clear() xoá checkpoint', () => {
  const { RunSave } = harness();
  RunSave.save();
  assert.strictEqual(RunSave.has(), true);
  RunSave.clear();
  assert.strictEqual(RunSave.has(), false);
  assert.strictEqual(RunSave.label(), '');
});
