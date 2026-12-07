/* =========================================================
 * TESTS — 🗡️ CẬN CHIẾN + ĐỠ ĐẠN (tính năng 2)
 *
 * Kiểm tra: chém đúng cung/tầm + hồi chiêu, trượt khi địch sau lưng,
 * guest gửi mạng thay vì mô phỏng, cửa sổ parry 0.18s, dội đạn đổi phe
 * + 75% sát thương, chỉ đỡ được đạn tới trước mặt.
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

const FILES = ['js/config.js', 'js/game/melee.js'];

function harness(opts) {
  const G = loadGame(FILES);
  const enemies = [];
  const hits = [];
  G.setGlobal('Combatants', {
    hostiles: () => enemies.filter((c) => !c.dead),
  });
  G.setGlobal('Particles', { text() {}, sparks() {}, ring() {} });
  G.setGlobal('AudioFX', { _tone() {} });
  G.setGlobal('Level', { wrapDx: (d) => d });
  const sent = [];
  G.setGlobal('Net', { mode: (opts && opts.mode) || 'off', peer: false, send: (m) => sent.push(m), fx() {} });

  const p = {
    x: 500, y: 300, w: 20, h: 50, team: 'P', hp: 100,
    aimAngle: 0, facing: 1, meleeCd: 0, parryT: 0, meleeSwingT: 0,
  };
  const foe = (dx, dy, props) => {
    const c = Object.assign({
      x: 500 + dx, y: 300 + dy, w: 24, h: 48, team: 'M', hp: 100, dead: false,
      stunT: 0,
      hit(dmg) { hits.push(dmg); this.hp -= dmg; if (this.hp <= 0) this.dead = true; return dmg; },
    }, props || {});
    enemies.push(c);
    return c;
  };
  return { G, p, misfit: null, foes: enemies, hits, foe, sent };
}

test('melee: chém trúng địch trong tầm + cung, mở cửa sổ đỡ, set hồi chiêu', () => {
  const { G, p, hits, foe } = harness();
  const near = foe(30, 0);      // trước mặt, sát
  const behind = foe(-30, 0);   // sau lưng → trượt
  const far = foe(200, 0);      // quá tầm
  assert.strictEqual(G.Melee.attack(p, { x: 530, y: 320 }), true);
  assert.strictEqual(hits.length, 1, 'chỉ trúng 1 địch phía trước');
  assert.strictEqual(near.hp, 100 - G.Config.MELEE.DMG);
  assert.strictEqual(behind.hp, 100);
  assert.strictEqual(far.hp, 100);
  assert.strictEqual(p.meleeCd, G.Config.MELEE.CD);
  assert.strictEqual(p.parryT, G.Config.MELEE.PARRY);
  assert.ok(p.meleeSwingT > 0);
  assert.strictEqual(near.stunT, G.Config.MELEE.STUN, 'quái trúng đòn bị choáng');
  // đang hồi chiêu → không chém
  assert.strictEqual(G.Melee.attack(p, { x: 530, y: 320 }), false);
});

test('melee: update đếm ngược hồi chiêu / parry / vệt chém, không âm', () => {
  const { G, p } = harness();
  p.meleeCd = 0.2; p.parryT = 0.1; p.meleeSwingT = 0.05;
  G.Melee.update(0.1, [p]);
  assert.ok(Math.abs(p.meleeCd - 0.1) < 1e-9);
  assert.ok(Math.abs(p.parryT - 0) < 1e-9);
  assert.ok(Math.abs(p.meleeSwingT - 0) < 1e-9);
  G.Melee.update(1, [p]);
  assert.strictEqual(p.meleeCd, 0);
});

test('melee: guest KHÔNG mô phỏng — gửi {t:melee} kèm toạ độ chuột', () => {
  const { G, p, hits, foe, sent } = harness({ mode: 'guest' });
  foe(30, 0);
  assert.strictEqual(G.Melee.attack(p, { x: 530, y: 320 }), false, 'guest không tự chém');
  assert.strictEqual(hits.length, 0);
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(sent[0].t, 'melee');
  assert.strictEqual(sent[0].x, 530);
  assert.strictEqual(sent[0].y, 320);
});

test('parry: chỉ mở khi parryT > 0 và hướng đạn tới nằm trước mặt', () => {
  const { G, p } = harness();
  assert.strictEqual(G.Melee.canParry(p, 0), false, 'chưa bấm → không đỡ');
  p.parryT = 0.18;
  assert.strictEqual(G.Melee.canParry(p, 0), true, 'đạn tới từ phía trước');
  assert.strictEqual(G.Melee.canParry(p, Math.PI * 0.4), true, 'lệch 72° vẫn đỡ');
  assert.strictEqual(G.Melee.canParry(p, Math.PI), false, 'đạn từ sau lưng → trượt');
  p.aimAngle = Math.PI; // quay mặt sang trái
  assert.strictEqual(G.Melee.canParry(p, Math.PI), true);
  assert.strictEqual(G.Melee.canParry(p, 0), false);
});

test('parry: đạn bay bị dội ngược, đổi phe, còn 75% sát thương', () => {
  const { G, p } = harness();
  p.parryT = 0.18;
  const b = {
    x: p.x + 40, y: p.y + 20, vx: -300, vy: 0,
    shooterTeam: 'M', owner: { team: 'M' },
    w: { damage: 40, projSpeed: 300 },
  };
  assert.strictEqual(G.Melee.tryParryProjectile(p, b), true);
  assert.strictEqual(b.shooterTeam, 'P', 'đạn thành của người đỡ');
  assert.strictEqual(b.owner, p);
  assert.ok(b.vx > 0, 'vận tốc đảo chiều bắn trả');
  assert.ok(Math.abs(b.w.damage - 30) < 1e-9, '75% của 40');
  assert.strictEqual(p.parryT, 0, 'mỗi cú bấm đỡ 1 đòn');
  // viên thứ 2 tới ngay → không đỡ được nữa
  const b2 = { x: p.x + 40, y: p.y + 20, vx: -300, vy: 0, shooterTeam: 'M', w: { damage: 40 } };
  assert.strictEqual(G.Melee.tryParryProjectile(p, b2), false);
});

test('parry: đạn từ sau lưng / đạn đã dội rồi thì bỏ qua', () => {
  const { G, p } = harness();
  p.parryT = 0.18;
  const back = { x: p.x - 40, y: p.y + 20, vx: 300, vy: 0, shooterTeam: 'M', w: { damage: 40 } };
  assert.strictEqual(G.Melee.tryParryProjectile(p, back), false, 'đạn sau lưng không đỡ');
  assert.strictEqual(p.parryT, 0.18, 'không tốn cửa sổ đỡ');
  const done = { x: p.x + 40, y: p.y + 20, vx: -300, vy: 0, shooterTeam: 'M', _parried: true, w: { damage: 40 } };
  assert.strictEqual(G.Melee.tryParryProjectile(p, done), false);
});
