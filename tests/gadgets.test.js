/* =========================================================
 * TESTS — C3: 🛠️ gadget đặt được + 🛡️ chế độ GIỮ LÕI
 *
 * Kiểm tra LOGIC (không cần trình duyệt): đặt/đổi/hồi chiêu gadget,
 * trần số món mỗi đội, khiên chặn đạn khác đội, trạm hồi máu, trụ súng
 * bắn mục tiêu, và máy trạng thái lõi (đếm ngược → đợt → thắng/thua).
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

const FILES = [
  'js/engine/rng.js',
  'js/config.js',
  'js/world/maps.js',
  'js/world/level.js',
  'js/game/gadgets.js',
  'js/game/cored.js',
];

/* môi trường tối thiểu: hiệu ứng/âm thanh/camera giả (Node không có WebAudio) */
function harness() {
  const G = loadGame(FILES);
  G.setGlobal('AudioFX', { _tone: () => {}, click: () => {}, empty: () => {} });
  G.setGlobal('Particles', {
    sparks: () => {}, text: () => {}, add: () => {}, poof: () => {}, ring: () => {},
  });
  G.setGlobal('Camera', { addShake: () => {} });
  G.setGlobal('showToast', () => {});
  G.setGlobal('Player', { list: [], obj: null });
  G.setGlobal('Monsters', { list: [], spawn: () => null });
  G.setGlobal('Combatants', { hostiles: () => [], canSee: () => true });
  G.setGlobal('Bullets', { fireHitscan: () => ({ dmg: 0 }) });
  return G;
}

/* map nhỏ 10×5: sàn kín hàng 4, trần hàng 0, khoảng trống ở giữa */
const ROWS = [
  '##########',
  '..........',
  '..........',
  '..........',
  '##########',
];

function makePlayer(over) {
  return Object.assign({
    x: 96, y: 70, w: 24, h: 48,
    facing: 1, team: 'P', hp: 100, maxHp: 100, dead: false,
    gadgetSel: 0, gadgetCd: { turret: 0, shield: 0, heal: 0, drone: 0 },
  }, over || {});
}

function placeWith(G, player, kindIndex) {
  G.Level.load({ id: 't', name: 't', rows: ROWS }, 0);
  G.Gadgets.clear();
  player.gadgetSel = kindIndex;
  player.gadgetCd = { turret: 0, shield: 0, heal: 0, drone: 0 };
  return G.Gadgets.place(player);
}

/* ───────────────────────── GADGET ───────────────────────── */

test('C3 gadget: Config.GADGET đủ 4 món + tham số dương', () => {
  const G = harness();
  const cfg = G.Config.GADGET;
  assert.deepStrictEqual(Array.from(cfg.ORDER), ['turret', 'shield', 'heal', 'drone']);
  for (const kind of cfg.ORDER) {
    const d = cfg[kind];
    assert.ok(d, 'thiếu cấu hình ' + kind);
    assert.ok(d.name && d.short, kind + ' thiếu tên');
    assert.ok(d.hp > 0 && d.life > 0 && d.cd > 0 && d.w > 0 && d.h > 0, kind + ' tham số không dương');
    assert.ok(cfg.MAX_ACTIVE[kind] >= 1, kind + ' thiếu trần số món');
  }
});

test('C3 gadget: current() trả món đang chọn + hồi chiêu còn lại', () => {
  const G = harness();
  const p = makePlayer({ gadgetSel: 1, gadgetCd: { turret: 0, shield: 7.5, heal: 0, drone: 0 } });
  const c = G.Gadgets.current(p);
  assert.strictEqual(c.kind, 'shield');
  assert.strictEqual(c.cd, 7.5);
  assert.strictEqual(c.sel, 1);
});

test('C3 gadget: cycle() xoay vòng qua đủ 4 món rồi quay lại', () => {
  const G = harness();
  const p = makePlayer({ gadgetSel: 0 });
  const seen = [G.Gadgets.current(p).kind];
  for (let i = 0; i < 4; i++) { G.Gadgets.cycle(p); seen.push(G.Gadgets.current(p).kind); }
  assert.deepStrictEqual(seen, ['turret', 'shield', 'heal', 'drone', 'turret']);
});

