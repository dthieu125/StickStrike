/* =========================================================
 * TESTS — súng & nâng cấp (Weapons / GunUp)
 * Đọc thẳng js/weapons/*.js trong `vm` — không cần trình duyệt.
 * ========================================================= */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('./helpers/load-game');

test('Weapons: 11 khẩu, id không trùng, trường bắt buộc hợp lệ', () => {
  const { Weapons, Config } = loadGame();
  const list = Weapons.list;
  assert.strictEqual(list.length, 11);

  const ids = list.map((w) => w.id);
  assert.strictEqual(new Set(ids).size, ids.length, 'id súng bị trùng');

  for (const w of list) {
    const tag = w.id + ': ';
    assert.ok(typeof w.name === 'string' && w.name, tag + 'thiếu name');
    assert.ok(typeof w.short === 'string' && w.short.length <= 4, tag + 'short phải ≤ 4 ký tự (vừa thanh súng)');
    assert.ok(w.damage > 0, tag + 'damage > 0');
    assert.ok(w.fireDelay > 0, tag + 'fireDelay > 0');
    assert.ok(w.mag > 0, tag + 'mag > 0');
    assert.ok(w.reload > 0, tag + 'reload > 0');
    assert.ok(w.pellets >= 1, tag + 'pellets ≥ 1');
    assert.ok(w.spread >= 0, tag + 'spread ≥ 0');
    assert.ok(w.range > 0 || w.kind === 'proj', tag + 'cần range (hitscan) hoặc kind proj');
    assert.ok(['hitscan', 'proj'].includes(w.kind), tag + 'kind lạ: ' + w.kind);
    // đạn bay thật phải khai tốc độ, không thì viên đạn đứng im
    if (w.kind === 'proj') {
      assert.ok(w.projSpeed > 0, tag + 'kind proj cần projSpeed');
      assert.ok(w.explodeRadius > 0, tag + 'kind proj cần explodeRadius');
    }
    // alt-fire / perk: có tên + mô tả để HUD hiện được (delay 0 = "giữ" như minigun)
    if (w.alt) {
      assert.ok(w.alt.name, tag + 'alt thiếu name');
      assert.ok(typeof w.alt.delay === 'number' && w.alt.delay >= 0, tag + 'alt.delay phải số ≥ 0');
    }
    if (w.perk) assert.ok(w.perk.name && w.perk.desc, tag + 'perk thiếu name/desc');
  }
  // Gatling là khẩu chợ độc quyền — phải có trong Config.MARKET_GUNS
  const gat = list.find((w) => w.id === 'gatling');
  assert.ok(gat && gat.marketOnly, 'gatling phải marketOnly');
  assert.ok(Config.MARKET_GUNS[gat.id], 'gatling phải có trong Config.MARKET_GUNS');
  assert.ok(gat.price === Config.MARKET_GUNS[gat.id].price, 'giá gatling lệch Config');
});

test('GunUp: lv0 = số gốc, lv càng cao càng mạnh, kẹp đúng giới hạn', () => {
  const G = loadGame();
  const { Weapons, GunUp, Config, Save } = G;
  const w = Weapons.list.find((x) => x.id === 'rifle');
  const THE_END = Config.UPGRADE.MAX_LV;

  GunUp.lv = {};
  const lv0 = GunUp.stats(w);
  assert.strictEqual(lv0.damage, w.damage, 'lv0 phải đúng dame gốc');
  assert.strictEqual(lv0.mag, w.mag, 'lv0 phải đúng băng gốc');
  assert.strictEqual(lv0.reload, w.reload, 'lv0 phải đúng thời gian nạp gốc');

  GunUp.lv.rifle = THE_END;
  const max = GunUp.stats(w);
  assert.ok(max.damage > lv0.damage, 'lv max phải mạnh hơn');
  assert.ok(max.mag >= lv0.mag, 'băng lv max không được ít hơn');
  assert.ok(max.reload < lv0.reload, 'lv max phải nạp nhanh hơn');
  assert.ok(max.reload >= 0.2, 'thời gian nạp không được dưới 0.2s');
  // đúng công thức: lv10 rifle = 23 × (1 + 10×0.05)
  assert.ok(Math.abs(max.damage - w.damage * (1 + THE_END * Config.UPGRADE.DMG_PER_LV)) < 1e-9);

  // dữ liệu save hỏng (−5 · 999 · 3.7) phải được KẸP lại lúc load()
  for (const [saved, want] of [[-5, 0], [999, THE_END], [3.7, 3], ['9', 9]]) {
    Save.setJSON('ss_gunLv', { rifle: saved });
    GunUp.lv = {};
    GunUp.load();
    assert.strictEqual(GunUp.lvl('rifle'), want, 'lv lưu ' + saved + ' phải kẹp thành ' + want);
  }
  // id lạ trong file save bị bỏ qua (không tạo cấp cho súng không tồn tại)
  Save.setJSON('ss_gunLv', { khong_ton_tai: 5, rifle: 2 });
  GunUp.lv = {};
  GunUp.load();
  assert.strictEqual(GunUp.lvl('khong_ton_tai'), 0, 'không được nhận id súng lạ');
  assert.strictEqual(GunUp.lvl('rifle'), 2);
});

test('GunUp: alt-fire mở đúng cấp ALT_LV, perk mở đúng cấp PERK_LV', () => {
  const { Weapons, GunUp, Config } = loadGame();
  const sg = Weapons.list.find((x) => x.id === 'shotgun');

  GunUp.lv.shotgun = Config.UPGRADE.ALT_LV - 1;
  assert.strictEqual(GunUp.altOpen(sg), false, 'chưa đủ cấp thì alt phải đóng');
  GunUp.lv.shotgun = Config.UPGRADE.ALT_LV;
  assert.strictEqual(GunUp.altOpen(sg), true, 'đủ cấp ALT_LV thì alt phải mở');

  // perk shotgun: cấp PERK_LV mới +1 viên bi
  GunUp.lv.shotgun = Config.UPGRADE.PERK_LV - 1;
  const before = GunUp.stats(sg).pellets;
  GunUp.lv.shotgun = Config.UPGRADE.PERK_LV;
  assert.strictEqual(GunUp.stats(sg).pellets, before + 1, 'perk shotgun phải +1 viên bi');
});

test('GunUp: giá lên cấp tăng dần, gatling tròn bội số 8', () => {
  const { Weapons, GunUp } = loadGame();
  const w = Weapons.list.find((x) => x.id === 'revolver');

  GunUp.lv.revolver = 0;
  const c0 = GunUp.cost(w);
  GunUp.lv.revolver = 1;
  const c1 = GunUp.cost(w);
  GunUp.lv.revolver = 2;
  const c2 = GunUp.cost(w);
  assert.ok(c0 > 0 && c1 > c0 && c2 > c1, 'giá phải tăng theo cấp');

  const gat = Weapons.list.find((x) => x.id === 'gatling');
  for (let lv = 0; lv < 10; lv++) {
    GunUp.lv.gatling = lv;
    const c = GunUp.cost(gat);
    assert.strictEqual(c % 8, 0, 'giá gatling lv' + lv + ' phải là bội số 8, được ' + c);
  }
  // băng gatling đúng thiết kế: lv0 100 · lv10 500
  GunUp.lv.gatling = 0;
  assert.strictEqual(GunUp.mag(gat), 100);
  GunUp.lv.gatling = 10;
  assert.strictEqual(GunUp.mag(gat), 500, 'gatling MAX phải đúng 500 viên');
});
