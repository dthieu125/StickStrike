/* =========================================================
 * TESTS — C5: đồ trang trí (cosmetic) + nhiệm vụ ngày
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

const FILES = [
  'js/engine/rng.js',
  'js/config.js',
  'js/engine/save.js',
  'js/entities/stickman.js',
  'js/game/cosmetics.js',
  'js/game/dailies.js',
];

/* ví vàng giả — chỉ cần balance/spend/add như Market thật */
function fakeGold(G, start) {
  const g = {
    balance: start || 0,
    add(n) { this.balance += n; },
    spend(n) { if (this.balance < n) return false; this.balance -= n; return true; },
  };
  G.setGlobal('Gold', g);
  return g;
}

test('Cosmetics: 12 món đủ 5 nhóm, mỗi món có id duy nhất', () => {
  const G = loadGame(FILES);
  const C = G.Cosmetics;
  assert.strictEqual(C.LIST.length, 12);
  const ids = new Set(C.LIST.map((x) => x.id));
  assert.strictEqual(ids.size, 12, 'id không trùng');
  for (const cat of C.CATS) {
    assert.ok(C.LIST.some((x) => x.cat === cat), 'phải có món nhóm ' + cat);
  }
});

test('Cosmetics: mua trừ vàng, tự mặc, lưu qua load()', () => {
  const G = loadGame(FILES);
  const C = G.Cosmetics;
  const gold = fakeGold(G, 1000);
  const d = C.def('trail_fire');

  assert.strictEqual(C.buy('trail_fire'), true);
  assert.strictEqual(gold.balance, 1000 - d.price);
  assert.strictEqual(C.owned('trail_fire'), true);
  assert.strictEqual(C.equippedId('trail'), 'trail_fire');

  // nạp lại từ localStorage: vẫn còn món + đang mặc
  C.state = { owned: {}, equipped: { trail: null, flash: null, death: null, hat: null, skin: null } };
  C.load();
  assert.strictEqual(C.owned('trail_fire'), true);
  assert.strictEqual(C.equippedId('trail'), 'trail_fire');
});

test('Cosmetics: thiếu vàng / mua lại / mặc đồ chưa mua đều bị chặn', () => {
  const G = loadGame(FILES);
  const C = G.Cosmetics;
  const gold = fakeGold(G, 10);

  assert.strictEqual(C.buy('hat_crown'), false, 'thiếu vàng → không mua');
  assert.strictEqual(C.owned('hat_crown'), false);

  gold.balance = 5000;
  assert.strictEqual(C.buy('hat_crown'), true);
  const after = gold.balance;
  assert.strictEqual(C.buy('hat_crown'), false, 'đã có → không trừ vàng lần 2');
  assert.strictEqual(gold.balance, after);

  assert.strictEqual(C.equip('hat_halo'), false, 'chưa mua → không mặc được');
  assert.strictEqual(C.equip('hat_crown'), true);
  assert.strictEqual(C.unequip('hat'), true);
  assert.strictEqual(C.equippedId('hat'), null);
});

test('Cosmetics: worn() gói đủ dữ liệu trần cho vẽ + mạng, apply() gắn lên player', () => {
  const G = loadGame(FILES);
  const C = G.Cosmetics;
  fakeGold(G, 5000);
  C.buy('hat_horns');
  C.buy('skin_neon');
  C.buy('flash_toxic');

  const w = C.worn();
  assert.strictEqual(w.hat, 'horns');
  assert.strictEqual(w.skin, 'skin_neon');
  assert.deepStrictEqual(w.skinPal, C.def('skin_neon').palette);
  assert.strictEqual(w.flashCol.length, 3);

  const p = { idx: 0, hat: 'cap', color: '#fff' };
  C.apply(p);
  assert.strictEqual(p.hat, 'horns');
  assert.deepStrictEqual(p.cos.skinPal, C.def('skin_neon').palette);

  C.applyCos(p, null); // đồng đội không mặc gì → về mũ mặc định
  assert.strictEqual(p.hat, G.Config.PLAYER.HAT);
  assert.strictEqual(p.cos, null);
});

test('Cosmetics: sát thương chết/killFx không lỗi khi không mặc đồ', () => {
  const G = loadGame(FILES);
  const C = G.Cosmetics;
  const m = { x: 10, y: 10, w: 20, h: 30, type: 'crawler' };
  assert.doesNotThrow(() => C.killFx(m, null));
  assert.doesNotThrow(() => C.killFx(m, {})); // owner không có .cos
});

test('Dailies: bốc đúng 3 nhiệm vụ KHÁC NHAU, tất định theo ngày', () => {
  const G = loadGame(FILES);
  const D = G.Dailies;
  D.load();
  assert.strictEqual(D.state.list.length, 3);
  assert.strictEqual(new Set(D.state.list.map((m) => m.id)).size, 3);

  const first = D.state.list.map((m) => m.id).join(',');
  D.state = null;
  D.load();
  assert.strictEqual(D.state.list.map((m) => m.id).join(','), first, 'cùng ngày → cùng bộ');
});

test('Dailies: cộng tiến độ, chặn ở target, xong thì báo done', () => {
  const G = loadGame(FILES);
  const D = G.Dailies;
  D.load();
  const m = D.state.list[0];
  const metric = D.poolDef(m.id).metric;
  m.p = 0; m.done = false; m.claimed = false;
  D.progress(metric, 5);
  assert.strictEqual(m.p, 5);
  D.progress(metric, 99999);
  assert.strictEqual(m.p, m.target, 'không vượt target');
  assert.strictEqual(m.done, true);
});

test('Dailies: nhận thưởng đúng 1 lần, cộng vàng qua Gold.add', () => {
  const G = loadGame(FILES);
  const D = G.Dailies;
  const gold = fakeGold(G, 0);
  D.load();
  const m = D.state.list[1];
  assert.strictEqual(D.claim(m.id), 0, 'chưa xong → không nhận');
  m.p = m.target; m.done = true;
  const got = D.claim(m.id);
  assert.strictEqual(got, m.reward);
  assert.strictEqual(gold.balance, m.reward);
  assert.strictEqual(D.claim(m.id), 0, 'nhận lần 2 → 0');
  assert.strictEqual(gold.balance, m.reward);
});

test('Dailies: sang ngày mới thì progress() tự đổi bộ nhiệm vụ', () => {
  const G = loadGame(FILES);
  const D = G.Dailies;
  D.load();
  D.state.day = '2000-01-01';
  D.state.list[0].p = 1;
  D.progress('kills', 1); // gọi trong ngày mới → load() thay state
  assert.strictEqual(D.state.day, D.day());
  assert.notStrictEqual(D.state.day, '2000-01-01');
});

test('Co-op: host nhận cos của bạn 2 qua applyRemoteInput', () => {
  const G = loadGame(FILES.concat(['js/net/net.js']));
  const N = G.Net;
  N.remoteInp = { _pressed: {}, _prev: {}, _down: {}, mouse: {} };
  const p2 = { hat: 'cap' };
  G.setGlobal('Player', { list: [{}, p2] });

  const cos = {
    trail: 'trail_ice', trailCol: ['#7dd3fc'], flash: null, flashCol: null,
    death: null, deathMode: null, deathCol: null, hat: 'halo', skin: null, skinPal: null,
  };
  N.applyRemoteInput({ a: {}, mx: 1, my: 2, cos });
  assert.deepStrictEqual(p2.cos, cos);
  assert.strictEqual(p2.hat, 'halo');
});