test('C3 gadget: place() đặt trên mặt đất + bắt đầu hồi chiêu', () => {
  const G = harness();
  const p = makePlayer();
  assert.strictEqual(placeWith(G, p, 0), true);
  assert.strictEqual(G.Gadgets.list.length, 1);
  const g = G.Gadgets.list[0];
  assert.strictEqual(g.kind, 'turret');
  assert.strictEqual(g.team, 'P');
  assert.strictEqual(g.hp, G.Config.GADGET.turret.hp);
  assert.ok(g.y + g.h <= 4 * 32, 'gadget phải đứng trên sàn');
  assert.strictEqual(p.gadgetCd.turret, G.Config.GADGET.turret.cd);
});

test('C3 gadget: đang hồi chiêu thì KHÔNG đặt được món đó', () => {
  const G = harness();
  const p = makePlayer();
  assert.strictEqual(placeWith(G, p, 0), true);
  assert.strictEqual(G.Gadgets.place(p), false, 'hồi chiêu phải chặn');
  assert.strictEqual(G.Gadgets.list.length, 1);
});

test('C3 gadget: đặt quá trần → món CŨ NHẤT của đội tự gỡ', () => {
  const G = harness();
  const p = makePlayer();
  placeWith(G, p, 0);
  for (let i = 0; i < 3; i++) {
    p.gadgetCd.turret = 0;
    assert.strictEqual(G.Gadgets.place(p), true);
  }
  const turrets = G.Gadgets.list.filter((g) => g.kind === 'turret');
  assert.strictEqual(turrets.length, G.Config.GADGET.MAX_ACTIVE.turret);
});

test('C3 gadget: khiên chặn đạn ĐỘI KHÁC, đồng đội bắn xuyên', () => {
  const G = harness();
  G.Level.load({ id: 't', name: 't', rows: ROWS }, 0);
  const sh = { kind: 'shield', team: 'P', x: 10, y: 10, w: 96, h: 72, hp: 100, dead: false };
  G.Gadgets.list = [sh];
  assert.strictEqual(G.Gadgets.shieldAt(20, 20, 'M'), sh);
  assert.strictEqual(G.Gadgets.shieldAt(20, 20, 'P'), null, 'đồng đội phải bắn xuyên');
  assert.strictEqual(G.Gadgets.shieldAt(200, 200, 'M'), null, 'ngoài khung khiên');
});

test('C3 gadget: hurt() bào máu rồi vỡ khi hết máu', () => {
  const G = harness();
  const sh = { kind: 'shield', team: 'P', x: 10, y: 10, w: 96, h: 72, hp: 20, dead: false };
  G.Gadgets.list = [sh];
  G.Gadgets.hurt(sh, 5);
  assert.strictEqual(sh.hp, 15);
  G.Gadgets.hurt(sh, 999);
  assert.strictEqual(sh.hp, 0);
  assert.strictEqual(sh.dead, true);
});

test('C3 gadget: trụ súng bắn mục tiêu gần nhất nhìn thấy', () => {
  const G = harness();
  G.Level.load({ id: 't', name: 't', rows: ROWS }, 0);
  const calls = [];
  G.setGlobal('Bullets', { fireHitscan: (...a) => { calls.push(a); return { dmg: 0 }; } });
  const foe = { x: 150, y: 70, w: 24, h: 48, dead: false };
  G.setGlobal('Combatants', { hostiles: () => [foe], canSee: () => true });
  const g = {
    kind: 'turret', team: 'P', x: 100, y: 98, w: 26, h: 30,
    hp: 90, maxHp: 90, life: 20, maxLife: 26, fireT: 0, healT: 0,
    aim: 0, angle: 0, dead: false, flash: 0, born: 1,
  };
  G.Gadgets.list = [g];
  G.Gadgets.update(0.1);
  assert.strictEqual(calls.length, 1, 'trụ phải bắn 1 tia');
  assert.ok(g.fireT > 0, 'bắn xong phải vào hồi chiêu');
});

