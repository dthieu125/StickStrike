# FEATURES PLAN — 10 tính năng cải tiến StickStrike

> Ghi ngày 07/12/2026. Kế hoạch này nối tiếp `PLAN.md` (GĐ 0–31) và `next_plan.md`.
> Làm **từng mục → test → commit riêng**; xong mục nào đánh `[x]` + ghi ngày/commit để lần sau làm tiếp.

---

## 0. Quy ước

- Giữ nguyên kiến trúc: global `window.X`, không build step, `<script defer>` trong `index.html`.
- Không thêm thư viện ngoài. Không đổi key localStorage cũ; key mới tiền tố `ss_`.
- Comment tiếng Việt, cùng style code xung quanh.
- Mỗi mục phải chơi được: chơi đơn, co-op LAN (nếu ảnh hưởng gameplay), mobile (nếu ảnh hưởng UI).
- Mỗi mục thêm test trong `tests/`, chạy `npm test` phải xanh.
- Commit message: `feat(<scope>): <mô tả>` — một commit / một mục.

## 1. Trạng thái tổng

| # | Tính năng | Nhóm | Công | Trạng thái |
|---|-----------|------|------|------------|
| 1 | ⚡ Thần kỹ (ultimate) | Cảm giác/chiều sâu | 1–1.5 buổi | ✅ xong 07/12/2026 |
| 2 | 🗡️ Cận chiến + đỡ đạn (parry) | Kỹ năng | 2 buổi | ✅ xong 07/12/2026 |
| 3 | 📢 Ping + marker co-op | Co-op QoL | 0.5 buổi | ✅ xong 07/12/2026 |
| 4 | 🤖 Bot đồng đội có lệnh | Co-op / AI | 1.5–2 buổi | ✅ xong 07/12/2026 |
| 5 | 🌳 Cây kỹ năng meta (prestige) | Tiến trình | 2 buổi | ✅ xong 07/12/2026 |
| 6 | 🎛️ Custom Run + mutator + BXH server | Replayability | 2–3 buổi | ✅ xong 08/12/2026 |
| 7 | 🐲 Raid boss 2 người | Nội dung | 3 buổi | ✅ xong 08/12/2026 |
| 8 | 🔌 Reconnect + resume phiên LAN | Hạ tầng | 1.5–2 buổi | ✅ xong 08/12/2026 |
| 9 | ♿ Trợ năng (aim assist · HUD scale · colorblind · gamepad) | Trợ năng | 1–1.5 buổi | ✅ xong 07/12/2026 |
| 10 | 🧱 Map vô tận ghép phòng | Nội dung | 3–5 buổi | ✅ xong 09/12/2026 |

**Thứ tự làm:** `3 → 1 → 9 → 5 → 4 → 2 → 6 → 8 → 7 → 10`.

---

## 2. Chi tiết từng mục

### 3. 📢 Ping + marker co-op  ✅ xong 07/12/2026
**Mục tiêu:** co-op LAN không nói chuyện được vẫn báo nhau được.
- Giữ phím **ping** (mặc định `Z`, rebind được) → mở bánh 4 lựa chọn:
  ⚠️ NGUY HIỂM · 📍 ĐẾN ĐÂY · 📦 CẦN ĐẠN · 🆘 CỨU TÔI. Thả phím = gửi.
  Không mở bánh (bấm nhả thật nhanh) = gửi NGUY HIỂM tại vị trí đang ngắm.
- Marker thế giới: icon + vòng lan + nhãn, sống ~4s, mờ dần. Ngoài màn hình → mũi tên ở mép chỉ hướng.
- Solo vẫn ping được (marker cho chính mình). Host ping → `Net.fx`; guest ping → `{t:'ping'}`.
- Hồi chiêu 2s, tối đa 6 marker.
- **File:** `js/config.js` (`Config.PING`), `js/game/ping.js` (mới), `js/engine/input.js`, `js/ui/keybinds.js`,
  `js/main.js` (gọi update/draw + `_netMsg` + `_playFx`), `js/net/net.js`, `index.html`, `js/entities/player.js` (chặn bắn khi mở bánh), `css/style.css` nếu cần.
