/* =========================================================
 * TESTS — 🌳 CÂY KỸ NĂNG META (tính năng 5)
 *
 * Kiểm tra: mua trừ vàng đúng giá tăng dần, chặn thiếu vàng / max cấp,
 * cộng dồn chỉ số, áp lên người chơi, respec hoàn 70%, lưu/nạp ss_meta.
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

const FILES = ['js/config.js', 'js/engine/save.js', 'js/game/meta.js'];

function harness(gold) {
  const G = loadGame(FILES);
  G.setGlobal('Gold', {
    balance: gold === undefined ? 10000 : gold,
    save() {},
    spend(n) {
      n = Math.round(n);
      if (this.balance < n) return false;
      this.balance -= n;
      return true;
    },
  });
  G.Meta.load();
  return G;
}

test('meta: mua 1 cấp trừ đúng giá, giá tăng theo cấp', () => {
  const G = harness(1000);
  const id = 'dmg';
  const c0 = G.Meta.cost(id);
  assert.strictEqual(c0, G.Config.META.BRANCHES[0].nodes[0].costs[0]);
  assert.strictEqual(G.Meta.buy(id), true);
  assert.strictEqual(G.Meta.level(id), 1);
  assert.strictEqual(G.Gold.balance, 1000 - c0);
  const c1 = G.Meta.cost(id);
  assert.ok(c1 > c0, 'cấp sau đắt hơn');
  assert.strictEqual(G.Meta.buy(id), true);
  assert.strictEqual(G.Meta.level(id), 2);
  assert.strictEqual(G.Gold.balance, 1000 - c0 - c1);
});

test('meta: chặn thiếu vàng + chặn vượt cấp tối đa', () => {
  const G = harness(10);
  assert.strictEqual(G.Meta.buy('dmg'), false, 'thiếu vàng → không mua');
  assert.strictEqual(G.Meta.level('dmg'), 0);
  assert.strictEqual(G.Gold.balance, 10, 'không trừ khi thất bại');

  const G2 = harness(99999);
  const max = G2.Meta.def('dmg').costs.length;
  for (let i = 0; i < max; i++) assert.strictEqual(G2.Meta.buy('dmg'), true);
  assert.strictEqual(G2.Meta.level('dmg'), max);
  assert.strictEqual(G2.Meta.maxed('dmg'), true);
  assert.strictEqual(G2.Meta.cost('dmg'), 0);
  assert.strictEqual(G2.Meta.buy('dmg'), false, 'đã max → không mua thêm');
});

test('meta: cộng dồn chỉ số theo cấp (dmg/crit/pierce/hp/speed...)', () => {
  const G = harness(99999);
  assert.strictEqual(JSON.stringify(G.Meta.stats()),
    JSON.stringify({ dmg: 0, crit: 0, pierce: 0, ult: 0, hp: 0, dr: 0, regen: 0, shield: 0, speed: 0, dash: 0, reload: 0, jump: 0 }));
  G.Meta.buy('dmg'); G.Meta.buy('dmg');   // 2 cấp × 6%
  G.Meta.buy('hp');                        // 1 cấp × 15
  G.Meta.buy('pierce');                    // +1
  const s = G.Meta.stats();
  assert.ok(Math.abs(s.dmg - 0.12) < 1e-9);
  assert.strictEqual(s.hp, 15);
  assert.strictEqual(s.pierce, 1);
  // node lạ không ảnh hưởng
  assert.strictEqual(G.Meta.def('khong-co'), null);
  assert.strictEqual(G.Meta.buy('khong-co'), false);
});

test('meta: apply lên người chơi — máu tối đa, khiên, hệ số tốc/nhảy/nạp', () => {
  const G = harness(99999);
  G.Meta.buy('hp'); G.Meta.buy('hp');      // +30 máu
  G.Meta.buy('shield');                    // 20 khiên
  G.Meta.buy('speed');                     // +5%
  G.Meta.buy('jump');                      // +6%
  G.Meta.buy('dash');                      // −10% hồi lướt
  G.Meta.buy('reload');                    // −8% nạp
  const p = { hp: G.Config.PLAYER.MAX_HP, maxHp: G.Config.PLAYER.MAX_HP };
  const s = G.Meta.apply(p);
  assert.strictEqual(p.maxHp, G.Config.PLAYER.MAX_HP + 30);
  assert.strictEqual(p.hp, p.maxHp, 'tạo mới → đầy máu');
  assert.strictEqual(p.metaShield, 20);
  assert.strictEqual(p.speedMul, 1.05);
  assert.strictEqual(p.jumpMul, 1.06);
  assert.ok(Math.abs(p.dashCdMul - 0.9) < 1e-9);
  assert.ok(Math.abs(p.reloadMul - 0.92) < 1e-9);
  assert.strictEqual(p.meta, s);
  // áp lại (host nhận gói 'meta' của guest) → không hồi đầy máu, chỉ kẹp trần
  p.hp = 40;
  G.Meta.apply(p);
  assert.strictEqual(p.hp, 40);
});

test('meta: respec hoàn 70% vàng đã tiêu, xoá mọi cấp', () => {
  const G = harness(99999);
  G.Meta.buy('dmg'); G.Meta.buy('dmg'); // 150 + 260
  const spent = G.Meta.spent();
  assert.strictEqual(spent, 150 + 260);
  const before = G.Gold.balance;
  const back = G.Meta.respec();
  assert.strictEqual(back, Math.floor(spent * 0.7));
  assert.strictEqual(G.Gold.balance, before + back);
  assert.strictEqual(G.Meta.level('dmg'), 0);
  assert.strictEqual(G.Meta.spent(), 0);
  assert.strictEqual(G.Meta.stats().dmg, 0);
});

test('meta: lưu ss_meta rồi nạp lại giữ đúng cấp, kẹp giá trị rác', () => {
  const G = harness(99999);
  G.Meta.buy('crit');
  G.Meta.buy('crit');
  const saved = G.Save.getJSON('ss_meta', null);
  assert.strictEqual(saved.crit, 2, 'chỉ lưu node đã mua');
  // nạp lại trong cùng sandbox
  G.Meta.load();
  assert.strictEqual(G.Meta.level('crit'), 2);
  // file rác: cấp âm / vượt trần / id lạ
  G.Save.setJSON('ss_meta', { crit: 99, dmg: -3, khongCo: 2 });
  G.Meta.load();
  assert.strictEqual(G.Meta.level('crit'), 3, 'kẹp về max');
  assert.strictEqual(G.Meta.level('dmg'), 0, 'âm → 0');
  assert.strictEqual(G.Meta.level('khongCo'), 0);
});