test('C3 gadget: trạm hồi máu chỉ hồi người CÙNG ĐỘI đứng gần', () => {
  const G = harness();
  G.Level.load({ id: 't', name: 't', rows: ROWS }, 0);
  const mate = makePlayer({ x: 120, y: 70, team: 'P', hp: 50 });
  const foe = makePlayer({ x: 120, y: 70, team: 'A', hp: 50 });
  G.setGlobal('Player', { list: [mate, foe], obj: mate });
  const g = {
    kind: 'heal', team: 'P', x: 108, y: 102, w: 26, h: 26,
    hp: 70, maxHp: 70, life: 18, maxLife: 18, fireT: 0, healT: 0,
    aim: 0, angle: 0, dead: false, flash: 0, born: 1,
  };
  G.Gadgets.list = [g];
  G.Gadgets.update(0.1);
  assert.ok(mate.hp > 50, 'đồng đội phải được hồi máu');
  assert.strictEqual(foe.hp, 50, 'đội khác không được hồi');
});

test('C3 gadget: snap/applySnap giữ đủ dữ liệu để guest vẽ', () => {
  const G = harness();
  const p = makePlayer();
  placeWith(G, p, 1);
  const snap = G.Gadgets.snap();
  assert.strictEqual(snap.length, 1);
  assert.strictEqual(snap[0].kind, 'shield');
  G.Gadgets.clear();
  G.Gadgets.applySnap(snap);
  assert.strictEqual(G.Gadgets.list.length, 1);
  assert.strictEqual(G.Gadgets.list[0].kind, 'shield');
  assert.strictEqual(G.Gadgets.list[0].hp, G.Config.GADGET.shield.hp);
});

/* ───────────────────────── GIỮ LÕI ───────────────────────── */

function startCore(G) {
  G.Level.load({ id: 't', name: 't', rows: ROWS }, 0);
  G.CoreDefense.start({ id: 't', spawns: { A: [[40, 120]], B: [[280, 120]] } });
}

test('C3 cored: reset() đưa về trạng thái nghỉ, không còn lõi', () => {
  const G = harness();
  startCore(G);
  G.CoreDefense.reset();
  assert.strictEqual(G.CoreDefense.state, 'idle');
  assert.strictEqual(G.CoreDefense.wave, 0);
  assert.strictEqual(G.CoreDefense.core, null);
  assert.strictEqual(G.CoreDefense.queue.length, 0);
});

test('C3 cored: start() dựng lõi trên mặt đất + đếm ngược đợt 1', () => {
  const G = harness();
  startCore(G);
  const cd = G.CoreDefense;
  assert.strictEqual(cd.state, 'countdown');
  assert.strictEqual(cd.timer, G.Config.CORED.COUNTDOWN);
  assert.ok(cd.core, 'phải có lõi');
  assert.strictEqual(cd.core.hp, G.Config.CORED.CORE_HP);
  assert.ok(cd.core.y + cd.core.h <= 4 * 32, 'lõi phải đứng trên sàn');
  assert.strictEqual(cd.spawnPoints.length, 2);
});

test('C3 cored: activeTarget() chỉ trả lõi khi đang giao chiến', () => {
  const G = harness();
  startCore(G);
  assert.strictEqual(G.CoreDefense.activeTarget(), null, 'đang đếm ngược → chưa target');
  G.CoreDefense.state = 'active';
  assert.strictEqual(G.CoreDefense.activeTarget(), G.CoreDefense.core);
  G.CoreDefense.core.dead = true;
  assert.strictEqual(G.CoreDefense.activeTarget(), null, 'lõi vỡ → hết target');
});

test('C3 cored: damageAt() trừ máu lõi theo khoảng cách, ngoài bán kính bỏ qua', () => {
  const G = harness();
  startCore(G);
  const cd = G.CoreDefense;
  cd.state = 'active';
  const hp0 = cd.core.hp;
  cd.damageAt(cd.core.x + cd.core.w / 2, cd.core.y + cd.core.h / 2, 100, 50);
  const near = cd.core.hp;
  assert.ok(near < hp0, 'nổ sát lõi phải trừ máu');
  cd.damageAt(cd.core.x + 400, cd.core.y, 20, 50);
  assert.strictEqual(cd.core.hp, near, 'ngoài bán kính không trừ máu');
});

