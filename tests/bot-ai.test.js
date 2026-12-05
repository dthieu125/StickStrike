/* =========================================================
 * TEST — Bot AI (tuần tra, dò tường, dash, lựu đạn, tìm mục tiêu)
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
  'js/world/maps.js',
  'js/world/level.js',
  'js/game/combatants.js',
  'js/entities/monster.js',
  'js/entities/bot.js',
];

function setup() {
  const G = loadGame(FILES);
  const level = G.Level;
  level.pxW = 2000; level.pxH = 720; level.T = 32;
  level.wrapDx = (dx) => dx;
  level.gravityAt = () => 1;
  level.isSolid = () => false;
  level.tileAt = () => '.';
  level.blocksShotAt = () => false;

  G.setGlobal('Physics', {
    moveAndCollide(e, lvl, dt) {
      e.x += (e.vx || 0) * dt;
      e.y += (e.vy || 0) * dt;
      e.onGround = true;
    },
  });
  G.setGlobal('Particles', { sparks() {}, smoke() {}, shell() {}, poof() {}, text() {} });
  const fx = { dash: 0, shot: 0 };
  G.setGlobal('AudioFX', { shot() { fx.shot++; }, dash() { fx.dash++; }, _tone() {} });
  const bullets = {
    tracers: [],
    fireHitscan() { this.fired = (this.fired || 0) + 1; },
    throwGrenade(...a) { this.grenadeArgs = a; },
    explode() {},
  };
  G.setGlobal('Bullets', bullets);
  G.setGlobal('Wave', { state: 'active', event: null, onMonsterKilled() {} });
  return { G, level, fx, bullets };
}

function spawnBot(G) {
  const b = G.Bots.spawn('A', 200, 300, 'pistol', '#ff0000');
  b.pers = G.Bots.PERSONALITIES.normal;
  b.onGround = true;
  return b;
}

test('_newRoam luôn nằm trong biên map', () => {
  const { G } = setup();
  G.Level.pxW = 1000;
  const b = spawnBot(G);
  for (let i = 0; i < 200; i++) {
    G.Bots._newRoam(b);
    assert.ok(b.roamX >= 100 && b.roamX <= 900, 'roamX lọt biên: ' + b.roamX);
  }
});

test('_wallAhead: tường thấp ≤2 ô nhảy được, tường cao thì không', () => {
  const { G } = setup();
  const b = spawnBot(G);
  // chân ở hàng 4, dò cột 5
  b.x = 140; b.y = 100;
  const solids = new Set(['5:4', '5:3']);
  G.Level.tileAt = (col, row) => (solids.has(col + ':' + row) ? '#' : '.');
  G.Level.isSolid = (ch) => ch === '#';
  const low = G.Bots._wallAhead(b, 1);
  assert.strictEqual(low.blocked, true);
  assert.strictEqual(low.h, 2);
  assert.strictEqual(low.clear, true);

  for (let r = -5; r <= 4; r++) solids.add('5:' + r); // tường cao kịch trần
  const high = G.Bots._wallAhead(b, 1);
  assert.strictEqual(high.h, 8);
  assert.strictEqual(high.clear, false);
});

test('_tryDash chỉ chạy khi độ khó cho phép + còn hồi chiêu', () => {
  const { G, fx } = setup();
  const b = spawnBot(G);
  b.dashCd = 0;
  G.Config.AI.tactics = () => ({ dash: 1, grenade: false, alt: false });
  assert.strictEqual(G.Bots._tryDash(b, -1), true);
  assert.strictEqual(b.dashDir, -1);
  assert.strictEqual(b.dashT, G.Config.DASH.TIME);
  assert.strictEqual(b.dashCd, G.Config.DASH.CD);
  assert.strictEqual(b.iframe, G.Config.DASH.IFRAME);
  assert.strictEqual(fx.dash, 1);

  b.dashCd = 1; // đang hồi
  assert.strictEqual(G.Bots._tryDash(b, 1), false);
  b.dashCd = 0;
  G.Config.AI.tactics = () => ({ dash: 0, grenade: false, alt: false });
  assert.strictEqual(G.Bots._tryDash(b, 1), false, 'DỄ không dash');
});

test('_tryGrenade ném đúng mục tiêu trong tầm', () => {
  const { G, bullets } = setup();
  const b = spawnBot(G);
  b.grenCd = 0;
  G.Config.AI.tactics = () => ({ dash: 0, grenade: true, alt: false });
  G.Config.AI.GRENADE.CHANCE = 1;
  G.Combatants.canSee = () => true;
  const target = { x: b.x + 300, y: b.y, w: 20, h: 52 };
  assert.strictEqual(G.Bots._tryGrenade(b, target, 300), true);
  assert.strictEqual(b.grenCd, G.Config.AI.GRENADE.CD);
  assert.strictEqual(bullets.grenadeArgs[4], b, 'owner phải là bot (để trừ máu đúng người)');
  assert.strictEqual(b.calloutText, '💣 Lựu đạn!');
});

test('_tryGrenade bỏ qua khi địch quá gần/xa', () => {
  const { G } = setup();
  const b = spawnBot(G);
  b.grenCd = 0;
  G.Config.AI.tactics = () => ({ dash: 0, grenade: true, alt: false });
  const target = { x: b.x + 50, y: b.y, w: 20, h: 52 };
  assert.strictEqual(G.Bots._tryGrenade(b, target, 50), false);
  assert.strictEqual(G.Bots._tryGrenade(b, target, 9999), false);
  assert.strictEqual(b.grenCd, 0);
});

test('update: thấy địch → engage, khóa mục tiêu, quay mặt đúng hướng', () => {
  const { G } = setup();
  const b = spawnBot(G);
  const enemy = { x: 700, y: 300, w: 20, h: 52, team: 'B', dead: false };
  G.Combatants.hostiles = () => [enemy];
  G.Combatants.canSee = () => true;
  G.Bots.update(1 / 60);
  assert.strictEqual(b.state, 'engage');
  assert.strictEqual(b.target, enemy);
  assert.strictEqual(b.facing, 1, 'địch bên phải → quay phải');
  assert.ok(b.lockT > 0);
});

test('update: mất dấu địch → về tuần tra và xóa mục tiêu', () => {
  const { G } = setup();
  const b = spawnBot(G);
  const enemy = { x: 700, y: 300, w: 20, h: 52, team: 'B', dead: false };
  G.Combatants.hostiles = () => [enemy];
  G.Combatants.canSee = () => true;
  G.Bots.update(1 / 60);
  assert.strictEqual(b.state, 'engage');

  G.Combatants.hostiles = () => [];
  G.Bots.update(1 / 60);
  assert.strictEqual(b.state, 'roam');
  assert.strictEqual(b.target, null);
});
