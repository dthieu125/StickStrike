/* =========================================================
 * TESTS — 🐲 RAID BOSS 2 NGƯỜI (tính năng 7)
 *
 * Kiểm tra: khởi động/đếm ngược, 2 khiên phải sập trong 8s,
 * lõi mở 4s mới ăn sát thương, hết giờ đồng bộ thì khiên hồi,
 * cả 2 gục = thua, một người gục thì hồi sinh, thắng lưu top 5.
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

const FILES = ['js/engine/rng.js', 'js/config.js', 'js/engine/save.js', 'js/game/raid.js'];

function harness() {
  const G = loadGame(FILES);
  const registered = [];
  G.setGlobal('Combatants', {
    register(c) { if (registered.indexOf(c) === -1) registered.push(c); },
    unregister(c) { const i = registered.indexOf(c); if (i !== -1) registered.splice(i, 1); },
  });
  G.setGlobal('Particles', { sparks() {}, text() {}, poof() {} });
  G.setGlobal('AudioFX', { _tone() {} });
  G.setGlobal('Camera', { addShake() {} });
  G.setGlobal('showToast', () => {});
  G.setGlobal('Level', {
    T: 32, pxW: 2048, pxH: 768,
    spawn: { x: 300, y: 652 },
    wrapDx: (d) => d,
  });
  const players = [
    { idx: 0, x: 300, y: 652, w: 20, h: 50, hp: 100, maxHp: 100, dead: false, iframe: 0, takeDamage(d) { this.hp -= d; if (this.hp <= 0) { this.hp = 0; this.dead = true; } } },
    { idx: 1, x: 346, y: 652, w: 20, h: 50, hp: 100, maxHp: 100, dead: false, iframe: 0, takeDamage(d) { this.hp -= d; if (this.hp <= 0) { this.hp = 0; this.dead = true; } } },
  ];
  G.setGlobal('Player', { list: players, obj: players[0] });
  const spawned = [];
  G.setGlobal('Monsters', {
    spawn(type, x, y) { const m = { type, x, y, dead: false }; spawned.push(m); return m; },
    clear() { spawned.length = 0; },
  });
  return { G, R: G.Raid, players, registered, spawned };
}

function startActive(h) {
  h.R.start({});
  h.R.update(h.G.Config.RAID.COUNTDOWN + 0.1);
  return h;
}

test('raid: start dựng boss + 2 khiên, đếm ngược rồi mới kích hoạt', () => {
  const h = harness();
  const { G, R, registered } = h;
  R.start({});
  assert.strictEqual(R.state, 'countdown');
  assert.ok(R.boss && R.boss.hp === G.Config.RAID.BOSS_HP);
  assert.strictEqual(R.shields.length, 2);
  assert.strictEqual(registered.length, 0, 'đang đếm ngược chưa cho bắn');
  R.update(G.Config.RAID.COUNTDOWN + 0.1);
  assert.strictEqual(R.state, 'active');
  assert.strictEqual(registered.length, 2, '2 khiên vào danh sách bắn trúng');
  assert.strictEqual(R.timer, 0);
});

test('raid: sập 1 khiên mở đồng hồ 8s; sập khiên 2 trong hạn → lõi mở 4s', () => {
  const h = startActive(harness());
  const { G, R, registered } = h;
  const [a, b] = R.shields;

  assert.strictEqual(a.hit(G.Config.RAID.SHIELD_HP + 10), G.Config.RAID.SHIELD_HP + 10);
  assert.ok(a.dead, 'khiên 1 sập');
  assert.strictEqual(R.syncPending, true);
  assert.ok(Math.abs(R.syncT - G.Config.RAID.SYNC) < 1e-9);
  assert.strictEqual(R.coreOpen, false, 'chưa đủ 2 khiên');
  assert.strictEqual(registered.indexOf(R.boss), -1, 'thân boss chưa ăn đạn');

  b.hit(G.Config.RAID.SHIELD_HP);
  assert.ok(b.dead);
  assert.strictEqual(R.coreOpen, true, '2 khiên sập trong 8s → lõi mở');
  assert.ok(Math.abs(R.coreT - G.Config.RAID.OPEN) < 1e-9);
  assert.notStrictEqual(registered.indexOf(R.boss), -1, 'lõi mở mới cho bắn thân boss');

  const hp0 = R.boss.hp;
  assert.strictEqual(R.boss.hit(50), 50);
  assert.strictEqual(R.boss.hp, hp0 - 50);
});

test('raid: lõi đóng sau 4s → 2 khiên hồi đầy và đăng ký lại', () => {
  const h = startActive(harness());
  const { G, R, registered } = h;
  R.shields[0].hit(G.Config.RAID.SHIELD_HP);
  R.shields[1].hit(G.Config.RAID.SHIELD_HP);
  R.update(G.Config.RAID.OPEN + 0.1);
  assert.strictEqual(R.coreOpen, false);
  assert.strictEqual(R.shields.every((s) => !s.dead && s.hp === s.maxHp), true);
  assert.strictEqual(registered.length, 2, '2 khiên trở lại danh sách bắn');
  assert.strictEqual(registered.indexOf(R.boss), -1);
});

test('raid: quá 8s chưa sập khiên 2 → khiên hồi, không mở lõi', () => {
  const h = startActive(harness());
  const { G, R } = h;
  R.shields[0].hit(G.Config.RAID.SHIELD_HP);
  R.update(G.Config.RAID.SYNC + 0.1);
  assert.strictEqual(R.coreOpen, false);
  assert.strictEqual(R.syncPending, false);
  assert.strictEqual(R.shields.every((s) => !s.dead && s.hp === s.maxHp), true);
});

test('raid: cả 2 gục = thua; một người gục thì hồi sinh sau 5s', () => {
  const h = startActive(harness());
  const { G, R, players } = h;
  players[0].hp = 0; players[0].dead = true;
  R.update(0.1);
  assert.strictEqual(R.state, 'active', 'còn đồng đội sống thì chưa thua');
  assert.strictEqual(players[0].raidDown, true);
  assert.ok(players[0].raidRespawnT > 0);
  R.update(G.Config.RAID.RESPAWN + 0.2);
  assert.strictEqual(players[0].dead, false, 'hồi sinh sau 5s');
  assert.ok(players[0].hp > 0);

  players[0].hp = 0; players[0].dead = true;
  players[1].hp = 0; players[1].dead = true;
  R.update(0.1);
  assert.strictEqual(R.state, 'lost');
  assert.strictEqual(R.result.won, false);
  assert.strictEqual(R.result.time, null);
});

test('raid: hạ boss lưu thời gian vào top 5 nhanh nhất', () => {
  const h = startActive(harness());
  const { G, R } = h;
  R.timer = 42.5;
  R.shields[0].hit(G.Config.RAID.SHIELD_HP);
  R.shields[1].hit(G.Config.RAID.SHIELD_HP);
  R.boss.hit(R.boss.hp);
  assert.strictEqual(R.state, 'won');
  assert.strictEqual(R.result.won, true);
  assert.ok(Math.abs(R.result.time - 42.5) < 1e-9);
  assert.strictEqual(R.result.rank, 1);
  assert.strictEqual(R.result.isRecord, true);
  assert.deepStrictEqual(R.load(), [42.5]);

  /* bảng chỉ giữ 5 thời gian nhanh nhất, sắp xếp tăng dần */
  for (const t of [60, 40, 50, 30, 70]) R.record(t);
  assert.deepStrictEqual(R.load(), [30, 40, 42.5, 50, 60]);
  assert.strictEqual(R.best(), 30);
});