test('C3 cored: lõi hết máu → state lost', () => {
  const G = harness();
  startCore(G);
  const cd = G.CoreDefense;
  cd.state = 'active';
  cd._hurt(999999);
  assert.strictEqual(cd.core.hp, 0);
  assert.strictEqual(cd.core.dead, true);
  assert.strictEqual(cd.state, 'lost');
});

test('C3 cored: hàng đợi đợt cuối có BOSS NHỎ, đợt đầu chỉ quái thường', () => {
  const G = harness();
  startCore(G);
  const cd = G.CoreDefense;
  cd.wave = 1;
  const first = cd._buildQueue();
  assert.ok(first.length > 0);
  assert.ok(first.every((t) => t === 'crawler'), 'đợt 1 chỉ crawler');
  cd.wave = cd.total;
  const last = cd._buildQueue();
  assert.ok(last.indexOf('elite_mini') !== -1, 'đợt cuối phải có boss nhỏ');
});

test('C3 cored: update() hết đếm ngược → sang đợt active + trồi quái', () => {
  const G = harness();
  startCore(G);
  const cd = G.CoreDefense;
  const spawned = [];
  G.setGlobal('Monsters', {
    list: [],
    spawn: (type, x, y) => { const m = { type, x, y, dead: false }; spawned.push(m); G.Monsters.list.push(m); return m; },
  });
  cd.timer = 0.01;
  cd.update(0.02);
  assert.strictEqual(cd.state, 'active');
  assert.strictEqual(cd.wave, 1);
  assert.ok(cd.queue.length > 0, 'đợt 1 phải có hàng đợi');
  cd.spawnT = 0;
  cd.update(0.02);
  assert.strictEqual(spawned.length, 1, 'phải trồi 1 con');
  assert.strictEqual(spawned[0].coreMode, true);
});

test('C3 cored: dọn sạch đợt cuối → state won', () => {
  const G = harness();
  startCore(G);
  const cd = G.CoreDefense;
  G.setGlobal('Monsters', { list: [], spawn: () => null });
  cd.state = 'active';
  cd.wave = cd.total;
  cd.queue = [];
  cd.update(0.02);
  assert.strictEqual(cd.state, 'won');
});

test('C3 cored: snap/applySnap giữ trạng thái + lõi cho guest', () => {
  const G = harness();
  startCore(G);
  const snap = G.CoreDefense.snap();
  G.CoreDefense.reset();
  G.CoreDefense.applySnap(snap);
  assert.strictEqual(G.CoreDefense.state, 'countdown');
  assert.ok(G.CoreDefense.core, 'guest phải dựng lại lõi');
  assert.strictEqual(G.CoreDefense.core.hp, G.Config.CORED.CORE_HP);
});

test('C3 cored: map riêng có sàn liền + spawn 2 đầu chạm sàn + đường tới lõi trống', () => {
  const G = harness();
  const map = G.Maps.cored;
  assert.ok(map, 'phải có Maps.cored');
  G.Level.load(map, 0);
  const L = G.Level, T = L.T;
  const floorRow = 22;
  assert.ok(L.baseCols >= 60, 'map đủ rộng cho quái trồi 2 đầu');
  for (let c = 0; c < L.baseCols; c++) {
    assert.ok(L.isSolid(L.baseTiles[floorRow][c]), 'sàn phải liền mạch ở cột ' + c);
  }
  const mid = Math.floor(L.baseCols / 2);
  for (const s of [...map.spawns.A, ...map.spawns.B]) {
    assert.strictEqual(s[1], floorRow * T, 'spawn phải đứng đúng mặt sàn');
    const c0 = Math.floor(s[0] / T);
    const lo = Math.min(c0, mid), hi = Math.max(c0, mid);
    for (let c = lo; c <= hi; c++) {
      for (let r = floorRow - 4; r < floorRow; r++) {
        assert.ok(!L.isSolid(L.baseTiles[r][c]),
          'tường chắn đường tới lõi tại cột ' + c + ' hàng ' + r);
      }
    }
  }
  const pos = G.CoreDefense._placeCore();
  assert.strictEqual(pos.y + G.Config.CORED.CORE_H, floorRow * T, 'lõi phải đứng trên sàn');
  assert.ok(Math.abs(pos.x + G.Config.CORED.CORE_W / 2 - (mid * T + T / 2)) < T,
    'lõi phải gần giữa map');
});
