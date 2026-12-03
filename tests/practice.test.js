/* =========================================================
 * TESTS — 🎯 Practice: map tập bắn + bia tự phục hồi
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
  'js/world/maps.js',
  'js/world/level.js',
  'js/game/combatants.js',
  'js/entities/particles.js',
  'js/game/trees.js',
  'js/game/practice.js',
];

function harness() {
  const G = loadGame(FILES);
  G.setGlobal('AudioFX', { hitSurface() {}, click() {}, _tone() {} });
  G.setGlobal('Player', { obj: null, respawnAt() {} });
  G.Level.load(G.Maps.practice, 1280);
  G.Practice.spawnForMap(G.Maps.practice);
  return G;
}

test('Practice: map có đủ bia vòng · bù nhìn · boss giả lập', () => {
  const { Practice } = harness();
  const kinds = Practice.list.map((t) => t.kind);
  assert.strictEqual(kinds.filter((k) => k === 'ring').length, 4, 'phải có 4 bia vòng đồng tâm');
  assert.strictEqual(kinds.filter((k) => k === 'scare').length, 2, 'phải có 2 bù nhìn');
  assert.strictEqual(kinds.filter((k) => k === 'boss').length, 1, 'phải có 1 boss giả lập');
  assert.strictEqual(Practice.list.length, 7);
});

test('Practice: bia vòng nhận sát thương + cộng điểm theo vòng', () => {
  const { Practice } = harness();
  const ring = Practice.list.find((t) => t.kind === 'ring');
  ring.hit(20, false, ring.cx, ring.cy);
  assert.strictEqual(ring.taken, 20);
  assert.ok(ring.score >= 100, 'trúng tâm phải được điểm cao nhất');
  assert.strictEqual(Practice.stats.dmg, 20);
  assert.strictEqual(Practice.stats.hits, 1);
  assert.strictEqual(Practice.stats.best, 20);
});

test('Practice: bù nhìn gục rồi TỰ DỰNG LẠI đầy máu', () => {
  const { Practice } = harness();
  const scare = Practice.list.find((t) => t.kind === 'scare');
  scare.hit(scare.maxHp + 50);
  assert.strictEqual(scare.dead, true);
  assert.strictEqual(scare.hp, 0);
  assert.ok(scare.respawnT > 0);
  Practice.update(scare.respawnDelay + 0.1);
  assert.strictEqual(scare.dead, false);
  assert.strictEqual(scare.hp, scare.maxHp);
});

test('Practice: boss giả lập hết máu TỰ HỒI ĐẦY, không bao giờ chết', () => {
  const { Practice } = harness();
  const boss = Practice.list.find((t) => t.kind === 'boss');
  boss.hit(boss.maxHp + 1);
  assert.strictEqual(boss.dead, false);
  assert.strictEqual(boss.hp, boss.maxHp);
  assert.strictEqual(boss.heals, 1);
  assert.strictEqual(Practice.stats.heals, 1);
});

test('Trees: map practice bật treeRegrow — cây bị bắn đổ tự mọc lại', () => {
  const G = harness();
  const T = G.Trees;
  T.spawnForMap(G.Maps.practice);
  assert.ok(T.list.length > 0, 'map practice phải có cây');
  const tree = T.list[0];
  assert.strictEqual(tree.regrow, true);
  T.hitAt(tree.x, tree.baseY - 10, 99999);
  assert.ok(tree.hp <= 0, 'cây phải bị bắn đổ');
  T.update(tree.regrowDelay + 0.1);
  assert.strictEqual(tree.gone, false);
  assert.strictEqual(tree.hp, tree.maxHp, 'cây phải mọc lại đầy máu');
});
