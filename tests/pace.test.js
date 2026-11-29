/* =========================================================
 * TESTS — 🐢 nhịp độ game (Settings.v.pace → Time.step)
 * Đây là hệ số nhân vào dt của MỌI thứ nên phải chắc: không đóng băng game,
 * không phình vô hạn, và OK/load lưu đúng.
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

const FILES = [
  'js/config.js',
  'js/engine/save.js',
  'js/engine/settings.js',
  'js/engine/time.js',
];

test('Nhịp độ: mặc định chậm nhẹ (0.85) — vào game là thấy dễ thở hơn', () => {
  const { Settings } = loadGame(FILES);
  Settings.load();
  assert.strictEqual(Settings.DEFAULTS.pace, 0.85, 'mặc định phải là 0.85 (CHẬM NHẸ)');
  assert.strictEqual(Settings.v.pace, 0.85);
});

test('Nhịp độ: Time.step nhân đúng hệ số pace vào dt', () => {
  const { Settings, Time } = loadGame(FILES);
  Settings.load();
  const RAW = 1 / 60;
  for (const pace of [0.6, 0.75, 0.85, 1, 1.2]) {
    Settings.v.pace = pace;
    assert.ok(Math.abs(Time.step(RAW) - RAW * pace) < 1e-12, 'pace ' + pace + ' nhân sai');
  }
});

test('Nhịp độ: giá trị hỏng bị kẹp 0.5..1.5 (0 không được đóng băng game)', () => {
  const { Settings, Time } = loadGame(FILES);
  Settings.load();
  const RAW = 1 / 60;
  for (const [bad, want] of [[0, 0.5], [-3, 0.5], [99, 1.5], ['abc', 0.85], [null, 0.85], [undefined, 0.85]]) {
    Settings.v.pace = bad;
    Settings._clamp();
    assert.strictEqual(Settings.v.pace, want, 'pace ' + bad + ' phải kẹp thành ' + want);
    assert.ok(Time.step(RAW) > 0, 'pace ' + bad + ' làm dt = 0 → game đóng băng');
  }
});

test('Nhịp độ: pace 0.6 làm thời gian mô phỏng chảy đúng 60%', () => {
  const { Settings, Time } = loadGame(FILES);
  Settings.load();
  Settings.v.pace = 0.6;
  const RAW = 1 / 60;
  let sim = 0;
  for (let i = 0; i < 60; i++) sim += Time.step(RAW);   // 1 giây thực
  // dt thô cộng lại = 1s (làm tròn float), mô phỏng phải ≈ 0.6s
  assert.ok(Math.abs(sim - 0.6) < 0.01, 'chạy 1s thực chỉ được ~0.6s mô phỏng, đo được ' + sim);
});

test('Nhịp độ: hitstop vẫn hoạt động khi đã đổi pace', () => {
  const { Settings, Time } = loadGame(FILES);
  Settings.load();
  Settings.v.pace = 1;
  Time.hitstop(0.05);
  assert.ok(Time.step(1 / 60) < 1 / 60, 'hitstop phải làm chậm thời gian');
  Time.reset();
  Settings.v.pace = 0.6;
  Time.hitstop(0.05);
  assert.ok(Time.step(1 / 60) < 1 / 60 * 0.6, 'hitstop + pace 0.6 phải còn chậm hơn nữa');
});

test('Nhịp độ: Settings.save ghi pace (OK trong Cài đặt) và load lại đúng', () => {
  const { Settings } = loadGame(FILES);
  Settings.load();
  Settings.v.pace = 1.2;
  Settings.save();
  Settings.v.pace = 0.5;            // rác trong RAM
  Settings.load();                  // nạp lại từ ss_settings
  assert.strictEqual(Settings.v.pace, 1.2, 'load() phải trả lại mức đã lưu');
});
