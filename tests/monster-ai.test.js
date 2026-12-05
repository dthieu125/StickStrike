/* =========================================================
 * TEST — Monster AI (đuổi người, giáp tank, weak spot, kamikaze nổ)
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
  G.setGlobal('AudioFX', { shot() {}, dash() {}, _tone() {} });
  const bullets = {
    tracers: [],
    explode(...a) { this.explodeArgs = a; this.explodeCount = (this.explodeCount || 0) + 1; },
    fireHitscan() {},
    fireProjectile() { this.projectiles = this.projectiles || []; this.projectiles.push({}); },
  };
  G.setGlobal('Bullets', bullets);
  const wave = { state: 'active', event: null, killed: 0, onMonsterKilled() { this.killed++; } };
  G.setGlobal('Wave', wave);
  return { G, level, bullets, wave };
}

function playerAt(x, y) {
  return { x, y, w: 20, h: 52, team: 'P', dead: false, takeDamage() {} };
}

test('crawler lao về phía người chơi gần nhất', () => {
  const { G } = setup();
  const p = playerAt(600, 200);
  G.setGlobal('Player', { nearest: () => p, list: [p] });
  const m = G.Monsters.spawn('crawler', 300, 300, 0, 1, 1);
  const x0 = m.x;
  for (let i = 0; i < 20; i++) G.Monsters.update(1 / 60);
  assert.strictEqual(m.facing, 1);
  assert.ok(m.vx > 0, 'vx phải dương: ' + m.vx);
  assert.ok(m.x > x0, 'phải chạy sang phải: ' + x0 + ' → ' + m.x);
});

test('GIỮ LÕI: quái bỏ người chơi, lao về lõi', () => {
  const { G } = setup();
  const p = playerAt(900, 200);
  G.setGlobal('Player', { nearest: () => p, list: [p] });
  G.setGlobal('CoreDefense', { activeTarget: () => ({ x: 120, y: 200, w: 60, h: 90, team: 'P' }) });
  const m = G.Monsters.spawn('crawler', 500, 300, 0, 1, 1);
  G.Monsters.update(1 / 60);
  assert.strictEqual(m.facing, -1, 'lõi ở bên trái → quay trái');
  assert.ok(m.vx <= 0, 'vx không được chạy sang phải: ' + m.vx);
});

test('GIỮ LÕI: người chơi đứng GẦN → quái quay sang cắn người', () => {
  const { G } = setup();
  const p = playerAt(560, 300);
  G.setGlobal('Player', { nearest: () => p, list: [p] });
  G.setGlobal('CoreDefense', { activeTarget: () => ({ x: 90, y: 200, w: 60, h: 90, team: 'P' }) });
  const m = G.Monsters.spawn('crawler', 500, 300, 0, 1, 1);
  G.Monsters.update(1 / 60);
  assert.strictEqual(m.facing, 1, 'người chơi ở bên phải → quay phải');
  assert.ok(m.vx > 0, 'phải lao về phía người chơi: ' + m.vx);
});

test('GIỮ LÕI: boss cũng đánh người gần, người đi xa thì quay lại lõi', () => {
  const { G } = setup();
  const p = playerAt(560, 520);
  G.setGlobal('Player', { nearest: () => p, list: [p] });
  const core = { x: 90, y: 200, w: 60, h: 90, team: 'P' };
  G.setGlobal('CoreDefense', { activeTarget: () => core });
  const m = G.Monsters.spawn('boss', 500, 600, 0, 1, 1, { bossKind: 'shield' });
  G.Monsters.update(1 / 60);
  assert.strictEqual(m.facing, 1, 'boss phải quay về phía người chơi gần');
  assert.ok(m.vx > 0, 'boss phải tiến về người chơi: ' + m.vx);
  p.x = 1400; p.y = 520;
  G.Monsters.update(1 / 60);
  assert.strictEqual(m.facing, -1, 'người chơi đi xa → quay về lõi bên trái');
  assert.ok(m.vx <= 0, 'boss không được tiếp tục đuổi người ở xa: ' + m.vx);
});

test('tank: đạn trước mặt chỉ 20%, bắn lưng đủ đòn', () => {
  const { G } = setup();
  const m = G.Monsters.spawn('tank', 500, 300, 0, 1, 1);
  m.facing = 1;
  m.hp = m.maxHp = 160;
  const cx = m.x + m.w / 2;
  const front = m.hit(50, false, cx + 10, m.y + 20, 'P');
  assert.strictEqual(front, 10);
  assert.strictEqual(m.hp, 150);
  m.hp = 160;
  const back = m.hit(50, false, cx - 10, m.y + 20, 'P');
  assert.strictEqual(back, 50);
  assert.strictEqual(m.hp, 110);
});

test('boss cannon: điểm yếu dời đầu → ngực → chân theo phase', () => {
  const { G } = setup();
  const m = G.Monsters.spawn('boss', 500, 600, 0, 1, 1, { bossKind: 'cannon' });
  m.phase = 1; const p1 = G.Monsters._weakSpot(m);
  m.phase = 2; const p2 = G.Monsters._weakSpot(m);
  m.phase = 3; const p3 = G.Monsters._weakSpot(m);
  assert.ok(p1.y < p2.y, 'P2 phải thấp hơn P1');
  assert.ok(p2.y < p3.y, 'P3 phải thấp hơn P2');
  assert.strictEqual(p1.x, m.x + m.w / 2);
});

test('boss shield: điểm yếu sau lưng khi còn khiên', () => {
  const { G } = setup();
  const m = G.Monsters.spawn('boss', 500, 600, 0, 1, 1, { bossKind: 'shield' });
  m.facing = 1; m.shielded = true;
  const behind = G.Monsters._weakSpot(m);
  m.shielded = false;
  const center = G.Monsters._weakSpot(m);
  assert.ok(behind.x < m.x + m.w / 2, 'khiên còn → điểm yếu lệch về sau');
  assert.strictEqual(center.x, m.x + m.w / 2);
});

test('kamikaze tự nổ đúng 1 lần, vẫn tính hạ gục', () => {
  const { G, bullets, wave } = setup();
  const m = G.Monsters.spawn('kamikaze', 300, 300, 0, 1, 1);
  G.Monsters._selfBoom(m);
  G.Monsters._selfBoom(m);
  assert.strictEqual(m.dead, true);
  assert.strictEqual(m.boomed, true);
  assert.strictEqual(bullets.explodeCount, 1);
  assert.strictEqual(wave.killed, 1);
  assert.strictEqual(bullets.explodeArgs[2].id, 'kamikaze');
});