- **Test:** `tests/ping.test.js` — gửi/thêm marker, hết hạn, hồi chiêu, chọn hướng theo chuột, host/guest message, giới hạn số marker.

### 1. ⚡ Thần kỹ (ultimate)  ✅ xong 07/12/2026
**Mục tiêu:** đòn bùng nổ mỗi trận, nạp bằng sát thương gây ra (không dùng vàng).
- 3 thần kỹ chọn trước trận ở menu (mặc định ⏳ NGỪNG THỜI GIAN):
  - ⏳ **NGỪNG THỜI GIAN** (3s): quái/bot chậm 85%, người chơi giữ tốc độ.
  - 💥 **OANH KÍCH** (rộng 220px, 120 dmg): gọi 3 quả rơi quanh con trỏ.
  - 🔥 **CUỒNG NỘ** (5s): +60% sát thương, +30% tốc bắn, hồi 15% máu.
- Nạp 0→100 bằng sát thương gây ra (`Config.ULT.CHARGE_DMG`), hiện thanh vàng dưới thanh máu.
- Phím **G?** → dùng phím riêng `ultimate` (mặc định `X`? đã là gadgetNext) → dùng **`R`?** đã nạp.
  Chọn **`Z`** (sau khi ping đã dùng `Z` → ping dùng `Z`, ult dùng **`V`?** gadget). Quyết định khi làm:
  ping = `Z`, ult = `Y` (đều rebind được), mobile thêm nút.
- Co-op: nạp riêng từng người, gói `ult` gửi trạng thái; hiệu ứng do host mô phỏng.
- **File:** `js/config.js`, `js/game/ultimate.js` (mới), `js/entities/player.js` (nạp khi gây dmg),
  `js/entities/bullet.js` (cộng nạp + hiệu ứng dmg), `js/ui/menu.js` (chọn thần kỹ),
  `js/main.js` (HUD + kích hoạt + net), `js/net/net.js`, `js/ui/mobile.js`, `index.html`.
- **Test:** `tests/ultimate.test.js` — nạp/kẹp 100, kích hoạt đúng điều kiện, 3 hiệu ứng, dmg buff, reset khi chết/đổi trận.

### 9. ♿ Trợ năng  ✅ xong 07/12/2026
- 🎯 **Aim assist mobile**: joystick ngắm gần địch (nón ±10°) thì hút nhẹ; công tắc TẮT/NHẸ/MẠNH.
- 🔍 **HUD scale** 80/100/125/150% (áp cho HUD canvas + thanh súng DOM).
- 🎨 **Bảng màu mù màu**: đội A/B đổi sang xanh dương/cam, có viền khác nét; không đổi gameplay.
- 🎮 **Gamepad**: đọc `navigator.getGamepads`, map trái/phải/nhảy/ngắm/bắn/nạp/dash/alt.
- Lưu `ss_settings` (không thêm key mới trừ khi cần).
- **File:** `js/engine/settings.js`, `js/engine/gamepad.js` (mới), `js/ui/mobile.js`, `js/main.js`,
  `js/entities/stickman.js` (màu), `js/ui/menu.js` (mục Cài đặt), `index.html`, `css/style.css`.
- **Test:** `tests/a11y.test.js` — kẹp scale, aim assist chọn đúng mục tiêu trong nón, gamepad map đúng, palette trả màu.

### 5. 🌳 Cây kỹ năng meta  ✅ xong 07/12/2026
- Vàng tích luỹ tiêu ngoài trận, **vĩnh viễn**, khác `GunUp`.
- 3 nhánh × 4 node: ⚔️ Công (dmg +%, crit, xuyên, ult nạp nhanh) · 🛡️ Thủ (máu +, giảm dmg, hồi máu, khiên) · 🏃 Cơ động (tốc, dash, nạp đạn, nhảy).
- Mỗi node 3 cấp, giá tăng; respec hoàn 70%.
- Lưu `ss_meta`; áp trong `Player.create` / `Player.fire` / `takeDamage` / `moveSpeed`.
- UI: màn mới trong ⚙️ Cài đặt hoặc menu 🛠️ (DOM), hiện điểm đã tiêu + nút cộng.
- **Test:** `tests/meta.test.js` — mua trừ vàng, chặn thiếu vàng/max, cộng dồn stats, respec, lưu/nạp.

