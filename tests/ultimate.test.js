/* =========================================================
 * TESTS — ⚡ THẦN KỸ (tính năng 1)
 *
 * Kiểm tra: chọn/đổi chiêu + lưu ss_ult, nạp theo sát thương,
 * kẹp 100, 3 hiệu ứng (time stop / oanh kích / cuồng nộ),
 * hệ số dame-tốc bắn và đường guest gửi yêu cầu sang host.
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

const FILES = ['js/config.js', 'js/engine/save.js', 'js/game/ultimate.js'];

function harness() {
  const G = loadGame(FILES);
  G.Ultimate.stopT = 0;
  G.Ultimate.flashT = 0;
  return G;
}

function player(over) {
  return Object.assign({
    x: 100, y: 100, w: 24, h: 48, hp: 100, maxHp: 100, team: 'P',
    ultCharge: 0, ultSkill: 'timestop', ultFrenzyT: 0,
  }, over || {});
}

test('ult: mặc định NGỪNG THỜI GIAN, đổi chiêu lưu ss_ult', () => {
  const G = harness();
  assert.strictEqual(G.Ultimate.selected(), 'timestop');
  assert.strictEqual(G.Ultimate.cycle(), 'strike');
  assert.strictEqual(G.Save.get('ss_ult', ''), 'strike');
  assert.strictEqual(G.Ultimate.cycle(), 'frenzy');
  assert.strictEqual(G.Ultimate.cycle(), 'timestop');
  assert.strictEqual(G.Save.get('ss_ult', ''), 'timestop');
  // id lạ → rơi về chiêu đầu, không crash
  assert.strictEqual(G.Ultimate.setSkill('khong-co'), 'timestop');
});

test('ult: nạp theo sát thương gây ra, kẹp ở 100', () => {
  const G = harness();
  const p = player();
  G.Ultimate.onDamage(p, 10);
  assert.ok(Math.abs(p.ultCharge - 9) < 1e-9, '10 dmg × 0.9 = 9 điểm');
  G.Ultimate.onDamage(p, 999);
  assert.strictEqual(p.ultCharge, 100);
  G.Ultimate.onDamage(p, 50);
  assert.strictEqual(p.ultCharge, 100, 'không vượt trần');
  assert.strictEqual(G.Ultimate.ready(p), true);
});

test('ult: chưa đầy 100 thì không kích hoạt', () => {
  const G = harness();
  const p = player({ ultCharge: 99 });
  assert.strictEqual(G.Ultimate.activate(p, { x: 0, y: 0 }), false);
  assert.strictEqual(p.ultCharge, 99);
  assert.strictEqual(G.Ultimate.stopT, 0);
});

test('ult: NGỪNG THỜI GIAN làm quái chậm 85% trong 3s', () => {
  const G = harness();
  const p = player({ ultCharge: 100, ultSkill: 'timestop' });
  assert.strictEqual(G.Ultimate.activate(p, { x: 0, y: 0 }), true);
  assert.strictEqual(p.ultCharge, 0, 'dùng xong phải xả thanh');
  assert.ok(G.Ultimate.stopT >= 3);
  assert.strictEqual(G.Ultimate.enemyScale(), 0.15);
  G.Ultimate.update(3.1);
  assert.strictEqual(G.Ultimate.stopT, 0);
  assert.strictEqual(G.Ultimate.enemyScale(), 1);
});

test('ult: OANH KÍCH gọi 3 vụ nổ quanh con trỏ, đúng sát thương', () => {
  const G = harness();
  const calls = [];
  G.setGlobal('Bullets', { explode: (x, y, w, team, owner) => calls.push({ x, y, w, team, owner }) });
  const p = player({ ultCharge: 100, ultSkill: 'strike' });
  assert.strictEqual(G.Ultimate.activate(p, { x: 600, y: 300 }), true);
  assert.strictEqual(calls.length, 3);
  for (const c of calls) {
    assert.strictEqual(c.w.damage, 120);
    assert.strictEqual(c.team, 'P');
    assert.strictEqual(c.owner, p);
    assert.ok(Math.hypot(c.x - 600, c.y - 300) <= 111, 'quanh con trỏ trong bán kính offset');
  }
});

test('ult: CUỒNG NỘ hồi 15% máu + tăng dame/tốc bắn, hết giờ tự trả lại', () => {
  const G = harness();
  const p = player({ hp: 50, ultCharge: 100, ultSkill: 'frenzy' });
  assert.strictEqual(G.Ultimate.activate(p, { x: 0, y: 0 }), true);
  assert.strictEqual(p.hp, 65);
  assert.strictEqual(p.ultFrenzyT, 5);
  assert.strictEqual(G.Ultimate.dmgMul(p), 1.6);
  assert.strictEqual(G.Ultimate.rateMul(p), 0.7);
  G.Ultimate.update(5.1, [p]);
  assert.strictEqual(p.ultFrenzyT, 0);
  assert.strictEqual(G.Ultimate.dmgMul(p), 1);
  assert.strictEqual(G.Ultimate.rateMul(p), 1);
});

test('ult: guest bấm Y → gửi ultact sang host, không tự mô phỏng', () => {
  const G = harness();
  const sent = [];
  G.setGlobal('Net', { mode: 'guest', send: (m) => sent.push(m) });
  const p = player({ ultCharge: 100, ultSkill: 'strike' });
  assert.strictEqual(G.Ultimate.activate(p, { x: 12, y: 34 }), false);
  assert.strictEqual(p.ultCharge, 100, 'guest không tự xả thanh — chờ snapshot host');
  assert.strictEqual(sent.at(-1).t, 'ultact');
  assert.strictEqual(sent.at(-1).id, 'strike');
  assert.strictEqual(sent.at(-1).x, 12);
  assert.strictEqual(sent.at(-1).y, 34);
});

test('ult: Config đủ 3 chiêu với tham số dương', () => {
  const G = harness();
  const arr = G.Config.ULT.SKILLS;
  assert.strictEqual(arr.length, 3);
  const ids = arr.map((s) => s.id);
  assert.strictEqual(ids.join(','), 'timestop,strike,frenzy');
  assert.ok(G.Config.ULT.MAX > 0 && G.Config.ULT.CHARGE_DMG > 0);
  assert.ok(arr[0].dur > 0 && arr[0].slow > 0);
  assert.ok(arr[1].count > 0 && arr[1].damage > 0 && arr[1].radius > 0);
  assert.ok(arr[2].dur > 0 && arr[2].dmg > 0 && arr[2].rate > 0 && arr[2].heal > 0);
});
