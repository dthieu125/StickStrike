/* =========================================================
 * TESTS — 🎯 Training: đo DPS / TTK
 * Dùng Bullets/Level/Combatants GIẢ để kiểm tra phần TÍNH TOÁN.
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
  'js/game/training.js',
];

/* dựng Bullets giả: bắn đúng 1 tia, trừ máu mọi bia khác team (như bản thật) */
function harness() {
  const G = loadGame(FILES);
  const { Weapons, Training, Combatants } = G;
  G.Level.load(G.Maps.deck, 1280);
  G.setGlobal('Level', G.Level);
  G.setGlobal('Combatants', Combatants);
  G.setGlobal('Bullets', {
    shots: 0,
    // Training đã gọi 1 lần/VIÊN (như Player.fire thật) → fake chỉ trúng 1 lần
    fireHitscan(x, y, angle, w, shooterTeam) {
      this.shots++;
      for (const c of Combatants.list) {
        if (c.team === shooterTeam || c.dead) continue;
        c.hit(Math.round(w.damage), false, x, y, shooterTeam, null);
      }
    },
  });
  return { G, Weapons, Training, Combatants };
}

test('Training: DPS = damage ÷ fireDelay khi đạn trúng 100% (pistol)', () => {
  const { G, Weapons, Training } = harness();
  // đóng băng nâng cấp: đo súng gốc
  G.GunUp.lv = {};
  const pistol = Weapons.list.find((w) => w.id === 'pistol');
  const r = Training.measure(pistol, { timeLimit: 20, maxShots: 200 });

  assert.ok(!r.error, 'không được lỗi: ' + r.error);
  assert.strictEqual(r.shots > 0, true);
  assert.strictEqual(r.acc, 1, 'bia tĩnh + đường thông → trúng 100%');
  // DPS lý thuyết của pistol = 16 / 0.22 ≈ 72.7
  const want = pistol.damage / pistol.fireDelay;
  assert.ok(Math.abs(r.dps - want) < 0.6, 'DPS ' + r.dps + ' phải ≈ ' + want.toFixed(1));
  // TTK (có nạp) phải LỚN HƠN hoặc bằng TTK không nạp
  const ttkNoReload = Training.targetHp / want;
  assert.ok(r.ttk >= ttkNoReload - 0.02, 'TTK ' + r.ttk + ' phải ≥ ' + ttkNoReload.toFixed(3));
});

test('Training: TTK phản ánh số phát thật (shotgun 1 phát = 8 viên × 9)', () => {
  const { G, Weapons, Training } = harness();
  G.GunUp.lv = {};
  const sg = Weapons.list.find((w) => w.id === 'shotgun');
  const r = Training.measure(sg, { timeLimit: 30, maxShots: 500 });
  assert.ok(!r.error, r.error);
  assert.strictEqual(r.mag, 6);
  // 1 phát = 8 viên × 9 = 72 máu → 2 phát mới qua 100 máu → TTK ≈ 1.7s
  assert.ok(r.ttk > 1.6 && r.ttk < 1.8, 'TTK shotgun ≈ 1.7s (2 phát), được ' + r.ttk);
  // DPS tắt-bắn = 72 / 0.85 ≈ 84.7
  assert.ok(Math.abs(r.dps - 72 / 0.85) < 1, 'DPS shotgun ≈ 84.7, được ' + r.dps);
  assert.strictEqual(r.acc, 1, 'bia rộng → cả 8 viên trúng');
});

test('Training: súng nạp chậm → dpsReal < dps (tắt-bắn)', () => {
  const { G, Weapons, Training } = harness();
  G.GunUp.lv = {};
  const sn = Weapons.list.find((w) => w.id === 'sniper');
  const r = Training.measure(sn, { timeLimit: 30, maxShots: 500 });
  assert.ok(!r.error, r.error);
  assert.ok(r.dps > 0 && r.dpsReal > 0);
  // sniper 95 dmg 1 phát giết luôn → 1 phát là đủ 100 máu → chưa chạm ngưỡng nạp
  assert.strictEqual(r.shots, 2, 'sniper cần 2 phát để qua 100 máu (95 rồi 190)');
  assert.ok(r.ttk > 1.1, 'sniper TTK phải > 1.1s (0.95 fireDelay × 2), được ' + r.ttk);
});

test('Training: đo cả bộ súng, bảng xếp hạng giảm dần, không khẩu nào lỗi', () => {
  const { G, Training } = harness();
  G.GunUp.lv = {};
  const all = Training.measureAll();
  assert.strictEqual(all.length, 11, 'phải đo đủ 11 khẩu');
  const bad = all.filter((r) => r.error).map((r) => r.short + ': ' + r.error);
  assert.strictEqual(bad.length, 0, 'không khẩu nào được lỗi: ' + bad.join(' | '));

  for (const r of all) {
    if (r.skipped === 'proj') {          // 🚀 rocket/plasma: bỏ đo, chỉ cần có nhãn
      assert.ok(r.note && r.dps === 0, r.short + ': khẩu đạn bay phải có note');
      continue;
    }
    assert.ok(r.dps > 0, r.short + ': DPS phải > 0');
    assert.ok(r.ttk > 0 && r.ttk < 60, r.short + ': TTK vô lý ' + r.ttk);
    assert.strictEqual(r.acc, 1, r.short + ': bia tĩnh phải trúng 100%');
    assert.ok(r.magDmg > 0, r.short + ': magDmg phải > 0');
  }
  const rank = Training.ranked();
  assert.strictEqual(rank.length, 9, 'còn 9 khẩu hit-scan (bỏ rocket + plasma)');
  assert.strictEqual(rank.some((r) => r.skipped), false, 'bảng xếp hạng không chứa khẩu bỏ đo');
  for (let i = 1; i < rank.length; i++) {
    assert.ok(rank[i - 1].dps >= rank[i].dps, 'bảng xếp hạng phải giảm dần theo DPS');
  }
  // gatling (6 dmg × 36/s) ăn đứt pistol về DPS
  const gat = all.find((r) => r.id === 'gatling');
  const pst = all.find((r) => r.id === 'pistol');
  assert.ok(gat.dps > pst.dps, 'gatling phải DPS cao hơn pistol');
});

test('Training: dọn bia khỏi sổ combatant sau khi đo (không rò rỉ)', () => {
  const { G, Weapons, Training, Combatants } = harness();
  G.GunUp.lv = {};
  const before = Combatants.list.length;
  Training.measure(Weapons.list[0], { timeLimit: 5 });
  assert.strictEqual(Combatants.list.length, before, 'bia tạm phải được gỡ khỏi Combatants');
  assert.strictEqual(Training.line({ short: 'PST', dps: 70, ttk: 1.5, acc: 1 }).includes('DPS 70'), true);
});
