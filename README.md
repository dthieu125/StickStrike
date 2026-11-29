# StickStrike 🎯

Game bắn súng người que chạy thẳng trên trình duyệt — không build step, không thư viện ngoài.
Có **Sinh Tồn** (wave + boss), **Đấu Đội**, **FFA**, **Gun Game**, **Boss Rush**, **co-op LAN 2 người** và
**map editor** ngay trong game. Chơi được trên PC lẫn điện thoại (PWA, chơi offline sau lần mở đầu).

## Chạy game

**Cách 1 — mở thẳng file** (chơi đơn, nhanh nhất)

```
mở index.html bằng Chrome / Edge
```

**Cách 2 — server có sẵn** (khuyến nghị: có PWA/offline + co-op LAN)

```bash
npm start                 # = node server.js  → http://localhost:7331
PORT=8099 npm start       # đổi cổng
```

Máy chủ in ra địa chỉ LAN, ví dụ:

```
║    ▸ http://192.168.1.10:7331
```

**Máy 2** chỉ cần mở `http://192.168.1.10:7331` trên trình duyệt — không phải copy thư mục.
Trong game: 🌐 **2 NGƯỜI** → **VÀO PHÒNG** → gõ IP máy chủ.

> `server.js` vừa trả file tĩnh của game vừa làm relay WebSocket trên **cùng một cổng**.

## Test

```bash
npm test                  # node --test tests/  (không cần cài gì)
npm run test:watch        # chạy lại mỗi lần sửa file
npm run typecheck         # tsc -p jsconfig.json  (cần TypeScript; kiểm tra // @ts-check)
```

`npm test` chạy **31 test**, không thư viện ngoài:

| File | Nội dung |
|------|----------|
| `tests/server.test.js` | server tĩnh + MIME, chặn `../`, `/healthz`, `HEAD`/`405`, bắt tay WebSocket, relay 2 chiều, phòng đầy, ngắt → `bye` |
| `tests/config.test.js` | tham số nâng cấp / 4 độ khó bot / 4 boss kind / affix / `kindForWave` |
| `tests/weapons.test.js` | 11 khẩu hợp lệ, công thức nâng cấp, alt-fire + perk đúng cấp, giá, gatling |
| `tests/level.test.js` | map vòng tròn (`wrapDx`), `tileAt`, nới map theo khung nhìn, dòng ngắn |
| `tests/save-monster.test.js` | Save migrate/export/import/reset, `Monsters.spawn` opts cũ + mới |

Test logic chạy **thẳng file `js/*.js`** qua `tests/helpers/load-game.js` (dựng
`window`/`document`/canvas giả trong `vm`) — nên bắt được lỗi thật như quên field
trong `Config`, sai công thức, hỏng dữ liệu save.

> `jsconfig.json` + `js/globals.d.ts`: chỉ để VS Code gợi ý và bật `// @ts-check`
> theo từng file. **Không** bật `checkJs` toàn cục (code dùng global `window.X`
> + canvas 2D nên sẽ ra hàng nghìn cảnh báo vô nghĩa).

## Cấu trúc

```
index.html            khung DOM: menu, cài đặt, chợ, HUD, các màn
css/style.css
jsconfig.json         cấu hình tsc / VS Code (không build)
js/globals.d.ts       khai báo tên global cho // @ts-check
js/
  config.js           MỌI số liệu cân bằng game
  engine/             save, settings, audio, input, camera, gameLoop, time
  world/              level (tilemap), physics, maps, mapedit, hazards, props
  entities/           player, bot, monster, bullet, particles, stickman
  weapons/            weapons, gunup (nâng cấp + alt-fire)
  game/               wave, match, bossrush, combatants, pickups, stats, trees
  ui/                 menu, feedback (hitmarker/kill feed), market, shop,
                      mapeditor, achievements, keybinds, nodes, mobile, pwa
  net/net.js          co-op LAN: host mô phỏng, guest vẽ theo snapshot
  main.js             vòng lặp + điều phối trạng thái
server.js             HTTP tĩnh + relay WebSocket 2 người
sw.js                 service worker (network-first, chơi offline)
tests/                test Node cho server (npm test)
next_plan.md          kế hoạch tính năng + ghi chú tiến độ
```

## Quy ước

- Giữ nguyên global `window.X`, thêm file JS phải chèn đúng thứ tự phụ thuộc trong `index.html`.
- Comment tiếng Việt, cùng style code xung quanh.
- **Không đổi tên khoá localStorage cũ** (`ss_gold`, `ss_guns`, `ss_stats`…) — key mới thêm tiền tố `ss_`.
- Mọi thay đổi phải chơi được: chơi đơn, co-op host/guest, mobile; và **không phá save cũ**.
- Mọi số liệu cân bằng để trong `js/config.js`, đừng hard-code rải rác.