### 4. 🤖 Bot đồng đội có lệnh  ✅ xong 07/12/2026
- 1 bot phe bạn trong SINH TỒN / GIỮ LÕI (bật ở menu, mặc định TẮT).
- Lệnh: `theo tôi` / `giữ vị trí` / `tự do` (phím tắt + HUD), bot tự lụm súng, tự né, tự cứu? (không cứu).
- Bot chết → hồi sinh sau 8s tại người chơi (không cần vàng).
- Dùng lại `Bots.spawn(team 'P')`; sửa nhánh chết để dùng `Level.spawn` khi `Match.state === 'idle'`.
- **Test:** `tests/companion.test.js` — spawn đúng đội, lệnh đổi trạng thái, chết/hồi sinh, không bắn bạn, tắt thì không spawn.

### 2. 🗡️ Cận chiến + đỡ đạn  ✅ xong 07/12/2026
- Phím `melee` (mặc định `C`? đang NẰM → chọn `Z`/`Y` sau khi xếp phím): chém cung 70px, 35 dmg, hồi 0.6s.
- **Parry:** 0.18s đầu sau khi bấm = đỡ; đạn hitscan/đạn bay tới trước mặt bị **dội ngược** về phía bắn.
- Quái lao tới trong cửa sổ parry → choáng 0.6s.
- HUD: icon kiếm + vòng sáng báo cửa sổ parry.
- Co-op: trạng thái `parryT` đi kèm snapshot.
- **Test:** `tests/melee.test.js` — trúng trong tầm, trượt ngoài tầm, hồi chiêu, parry đúng cửa sổ, dội đạn, choáng quái.

### 6. 🎛️ Custom Run + BXH server  ✅ xong 08/12/2026
- Panel **CHẠY TÙY CHỈNH**: bật/tắt mutator (máu quái ×0.5–2, tốc quái, không gadget, boss sớm, súng lục only…), hệ số điểm.
- Seed nhập tay / chia sẻ. Lưu `ss_custom`.
- `server.js` thêm `GET/POST /api/scores` lưu `scores.json` theo `board` (mutator hash), trả top 20.
- Màn kết thúc gửi điểm nếu là custom/daily; hiện top 20.
- **Test:** `tests/custom.test.js` + `tests/server.test.js` mở rộng — validate mutator, tính điểm, API lưu/đọc/chặn payload rác.

### 8. 🔌 Reconnect LAN  ✅ xong 08/12/2026
- Server giữ slot 45s sau khi guest rớt; cấp `token` lúc join.
- Guest mở lại trang → tự join lại bằng token (localStorage `ss_netToken`) → host nhận `resume`, không tạo trận mới.
- Host giữ chạy khi guest rớt (tạm dừng 45s hoặc chờ), không kết thúc trận.
- **Test:** `tests/server.test.js` mở rộng — slot giữ, token đúng/sai, resume nhận `role` + `peer`.

### 7. 🐲 Raid boss 2 người  ✅ xong 08/12/2026
- Mode mới: 1 boss lớn, 2 người. Cơ chế: 2 khiên phụ phải bắn hạ cùng lúc trong 8s → lõi mở 4s để dồn dmg.
- Boss có 3 đòn cần né: quét tia, mưa bom, gọi lính.
- Thất bại khi cả 2 gục; thắng lưu thời gian top 5 `ss_raid`.
- **Test:** `tests/raid.test.js` — trạng thái, hạ khiên, cửa sổ lõi, thắng/thua, lưu top.

### 10. 🧱 Map vô tận  ✅ xong 09/12/2026
- Ghép phòng từ template (hành lang / giếng / đấu trường / cầu treo) thành dải dài, cửa nối 4 ô; hết dải sinh dải kế (vô tận).
- Seed chia sẻ dạng `END-XXXX` (nhập số/chữ/mã đều được); cùng seed = cùng dãy phòng.
- Độ khó tăng theo phòng (+12% máu, +4% tốc mỗi phòng, có trần); checkpoint mỗi 5 phòng ở `ss_endless`, kỷ lục là số phòng.
- Tái dùng `Rng`, `Level.load`, `Wave`; map sinh ra là mapDef thường nên nạp/xuất được như map viết tay; co-op host/guest đồng bộ seed+batch, mobile dùng chung UI.
- **Test:** `tests/endless.test.js` — sinh phòng nối liền, seed tái lập, cửa đi được, checkpoint, độ khó, sang dải kế, `Level.load`.

