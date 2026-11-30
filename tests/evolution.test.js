/* =========================================================
 * TESTS — C4: tiến hóa súng cấp 10 + perk đầu run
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
  'js/weapons/gunup.js',
  'js/game/runperk.js',
];

test('GunUp: chưa cấp 10 thì KHÔNG chọn được tiến hóa', () => {
  const G = loadGame(FILES);
  const GU = G.GunUp;
  GU.lv.shotgun = 9;
  assert.strictEqual(GU.chooseEvo('shotgun', 'dragon'), false);
  assert.strictEqual(GU.evoOf('shotgun'), null);
  assert.strictEqual(GU.stats(G.Weapons.list.find((w) => w.id === 'shotgun')).evo, undefined);
});

test('GunUp: shotgun cấp 10 — ĐẠN CHÁY và ĐẠN CHÙM XUYÊN', () => {
  const G = loadGame(FILES);
  const GU = G.GunUp;
  const w = G.Weapons.list.find((x) => x.id === 'shotgun');
  GU.lv.shotgun = 10;

  assert.ok(GU.chooseEvo('shotgun', 'dragon'), 'chọn được ĐẠN CHÁY');
  const dragon = GU.stats(w);
  assert.strictEqual(dragon.evo, 'dragon');
  assert.ok(dragon.ignite > 0, 'phải có sát thương thiêu đốt mỗi giây');

  assert.ok(GU.chooseEvo('shotgun', 'flechette'), 'đổi được sang ĐẠN CHÙM');
  const fl = GU.stats(w);
  assert.strictEqual(fl.evo, 'flechette');
  assert.strictEqual(fl.pellets, GU.stats(w).pellets, 'ổn định');
  assert.ok(fl.pellets >= w.pellets + 3, 'perk cũ +1, tiến hóa +2 viên');
  assert.strictEqual(fl.pierceBase, 2);
  assert.ok(fl.spread < w.spread);
});

test('GunUp: rail SÉT XÍCH / QUÁ TẢI và plasma HỐ ĐEN / NOVA', () => {
  const G = loadGame(FILES);
  const GU = G.GunUp;
  const rail = G.Weapons.list.find((x) => x.id === 'rail');
  const plasma = G.Weapons.list.find((x) => x.id === 'plasma');

  GU.lv.rail = 10;
  assert.ok(GU.chooseEvo('rail', 'storm'));
  const chain = GU.stats(rail).chain;
  assert.strictEqual(chain.n, 2);
  assert.strictEqual(chain.radius, 240);
  assert.strictEqual(chain.mul, 0.6);
  assert.ok(GU.chooseEvo('rail', 'overload'));
  const over = GU.stats(rail);
  assert.ok(over.pierceBase >= 2);
  assert.ok(over.damage > rail.damage * 1.2);

  GU.lv.plasma = 10;
  assert.ok(GU.chooseEvo('plasma', 'singularity'));
  assert.ok(GU.stats(plasma).pull, 'hố đen phải bật cờ hút');
  assert.ok(GU.chooseEvo('plasma', 'nova'));
  const nova = GU.stats(plasma);
  assert.ok(nova.explodeRadius > plasma.explodeRadius * 1.5);
});

test('GunUp: tiến hóa lưu vào ss_gunEvo và nạp lại đúng', () => {
  const G = loadGame(FILES);
  const GU = G.GunUp;
  GU.lv.rail = 10;
  assert.ok(GU.chooseEvo('rail', 'storm'));
  const raw = G._store.get('ss_gunEvo');
  assert.ok(raw && raw.indexOf('storm') !== -1);

  GU.evo = {};
  GU.load();
  assert.strictEqual(GU.evoOf('rail'), 'storm');
});

test('GunUp: id tiến hóa lạ bị từ chối', () => {
  const G = loadGame(FILES);
  const GU = G.GunUp;
  GU.lv.shotgun = 10;
  assert.strictEqual(GU.chooseEvo('shotgun', 'khong-ton-tai'), false);
  assert.strictEqual(GU.chooseEvo('pistol', 'dragon'), false, 'khẩu chưa có tiến hóa');
});

test('RunPerk: run mới mở đúng 3 lựa chọn, chọn DASH KÉP cho MỌI người', () => {
  const G = loadGame(FILES);
  const p1 = { dashMax: 1, dashCharge: 1 };
  const p2 = { dashMax: 1, dashCharge: 1 };
  G.setGlobal('Player', { list: [p1, p2], obj: p1 });

  const R = G.RunPerk;
  R.start();
  assert.strictEqual(R.offers.length, 3);
  assert.strictEqual(R.picked, null);
  assert.ok(R.choose(0));
  assert.strictEqual(R.offers, null);
  assert.strictEqual(R.picked, 'dash2');
  assert.strictEqual(p1.perk, 'dash2');
  assert.strictEqual(p2.perk, 'dash2');
  assert.strictEqual(p1.dashMax, 2);
  assert.strictEqual(p1.dashCharge, 2);
});

test('RunPerk: HÚT MÁU / ĐẠN NẢY và TIẾP TỤC áp lại perk đã lưu', () => {
  const G = loadGame(FILES);
  const p = { dashMax: 1, dashCharge: 1 };
  G.setGlobal('Player', { list: [p], obj: p });
  const R = G.RunPerk;

  R.start();
  R.choose(1);
  assert.strictEqual(p.perk, 'leech');

  R.start(); // run mới → bốc lại
  R.choose(2);
  assert.strictEqual(p.perk, 'bounce');
  assert.strictEqual(p.dashMax, 1);

  R.start('leech'); // 💾 checkpoint TIẾP TỤC
  assert.strictEqual(R.offers, null);
  assert.strictEqual(R.picked, 'leech');
  assert.strictEqual(p.perk, 'leech');
});
