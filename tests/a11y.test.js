/* =========================================================
 * TESTS — ♿ TRỢ NĂNG (tính năng 9)
 *
 * Kiểm tra: kẹp cỡ HUD / màu mù màu / aim assist trong Settings,
 * palette trả màu đúng, aim assist chọn mục tiêu trong nón ±10°,
 * và bản đồ nút tay cầm (Xbox/PS) → hành động game.
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

const FILES = [
  'js/engine/save.js',
  'js/engine/settings.js',
  'js/engine/a11y.js',
  'js/engine/gamepad.js',
];

function harness() {
  const G = loadGame(FILES);
  G.Settings.load();
  return G;
}

/* −− pad giả: mọi nút nhả, cần giữa 0 −− */
function padOf(over) {
  const buttons = [];
  for (let i = 0; i < 16; i++) buttons.push({ pressed: false, value: 0 });
  const p = { buttons, axes: [0, 0, 0, 0] };
  return Object.assign(p, over || {});
}
function press(p, i) { p.buttons[i] = { pressed: true, value: 1 }; return p; }

test('a11y: Settings kẹp cỡ HUD / màu / aim assist về giá trị hợp lệ', () => {
  const G = harness();
  const S = G.Settings;
  const clamp = (hud, cb, aa) => {
    S.v.hudScale = hud; S.v.colorblind = cb; S.v.aimAssist = aa;
    S._clamp();
    return [S.v.hudScale, S.v.colorblind, S.v.aimAssist];
  };
  assert.deepStrictEqual(clamp(1.25, 1, 2), [1.25, 1, 2]);
  assert.deepStrictEqual(clamp(9, 'x', 7), [1, 1, 1], 'giá trị rác → mặc định');
  assert.deepStrictEqual(clamp(0.5, 0, 0), [1, 0, 0], 'cỡ lạ → 100%');
  assert.deepStrictEqual(clamp('1.5', 0, '2'), [1.5, 0, 2]);
});

test('a11y: palette mù màu đổi đội A/B sang xanh dương/cam, tắt thì giữ màu gốc', () => {
  const G = harness();
  const A = G.A11y;
  G.Settings.v.colorblind = 0;
  assert.strictEqual(A.teamColor('A', '#4ade80'), '#4ade80');
  assert.strictEqual(A.teamColor('B', '#f43f5e'), '#f43f5e');
  G.Settings.v.colorblind = 1;
  assert.strictEqual(A.teamColor('A', '#4ade80'), '#4da3ff');
  assert.strictEqual(A.teamColor('P', '#22d3ee'), '#4da3ff');
  assert.strictEqual(A.teamColor('B', '#f43f5e'), '#ff9a3c');
  assert.strictEqual(A.teamColor('X', '#abc'), '#abc', 'đội lạ giữ nguyên');
  // entity: ưu tiên idx co-op
  assert.strictEqual(A.entityColor({ idx: 1 }, '#22d3ee'), '#ff9a3c');
  assert.strictEqual(A.entityColor({ idx: 0 }, '#f43f5e'), '#4da3ff');
  assert.strictEqual(A.entityColor({ team: 'B' }, '#222'), '#ff9a3c');
});

test('a11y: hudScale đọc đúng từ Settings (kẹp 80/100/125/150)', () => {
  const G = harness();
  for (const v of [0.8, 1, 1.25, 1.5]) {
    G.Settings.v.hudScale = v;
    assert.strictEqual(G.A11y.hudScale(), v);
  }
  G.Settings.v.hudScale = 0; // hỏng → 1
  assert.strictEqual(G.A11y.hudScale(), 1);
});