---

## 3. Nhật ký thực hiện

| Ngày | Mục | Commit | Ghi chú |
|------|-----|--------|---------|
| 07/12/2026 | plan | — | Tạo file kế hoạch |
| 07/12/2026 | 3 | — | 📢 Ping: bánh 4 loại (Z), marker thế giới + mũi tên mép, đồng bộ host/guest, nút 📢 mobile, test `ping.test.js` |
| 07/12/2026 | 1 | — | ⚡ Thần kỹ: 3 chiêu (time stop/oanh kích/cuồng nộ), nạp theo sát thương, thanh HUD, phím Y, chọn ở Cài đặt, co-op + mobile, test `ultimate.test.js` |
| 07/12/2026 | 9 | — | ♿ Trợ năng: aim assist joystick (TẮT/NHẸ/MẠNH), HUD scale 80–150% (canvas + thanh súng), bảng màu mù màu, gamepad PC map đủ nút, màn Cài đặt mới, test `a11y.test.js` |
| 07/12/2026 | 5 | — | 🌳 Cây meta: 3 nhánh × 4 node × 3 cấp, mua bằng vàng (`ss_meta`), respec hoàn 70%, áp dmg/crit/xuyên/máu/giáp/hồi/tốc/nhảy/nạp/lướt, co-op gửi `meta`, màn UI mới, test `meta.test.js` |
| 07/12/2026 | 4 | — | 🤖 Bot đồng đội: bật ở Cài đặt (`ss_companion`), spawn team P trong Sinh Tồn/Giữ Lõi, lệnh H (theo tôi/giữ vị trí/tự do), hồi sinh 8s cạnh người chơi, HUD + nút mobile + snapshot co-op, test `companion.test.js` |
| 07/12/2026 | 2 | — | 🗡️ Cận chiến + parry: phím J, chém cung 70px/35 dmg, quái choáng 0.6s, 0.18s đầu đỡ đạn, dội 75% về phía bắn (hitscan + đạn bay), nút mobile, guest gửi `melee`, test `melee.test.js` |
| 08/12/2026 | 6 | — | 🎛️ Custom run: mutator máu/tốc quái ×0.5–2, không gadget, boss sớm, lục only, seed số/chữ, `ss_custom`, hệ số điểm; màn Cài đặt riêng + goBoard; server `GET/POST /api/scores` lưu `scores.json` top 20/board, lọc payload rác; test `custom.test.js` + `scores.test.js` |
| 08/12/2026 | 8 | — | 🔌 Reconnect LAN: server cấp token lúc join, giữ slot guest 45s (`NET_GRACE_MS`), `peer-gone`/`resume`/`peer-expire`, token sai `bad-token`; client lưu `ss_netRoom/Token/At/Host`, F5 tự `resume()`, xoá input cũ của bạn 2, host gửi lại gói start (không reset trận); test `net-resume.test.js` + mở rộng `server.test.js` |
| 08/12/2026 | 7 | — | 🐲 Raid boss: map `raid`, boss 4600 HP + 2 khiên 520, phải sập 2 khiên trong 8s → lõi mở 4s; 3 đòn quét tia/mưa bom/gọi lính; 1 người gục hồi sinh 5s, cả 2 gục = thua; thắng lưu top 5 `ss_raid`; solo + co-op host/guest (snapshot `raid`) + mobile; test `raid.test.js` |
| 09/12/2026 | 10 | — | 🧱 Map vô tận: `js/game/endless.js` ghép 8 phòng/dải bằng cửa 4 ô, 4 khuôn phòng, seed `END-XXXX`; độ khó +12% máu/+4% tốc mỗi phòng; checkpoint mỗi 5 phòng `ss_endless`; hết dải sinh dải kế; panel seed/TIẾP TỤC ở menu; host/guest đồng bộ seed+batch (`start`/`endless-next`); không ghi kỷ lục wave/ngày thường; test `endless.test.js` (8 ca) |
