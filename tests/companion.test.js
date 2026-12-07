/* =========================================================
 * TESTS — 🤖 BOT ĐỒNG ĐỘI (tính năng 4)
 *
 * Kiểm tra: mặc định tắt, bật/tắt lưu ss_companion, spawn đúng đội 'P',
 * vòng lệnh THEO TÔI → GIỮ VỊ TRÍ → TỰ DO, giữ mốc khi lệnh GIỮ,
 * chết/hồi sinh cạnh người chơi, despawn dọn sạch.
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

const FILES = ['js/config.js', 'js/engine/save.js', 'js/game/companion.js'];

function harness(opts) {
  const G = loadGame(FILES);
  const list = [];
  const bots = {
    list,
    spawn(team, x, y, weaponId, color) {
      const b = {
        x: x - 10, y: y - 52, w: 20, h: 52, team, color,
        hp: 100, maxHp: 100, dead: false, state: 'roam', target: null,
        weapon: { id: weaponId, mag: 30 }, mag: 30, mags: [30], reloadT: 0,
        dashT: 0, dashCd: 0, iframe: 0, grenCd: 0, altCd: 0, stuckT: 0, calloutT: 0,
        respawnT: 0, cmd: 'follow', holdX: null,
      };
      list.push(b);
      return b;
    },
  };
  const removed = [];
  G.setGlobal('Bots', bots);
  G.setGlobal('Combatants', { unregister: (b) => removed.push(b) });
  G.setGlobal('Particles', { smoke() {} });
  G.setGlobal('Level', { spawn: { x: 100, y: 100 }, pxW: 2000, pxH: 900, wrapDx: (d) => d });
  const player = { x: 600, y: 200, w: 20, h: 50, facing: 1 };
  G.setGlobal('Player', { obj: player, list: [player] });
  G.Companion.bot = null;
  const env = { G, bots, removed, player };
  if (opts && opts.on) G.Companion.setEnabled(true);
  return env;
}

test('companion: mặc định TẮT, bật/tắt lưu ss_companion', () => {
  const { G } = harness();
  assert.strictEqual(G.Companion.enabled(), false);
  assert.strictEqual(G.Save.get('ss_companion', '0'), '0');
  G.Companion.setEnabled(true);
  assert.strictEqual(G.Companion.enabled(), true);
  assert.strictEqual(G.Save.get('ss_companion', '0'), '1');
  G.Companion.setEnabled(false);
  assert.strictEqual(G.Companion.enabled(), false);
  assert.strictEqual(G.Save.get('ss_companion', '0'), '0');
});

test('companion: tắt thì không spawn, bật thì spawn đúng đội P + máu 120', () => {
  const { G, bots } = harness();
  assert.strictEqual(G.Companion.spawn({ x: 100, y: 100 }), null);
  assert.strictEqual(bots.list.length, 0);

  G.Companion.setEnabled(true);
  const b = G.Companion.spawn({ x: 100, y: 100 });
  assert.ok(b);
  assert.strictEqual(b.team, 'P', 'cùng đội người chơi');
  assert.strictEqual(b.companion, true);
  assert.strictEqual(b.hp, G.Config.COMPANION.HP);
  assert.strictEqual(b.maxHp, G.Config.COMPANION.HP);
  assert.strictEqual(b.cmd, 'follow');
  assert.strictEqual(G.Companion.bot, b);
  // gọi lần 2 không tạo thêm
  G.Companion.spawn({ x: 100, y: 100 });
  assert.strictEqual(bots.list.length, 1);
});

test('companion: vòng lệnh THEO TÔI → GIỮ VỊ TRÍ → TỰ DO → THEO TÔI', () => {
  const { G } = harness({ on: true });
  const b = G.Companion.spawn({ x: 100, y: 100 });
  assert.strictEqual(G.Companion.cmd(), 'follow');
  assert.strictEqual(G.Companion.cycle(), 'hold');
  assert.strictEqual(b.cmd, 'hold');
  assert.strictEqual(b.holdX, b.x + b.w / 2, 'chốt mốc ngay chỗ đang đứng');
  assert.strictEqual(G.Companion.cycle(), 'free');
  assert.strictEqual(G.Companion.cycle(), 'follow');
});

test('companion: steer — THEO TÔI bám người chơi, GIỮ đứng mốc, TỰ DO không can thiệp', () => {
  const { G, player } = harness({ on: true });
  const b = G.Companion.spawn({ x: 100, y: 100 });
  b.x = 200; b.w = 20;
  G.Companion.steer(b, 0.016);
  assert.strictEqual(b.roamX, player.x + player.w / 2, 'theo tôi → roam về phía người chơi');

  G.Companion.setCmd('hold');
  b.x = 400;
  G.Companion.steer(b, 0.016);
  assert.strictEqual(b.roamX, b.holdX, 'giữ vị trí → bám mốc');

  G.Companion.setCmd('free');
  const before = b.roamX;
  assert.strictEqual(G.Companion.steer(b, 0.016), false);
  assert.strictEqual(b.roamX, before, 'tự do → không đổi roamX');
});

test('companion: chết hồi sinh cạnh người chơi, đầy máu + đứng dậy', () => {
  const { G, player } = harness({ on: true });
  const b = G.Companion.spawn({ x: 100, y: 100 });
  b.x = 1000; b.y = 400; b.vx = 80; b.vy = -20;
  b.hp = 0; b.dead = true; b.respawnT = 8;
  assert.strictEqual(G.Companion.respawn(b), true);
  assert.strictEqual(b.dead, false);
  assert.strictEqual(b.hp, b.maxHp);
  assert.strictEqual(b.vx, 0); assert.strictEqual(b.vy, 0);
  assert.ok(Math.abs(b.x - (player.x + player.facing * 34)) < 1e-9);
  assert.strictEqual(b.y, player.y);
});

test('companion: despawn xoá khỏi Bots.list + Combatants', () => {
  const { G, bots, removed } = harness({ on: true });
  const b = G.Companion.spawn({ x: 100, y: 100 });
  G.Companion.despawn();
  assert.strictEqual(G.Companion.bot, null);
  assert.strictEqual(bots.list.indexOf(b), -1);
  assert.ok(removed.indexOf(b) !== -1);
});

test('companion: HUD trả trạng thái + lệnh hiện tại, tắt thì null', () => {
  const { G } = harness();
  assert.strictEqual(G.Companion.hud(), null);
  G.Companion.setEnabled(true);
  const b = G.Companion.spawn({ x: 100, y: 100 });
  b.hp = 60;
  const h = G.Companion.hud();
  assert.ok(h);
  assert.strictEqual(h.dead, false);
  assert.strictEqual(h.hp, 60);
  assert.strictEqual(h.icon, '🚶');
  G.Companion.setCmd('hold');
  assert.strictEqual(G.Companion.hud().name, 'GIỮ VỊ TRÍ');
  b.dead = true; b.respawnT = 5.2;
  const h2 = G.Companion.hud();
  assert.strictEqual(h2.dead, true);
  assert.strictEqual(h2.respawn, 6);
});