test('a11y: aim assist hút tâm ngắm vào địch trong nón ±10°', () => {
  const G = harness();
  const p = { x: 0, y: 0, w: 20, h: 40, team: 'P' };
  // ngực người chơi trên màn hình (camera 0,0)
  const cx = p.x + p.w / 2, cy = p.y + p.h * 0.38;
  const target = {
    x: 490, y: 0, w: 20, h: 40, team: 'B',
    get cx() { return this.x + this.w / 2; },
  };
  G.setGlobal('Camera', { x: 0, y: 0 });
  G.setGlobal('Combatants', {
    hostiles: () => [target],
    canSee: () => true,
  });
  G.Settings.v.aimAssist = 1;
  const mouse = { x: cx + 300, y: cy + 8 }; // lệch ~1.5° so với mục tiêu
  assert.strictEqual(G.A11y.assistAim(p, mouse), true);
  const ang = Math.atan2(mouse.y - cy, mouse.x - cx);
  assert.ok(Math.abs(ang) < 0.02, 'tâm ngắm đã hút gần trục ngang');

  // lệch xa (mục tiêu trên cao) → không hút
  target.y = 400;
  const m2 = { x: cx + 300, y: cy };
  assert.strictEqual(G.A11y.assistAim(p, m2), false);
  assert.strictEqual(m2.y, cy, 'không đổi khi ngoài nón');
});

test('a11y: aim assist TẮT hoặc không có địch thì không chỉnh chuột', () => {
  const G = harness();
  const p = { x: 0, y: 0, w: 20, h: 40, team: 'P' };
  G.setGlobal('Camera', { x: 0, y: 0 });
  G.setGlobal('Combatants', { hostiles: () => [], canSee: () => true });
  G.Settings.v.aimAssist = 2;
  const m = { x: 300, y: 20 };
  assert.strictEqual(G.A11y.assistAim(p, m), false);
  G.Settings.v.aimAssist = 0;
  G.setGlobal('Combatants', { hostiles: () => [{ x: 490, y: 0, w: 20, h: 40 }], canSee: () => true });
  assert.strictEqual(G.A11y.assistAim(p, m), false);
});

test('gamepad: nút chuẩn map đúng hành động (nhảy/bắn/nạp/dash/alt/thần kỹ)', () => {
  const G = harness();
  const GP = G.Gamepad;
  let pad = padOf();
  press(pad, 0); press(pad, 3); press(pad, 5); press(pad, 7); press(pad, 2); press(pad, 4); press(pad, 6);
  let s = GP.readPad(pad);
  assert.strictEqual(s.down.jump, true);    // A
  assert.strictEqual(s.down.ult, true);     // Y
  assert.strictEqual(s.down.grapple, true); // RB
  assert.strictEqual(s.down.reload, true);  // X
  assert.strictEqual(s.down.dash, true);    // LB
  assert.strictEqual(s.down.altfire, true); // LT
  assert.strictEqual(s.fire, true);         // RT
  // nhả hết
  pad = padOf();
  s = GP.readPad(pad);
  assert.strictEqual(s.fire, false);
  assert.ok(!s.down.jump);
});

test('gamepad: cần trái di chuyển + cần phải ngắm', () => {
  const G = harness();
  const GP = G.Gamepad;
  let pad = padOf();
  pad.axes[0] = -0.9; pad.axes[1] = -0.9;         // cần trái: trái + lên
  let s = GP.readPad(pad);
  assert.strictEqual(s.down.left, true);
  assert.strictEqual(s.down.right, undefined);
  assert.strictEqual(s.down.jump, true);
  pad = padOf();
  pad.axes[0] = 0.8;
  s = GP.readPad(pad);
  assert.strictEqual(s.down.right, true);

  pad = padOf();
  pad.axes[2] = 0.6; pad.axes[3] = -0.4;          // cần phải ngắm
  s = GP.readPad(pad);
  assert.strictEqual(s.ax, 0.6);
  assert.strictEqual(s.ay, -0.4);
});

test('gamepad: D-pad trái/phải + nút B ném lựu đạn', () => {
  const G = harness();
  const GP = G.Gamepad;
  const pad = padOf();
  press(pad, 1); press(pad, 14);
  const s = GP.readPad(pad);
  assert.strictEqual(s.down.grenade, true);
  assert.strictEqual(s.down.left, true);
});
