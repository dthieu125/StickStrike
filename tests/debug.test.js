/* =========================================================
 * TEST — overlay debug ?debug (FPS / số entity / hitbox)
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

function load(search) {
  return loadGame(['js/ui/debug.js'], { search: search || '' });
}

function recCtx() {
  const calls = { strokeRect: [], fillRect: [], fillText: [] };
  const noop = () => {};
  return {
    calls,
    save: noop, restore: noop, setLineDash: noop,
    strokeRect: (...a) => calls.strokeRect.push(a),
    fillRect: (...a) => calls.fillRect.push(a),
    fillText: (...a) => calls.fillText.push(a),
    strokeStyle: '', fillStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
  };
}

test('mặc định tắt, ?debug bật sẵn', () => {
  assert.strictEqual(load('').DebugOverlay.enabled, false);
  assert.strictEqual(load('?debug').DebugOverlay.enabled, true);
  assert.strictEqual(load('?a=1&debug=1').DebugOverlay.enabled, true);
  assert.strictEqual(load('?debugmode=1').DebugOverlay.enabled, false);
});

test('toggle + setEnabled đổi cờ', () => {
  const G = load('');
  const D = G.DebugOverlay;
  assert.strictEqual(D.toggle(), true);
  assert.strictEqual(D.enabled, true);
  assert.strictEqual(D.toggle(), false);
  D.setEnabled(true);
  assert.strictEqual(D.enabled, true);
  D.setEnabled(0);
  assert.strictEqual(D.enabled, false);
});

test('đếm entity theo từng module', () => {
  const G = load('');
  G.Player = { list: [{}, {}] };
  G.Bots = { list: [{}] };
  G.Monsters = { list: [{}, {}, {}] };
  G.Bullets = { projectiles: [{}], tracers: [{}, {}] };
  G.Particles = { list: [{}, {}, {}, {}] };
  G.Pickups = { list: [{}], health: [{}, {}] };
  G.Gadgets = { list: [{}] };
  G.Props = { list: [] };
  G.Trees = { list: [{}] };
  G.Hazards = { list: [{}] };
  const c = G.DebugOverlay.counts();
  assert.strictEqual(c.player, 2);
  assert.strictEqual(c.bot, 1);
  assert.strictEqual(c.monster, 3);
  assert.strictEqual(c.bullet, 1);
  assert.strictEqual(c.tracer, 2);
  assert.strictEqual(c.particle, 4);
  assert.strictEqual(c.pickup, 3);
  assert.strictEqual(c.gadget, 1);
  assert.strictEqual(c.prop, 0);
  assert.strictEqual(c.tree, 1);
  assert.strictEqual(c.hazard, 1);
});

test('hitbox đúng toạ độ, bỏ entity chết, đạn lấy tâm', () => {
  const G = load('');
  G.Player = { list: [{ x: 10, y: 20, w: 20, h: 52 }] };
  G.Bots = { list: [{ x: 1, y: 2, w: 20, h: 52, dead: true }] };
  G.Monsters = { list: [{ x: 30, y: 40, w: 44, h: 64 }] };
  G.Bullets = { projectiles: [{ x: 100, y: 200 }], tracers: [] };
  G.Pickups = { list: [{ x: 5, y: 6, w: 18, h: 18 }], health: [] };
  const boxes = G.DebugOverlay.hitboxes();
  const find = (kind) => boxes.filter((b) => b.kind === kind);

  assert.deepStrictEqual(
    { x: find('player')[0].x, y: find('player')[0].y, w: find('player')[0].w, h: find('player')[0].h },
    { x: 10, y: 20, w: 20, h: 52 });
  assert.strictEqual(find('bot').length, 0);
  assert.deepStrictEqual(
    { x: find('monster')[0].x, y: find('monster')[0].y, w: find('monster')[0].w, h: find('monster')[0].h },
    { x: 30, y: 40, w: 44, h: 64 });
  assert.deepStrictEqual(
    { x: find('bullet')[0].x, y: find('bullet')[0].y, w: find('bullet')[0].w, h: find('bullet')[0].h },
    { x: 97, y: 197, w: 6, h: 6 });
  assert.strictEqual(find('pickup')[0].w, 18);
});

test('thiếu module thì đếm 0, không ném lỗi', () => {
  const G = load('');
  const c = G.DebugOverlay.counts();
  assert.strictEqual(c.player, 0);
  assert.strictEqual(c.monster, 0);
  assert.strictEqual(G.DebugOverlay.hitboxes().length, 0);
});

test('drawWorld chỉ vẽ khi bật', () => {
  const G = load('');
  G.Player = { list: [{ x: 1, y: 2, w: 20, h: 52 }] };
  const ctx = recCtx();
  G.DebugOverlay.drawWorld(ctx);
  assert.strictEqual(ctx.calls.strokeRect.length, 0, 'tắt → không vẽ');
  G.DebugOverlay.setEnabled(true);
  G.DebugOverlay.drawWorld(ctx);
  assert.strictEqual(ctx.calls.strokeRect.length, 1);
  assert.deepStrictEqual(ctx.calls.strokeRect[0], [1, 2, 20, 52]);
});

test('drawHud in FPS + số entity, tắt thì im', () => {
  const G = load('');
  G.Monsters = { list: [{}, {}] };
  const ctx = recCtx();
  G.DebugOverlay.drawHud(ctx, 1280, 720, 59.6);
  assert.strictEqual(ctx.calls.fillText.length, 0);
  G.DebugOverlay.setEnabled(true);
  G.DebugOverlay.drawHud(ctx, 1280, 720, 59.6);
  const text = ctx.calls.fillText.map((a) => a[0]).join(' | ');
  assert.ok(text.includes('FPS 59'), text);
  assert.ok(text.includes('monster 2'), text);
});
