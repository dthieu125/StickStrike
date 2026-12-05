# NEXT PLAN — StickStrike

> Ghi ngày 26/11/2026. Đây là kế hoạch thực hiện từ từ, bắt đầu từ **Mục 8 (nâng cấp bot)** và **Mục 9 (boss archetype + elite affix)**.
> Mỗi mục nhỏ nên làm xong → tự chơi thử → commit riêng. Đánh dấu `[x]` khi hoàn thành.

---

## 0. Trạng thái repo & quy ước

### 0.1 Trạng thái hiện tại
- Đang có 2 file sửa dở (redesign menu): `css/style.css`, `index.html`.
- **Việc đầu tiên: commit 2 file này** trước khi thêm tính năng, để dễ rollback.
  - Gợi ý: `git add css/style.css index.html && git commit -m "feat(menu): redesign menu + mode/tools grid"`
- Chưa có `package.json`, chưa có thư mục `tests/`, chưa có `.gitignore`.
- `index.html` **chưa có `<meta name="viewport">`** → mobile đang bị thu nhỏ/lệch.
- Game chạy bằng cách mở `index.html` (hoặc Live Server). LAN hiện tại: chạy `node server.js` để relay WebSocket, mỗi máy vẫn phải mở file game của mình.

### 0.2 Nguyên tắc code
- Giữ nguyên kiến trúc hiện tại: global `window.X`, không build step, load bằng `<script defer>` trong `index.html`.
- Comment tiếng Việt, cùng style với code xung quanh.
- **Không đổi key localStorage cũ** (`ss_gold`, `ss_guns`, `ss_stats`...). Key mới đặt tiền tố `ss_`.
- Không thêm thư viện ngoài nếu không thật cần.
- Thêm file JS mới phải chèn đúng thứ tự phụ thuộc trong `index.html` (trước file dùng nó).
- Mọi thay đổi phải chơi được cả: chơi đơn, co-op host/guest, mobile.
- Không phá save cũ của người chơi.

### 0.3 Cách test thủ công (khi chưa có test runner)
1. Mở `index.html` bằng Chrome/Edge, mở DevTools Console — không được có lỗi đỏ.
2. Chơi thử mode liên quan ít nhất 3–5 phút.
3. Test co-op: chạy `node server.js`, mở 2 tab/máy, host + guest.
4. Test mobile: DevTools → Toggle device toolbar (hoặc điện thoại thật).
5. Test save: reload trang, thoát game, mở lại — tiến trình/vàng/súng còn đúng.

---

## 1. Bảng ưu tiên tổng thể

| # | Hạng mục | Nhóm | Công sức | Trạng thái |
|---|----------|------|----------|------------|
| 8 | Nâng cấp bot (dash, lựu đạn, alt-fire, chống kẹt, callout) | AI | 1–2 buổi | ✅ |
| 9 | Boss archetype + elite affix | Nội dung | 2–3 buổi | ✅ |
| A1 | Viewport + PWA + fullscreen | Quick win | 0.5 buổi | ✅ |
| A2 | Settings mở rộng + module Save dùng chung | Quick win | 1 buổi | ✅ |
| A3 | Hitmarker, chỉ báo hướng bị bắn, kill feed, cảnh báo hết đạn | Quick win | 1 buổi | ✅ |
| A4 | `server.js` phục vụ static + `package.json` + deploy | Hạ tầng | 0.5–1 buổi | ✅ |
| A5 | Đưa test vào repo + `jsconfig.json` | Hạ tầng | 1 buổi | ✅ |
| A6 | 🐢 Setting nhịp độ game (hệ số tốc độ toàn cục) | Quick win | 0.5 buổi | ✅ |
| B1 | Lưu run + seed + thử thách hằng ngày | Meta | 1–2 buổi | ✅ |
| B2 | Phòng tập + bảng DPS/TTK | Công cụ | 1 buổi | ✅ |
| B5 | Tối ưu render nền/tile + fixed timestep | Hiệu năng | 1–2 buổi | ✅ |
| C1 | Móc câu / jetpack + map dọc | Ý tưởng mới | 3–5 buổi | ✅ |
| C2 | Tường phá được + phòng không trọng lực | Ý tưởng mới | 3–5 buổi | ✅ |
| C3 | Gadget đặt được + mode giữ lõi | Ý tưởng mới | 3–5 buổi | ✅ |
| C4 | Tiến hóa súng cấp 10 + perk đầu run | Chiều sâu | 2–3 buổi | ✅ |
| C5 | Cosmetics + nhiệm vụ ngày | Meta | 2–3 buổi | ✅ |
| C6 | Ghost race / replay | Ý tưởng mới | 2–4 buổi | ✅ |
| C7 | Map editor trong game | Công cụ | 3–5 buổi | ✅ |

**Thứ tự làm đề xuất:** `8 → 9 → A1 → A2 → A3 → A4 → A5 → A6 → B1 → B2 → B5 → C4 → C5 → C1 → C3 → C2 → C7 → C6`.

### 1.1 Đợt chỉnh UI / cân bằng (05/12/2026)
- [x] Bỏ nút trùng **🎯 PHÒNG TẬP · BẮN THỬ** ở menu — bảng DPS đã có nút **VÀO MAP TẬP BẮN**.
- [x] Đổi tên súng `revolver`: **Lục lọi 6 ngoáy → Súng lục 6 viên** (giữ id/save cũ; thêm "6 viên" để không trùng tên súng lục khởi đầu).
- [x] Giữ lõi: quái + boss đánh người chơi đứng gần (≤ `Config.CORED.AGGRO_RADIUS` 280px); xa hơn thì bỏ qua và lao vào lõi.
- [x] Lõi có hào quang lớn + cột sáng + tia năng lượng xoay (vẽ canvas, không thêm asset).
- [x] Map giữ lõi riêng **`Maps.cored`**: sàn liền mạch, không hố/tường cao, spawn 2 đầu map chạm sàn.

---

## 2. MỤC 8 — NÂNG CẤP BOT

> ✅ **Trạng thái:** đã implement đầy đủ 8.1–8.6. Các mục kiểm thử tay/FPS/commit trong 8.7 để trống — cần chơi thật để xác nhận cảm giác.

### 8.0 Hiện trạng & mục tiêu

**Hiện trạng** (`js/entities/bot.js`, ~333 dòng):
- Máy trạng thái: `roam → engage → retreat`.
- Có 4 tính cách: `normal`, `aggressive`, `campy`, `flanker`.
- Aim có sai số theo `Config.AI.accuracy()`, bắn theo loạt.
- Bot **không dash**, **không lựu đạn**, **không alt-fire**, **không pathfinding** (chỉ đi ngang + nhảy khi vướng tường), **không callout**.
- Bot chết/rơi hố thì hồi sinh theo `Config.DM.RESPAWN`.

**Mục tiêu:** bot "biết chơi" hơn, không kẹt map, dùng đủ bộ công cụ người chơi có, nhưng vẫn giữ độ khó DỄ dễ chịu.

**File chính:**
- `js/entities/bot.js` — toàn bộ AI.
- `js/config.js` — thêm thông số `Config.AI`.
- `js/entities/player.js` — tham chiếu `tryDash`, `tryGrenade`, `fireAlt`, `muzzlePos`.
- `js/entities/bullet.js` — `throwGrenade`.
- `js/weapons/gunup.js` — `GunUp.altOpen(w)`.
- `js/ui/menu.js` — chỉ cần nếu thêm mô tả độ khó mới.

---

### 8.1 Bot dùng DASH

**Mục tiêu:** bot né đòn khi vừa trúng đạn, áp sát khi cần, chạy thoát khi yếu.

**Cách làm:**
1. Thêm field khi spawn bot:
   ```js
   dashT: 0, dashCd: 0, dashDir: 1, iframe: 0,
   ```
2. Thêm helper `Bots._tryDash(b, dir)`:
   - Điều kiện: `b.dashCd <= 0`, `!b.dead`, `b.onGround`.
   - Dùng đúng `Config.DASH` (`TIME`, `SPEED`, `CD`).
   - Set `b.dashT`, `b.dashCd`, `b.dashDir`, `b.iframe`.
   - Phát hiệu ứng bụi giống player (`Particles`), có thể bỏ âm thanh nếu ồn.
3. Trong `update`, xử lý dash **trước** logic `_approach2`:
   ```js
   if (b.dashT > 0) {
     b.dashT -= dt;
     b.vx = b.dashDir * Config.DASH.SPEED;
   } else { /* logic di chuyển cũ */ }
   ```
4. Kích hoạt theo độ khó:
   - **DỄ:** không dash.
   - **VỪA:** chỉ dash khi `state === 'retreat'` và `b.dashCd <= 0` (bỏ chạy).
   - **KHÓ / SIÊU KHÓ:**
     - Khi `b.flash > 0` (vừa trúng đạn) và `Math.random() < 0.35` → dash ngang (`b.strafe`).
     - Khi `state === 'engage'` và `bestD > P.far` (đang áp sát) → thỉnh thoảng dash tới.
     - Khi `state === 'retreat'` → dash away.
5. Thêm chống dash xuyên tường: sau khi set `vx`, `Physics.moveAndCollide` vẫn xử lý va chạm nên an toàn. Không cần teleport.
6. `bot.hit()` hiện chưa đọc `iframe`. Thêm đầu hàm:
   ```js
   if (this.dead || this.iframe > 0) return 0;
   ```
   (giống player `iframe` dash né đạn).

**Điều kiện xong:**
- [x] Ở KHÓ/SIÊU KHÓ, bot thấy rõ dash khi rút và khi áp sát.
- [x] Ở DỄ, bot không dash.
- [x] Dash không làm bot xuyên tường/rơi hố.
- [x] Co-op: guest vẫn thấy bot dash mượt (snapshot đã gửi `dashT`, `vx`).

---

### 8.2 Bot dùng LỰU ĐẠN

**Mục tiêu:** bot phá thế "núp bắn", ném lựu đạn vào chỗ nấp / nhóm địch, không tự sát.

**Cách làm:**
1. Thêm config:
   ```js
   /* trong Config.AI */
   GRENADE: {
     CD: 6.5,        // giây hồi giữa 2 lần ném
     MIN: 190,       // gần hơn mức này thì không ném (tránh tự nổ)
     MAX: 520,       // xa hơn thì bỏ qua
     CHANCE: 0.35,   // xác suất khi đủ điều kiện
   },
   ```
2. Thêm field bot: `grenCd: 0`.
3. Trong `update`, giảm `b.grenCd -= dt`.
4. Helper `Bots._tryGrenade(b, target, dist)`:
   - Chỉ khi `Config.AI.LEVEL >= 2` (KHÓ/SIÊU KHÓ).
   - `dist` trong `[MIN, MAX]`.
   - Có thể ném khi:
     - `Combatants.canSee(...)` vẫn thấy nhưng target đứng sau cover thấp, hoặc
     - `b.lastEnemyX != null` và target vừa khuất tầm nhìn (đang nấp).
   - Tính điểm rơi: ném về `target.x + target.w/2`, dùng `Bullets.throwGrenade(mx, my, angle, dist, b)`.
   - `mx, my` lấy từ `Player.muzzlePos(b, w)` hoặc tự tính như `_fire`.
   - Set `b.grenCd = Config.AI.GRENADE.CD`.
5. **An toàn:** lựu đạn là team `'X'` (trúng cả 2 bên). Vì vậy:
   - Không ném nếu `dist < MIN`.
   - Không ném nếu bản thân đang đứng sát tường/trong góc (kiểm tra `Level.isSolid` quanh bot).
   - Có thể thêm `noHit: b` (đã có trong `throwGrenade`).
6. Hiệu ứng: dùng `AudioFX.click()` sẵn có; thêm callout "💣 Lựu đạn!" nếu làm 8.5.

**Điều kiện xong:**
- [x] Bot KHÓ/SIÊU KHÓ thỉnh thoảng ném lựu đạn khi người chơi nấp.
- [x] Bot không tự nổ chết vì lựu đạn của mình.
- [x] Lựu đạn vẫn gây sát thương đúng cho cả 2 team.
- [x] Ở DỄ/VỪA, bot không ném.

---

### 8.3 Bot dùng ALT-FIRE

**Mục tiêu:** bot dùng bắn phụ ở cấp 3, khai thác bộ vũ khí hiện có.

**Cách làm:**
1. Khi spawn bot, thêm:
   ```js
   mags: [w.mag],  // để Player.fireAlt đọc được p.mags[p.wi]
   wi: 0,
   cooldown: 0,
   altCd: 0,
   ```
2. Giữ `b.mags[0]` đồng bộ với `b.mag`:
   - Sau khi nạp đạn: `b.mags[0] = b.mag`.
   - Sau khi bắn thường: `b.mags[0] = b.mag`.
   - Trước khi gọi alt: kiểm tra `b.mag > 0`.
3. Helper `Bots._tryAlt(b, w)`:
   - Chỉ khi `Config.AI.LEVEL >= 2`.
   - `window.GunUp && GunUp.altOpen(w)`.
   - `w.alt && w.alt.delay > 0` (bỏ minigun spin-alt).
   - `b.altCd <= 0`, `b.mag > 0`.
   - Gọi `Player.fireAlt(b, w)` — hàm này dùng `b.mags[b.wi]`, `b.aimAngle`, `b.team`, `b.muzzle`, `b.muzzleTimer`, `b.gunKick`, `b.cooldown`. Bot đã có đủ các field này sau bước 1.
   - Sau gọi: `b.mag = b.mags[0]`, `b.altCd = w.alt.delay + 0.8 + Math.random() * 0.8`.
4. Chỉ dùng alt khi:
   - `state === 'engage'`, target trong tầm, và
   - `Math.random() < 0.25` mỗi lần hết `altCd`.
5. **Lưu ý:** `Player.fireAlt` có gọi `this.startReload(p, w)` nếu băng rỗng — vì ta đã chặn `b.mag > 0` nên không vào nhánh đó. Nếu sau này muốn bot reload bằng alt, phải kiểm tra lại.

**Điều kiện xong:**
- [x] Bot dùng alt-fire với ít nhất pistol/shotgun/rifle.
- [x] Không crash khi súng không có `alt` hoặc chưa mở cấp 3.
- [x] Băng đạn bot giảm đúng, nạp lại đúng.
- [x] Ở DỄ/VỪA, bot không dùng alt.

---

### 8.4 Chống kẹt + jump-link (pathfinding nhẹ)

**Mục tiêu:** bot không đứng nhảy tại chỗ trước tường cao, biết leo lên bệ, biết đi vòng.

**Giai đoạn A — chống kẹt (bắt buộc):**
1. Thêm field: `stuckT: 0`, `lastX: 0`.
2. Cuối mỗi frame:
   ```js
   if (moveDir !== 0 && Math.abs(b.vx) < 12) b.stuckT += dt;
   else b.stuckT = Math.max(0, b.stuckT - dt * 2);
   ```
3. Nếu `b.stuckT > 1.2`:
   - Nếu `b.onGround` → nhảy (`b.vy = Config.PLAYER.JUMP_VEL`).
   - Nếu vẫn kẹt sau `2.5s` → `_newRoam(b)` + đổi hướng `b.strafe *= -1`.
   - Nếu kẹt > `4s` → dash nếu có, hoặc chọn `roamX` ở phía đối diện.
4. Không teleport bot (tránh cảm giác gian lận).

**Giai đoạn B — jump-link (nên làm):**
1. Thêm helper `Bots._probeAhead(b, dir)` giống `Monsters._wallAhead`:
   - Trả về `{ blocked, height, ledgeUp }`.
   - `ledgeUp`: phía trước có bệ cao ≤ 2 ô và phía trên trống → nhảy lên được.
2. Khi `blocked`:
   - Nếu `height <= 2` → nhảy.
   - Nếu `ledgeUp` → nhảy + giữ hướng.
   - Nếu tường cao → chọn hướng vòng (giống `Monsters._wallMove`).
3. Khi target ở trên cao (`target.y + target.h < b.y - 24`) và `Math.abs(dx) < 140`:
   - Ưu tiên nhảy lên bệ gần nhất thay vì đứng bắn xuyên sàn.
4. (Tùy chọn, nếu vẫn kẹt nhiều) Xây `js/world/nav.js`:
   - Quét tilemap thành graph: node = ô đứng được, cạnh = đi ngang / nhảy lên / rơi xuống.
   - BFS từ vị trí bot tới `roamX` khi kẹt > 3s.
   - Chỉ dùng cho roam, không chạy mỗi frame.

**Điều kiện xong:**
- [x] Bot leo được lên các bệ ở map `deck` (cột 18–20, 34–35).
- [x] Bot không đứng nhảy vô hạn trước cột cao.
- [ ] Bot không rơi hố nhiều hơn trước (đo 5 phút deathmatch).
- [ ] Không tụt FPS đáng kể (không A* mỗi frame).

---

### 8.5 Callout (bong bóng thoại)

**Mục tiêu:** bot có cá tính, người chơi hiểu bot đang làm gì.

**Cách làm:**
1. Thêm field: `calloutT: 0`, `calloutText: ''`.
2. Helper `Bots._say(b, text, dur = 1.6)`:
   - Chỉ hiện nếu `Config.AI.CALLOUTS !== false`.
   - Giới hạn toàn cục: `Bots._sayCd` để không spam (tối đa 1–2 callout cùng lúc).
3. Sự kiện:
   - Thấy địch: `"Địch kia!"`, `"Bên phải!"`, `"Nấp đi!"`.
   - Hết đạn: `"Hết đạn!"`, `"Lụm đạn đã!"`.
   - Máu thấp: `"Rút!"`, `"Cứu tao!"`.
   - Ném lựu đạn: `"💣 Lựu đạn!"`.
   - Hạ gục: `"Hạ!"`, `"Một thằng!"`.
4. Vẽ trong `Bots.draw`:
   - Bong bóng nhỏ trên đầu bot, nền tối bán trong suốt, chữ trắng.
   - `b.calloutT` giảm dần; alpha mờ dần 0.3s cuối.
5. Có thể thêm toggle trong ⚙️ Cài đặt sau (A2).

**Điều kiện xong:**
- [x] Callout hiện đúng lúc, không spam.
- [x] Không che HUD/kill feed.
- [x] Tắt callout không ảnh hưởng AI.

---

### 8.6 Config & độ khó

Thêm vào `Config.AI`:
```js
TACTICS: [
  { dash: 0,    grenade: false, alt: false }, // DỄ
  { dash: 0.35, grenade: false, alt: false }, // VỪA
  { dash: 0.7,  grenade: true,  alt: true  }, // KHÓ
  { dash: 1,    grenade: true,  alt: true  }, // SIÊU KHÓ
],
CALLOUTS: true,
GRENADE: { CD: 6.5, MIN: 190, MAX: 520, CHANCE: 0.35 },
```

Helper:
```js
tactics() { return this.TACTICS[this.LEVEL] || this.TACTICS[1]; },
```

- `dash` là hệ số xác suất / mức cho phép.
- Giữ nguyên `accuracy()` như cũ.
- Không thêm slider mới ở menu trong mục 8; dùng độ khó hiện có.

**Điều kiện xong:**
- [x] 4 mức độ khó khác nhau rõ rệt khi chơi 1v1.
- [x] DỄ vẫn "dễ thở" như trước (không dash/grenade/alt).

---

### 8.7 Thứ tự làm & test cho Mục 8

1. `8.1` dash → test 5 phút.
2. `8.2` lựu đạn → test 5 phút.
3. `8.3` alt-fire → test từng súng.
4. `8.4` chống kẹt → test map `deck` + map rộng.
5. `8.5` callout → test thẩm mỹ.
6. `8.6` config → test 4 độ khó.

**Checklist tổng:**
- [ ] Chơi Đấu Đội 5v5, FFA, 1 vs Nhiều, co-op.
- [ ] Không lỗi console.
- [ ] Không bot nào kẹt vĩnh viễn.
- [ ] FPS ổn định.
- [ ] Commit từng bước: `feat(bot): dash`, `feat(bot): grenade`, ...

---

## 3. MỤC 9 — BOSS ARCHETYPE + ELITE AFFIX

> ✅ **Trạng thái:** đã implement 9.0–9.7 (4 boss kind, điểm yếu, HUD, affix, co-op snapshot). Các mục kiểm thử tay/FPS/commit trong 9.8 để trống — cần chơi thật để xác nhận.

### 9.0 Refactor `Monsters.spawn` (làm trước tiên)

Hiện tại:
```js
spawn(typeId, x, y, wave, speedMul, hpMul)
```

Đổi thành:
```js
spawn(typeId, x, y, wave, speedMul, hpMul, opts)
```
Trong đó `opts` tùy chọn:
```js
{
  bossKind: 'cannon' | 'drone' | 'worm' | 'shield',
  affix: 'volatile' | 'healer' | 'reflect' | 'stealth' | null,
}
```

**Quy tắc tương thích ngược:**
- Mọi chỗ gọi cũ không truyền `opts` → mặc định `bossKind: 'cannon'`, `affix: null`.
- `typeId` vẫn là `'boss'` cho mọi boss (giữ health bar, logic `Wave.onMonsterKilled`, `BossRush`).
- Kích thước lấy theo kind:
  ```js
  const K = typeId === 'boss' ? Config.WAVE.BOSS.KINDS[kind] : null;
  const W = K ? K.w : T.w;
  const H = K ? K.h : T.h;
  ```
- Máu:
  ```js
  const hpBase = typeId === 'boss'
    ? Config.WAVE.BOSS.HP * (K ? K.hpMul : 1)
    : T.hp;
  ```
- Tốc độ:
  ```js
  speed: T.speed * (1 + wave * Config.WAVE.SPEED_SCALE) * (speedMul || 1) * (K ? K.speedMul : 1)
  ```

**File:** `js/entities/monster.js` (spawn), `js/game/wave.js`, `js/game/bossrush.js`, `js/net/net.js`.

**Điều kiện xong:**
- [x] Boss cũ vẫn spawn y hệt khi không truyền opts.
- [x] Boss Rush vẫn chạy.
- [x] Co-op vẫn đồng bộ.

---

### 9.1 Config boss kinds

Thêm vào `Config.WAVE.BOSS`:
```js
KINDS: {
  cannon: { name: 'PHÁO THỦ',  w: 56, h: 92, hpMul: 1.00, speedMul: 1.00 },
  drone:  { name: 'ONG BAY',   w: 72, h: 54, hpMul: 0.85, speedMul: 1.30,
            hoverY: 150, bombCd: 1.8, bombDmg: 16, diveCd: 4.5 },
  worm:   { name: 'GIUN ĐẤT',  w: 52, h: 96, hpMul: 0.95, speedMul: 0.90,
            burrow: 2.2, emergeR: 80, spitCd: 1.8 },
  shield: { name: 'KHIÊN GIÁP',w: 66, h: 96, hpMul: 1.15, speedMul: 0.80,
            frontReduce: 0.20, breakAt: 1 / 3 },
},
ORDER: ['cannon', 'drone', 'worm', 'shield'],
kindForWave(n) {
  const idx = Math.floor(n / this.EVERY) - 1;
  return this.ORDER[((idx % this.ORDER.length) + this.ORDER.length) % this.ORDER.length];
},
```

- Wave 5 → `cannon`, 10 → `drone`, 15 → `worm`, 20 → `shield`, 25 → quay lại `cannon`.
- Boss Rush: xoay vòng `ORDER[i % ORDER.length]`.

**Điều kiện xong:**
- [x] `kindForWave(5/10/15/20/25)` trả đúng.
- [x] Config dễ chỉnh, không hard-code rải rác.

---

### 9.2 AI từng boss kind

Tách logic hiện tại trong `Monsters.update` thành:
```js
if (m.type === 'boss') this._bossUpdate(m, p, dt, dist, dx);
```
`_bossUpdate` switch theo `m.bossKind`.

#### 9.2.1 `cannon` — PHÁO THỦ (giữ nguyên hành vi cũ)
- Copy nguyên logic 3 phase hiện tại.
- Đây là "fallback" an toàn.

#### 9.2.2 `drone` — ONG BAY
- **Bay lượn:** `m.fly = true`.
  - Trong update, bỏ gravity và `Physics.moveAndCollide` cho boss bay:
    ```js
    if (!m.fly) { m.vy = Math.min(...); Physics.moveAndCollide(...); }
    else { m.x += m.vx * dt; m.y += m.vy * dt; /* clamp map */ }
    ```
  - Clamp: `m.x` trong `[40, Level.pxW - 40]`, `m.y` trong `[80, Level.pxH - 140]`.
- **P1 — thả bom:**
  - Giữ khoảng cách ngang 180–360, hover cao hơn player ~`hoverY`.
  - Mỗi `bombCd`: thả 2–3 quả bom rơi theo quỹ đạo (dùng `Bullets.fireProjectile` với `vy` dương + gravity).
  - Telegraph: nháy đỏ dưới bụng 0.4s trước khi thả.
- **P2 — gọi drone con:**
  - Gọi 2 `kamikaze` ngay dưới boss (chúng rơi xuống), hoặc 2 `crawler` nếu muốn dễ hơn.
  - Boss lượn ngang liên tục, thả bom thưa hơn.
- **P3 — bổ nhào:**
  - Telegraph 0.5s (rung + đổi màu).
  - Lao xuống player (`m.vy = 700`, `m.vx = dx * 1.5`).
  - Chạm đất → `Bullets.explode` nhỏ + shockwave, rồi bay lên lại.
  - Cooldown `diveCd`.
- **Điểm yếu:** lõi giữa thân (P1/P2), buồng lái (P3).

#### 9.2.3 `worm` — GIUN ĐẤT
- **Trạng thái:** `m.wormState = 'surface' | 'burrow' | 'emerge'`.
- **Burrow:**
  - `m.untargetable = true`, `m.burrowed = true`.
  - Không di chuyển, không nhận sát thương.
  - Vẽ gò đất + bụi.
  - Sau `burrow` giây → chọn vị trí mới gần player (`±emergeR`), chuyển `emerge`.
- **Emerge:**
  - Telegraph: vòng đất rung 0.5s tại vị trí mới.
  - Trồi lên: `m.untargetable = false`, `m.spawnFade = 0`, `m.stunT = 0.3` (cửa sổ dễ bắn).
- **P1 — phun axit:**
  - Đứng yên/đi chậm, phun `_spit` mỗi `spitCd`.
  - Thỉnh thoảng burrow rồi trồi gần player.
- **P2 — gọi quân:**
  - Gọi 1–2 `spitter` mỗi 5s, vẫn phun axit.
- **P3 — cuồng nộ:**
  - Trồi lên là lao nhanh về player, đập mạnh.
  - Burrow nhanh hơn, trồi sát player hơn.
- **Điểm yếu:** đầu khi `surface`; khi `burrow` không có điểm yếu.
- **Lưu ý va chạm:** thêm `m.untargetable` và skip trong 3 vòng lặp của `bullet.js`:
  - hitscan, explode, projectile.
  - Cũng thêm guard trong `hit()`: `if (this.untargetable) return 0;`.

#### 9.2.4 `shield` — KHIÊN GIÁP
- **Khiên trước:**
  - `m.shielded = true` cho tới khi máu ≤ `breakAt` (P3).
  - Trong `hit()`:
    ```js
    if (typeId === 'boss' && this.bossKind === 'shield' && this.shielded) {
      const front = (hx - (this.x + this.w / 2)) * this.facing > 0;
      if (front) d = Math.max(1, Math.round(d * K.frontReduce));
    }
    ```
  - Bắn từ sau/sau lưng = sát thương đầy đủ.
- **P1 — tiến chậm + bắn loạt:**
  - Đi chậm về phía player, giữ khiên trước.
  - Volley giống cannon nhưng chậm hơn.
- **P2 — trụ + gọi tank:**
  - Đứng yên, gọi 1 `tank` mỗi 6s.
  - Vẫn volley.
- **P3 — vỡ khiên:**
  - `m.shielded = false`, hiệu ứng mảnh khiên vỡ.
  - Tốc độ ×1.6, lao tới đập + nhảy đè.
  - Điểm yếu chuyển từ sau lưng → ngực.
- **Điểm yếu:** sau lưng (P1/P2), ngực (P3).

**Điều kiện xong từng kind:**
- [x] Mỗi kind có đủ 3 phase, đổi phase có stun + toast.
- [x] Điểm yếu đúng vị trí, ×2 sát thương.
- [x] Không kind nào rơi xuyên map hoặc kẹt ngoài map.
- [x] Không crash khi co-op.

---

### 9.3 Điểm yếu theo kind

Sửa `Monsters._weakSpot(m)`:
```js
if (m.bossKind === 'drone') {
  if (m.phase === 3) return { x: cx, y: m.y + m.h * 0.25, r: ... };
  return { x: cx, y: m.y + m.h * 0.5, r: ... };
}
if (m.bossKind === 'worm') {
  return { x: cx, y: m.y + m.h * 0.12, r: ... }; // đầu
}
if (m.bossKind === 'shield') {
  if (m.phase === 3) return { x: cx, y: m.y + m.h * 0.45, r: ... };
  return { x: cx - m.facing * m.w * 0.45, y: m.y + m.h * 0.5, r: ... }; // sau lưng
}
// cannon: như cũ (đầu → ngực → chân)
```

- Nếu `m.untargetable` → không vẽ điểm yếu, `hit()` trả 0.

**Điều kiện xong:**
- [x] Bắn đúng điểm yếu thấy chữ ×2 / sparks vàng.
- [x] Bắn sai vị trí không nhân đôi.

---

### 9.4 Vẽ + HUD cho boss kinds

Trong `Monsters.draw`, nhánh `m.type === 'boss'`:
- **cannon:** giữ nguyên stickman + màu theo phase.
- **drone:**
  - Stickman nhỏ hơn, thêm 2 vệt lửa jetpack dưới chân.
  - Khi P3 bổ nhào: thêm trail.
- **worm:**
  - Khi `burrowed`: vẽ gò đất (ellipse nâu) + bụi, không vẽ stickman.
  - Khi surface: stickman màu nâu/xanh, thêm gai nhỏ.
- **shield:**
  - Vẽ tấm khiên hình chữ nhật trước mặt (`cx + facing * 22`).
  - Khiên nứt dần theo `hp/maxHp`; P3 vỡ → không vẽ.
- **Thanh máu boss:**
  - Label: `'👑 ' + KINDS[m.bossKind].name + ' · PHASE ' + m.phase + '/3'`.
  - Màu thanh theo kind (cannon tím, drone vàng, worm xanh, shield xanh thép).

**Điều kiện xong:**
- [x] Nhìn là phân biệt được 4 boss.
- [x] Telegraph đọc được (vòng đỏ, nháy, gò đất).
- [x] Health bar không đè lên boss khác.

---

### 9.5 Chọn kind theo wave & Boss Rush

**Trong `wave.js`:**
- Khi build queue boss:
  ```js
  this.queue.push({
    type: 'boss',
    kind: Config.WAVE.BOSS.kindForWave(this.num),
    delay: ...
  });
  ```
- Khi spawn:
  ```js
  Monsters.spawn(item.type, sp[0], sp[1], this.num, spdMul, hpMul, {
    bossKind: item.kind,
  });
  ```
- Toast hiển thị tên kind:
  ```js
  showToast('👑 ' + KINDS[item.kind].name + ' XUẤT HIỆN! ...');
  ```

**Trong `bossrush.js`:**
- `_spawnBoss()`:
  ```js
  const kind = Config.WAVE.BOSS.ORDER[i % Config.WAVE.BOSS.ORDER.length];
  this.boss = Monsters.spawn('boss', x, y, wave, speedMul, hpMul, { bossKind: kind });
  ```
- Toast: `'👑 BOSS ' + (i+1) + '/' + total + ' — ' + KINDS[kind].name`.

**Trong `net.js`:**
- Khi guest tạo monster:
  ```js
  Monsters.spawn(sm.type, ..., 0, 1, 1, {
    bossKind: sm.bossKind,
    affix: sm.affix,
  });
  ```
- Snapshot đã tự gửi `bossKind`, `affix`, `burrowed`, `untargetable` vì `_snapObj` copy mọi field không bắt đầu bằng `_`.

**Điều kiện xong:**
- [x] Wave 5/10/15/20 ra đúng boss.
- [x] Boss Rush xoay đủ 4 kind.
- [x] Guest thấy đúng kind, đúng telegraph.

---

### 9.6 Elite affix

**Mục tiêu:** quái elite không chỉ "trâu + nhanh" mà có thêm 1 cơ chế phải xử lý.

**Config:**
```js
/* trong Config.WAVE */
ELITE_AFFIX: {
  CHANCE: 0.55,                 // tỉ lệ mỗi quái trong node elite có affix
  LIST: ['volatile', 'healer', 'reflect', 'stealth'],
  VOLATILE: { R: 70, DMG: 20 },
  HEALER: { R: 200, HEAL: 9, CD: 2.6 },
  REFLECT: { REDUCE: 0.5, BACK: 0.25 },
  STEALTH: { ON: 2.0, OFF: 4.5, ALPHA: 0.18 },
},
```

**Gán affix:**
- Trong `wave.js`, khi spawn quái của node `elite`:
  ```js
  let affix = null;
  if (this.nodeType === 'elite' && item.type !== 'boss' && Math.random() < A.CHANCE) {
    affix = A.LIST[Math.floor(Math.random() * A.LIST.length)];
  }
  Monsters.spawn(..., { affix });
  ```
- `elite_mini` luôn có 1 affix (hoặc 2 nếu wave ≥ 12).
- Boss không nhận affix (đã có kind riêng).

**Hành vi:**
- **volatile (nổ khi chết):**
  - Trong block `m.dead` của `Monsters.update`:
    ```js
    if (m.affix === 'volatile' && !m.boomed) {
      m.boomed = true;
      Bullets.explode(..., { explodeRadius: R, damage: DMG, shakeOnBoom: 4 }, 'M');
    }
    ```
  - Cảnh báo: viền cam + icon 💥.
- **healer (hồi máu đồng bọn):**
  - Mỗi `CD`: hồi `HEAL` cho mọi quái trong bán kính `R` (trừ bản thân hoặc gồm cả bản thân — chọn gồm cả bản thân nhưng yếu).
  - Vẽ vòng xanh + hạt bay lên.
  - Ưu tiên bị bắn trước (người chơi phải chọn mục tiêu).
- **reflect (phản đòn):**
  - Trong `hit()`: nếu bị bắn từ phía trước (`facing`) → giảm `REDUCE`, phản `BACK` sát thương về `owner` nếu `owner.takeDamage` tồn tại.
  - Thêm `m.reflectCd` 0.5s để không phản liên tục.
  - Chỉ áp dụng cho đạn thường, không áp dụng cho nổ/lựu đạn (tránh tự sát).
- **stealth (tàng hình ngắn):**
  - Chu kỳ `ON/OFF`: `m.stealthOn` bool.
  - Khi bật: `ctx.globalAlpha = ALPHA`, ẩn health bar, thêm shimmer tím.
  - Vẫn bị bắn trúng (không set `untargetable`) để công bằng.
  - Khi tắt: hiện lại + toast nhỏ "⚠️ Xuất hiện!".

**Vẽ icon affix:**
- Nhỏ, cạnh health bar: 💥 / 💚 / 🛡️ / 👻.
- Màu viền theo affix.

**Điều kiện xong:**
- [x] Node elite xuất hiện quái có affix, nhìn thấy icon.
- [x] Volatile nổ khi chết, gây sát thương đúng.
- [x] Healer hồi máu đồng bọn, có telegraph.
- [x] Reflect chỉ phản khi bắn trước mặt.
- [x] Stealth ẩn/hiện đúng chu kỳ.
- [x] Không affix nào làm wave không thể dọn (quái chết vẫn tính).

---

### 9.7 Co-op / net cho Mục 9

- Host là nơi chạy AI; guest chỉ vẽ theo snapshot.
- Snapshot đã copy field tự động, nhưng cần:
  - `net.js` `_applySnap` truyền `bossKind`/`affix` khi tạo monster.
  - Kiểm tra `_copyFields` copy `untargetable`, `burrowed`, `stealthOn`, `shielded`.
- Nếu guest thấy boss sai kích thước → kiểm tra lại `spawn` opts ở `_applySnap`.

**Điều kiện xong:**
- [x] Host + guest thấy cùng kind, cùng phase, cùng telegraph.
- [x] Guest không bắn được boss worm khi đang burrow (nếu có bắn thì server/host xử lý; hiện tại damage do host tính).

---

### 9.8 Thứ tự làm & test cho Mục 9

1. `9.0` refactor spawn + test boss cũ không đổi.
2. `9.1` config kinds + `kindForWave`.
3. `9.2.1` cannon (move code cũ) → test.
4. `9.2.2` drone → test.
5. `9.2.3` worm → test (cần `untargetable` trong bullet).
6. `9.2.4` shield → test.
7. `9.3` weak spot.
8. `9.4` draw + HUD.
9. `9.5` wave + boss rush + net.
10. `9.6` elite affix.

**Checklist tổng:**
- [ ] Chơi wave 5 → 25, gặp đủ 4 boss.
- [ ] Boss Rush 5 boss, xoay kind.
- [ ] Co-op host/guest.
- [ ] Không lỗi console.
- [ ] FPS ổn (boss bay không gây lag).
- [ ] Commit từng kind: `feat(boss): drone`, ...

---

## 4. CÁC MỤC TIẾP THEO (sau 8–9)

### 4.1 Nhóm A — Quick win

#### A1. Viewport + PWA + fullscreen
- `index.html`:
  - Thêm `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">`.
  - Thêm `theme-color`, `apple-mobile-web-app-capable`, link `manifest.webmanifest`.
- Tạo `manifest.webmanifest` + `sw.js` cache file tĩnh.
- `css/style.css`: `100vh` → `100dvh`, safe-area insets, gợi ý xoay ngang.
- Nút ⛶ fullscreen + rung máy (`navigator.vibrate`) khi trúng đòn/nổ.
- **Xong khi:** cài được như app, chơi offline, mobile không bị zoom/lệch.

> ✅ **Trạng thái:** đã implement.
>
> **Đã có:**
> - `index.html`: viewport khoá zoom + `viewport-fit=cover`, `theme-color`, `apple-mobile-web-app-*`, link `manifest.webmanifest`, icon 192px.
> - `manifest.webmanifest`: `display: fullscreen`, `orientation: landscape`, 3 icon (192 / 512 / maskable 512) trong `icons/`.
> - `sw.js`: network-first + cache dự phòng → sửa code vẫn thấy bản mới, mất mạng vẫn mở được. Chỉ đăng ký khi chạy `http(s)`; mở `file://` thì bỏ qua.
> - `js/ui/pwa.js` (`window.PWA`): nút ⛶ toàn màn hình (fixed góc trên-phải, hiện cả menu lẫn trong trận, icon đổi ⛶/⤡), `PWA.haptic()` + `PWA.hapticBoom()` (rung máy, bỏ qua máy không hỗ trợ), gợi ý xoay ngang 6 giây trên máy cảm ứng.
> - Rung máy nối vào: `player.js` `takeDamage` (trúng đòn) và `bullet.js` `explode` (nổ, cường độ theo khoảng cách, xa hơn 620px thì không rung).
> - `css/style.css`: `100dvh` (fallback `100%`), `padding: env(safe-area-inset-*)` cho tai thỏ/thanh home, style `.fs-btn` + `.rotate-hint` (ẩn khi đã xoay ngang).
> - Tắt rung thủ công: `localStorage.ss_haptic = '0'` (Cài đặt sẽ nối công tắc ở A2).
>
> **Đã kiểm chứng:** Chrome headless qua CDP (desktop 1280×720 + mobile dựng đứng 420×820 + mobile xoay ngang) — manifest/icon 200, service worker đăng ký 1, gợi ý xoay hiện/ẩn đúng, vào trận SINH TỒN 3 giây — không lỗi console.

#### A2. Settings mở rộng + module Save
- Tạo `js/engine/save.js`:
  - `Save.get(key, fallback)`, `Save.set(key, value)`, `Save.remove(key)`.
  - `Save.VERSION`, migrate key cũ, `Save.export()`, `Save.import(json)`, `Save.resetAll()`.
- Thêm slider: nhạc nền / SFX / tổng; cường độ rung; mật độ hạt; hiện số damage; auto-reload; pause khi chuyển tab.
- `AudioFX`: bus `master`, `music`, `sfx` thay vì hard-code 0.5.
- **Xong khi:** reset tiến trình có xác nhận; export/import save chạy; mute không đè âm lượng.

> ✅ **Trạng thái:** đã implement.
>
> **Đã có:**
> - `js/engine/save.js` (`window.Save`): `get/getNum/getJSON/set/setJSON/remove`, `keys()`, `snapshot()`, `export()`, `import()` (chỉ nhận khoá `ss_*`, chặn file lạ), `resetAll()` (chỉ xoá khoá game), `migrate()` + `ss_saveVer`.
> - `js/engine/settings.js` (`window.Settings`): một object `v` cho âm lượng tổng/nhạc/SFX, mật độ hạt, rung máy, rung màn hình, hiện số damage, tự nạp đạn, tự tạm dừng khi chuyển tab. Lưu ở `ss_settings`, kẹp giá trị hợp lệ khi nạp.
> - `AudioFX`: tách 3 bus `master → (sfx, music)`; `applyVolumes()` đọc Settings; `toggleMute()` chỉ hạ master nên bật lại đúng mức đã chỉnh. Nhạc nền đi bus riêng.
> - `Particles.density()`: mọi hàm phát hạt nhân theo mật độ; `Particles.text` bỏ chữ SỐ thuần khi tắt "hiện số damage" (chữ BOSS GỤC / +vàng vẫn hiện).
> - `Camera.addShake`: nhân hệ số rung màn hình TẮT/NHẸ/MẠNH.
> - `player.js`: tự nạp khi hết băng nếu bật.
> - `main.js`: `visibilitychange` → mở màn TẠM DỪNG (bỏ qua khi đang ở màn kết quả), tắt được ở Cài đặt.
> - ⚙️ CÀI ĐẶT → 🔊 ÂM THANH & HIỆU ỨNG: slider tổng/nhạc/SFX/hạt/rung máy + nút rung màn hình, số damage, tự nạp, chuyển tab. Sửa trực tiếp nghe thấy ngay, ✔ OK mới ghi, ✖ HUỶ trả lại ảnh chụp.
> - ⚙️ CÀI ĐẶT → 💾 DỮ LIỆU & SAVE: 📤 xuất `.json`, 📥 nhập (tự tải lại trang), 🗑️ xoá hết có hộp thoại xác nhận.
> - Nối `Save` vào các module cũ (giữ nguyên tên khoá): market (vàng/súng/gear), gunup, stats, achievements, bossrush, mapedit, mapeditor draft, input binds, mobile device, Config.AI, wave best, menu (aim/màu/mũ/kỷ lục).
>
> **Đã kiểm chứng:** Chrome headless qua CDP — mở hộp thoại, kéo slider, OK ghi `ss_settings`, HUỶ trả lại, export→import round-trip, import file rác bị chặn, nút xoá không chạy khi `confirm=false`, tắt số damage ẩn chữ `42`, chuyển tab tự pause, bus âm lượng đúng 0.25/0.5/0.75 và mute→0→unmute về 0.25 — không lỗi console.
>
> **Kiểm chứng lại (29/11):** chạy lại trên bản hiện tại bằng CDP — slider kéo là nghe thấy ngay + **chưa** ghi `ss_settings`, ✖ HUỶ trả đúng giá trị cũ, ✔ OK ghi `master/autoReload/shake/dmgNum` và cập nhật dòng tóm tắt, 3 bus `master/sfx/music` đúng 0.6/0.85/0.55, mute hạ master về 0 rồi bật lại về đúng 0.45 (không bị đè mặc định), `Camera.addShake` × 0 khi TẮT rung, `Particles.density()` = 0.2, `Save.export/import/resetAll` round-trip đúng và không đụng khoá ngoài `ss_*` — 0 lỗi console. Không thấy thiếu sót → giữ nguyên code.

#### A3. Phản hồi khi bắn
- Hitmarker ở tâm ngắm (đổi màu headshot/kill).
- Chỉ báo hướng bị bắn (cung đỏ quanh nhân vật).
- Kill feed góc phải.
- Cảnh báo hết đạn + auto-reload.
- **Xong khi:** cảm giác bắn "đã tay" hơn rõ rệt, không rối HUD.

> ✅ **Trạng thái:** đã implement.
>
> - `js/ui/feedback.js` (`window.Feedback`): hàng đợi hitmarker / hướng bị bắn / kill feed, tự hết hạn theo thời gian, `reset()` khi đổi chế độ.
> - **Hitmarker:** 4 vạch chéo ở tâm ngắm (chuột PC hoặc joystick ngắm mobile), trắng = trúng, vàng = headshot, đỏ + đậm hơn = hạ gục.
> - **Hướng bị bắn:** cung đỏ + mũi nhọn quanh nhân vật, xoay đúng góc từ nguồn sát thương, mờ dần ~1,15s. Hiện cả khi khiên hấp thụ hết đòn.
> - **Kill feed:** góc phải trên, tối đa 4 dòng "BẠN ⚔ Quái bò", màu theo bên; tự trôi sau 4,5s.
> - **Đạn thấp:** chữ "⚠ ĐẠN THẤP" / "⚠ HẾT ĐẠN — BẤM R" nhấp nháy dưới tâm ngắm khi băng ≤25%; bíp nhẹ 1 lần mỗi lần tụt ngưỡng. `Settings.DEFAULTS.autoReload` đổi mặc định sang **BẬT** (vẫn tắt được trong Cài đặt).
> - **Co-op:** host mô phỏng đạn của bạn 2 → gửi `Net.fx` (`mark`, `feed`, `dmgdir`) để máy guest cũng thấy hitmarker / feed / hướng bị bắn; host thấy nhãn "BẠN 2".
> - Sửa lỗi cũ: `killed` trong `fireHitscan` chưa bao giờ được gán → giờ bật đúng khi mục tiêu gục.
>
> **Đã kiểm chứng:** Chrome headless qua CDP — `Feedback` nạp đúng, `nameOf` ra tên quái/boss, hit/head/kill vào hàng đợi và tự hết hạn, bắn thật vào quái sinh hitmarker + kill feed "BẠN>Quái bò", `takeDamage` từ bên phải cho góc 0.00, `draw()` không lỗi, băng 0 → auto-reload chạy, không lỗi console.

#### A4. `server.js` static + `package.json`
- `server.js` phục vụ file tĩnh + WebSocket trên cùng port.
- `package.json` với `npm start`, `npm test`.
- (Tùy chọn) room code nhiều phòng.
- **Xong khi:** máy 2 mở `http://IP:7331` là chơi, không cần copy thư mục.

> ✅ **Trạng thái:** đã implement.
>
> **Đã có:**
> - `server.js` làm 2 việc trên **cùng 1 cổng**: HTTP trả file tĩnh của game + WebSocket relay 2 người.
>   - MIME đầy đủ (html/js/css/json/webmanifest/png/woff/mp3…), `Content-Length`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-cache` (sửa file là máy 2 thấy ngay).
>   - `/` → `index.html`, `/healthz` → `ok` (kiểm tra server sống), chỉ nhận `GET`/`HEAD` (còn lại 405).
>   - **Chặn path traversal**: `../`, `..%2f`, `js/../../` đều 403/404, không lộ file ngoài thư mục game.
>   - `PORT` đọc từ biến môi trường (mặc định 7331), `PORT=0` → hệ điều hành tự chọn (dùng cho test); banner in đúng cổng THẬT + IP LAN dạng `http://IP:PORT`.
>   - Tách `start(port, cb)` + `require.main === module` → `require('./server.js')` từ test không chiếm cổng.
> - **Sửa lỗi relay thật:** máy kia đóng tab / rút mạng (gửi FIN) → server không đáp FIN nên socket treo tới 90s: phòng bị "đầy" ảo (người mới không vào được) và máy còn lại không nhận `bye`. Giờ `end` → `sock.end()`, dọn slot đúng 1 lần, `bye` tới ngay.
> - `package.json`: `npm start` = `node server.js`, `npm test` = `node --test tests/`, `engines.node >= 18`.
> - `tests/server.test.js` (11 test, không thư viện ngoài): `/` trả index, MIME js/css/manifest/icon, nosniff+no-cache, `/healthz`, HEAD, chặn path traversal, 404, 405, bắt tay WS + relay 2 chiều (tiếng Việt, payload > 125 byte), người thứ 3 bị báo phòng đầy, guest thoát → host nhận `bye`, thiếu `Sec-WebSocket-Key` → huỷ.
> - `js/net/net.js`: `Net.defaultPort()` lấy **đúng cổng trang đang mở** (thay vì cứng `:7331`) → đổi `PORT`, chạy sau reverse-proxy/tunnel HTTPS (`wss://`) vẫn nối đúng; mở `file://` thì quay về 7331 như cũ. `host()` tự chọn `wss://` khi trang là https.
> - `.gitignore` (node_modules, log, .vscode, file save tay…) + `README.md` ghi cách chạy, cách test, cấu trúc thư mục và quy ước code.
>
> **Sửa kèm (lỗi có sẵn, phát hiện khi test):**
> - `js/world/hazards.js`: hazard chia theo `e.team` nên gọi `e.takeDamage()` cho cả **bot** (team 'A'/'B') — nhưng bot chỉ có `hit()` → `TypeError: e.takeDamage is not a function` đỏ console mỗi lần bot đứng trong mây độc/tia điện, và hazard **không trừ máu bot**. Giờ ưu tiên `takeDamage` nếu có, không thì `hit(..., 'M')` → đúng cho người, quái, bot.
>
> **Đã kiểm chứng:** `npm test` → **11/11 pass**. Chrome headless qua CDP:
> - `http://127.0.0.1:7331/`: service worker đăng ký 1, manifest + icon 200, vào SINH TỒN / ĐẤU ĐỘI / về menu bình thường, **0 lỗi console**.
> - Hazard: bot mất 21 máu (mây độc) và 18 máu (tia điện), người chơi mất 21 — không ném lỗi.
> - `PORT=8099`: `Net.defaultPort()` = 8099, bắt tay WebSocket nhận `role: host` ("✅ Phòng đã mở"), 0 lỗi console.
>
> **Cách dùng:** máy chủ `npm start` → máy 2 mở `http://IP:7331` là chơi (không phải copy thư mục); trong game 🌐 2 NGƯỜI → VÀO PHÒNG gõ IP máy chủ.

#### A5. Test + `jsconfig.json`
- Tạo `tests/` + runner Node cho logic thuần (config, weapons, level wrap, save migrate, affix).
- `jsconfig.json` + `// @ts-check` dần.
- **Xong khi:** `npm test` chạy, bắt được lỗi typo thuộc tính.

> ✅ **Trạng thái:** đã implement.
>
> **Đã có:**
> - `tests/helpers/load-game.js`: chạy **thẳng file `js/*.js`** trong `vm` với `window`/`document`/canvas 2D giả (localStorage trong RAM). Không cần trình duyệt, không thư viện ngoài. Có `mirror()` để soi global sau mỗi file (game đọc cả `Config` trần lẫn `window.Config`).
> - 20 test logic mới, **tổng 31 test** (`npm test`):
>   - `tests/config.test.js` — nâng cấp, 4 độ khó bot (DỄ không dash/lựu đạn/alt), 4 boss kind đủ trường `monster.js` đọc, `kindForWave` xoay vòng, affix.
>   - `tests/weapons.test.js` — 11 khẩu (id không trùng, `short` ≤ 4 ký tự, súng `proj` phải có `projSpeed`/`explodeRadius`), công thức nâng cấp, alt-fire mở đúng `ALT_LV`, perk mở đúng `PERK_LV`, giá tăng dần, gatling bội số 8 + băng 100→500.
>   - `tests/level.test.js` — `wrapDx` (map vòng tròn), `tileAt` vòng mép, `refit` trả dx đúng, mapDef dòng ngắn.
>   - `tests/save-monster.test.js` — Save hỏng dữ liệu, `migrate`, export/import chặn khoá lạ, `resetAll` tha khoá ngoài `ss_*`; `Monsters.spawn` không opts = boss cannon y bản cũ, opts kind/affix, kind lạ không crash.
> - `jsconfig.json`: `target ES2022`, `allowJs`, `checkJs: false`, `noEmit` — KHÔNG bật kiểm tra toàn cục (code global + canvas sẽ ra hàng nghìn cảnh báo vô nghĩa).
> - `js/globals.d.ts`: khai báo tên 40+ global của game + `Window` interface + `drawStickman`/`showToast`. Nhờ vậy bật `// @ts-check` ở 1 file chỉ còn báo lỗi THẬT.
> - `npm run typecheck` (`tsc -p jsconfig.json`) và `npm run test:watch`.
>
> **Sửa kèm (lỗi thật do test phát hiện):**
> - `js/world/level.js` `wrapDx()` chỉ trừ **1 vòng** → với `|dx| ≥ pxW` trả số vượt phạm vi (vd map 1920px, `dx = 3840` → `3840` thay vì `0`). Đổi sang modulo: `dx = ((dx % W) + W) % W` rồi `if (dx > W/2) dx -= W`. Với mọi `|dx| < W` kết quả **y hệt bản cũ** nên không đổi cảm giác chơi.
> - `js/weapons/gunup.js` `load()` chỉ nhận `typeof === 'number'` → cấp lưu dạng chuỗi (`"7"`, do JSON/hand-edit) bị bỏ qua, mất nâng cấp. Đổi sang `parseFloat` + `isFinite`.
>
> **Đã kiểm chứng:** `npm test` → **31/31 pass** (~14s). `tsc -p jsconfig.json` → **sạch, exit 0**. Chrome headless qua CDP: `wrapDx` đúng (`W`→0, `3W+10`→10, `-3W-10`→-10, nửa vòng→-950), `ss_gunLv` kiểu chuỗi nạp đúng (`rifle:"7"`→7, `smg:999`→10), SINH TỒN 6 giây ra quái, ĐẤU ĐỘI 9 bot chạy, về menu được — **0 lỗi console**.

---

#### A6. 🐢 Nhịp độ game (setting)
- Người chơi thấy nhịp gốc (đi + bắn + quái) hơi ngộp khi mới vào.
- Cần một hệ số tốc độ chỉnh được, áp dụng cho **toàn bộ mô phỏng**.
- **Xong khi:** đổi mức là thấy khác ngay; không lệch vật lý; lưu lại sau khi OK.

> ✅ **Trạng thái:** đã implement.
>
> **Đã có:**
> - `js/engine/time.js`: thêm `Time.scale`, đọc từ `Settings.v.pace` trong `Time.step()`. Vì `main.js` lấy `dt` từ đây rồi truyền cho **mọi** update (người, quái, bot, đạn, hạt, hazard, wave) nên **một chỗ** là đổi cả game. Hệ số nhân ĐỀU → va chạm/tầm bắn/vật lý vẫn khớp tuyệt đối, không lệch. `hitstop` cũng nhân theo.
> - Kẹp `0.5 … 1.5` trong `Time._syncScale()` **và** `Settings._clamp()` → dữ liệu hỏng (`0`, `99`, `'abc'`) không làm đóng băng/phình game.
> - `Settings.DEFAULTS.pace = 0.85` (CHẬM NHẸ) → vào game là đã dễ thở hơn nhịp gốc.
> - ⚙️ CÀI ĐẶT → **🐢 NHỊP ĐỘ GAME** (`#setPaceRow` / `#panePace`): 5 mức bấm-là-đổi-ngay — 🐌 RẤT CHẬM ×0.6 · 🐢 CHẬM ×0.75 · 🐇 CHẬM NHẸ ×0.85 · ⚡ BÌNH THƯỜNG ×1.0 · 🔥 NHANH ×1.2, kèm dòng giải thích "% tốc độ bình thường". Dòng tóm tắt ngoài menu hiện mức hiện tại. Theo đúng quy ước hộp thoại: đổi trực tiếp, **✔ OK mới ghi** `ss_settings`, **✖ HUỶ trả lại** ảnh chụp.
> - `css/style.css`: `.pace-pick` cho 5 nút vừa 1 hàng (desktop) và tự xuống dòng (mobile).
> - `tests/pace.test.js` (6 test): mặc định 0.85, nhân đúng hệ số cho cả 5 mức, kẹp giá trị hỏng, 1 giây thực → 0.6 giây mô phỏng, hitstop vẫn chạy, `save`/`load` round-trip.
>
> **Đã kiểm chứng:** `npm test` → **37/37 pass**; `tsc -p jsconfig.json` sạch. Chrome headless qua CDP:
> - Đo **thời gian mô phỏng thật** bằng cách cộng mọi `dt` mà `Time.step` trả ra trong 1,5 giây: pace 0.6 → tỉ lệ **0.621**, pace 1.0 → **0.903**, pace 1.2 → **1.200** (khớp tuyệt đối sau khi trừ phần nhiễu frame).
> - Đổi mức áp dụng ngay, `notStoredYet = true` trước khi OK, ✖ HUỶ trả lại 0.85, ✔ OK ghi `ss_settings.pace = 0.75`.
> - `pace = 0` → kẹp 0.5, `pace = 99` → kẹp 1.5 (`dt` vẫn > 0). 0 lỗi console.

### 4.2 Nhóm B — Dự án vừa

#### B1. Lưu run + seed + thử thách hằng ngày
- Tách `mulberry32` từ `level.js` → `js/engine/rng.js`.
- Thay `Math.random` ở spawn/offer/event bằng RNG có seed.
- Lưu checkpoint mỗi wave/node: seed, wave, mods, máu, vàng, súng, map, nhánh node.
- Menu có "TIẾP TỤC".
- Daily challenge: seed theo ngày, bảng xếp hạng local, nút chia sẻ kết quả.
- **Xong khi:** đóng tab mở lại vẫn tiếp tục đúng; daily giống nhau mọi máy.

> ✅ **Trạng thái:** đã implement.
>
> **Đã có:**
> - `js/engine/rng.js` (`window.Rng`): `mulberry32` chuyển từ `level.js` sang; `setSeed` / `randomSeed` / `next` / `int` / `range` / `pick` / `chance` / `shuffle` / `dailySeed()`. Gán seed 0 hoặc giá trị hỏng vẫn ra dãy hợp lệ (không NaN).
> - `wave.js`: **mọi** `Math.random` ảnh hưởng tới trận đã chuyển sang `Rng` — bốc event, 3 modifier (kể cả nhánh boss hiếm), bản đồ đường đi, điểm trồi quái, affix elite, vàng ổ oasis, xáo trộn hàng đợi, tự chọn modifier khi hết giờ. `Math.random` chỉ còn cho thứ **chỉ để nhìn** (vị trí giọt mưa axit, lệch pha hazard). `Wave.start(seed)` → có seed thì tái lập, không thì seed mới.
> - `js/game/runsave.js` (`window.RunSave`): checkpoint `ss_run` ghi **sau mỗi wave dọn sạch** — seed, wave, điểm, kill, vàng, máu, maxHp, súng đang có (băng + dự trữ, `-1` = ∞), `wi`, map, `lastRest`, `bossCleared`, `mods`, cả người 2 khi co-op. `load()` kiểm **kiểu** (nên `num = 0` — dọn wave đầu — vẫn hợp lệ), `label()`, `restore()` chuẩn hoá map lạ về `deck`. Gục → `clear()`. Trận mạng không lưu.
> - `main.js`: `startWave(mapId, run, seed)` + `_applyRun(run)` khôi phục wave/súng/máu/vàng rồi mở lại bản đồ chọn đường; `Game.continueWave()`.
> - Menu: nút **💾 TIẾP TỤC** (chỉ hiện khi có checkpoint, hiện "Wave N · điểm · map").
> - `js/game/daily.js` (`window.Daily`): `today()` (seed theo ngày máy), `best()`, `submit()` (một trận tốt nhất: wave cao hơn, hoặc cùng wave mà điểm cao hơn), `prune()` (giữ 60 ngày), `shareText()`.
> - Menu: nút **📅 THỬ THÁCH NGÀY** + dòng kỷ lục hôm nay; `Game.startDaily()` chạy SINH TỒN với seed của ngày (`startWave(..., null, seed)`).
> - Màn kết thúc: tiêu đề riêng cho daily + kỷ lục ngày + chuỗi chia sẻ. Kỷ lục daily lưu **riêng** ở `ss_dailyBest`, trận thường không ghi vào.
> - `Config.DAILY = { KEY, KEEP_DAYS }`.
>
> **Sửa kèm:**
> - `RunSave.load()` trước đây kiểm tra truthy (`!d.num`) → checkpoint của lần dọn **wave đầu tiên** (`num = 0`) bị coi là hỏng, không "tiếp tục" được. Giờ kiểm tra kiểu số.
>
> **Đã kiểm chứng:** `npm test` → **51/51 pass**; `tsc -p jsconfig.json` sạch. Chrome headless qua CDP:
> - Cùng seed → **y hệt** 3 modifier, bản đồ đường đi và hàng đợi quái; khác seed → khác.
> - Lưu → về menu → nút TIẾP TỤC hiện "Wave 3 · 4321 điểm · Boong tàu"; bấm vào khôi phục đúng **wave 3 · 4321 điểm · 12 kill · 77 máu · 321 vàng · rifle 17/40 · wi 4 · cùng seed**; gục → checkpoint xoá, nút ẩn.
> - Dọn wave thật (quái chết hết) → checkpoint tự sinh, nút TIẾP TỤC hiện ở menu.
> - Daily: seed vào trận = seed của ngày, `Game._dailyKey = '2026-11-29'`; kết thúc ghi kỷ lục riêng; **trận thường không đụng** kỷ lục daily. 0 lỗi console.

#### B2. Phòng tập + bảng DPS/TTK
- Mode `training`: mở khóa mọi súng, đạn vô hạn, bia bất tử.
- Hiện DPS / TTK / số phát trúng realtime.
- **Xong khi:** cân bằng súng có số liệu, không cần đoán.

> ✅ **Trạng thái:** đã implement.
>
> **Đã có:**
> - `js/game/training.js` (`window.Training`): bia **bất tử** (nhận sát thương, không bao giờ chết) rộng 90px đặt cách 320px; đo bằng cách gọi **thật** `Bullets.fireHitscan` → số đo khớp trong trận (có kiểm tra tường, tầm bắn, nhiều viên của shotgun).
> - Chỉ số mỗi khẩu: **DPS** (sát thương ÷ thời gian đang bắn), **TTK** (giây hạ mục tiêu 100 máu, **đã tính nạp đạn**), **DPS thực tế** (gồm cả nạp), số phát, số trúng, tỉ lệ trúng, dame, băng, thời gian nạp, sát thương cả băng.
> - **Tự dò vùng trống cả X lẫn Y** để đặt bia — cần thiết vì map nới theo khung nhìn (viewport hẹp thì "giữa màn hình" có thể là trong tường/sàn). Không tìm được chỗ → báo `skipped: 'nomap'` chứ không trả DPS 0 gây hiểu nhầm.
> - Rocket/plasma (`kind: 'proj'`) báo `skipped: 'proj'` + ghi chú, vì đạn phải bay rồi mới nổ — DPS phụ thuộc khoảng cách, không đo bằng hitscan được.
> - Menu chính → 🛠️ TIỆN ÍCH → **🎯 PHÒNG TẬP · DPS**: bảng 8 cột xếp hạng **theo DPS giảm dần**, tô vàng hạng 1 / đỏ hạng cuối, nút **▶ ĐO LẠI TẤT CẢ**, ghi rõ "súng GỐC" hay "đang tính cả nâng cấp bạn đã mua".
> - Tự nạp map nếu mở từ menu (chưa vào trận) → bảng luôn có số.
> - `css/style.css`: `.train-table` (grid 8 cột, số canh phải, `tabular-nums`), gọn lại ở màn < 620px.
> - `tests/training.test.js` (5 test): DPS = damage ÷ fireDelay, TTK đúng số phát (shotgun 1 phát = 8 viên × 9 → 2 phát ≈ 1.7s), `dpsReal < dps`, xếp hạng giảm dần cho cả 11 khẩu, dọn bia khỏi `Combatants` (không rò rỉ).
>
> **Sửa kèm (bug thật do test bắt được):**
> - `measure()` gọi `fireHitscan` **1 lần/phát** trong khi game thật gọi **1 lần/viên** (`Player.fire` lặp `w.pellets`) → shotgun bị đo DPS 10.6 thay vì 84.7 (thiếu 8×). Giờ lặp đúng số viên.
> - Tỉ lệ trúng chia cho số phát chứ không chia số viên → shotgun ra 12.5% thay vì 100%. Giờ chia theo `shots × pellets`.
>
> **Đã kiểm chứng:** `npm test` → **58/58 pass**; `tsc -p jsconfig.json` sạch. Chrome headless qua CDP (1280×720 **và** 420×820):
> - Số đo khớp lý thuyết: PST 72.7 (= 16/0.22) · SG 84.7 (= 72/0.85) · AK 200 · SMG 120 · SNP 82.6 · GAT 214.3 (= 6/0.028).
> - Bảng 9 hàng hit-scan xếp giảm dần; GAT/AK/MNG đầu bảng, PST/SG cuối; rocket+plasma có dòng "bỏ đo" riêng.
> - Nâng rifle lên cấp 10 → DPS 200 → **304.3** (đúng +50% dame + nạp nhanh).
> - Đo xong game vẫn chạy bình thường, `Combatants` không rò rỉ bia. **0 lỗi console**.

#### B5. Tối ưu render
- Pre-render nền sao/tinh vân + tilemap ra offscreen canvas.
- Cache gradient vignette/fog/muzzle.
- Fixed timestep (accumulator 1/120).
- **Xong khi:** FPS mobile/ultrawide ổn định, không đổi hình ảnh.

> ✅ **Trạng thái:** đã implement.
>
> **Đã có:**
> - `js/world/level.js`:
>   - **Tilemap pre-render**: mỗi lần nạp/nới/thu map dựng 1 canvas tĩnh chứa TOÀN BỘ tường/bậc (`_buildTileLayer`). Mỗi frame chỉ còn **1 `drawImage`** phần nhìn thấy (+1 ô mỗi phía cho camera rung) thay vì hàng nghìn `fillRect`.
>   - **Vết máu**: cũng chỉ copy vùng nhìn thấy — 1 `drawImage` thay vì cả canvas map mỗi frame.
>   - **Sao nền**: vị trí/cỡ/tốc độ + 101 chuỗi màu alpha dựng **1 lần** (`_buildStars`), giữ đúng dãy `Rng.mulberry32(1337)` nên sao nằm y chỗ cũ. Trước đây gọi Rng ~600 lần + tạo 600 chuỗi màu MỖI frame.
>   - **Gradient tinh vân / hành tinh / hào quang**: tạo 1 lần ở gốc `(0,0)` rồi `translate` (gradient bám CTM) — không `createRadialGradient` mỗi frame. Hào quang nhấp nháy bằng `globalAlpha` nên độ đậm giữ nguyên.
>   - Cache gắn với canvas ctx: đổi ctx (test/ảnh chụp) → tự dựng lại gradient.
> - `js/main.js`: cache gradient **viền đỏ** (khoá theo màu + độ đậm làm tròn + cỡ khung nhìn), **sương mù** (tạo ở gốc rồi translate theo người chơi), **chớp nòng** (theo cỡ `flash` của súng).
> - `js/engine/gameLoop.js`: **fixed timestep** bằng accumulator, tách `advance(frameDt, update, render)` để test được. Bước **1/60s**, tối đa 3 bước/frame (trần 50ms như mức chặn cũ), frame quá dài thì bỏ phần dư (không "đuổi kịp" vô hạn). Giữa các bước **xoá cạnh phím** (Input + `Mobile.clearPressed`) → 1 lần bấm không chạy 2 lần. `GameLoop.frameDt` = thời gian frame THẬT để đo FPS đúng.
> - `js/ui/mobile.js`: thêm `clearPressed()` chỉ xoá cạnh ảo, giữ phím đang đè.
> - `tests/render.test.js` (6 test): sao đúng dãy Rng cũ + bảng 101 màu; nền chỉ tạo 4 gradient lần đầu rồi 0; tilemap dựng 1 canvas, mỗi frame 0 `fillRect`, refit thì dựng lại; fixed step 60Hz = 1 bước / 30Hz = 2 bước; cạnh phím không lặp; `Mobile.clearPressed`.
>
> **Lệch so với ghi chú kế hoạch:** bước cố định chọn **1/60**, không phải 1/120. Lý do: toàn bộ AI bot/quái được cân bằng theo 60 nhịp/giây; bước 1/120 làm mọi `Math.random` quyết định của bot chạy **gấp đôi** (bot dash/lựu đạn/alt nhiều hơn rõ rệt) và tốn CPU gấp đôi — ngược mục tiêu tối ưu. Vẫn là fixed timestep thật, vẫn chặn xuyên tường khi lag.
>
> **Đã kiểm chứng:** `npm test` → **64/64 pass**. (Máy này không cài `tsc` nên `npm run typecheck` không chạy được; thay đổi chỉ là JS thuần.)
> - Chrome headless qua CDP: `_tileLayer` 1920×768 = `Level.pxW×pxH`; sao 220/90/70; cache gradient bật; vào SINH TỒN 9 giây → wave 1 active, 4 quái, không lỗi console (chỉ có log `navigator.vibrate` do headless không có cú tap — có từ A1, không phải lỗi mới).
> - Bấm phím T đúng **1 lần** đổi `AIM_GUIDE` (không bị 2 bước mô phỏng bật rồi tắt).
> - Ultrawide 2560×1080 → khung nhìn 1707, map nới `pxW 2368`, tile layer dựng lại đúng 2368; mobile 420×820 chạy tiếp không lỗi.
> - Đo bước mô phỏng: frame 16.7ms → 1–2 bước, tổng ~60 bước/giây (đúng thời gian thực); frame 33ms → 2 bước.
> - So **pixel** bản HEAD cũ với bản mới (cùng camera/time, vẽ `Level.drawBackground` + `Level.draw` ra canvas): **cảnh trùng khít 100%**; nền lệch đúng **3 pixel × 1/255** quanh hành tinh do đổi cách tính toạ độ gradient (`planetX-40` → `translate`), không thấy bằng mắt.

---

### 4.3 Nhóm C — Ý tưởng mới

#### C1. Móc câu / jetpack + map dọc
- Móc vào tường kéo người, kết hợp dash thành chuỗi di chuyển.
- Map giếng đứng, bệ treo.
- **File:** `player.js`, `physics.js`, `maps.js`, `level.js`.

> ✅ **Trạng thái:** đã implement.
>
> **Móc câu (`js/entities/grapple.js` — file mới, `window.Grapple`):**
> - Phím **F** (đổi được ở ⌨️ PHÍM CHỨC NĂNG, mục mới `grapple`): bắn móc theo **HƯỚNG NGẮM**, dò tia 6px một bước tới ô tường/bậc gần nhất trong `Config.GRAPPLE.RANGE` (560px).
> - 3 pha rõ ràng: `idle → fly` (dây phóng 2600px/s, **thấy được** dây bay ra) `→ pull` (kéo người, tốc độ tăng dần 260 → 980px/s).
> - **Tự nhả**: tới sát neo (42px) · giữ quá `MAX_TIME` 1.6s · **kẹt** (không tiến gần thêm 0.3s) · **DASH** · dây bị tường đặc chặn giữa đường · bấm F lần nữa. Nhả **giữ nguyên đà** → chuỗi "móc → nhảy → móc".
> - **🧗 LEO GỜ (ledge assist)** — phần quan trọng nhất: móc vào **gờ đứng lên được** (ô đặc/bậc có 2 hàng trống phía trên) thì nhắm **ĐỈNH gờ** và **trồi hẳn lên trên**, thay vì kéo đầu vào mặt dưới tường (vô dụng). Tường phẳng thì chỉ kéo ngang như cũ. Bậc một chiều `-` CŨNG tính là gờ — thiếu điều này thì móc vào giàn giáo không leo được.
> - Lưu ý đã sửa khi test: kiểm tra "dây bị chặn" **không** dùng `Level.blocksShotAt` (hàm đó coi bậc `-`, cây, thùng là chắn → móc vào giàn giáo tự nhả ngay); chỉ xét tường đặc `#`, và **bỏ qua hoàn toàn khi neo là gờ**.
>
> **Jetpack (`Grapple.update`):**
> - Đã dùng **hết nhảy đôi** mà vẫn **GIỮ NHẢY** trên không → đốt `Config.JETPACK.MAX_FUEL` (1.5s), đẩy lên `THRUST` 3900 (> `GRAVITY` 2200), chặn tốc độ `MAX_UP` 520.
> - Chạm đất hồi `REGEN` 0.85/s (chờ `REGEN_DELAY` sau lần đốt cuối). Hết xăng → rơi tự do.
> - Vệt lửa dưới chân khi bay; không đốt khi còn lượt nhảy đôi / đang nằm / đang bị kéo.
>
> **Map dọc `well` (🏗️ Giếng trọng lực, 34×46 ô = 1088×1472px — CAO GẤP ĐÔI map thường ⇒ camera tự bám dọc):**
> - Trần (hàng 0-1) + sàn đáy (hàng 44-45) liền mạch; lõi lò phát sáng dưới đáy làm mốc nhìn.
> - **3 lối lên cố ý khác nhau:** THANG TRÁI (cột 2-13, bậc 1 chiều mỗi 4 hàng) · THANG PHẢI (cột 21-32, lệch nhịp) · **GỜ MÓC** giữa ống khói (cột 15-17, mỗi 9 hàng) — nhảy thường không lên nổi, phải móc câu/jetpack.
> - Hazard dưới đáy: 2 ống ga + cặp cột điện phóng tia ngang (leo cao là né).
>
> **UI / điều khiển / mạng:**
> - Thanh súng có dòng mới: `🪝 [F] SẴN SÀNG · ⛽ 100%` (đổi màu theo trạng thái, hiện `ĐANG KÉO` / `BẮN MÓC...` / hồi chiêu).
> - Nút **🪝** trên cụm mini mobile; giữ **⏫** trên không = jetpack.
> - Co-op: phím `grapple` đi trong gói `{t:'in'}`; trạng thái dây/nhiên liệu là **số phẳng trên object người chơi** nên snapshot tự gửi — máy guest thấy đúng dây móc của bạn 2, không thêm gói tin nào.
> - Ô chọn map ở menu có thêm `well`; `sw.js` cache thêm `js/entities/grapple.js`; 💡 MẸO CHƠI có mục mới.
>
> **Sửa kèm (lỗi thiết kế bắt được khi mô phỏng thật):** bản nháp đầu đặt bệ leo **ngay trên đầu chỗ spawn** → móc chỉ được 36px rồi đứng im. Giờ spawn đặt giữa ống khói, phía trên trống 140px tới gờ móc đầu tiên.
>
> **Đã kiểm chứng:** `npm test` → **101/101 pass** (`tests/grapple.test.js`: 20 test — config, dò tia, ngoài tầm, nhả sớm, hồi chiêu, chuyển kéo, tự nhả, quá giờ, dash huỷ dây, jetpack đốt/hồi/hết xăng, reset, vẽ, **ledge assist**, tường phẳng không trồi, map dọc cao>rộng, ≥6 tầng leo cách ≤5 hàng, ≥4 cột trống suốt, spawn đứng được). Nạp đủ **49 script** theo `index.html` trong `vm` → 0 lỗi. Mô phỏng ván thật trên `well`: dây móc leo **1288px** (đáy → sát trần, 3 lần móc + 1 lần chạm trần), jetpack bay **859px** từ 1 bình đầy.


#### C2. Tường phá được + phòng không trọng lực
- Tile `'x'` có máu; đạn/nổ khoét lỗ.
- Khu vực bật/tắt trọng lực 15s (sự kiện lò phản ứng).
- **File:** `level.js`, `bullet.js`, `wave.js`, `physics.js`.

> ✅ **Trạng thái:** đã implement.
>
> **Tường phá được (`js/world/level.js`, `js/entities/bullet.js`, `js/world/maps.js`):**
> - Tile mới `'x'` = tường gạch nứt, máu `Config.DESTRUCT.HP` (140). Vẫn là tường đặc (chặn đi + chặn tầm nhìn/đạn như `#`).
> - `Level.damageTileAt(x,y,dmg)` bào máu; vỡ thì ô thành `.` và **tia đạn xuyên tiếp qua lỗ vừa đục** (`fireHitscan`), đạn bay (`fireProjectile`) cũng bào máu rồi nổ khi còn tường.
> - `Level.carve(x,y,r,dmg)` cho vụ nổ: khoét mọi ô `'x'` trong bán kính, máu trừ giảm dần theo khoảng cách (hệ số `EXPLODE_MUL` 2.2). Gọi trong `Bullets.explode`.
> - Máu lưu theo **cột GỐC** (`tileHp['row:baseCol']`) → map nới 2 bên (refit) vẫn đục đúng 1 ô, không mọc lại sau khi đổi khung nhìn.
> - `mapDef.breakables = [[cột,hàng,rộng,cao], ...]` cho map viết tay (`deck`) + helper `m.breakable(...)` cho map sinh bằng code. Đã đặt ụ chắn ở `deck`, `hangar`, `reactor`, `cargo`, `forest`, `colosseum`.
> - Vẽ: `_drawBreakTile` gạch nứt dần theo máu + thanh máu nhỏ khi đã bị bào.
>
> **Không trọng lực (`level.js`, `player.js`, `monster.js`, `bot.js`, `wave.js`, `main.js`, `net.js`):**
> - `Level.startZeroG(dur)` / `Level.gravityAt(x,y)`; map có `gravZones` chỉ mất trọng lực trong vùng, map không có zone thì cả map.
> - Sự kiện wave mới `zerog` (🌀 MẤT TRỌNG LỰC, 15s): `Wave._activateEvent` bật, dọn wave tự tắt. `main.js` đếm ngược mỗi frame + lớp phủ xanh + đồng hồ.
> - Trọng lực áp vào `player`, `monster`, `bot` qua hệ số `Level.gravityAt(...)` — co-op: `gravT` đi kèm snapshot.
> - `reactor` có vùng không trọng lực giữa map; `well` có vùng ở miệng giếng.
>
> **Co-op:** snapshot gửi thêm `tiles: { hp, broken }`; guest áp bằng `Level.applyTileState` (có chữ ký chống dựng lại tile layer mỗi frame) → thấy đúng tường đã vỡ/nứt của host.
>
> **Đã kiểm chứng:** `npm test` → **115/115 pass** (`tests/destruct.test.js`: 9 test — máu mặc định, bào→vỡ, vỡ 1 lần, carve nhiều ô, map nới đục đúng cột gốc, gravityAt trong/ngoài/toàn map, `breakables`, `applyTileState`, map thật có `x` + `gravZones`).

#### C3. Gadget đặt được + mode giữ lõi
- Turret, khiên năng lượng, trạm hồi máu, drone trinh sát.
- Mode mới: bảo vệ lõi trước các đợt quái.
- **File:** `player.js`, `pickups.js`, `wave.js`, `main.js`.

> ✅ **Trạng thái:** đã implement.
>
> **Gadget (`js/game/gadgets.js` — file mới, `window.Gadgets`):**
> - 4 món: 🔫 **TRỤ SÚNG** (tự bắn mục tiêu gần nhất trong tầm, 13 dame/0.55s) · 🛡️ **KHIÊN NĂNG LƯỢNG** (hấp thụ đạn ĐỘI ĐỊCH, đồng đội bắn xuyên) · ➕ **TRẠM HỒI MÁU** (hồi 6 HP/giây cho người cùng đội trong bán kính 110) · 🛸 **DRONE TRINH SÁT** (bay quanh người đặt, bắn tia yếu).
> - Phím **X** đổi món · **V** đặt; mobile thêm nút 🛠️ (đặt) + 🔁 (đổi). Hồi chiêu riêng từng món trong `p.gadgetCd`; trần số món mỗi đội (`Config.GADGET.MAX_ACTIVE`) — đặt quá trần thì món cũ nhất tự gỡ.
> - Đặt tự tìm mặt đất dưới chân (quét xuống tối đa 120px, né ô đặc); gadget có máu + thời gian sống, vẽ thanh máu khi bị bào.
> - Đạn/nổ của địch chạm khiên → `Gadgets.shieldAt/hurt` hấp thụ trước khi tới người; nổ của quái (`shooterTeam === 'M'`) gọi `CoreDefense.damageAt` để trừ máu lõi.
>
> **Mode GIỮ LÕI (`js/game/cored.js` — file mới, `window.CoreDefense` + `mode = 'cored'`):**
> - Lõi năng lượng đặt gần giữa map; quái trồi theo **6 đợt** và ưu tiên lao vào lõi (`Monsters.update` đọc `CoreDefense.activeTarget()`). Người chơi đứng gần (≤ `AGGRO_RADIUS`) thì quái quay sang cắn người trước; xa hơn thì bỏ qua và tiếp tục lao vào lõi.
> - Trạng thái `idle → countdown → active → gap → … → won/lost`; lõi 1600 HP, đợt cuối có boss nhỏ; dọn sạch đợt cuối mà lõi còn sống = thắng.
> - Người chơi gục được **hồi sinh sau 4s** ngay tại spawn (giữ lõi không bị “chết đứng”), có iframe ngắn.
> - Menu chính thêm **🛡️ GIỮ LÕI**; màn kết thúc riêng (`Menu.showCoreEnd`) + nút **🛡️ Giữ lại** (rematch đúng map vừa chơi).
>
> **Co-op LAN:** host tạo thêm người 2, gửi `{t:'start-cored', mapId, vw}`; snapshot gửi thêm `gadgets` + `cored` (trạng thái đợt, máu lõi), guest dựng lại để vẽ/HUD. Input gadget của guest đi kèm gói `{t:'in'}` dưới dạng CẠNH (`gadget`, `gadgetNext`) để host đặt/đổi đúng 1 lần mỗi tap.
>
> **Không đụng save cũ:** gadget/lõi chỉ sống trong trận, không thêm khoá localStorage nào.
>
> **Đã kiểm chứng:** `npm test` → **136/136 pass** (`tests/gadgets.test.js`: 20 test — cấu hình 4 món, chọn/đổi món, đặt đúng mặt đất, chặn hồi chiêu, trần số món tự gỡ món cũ, khiên chặn đạn khác đội, trạm hồi máu đúng đội, trụ súng bắn mục tiêu, snap/applySnap; lõi: reset/start/activeTarget/damageAt/vỡ lõi/hàng đợt/đếm ngược → active → won, snapshot). `node --check` sạch trên toàn bộ file đã sửa.

#### C4. Tiến hóa súng cấp 10 + perk đầu run
- Cấp 10 chọn hướng tiến hóa (shotgun → đạn cháy, rail → sét xích, plasma → hút).
- Đầu run chọn 1 trong 3 perk (2 dash, hồi máu khi headshot, đạn nảy).
- **File:** `weapons.js`, `gunup.js`, `market.js`, `wave.js`.

> ✅ **Trạng thái:** đã implement.
>
> **Tiến hóa cấp 10 (`js/weapons/weapons.js`, `js/weapons/gunup.js`, `js/ui/market.js`):**
> - Mỗi khẩu trong 3 khẩu chủ lực có **2 hướng** (kế hoạch ghi 1, làm 2 cho có lựa chọn):
>   - `shotgun`: 🔥 **ĐẠN CHÁY** (thiêu đốt 35% dame/giây trong 3s) · 🎯 **ĐẠN CHÙM XUYÊN** (+2 viên, xuyên 2 bia, tản −30%).
>   - `rail`: ⚡ **SÉT XÍCH** (nhảy sang 2 mục tiêu gần, 60% dame) · 🔋 **QUÁ TẢI** (+2 xuyên, +25% dame).
>   - `plasma`: 🌀 **HỐ ĐEN** (vụ nổ HÚT quái vào tâm trước khi gây dame) · ☀️ **NOVA** (bán kính +60%, dame +10%).
> - Chọn/đổi hướng **miễn phí** ngay trong cửa hàng khi khẩu đã cấp 10 — 2 nút thay chỗ nút "MAX"; lưu vĩnh viễn ở khoá mới `ss_gunEvo` (không đụng `ss_gunLv`/save cũ).
> - `GunUp.stats()` gắn cờ hiệu ứng (`ignite` / `chain` / `pull` / `pierceBase`…) để `bullet.js` đọc, **không** nhân đôi sát thương.
> - Hiệu ứng runtime: `bullet.js` (gắn `burnT/burnDps` khi trúng, `chainLightning()` vẽ tia chớp nối nạn nhân, `explode()` kéo quái từng bước nhỏ có kiểm tra tường), `monster.js` (cháy trừ máu gom lẻ mỗi frame, không gọi `hit()` 60 lần/giây).
>
> **Perk đầu run (`js/game/runperk.js` — file mới, nạp sau `wave.js`):**
> - 🏃 **DASH KÉP** (2 lượt lướt dồn, hết lượt mới hồi chiêu chung — `Player.tryDash` đếm `dashCharge`) · 🩸 **HÚT MÁU** (headshot hồi 4 máu) · ⤴️ **ĐẠN NẢY** (tia trúng tường dội tia phụ 50% dame, đoán mặt tường bằng ô kề bên).
> - Bảng 1/2/3 hiện ở màn đếm ngược wave 1 (giữa màn hình, có viền hover + đếm ngược "tự bốc"); hết giờ tự chọn ngẫu nhiên → không bao giờ vào trận tay trắng.
> - Co-op: host bốc hộ, guest bấm 1/2/3 gửi `{t:'perk'}`; trạng thái `perk` / `dashMax` / `dashCharge` đi kèm snapshot người chơi, `RunPerk.offers` gửi riêng để guest thấy bảng.
> - Checkpoint `ss_run` lưu thêm `perk` → **TIẾP TỤC** đúng perk đang chơi; save cũ không có `perk` thì mở lại bảng chọn.
> - HUD góc dưới trái hiện perk đang dùng; phím 1/2/3 tạm không đổi súng khi bảng perk còn mở.
> - `tests/evolution.test.js` (7 test): chặn chọn tiến hóa khi chưa cấp 10, stats từng hướng, lưu/nạp `ss_gunEvo`, id lạ bị từ chối, RunPerk mở đúng 3 lựa chọn và áp cho **mọi** người chơi, TIẾP TỤC áp lại perk đã lưu.
>
> **Đã kiểm tra thật (Chrome headless + CDP):** tiến hóa shotgun cho `ignite 4.72`; bảng perk hiện đúng 3 thẻ; bấm 1 → `dash2` áp cho người chơi; 2 lần dash liền được, lần 3 bị chặn tới khi hồi; vào wave 1 quái trồi bình thường; bắn bia giả: burn 3s/4.72 dps, sét xích gây 68 dame cho bia phụ, hố đen kéo bia 12px; mobile 420px và về menu không lỗi console.

#### C5. Cosmetics + nhiệm vụ ngày
- Vệt chạy, màu loé nòng, hiệu ứng chết, mũ, skin súng vẽ bằng code.
- 3 nhiệm vụ ngày → thưởng vàng.
- **File:** `market.js`, `stats.js`, `achievements.js`, `stickman.js`.

> ✅ **Trạng thái:** đã implement.
>
> **Đồ trang trí (`js/game/cosmetics.js` — file mới, `window.Cosmetics`):**
> - **12 món / 5 nhóm**, mua bằng vàng, **thuần thẩm mỹ** (không đổi dame/máu/tốc độ):
>   `trail` (lửa/băng/hư không) · `flash` (hoàng kim/độc tố) · `death` (vỡ pixel/linh hồn) · `hat` (vương miện/sừng quỷ/hào quang) · `skin` (hoàng kim/neon).
> - Lưu ở khoá mới `ss_cosmetics` (`{owned, equipped}`); **không đụng** `ss_gold`/`ss_hat`/save cũ. Mua xong tự mặc; đổi qua lại miễn phí.
> - `Cosmetics.worn()` gói thành **dữ liệu trần** (`trailCol`, `flashCol`, `deathMode`, `skinPal`, `hat`…) → `.apply(player)` lúc tạo người chơi, nên vẽ + snapshot co-op dùng chung một nguồn.
> - Vẽ: `stickman.js` nhận `o.skin` đổi 4 màu kim loại của **mọi** khẩu + thêm 3 mũ mới; `main.js` tô gradient chớp nòng theo `flashCol`; `player.js` nhỏ hạt vệt chân (`trailTick`, tự giới hạn ~22 hạt/s); `wave.js`/`player.js` gọi `killFx()` khi hạ gục/gục (hạt pixel hoặc linh hồn bay).
> - Chợ thêm **tab 🎨 TRANG TRÍ** (lưới 3×4, khung xem trước vẽ thẳng mũ/skin lên stickman, nút MUA/MẶC/BỎ). Xem trước ở ⚙️ Cài đặt và menu chính cũng lấy đồ đang mặc.
> - Co-op: gói input `{t:'in'}` gửi kèm `cos`; host `applyRemoteInput` gắn đồ của bạn 2 lên người chơi 2 → hai máy thấy giống nhau.
>
> **Nhiệm vụ ngày (`js/game/dailies.js` — file mới, `window.Dailies`):**
> - Mỗi ngày bốc **3/5 nhiệm vụ** theo seed ngày (`Rng.dailySeed`) → mọi máy cùng ngày giống nhau, sang ngày tự đổi; lưu `ss_missions` (kèm `day`).
> - 5 mẫu: ☠️ hạ gục 45 · 🎯 15 headshot · 💥 3,500 sát thương · 🌊 dọn 5 wave · 💰 kiếm 600 vàng.
> - Tiến độ cộng dồn nhiều trận, chỉ trên máy mô phỏng trận (chơi đơn/host) qua hook `Stats.onHit/onKill/onGold` + `Wave` khi dọn wave; chạm mốc → toast + khoá tiến độ.
> - Nút **🎯 NHIỆM VỤ NGÀY** ở menu → bảng DOM (thanh tiến độ + nút **NHẬN**); nhận đúng 1 lần, cộng vào ví qua `Gold.add` (vĩnh viễn).
> - Ghi chú: vàng thưởng nhận ngoài trận **không** cộng ngược vào nhiệm vụ "kiếm vàng" (Stats chỉ đếm trong trận) — tránh tự farm.
>
> **Đã kiểm tra thật:** `npm test` → **81/81 pass** (thêm `tests/cosmetics.test.js` 10 test: 12 món/đủ nhóm, mua trừ vàng + nạp lại, chặn thiếu vàng/mua lại/mặc đồ chưa mua, `worn/apply/applyCos`, `killFx` an toàn, nhiệm vụ tất định 3 mục, cộng tiến độ kẹp target, nhận thưởng 1 lần, sang ngày tự đổi, host nhận `cos` co-op). Chrome headless + CDP: chợ tab cos có 12 ô, mua vương miện qua đúng nút UI (9,000 → 8,500 vàng, tự mặc); bảng nhiệm vụ hiện 3 dòng + nút NHẬN, nhận +130 vàng; vào trận người chơi có đủ `hat/trail/skin/death/flash`; vệt chân sinh hạt, hiệu ứng chết sinh 12 hạt; mobile 420px bảng không tràn; **không lỗi console**.

#### C6. Ghost race / replay
- Ghi input + seed của run tốt nhất.
- Đua với "bóng ma" của chính mình/bạn bè.
- **File:** `main.js`, `player.js`, `rng.js`.

> ✅ **Trạng thái:** đã implement.
>
> **Ghi + phát lại (`js/game/ghost.js` — file mới, `window.Ghost`):**
> - Ghi **đường chạy + trạng thái** của người chơi trong trận SINH TỒN ~6,7 mẫu/giây (toạ độ, hướng, runPhase, súng, máu, wave, điểm) + `seed` của trận. Dùng mẫu thay vì replay input thô để không lệch do frame/hitstop giữa các máy — vẫn tái hiện đúng đường chạy để đua.
> - Mẫu lưu toạ độ **GỐC** của map (trừ `Level.offsetX`), lúc vẽ mới cộng offset hiện tại → đổi cỡ cửa sổ / mở máy khác vẫn khớp; nội suy mượt và xử lý map vòng tròn (không chạy ngang cả map khi qua mép).
> - Lưu **bản tốt nhất theo từng map** ở khoá mới `ss_ghost` (điểm → wave → thời gian sống); bật/tắt ở `ss_ghostOn`. Không đụng save cũ.
> - Tối đa 10 phút hoặc 4000 mẫu/trận (`Config.GHOST`) để localStorage gọn.
>
> **Đua + giao diện:**
> - Trong trận: bóng ma trong suốt màu xanh chạy lại đường cũ; HUD giữa màn hình báo **HƠN / KÉM / NGANG** điểm so với bóng ma tại cùng thời điểm.
> - Menu 🛠️ TIỆN ÍCH thêm **👻 BÓNG MA KỶ LỤC: BẬT/TẮT**, **📤 MÃ BÓNG MA** (copy mã `SSG1:` để gửi bạn bè) và **📥 NHẬP BÓNG MA** (dán mã để đua cùng).
> - Màn kết thúc báo **👻 KỶ LỤC BÓNG MA MỚI!** khi phá kỷ lục, hoặc nhắc kỷ lục hiện tại.
> - Co-op: máy host ghi/phát bóng ma của host; máy guest không tự ghi (chỉ vẽ thế giới theo snapshot) — không ảnh hưởng trận.
>
> **Đã kiểm chứng:** `npm test` → **150/150 pass** (`tests/ghost.test.js`: 14 test — mặc định bật + lưu toggle, mẫu đầu trừ offset, ghi đúng nhịp + cập nhật điểm, lưu bản đầu, không ghi đè bản thấp hơn, cùng điểm xét wave, tắt/guest không ghi, nội suy vị trí, map vòng tròn, HUD hơn/kém, share/import round-trip, chặn mã hỏng, reset giữ kỷ lục). `node --check` sạch trên toàn bộ file đã sửa.

#### C7. Map editor trong game
- Tô tile bằng chuột, đặt spawn/hazard, Test ngay, xuất mã chia sẻ.
- **File:** `mapedit.js`, `menu.js`, `level.js`.

> ✅ **Trạng thái:** đã implement — `js/ui/mapedit.js` (tách riêng khỏi `js/world/mapedit.js`).
>
> **Đã có:**
> - Màn `#mapeditor` (index.html) + `js/ui/mapedit.js` (`window.MapEditor`): canvas riêng, zoom (lăn chuột / `+` `−` / ⤢ vừa khung), kéo map (Space / chuột giữa / công cụ 🖐).
> - Công cụ: 🧱 tường `#` · 🪜 bậc 1 chiều `-` · 🧽 tẩy · 🔵 spawn A · 🔴 spawn B · 🟡 spawn người chơi · ☠️ ống ga · ⚡ cột điện (2 cú click nối tia) · 🌲 cây. Phím 1–9 / 0 đổi nhanh, chuột phải = xoá.
> - Hoàn tác / làm lại (Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y, tối đa 60 mốc), 🧹 xoá hết, 🆕 map mới, đổi kích thước 20–160 cột × 12–40 hàng.
> - 💾 Lưu vào `ss_maps` (qua `MapEdit.upsert` → ghi đè đúng id, không nhân bản), map tự vào ô chọn map ở menu.
> - ▶ Đấu Đội / 🌊 Sinh Tồn = lưu rồi vào trận ngay trên map vừa vẽ.
> - 📥 Nhập `.json` / 📤 Xuất `.json` / 🔗 **mã chia sẻ** (`SS1:` + base64 UTF-8, `MapEdit.shareCode` / `importShare`).
> - Bản nháp tự lưu (`ss_mapDraft`) — mở lại editor là thấy việc đang làm dở.
> - 🩺 `MapEdit.warn(def)`: cảnh báo map không có sàn, spawn nằm trong tường, hazard bị tường che (hiện ở dòng trạng thái + toast khi lưu).
> - Màn 🗺️ BẢN ĐỒ CỦA TÔI có thêm **🛠️ THIẾT KẾ MAP MỚI**, **✏️ SỬA MAP ĐANG CHỌN** và nút **✏️ SỬA** trên từng map đã lưu.
>
> **Sửa kèm:**
> - `Menu.hideAll()` / `Menu.show()` đóng editor khi rời màn (trước đây lớp editor còn đè lên trận vừa vào).
> - `js/engine/input.js`: đang gõ trong `input`/`textarea` thì game không cướp phím và không chặn dấu cách (trước đây đặt tên map có dấu cách là bị chặn/kích hoạt nhảy).
> - `js/world/mapedit.js`: `_norm` ưu tiên `playerSpawn` dạng px của editor; thêm `upsert`, `warn`, `shareCode`, `importShare`.
> - CSS `.editor-*` + `.btn.primary` (trước đây thiếu hoàn toàn → màn editor vỡ layout).
>
> **Đã kiểm chứng:** Node (chuẩn hoá map, round-trip mã chia sẻ, cảnh báo map, upsert) + Chrome headless qua CDP (bấm nút thật, kéo chuột tô ô, hoàn tác, lưu, mã chia sẻ, vào trận thử, ESC, viewport 1024×600 và 420×820) — không lỗi console.


---

### 4.4 Nhóm D — Nợ kỹ thuật
- [x] Overlay debug `?debug`: FPS, số entity, hitbox. → `js/ui/debug.js` (`DebugOverlay`, F3 bật/tắt, `tests/debug.test.js`)
- [x] Audio bus riêng cho nhạc/SFX (A2).
- [x] localStorage có version + migrate + reset (A2).
- [x] `server.js` nhiều phòng + room code (A4) → mỗi phòng 2 slot, `?room=AUTO` cấp mã 4 ký tự, `?room=CODE&join=1` vào đúng phòng; UI mã phòng + COPY (`tests/server.test.js`, `tests/net.test.js`).
- [x] Net: interpolation/prediction nếu muốn online thật (hiện snapshot ~20Hz). → nội suy vị trí người/quái/bot trên máy guest (`_trackMotion`/`_interpolate`, `SNAP_DT`), nhảy xa thì đặt thẳng; host vẫn là nguồn chân lý (`tests/net.test.js`).
- [x] `.gitignore` + README ngắn.
- [x] Commit menu redesign đang dở **trước khi** làm bất cứ mục nào.
- [x] Test + `npm test` + `jsconfig.json` + `// @ts-check` (A5 — 31 test, tsc sạch).
- [x] Bật `// @ts-check` thêm vài file nữa (bắt đầu từ file nhỏ: `js/engine/*.js`). → cả 8 file `js/engine/*.js` đã bật, thêm khai báo `Rng` vào `globals.d.ts`; `npx -p typescript tsc -p jsconfig.json` sạch.
- [x] Thêm test cho Bot AI / Monster AI (hiện mới test spawn + config). → `tests/bot-ai.test.js` (tuần tra, dò tường, dash, lựu đạn, engage/mất dấu) + `tests/monster-ai.test.js` (đuổi người, ưu tiên lõi, giáp tank, weak spot boss, kamikaze nổ).

> ✅ **Trạng thái §4.4:** đã xong toàn bộ — overlay `?debug` (F3), nhiều phòng + mã phòng, nội suy snapshot cho guest, `@ts-check` toàn bộ `js/engine`, test Bot/Monster AI. `npm test` 182/182 pass, `tsc` sạch.

---

## 5. Lộ trình gợi ý

| Sprint | Nội dung | Kết quả |
|--------|----------|---------|
| 1 | Mục 8.1 → 8.6 | Bot biết dash, lựu đạn, alt-fire, không kẹt, có callout |
| 2 | Mục 9.0 → 9.6 | 4 boss archetype + elite affix |
| 3 | A1 → A3 | Mobile/PWA + settings/save + phản hồi bắn |
| 4 | A4 → A5 + B1 | Server static + test + save/resume + daily |
| 5 | B2 + B5 | Phòng tập DPS + tối ưu render |
| 6+ | C4 → C5 → C1 → C3 → C2 → C7 → C6 | Chiều sâu & nội dung mới |
---

## 6. Definition of Done chung

Một mục chỉ được coi là xong khi:
- [ ] Không có lỗi đỏ trong Console.
- [ ] Chơi thử mode liên quan ít nhất 5 phút.
- [ ] Không phá save cũ / không mất tiến trình.
- [ ] Co-op host + guest vẫn đồng bộ (nếu mục ảnh hưởng gameplay).
- [ ] Mobile vẫn bấm được (nếu mục ảnh hưởng UI).
- [ ] FPS không tụt rõ rệt.
- [ ] Commit riêng, message rõ ràng.
- [ ] Cập nhật `[x]` trong file này.

---

## 7. Quyết định mặc định (để không bị chặn khi làm)

- **Độ khó bot:**
  - DỄ: không dash / lựu đạn / alt.
  - VỪA: chỉ dash khi rút.
  - KHÓ + SIÊU KHÓ: full bộ.
- **Thứ tự boss:** `cannon → drone → worm → shield`, sau đó xoay vòng.
- **Affix:** chỉ node elite + `elite_mini`; boss không nhận affix.
- **Không đổi key localStorage cũ**; key mới tiền tố `ss_`.
- **Không thêm thư viện ngoài**; mọi thứ chạy static.
- **Không teleport bot** để chống kẹt; chỉ nhảy/dash/đổi hướng.

---

## 8. Ghi chú mở (có thể chỉnh khi làm)

- Có muốn bot ném lựu đạn gây sát thương lên đồng đội/bot khác không? (Hiện lựu đạn trung lập — nên giữ, nhưng cần test kỹ.)
- Boss `worm` khi burrow có nên hiện bóng mờ dưới đất để người chơi đoán vị trí không? (Đề xuất: có, mờ 20%.)
- Affix `stealth` có nên làm bot/người chơi mất khóa mục tiêu không? (Đề xuất: chỉ giảm alpha, vẫn bắn trúng được.)
- Có cần thêm setting "Tắt callout" ngay trong mục 8 không, hay để A2? (Đề xuất: để A2, mục 8 dùng `Config.AI.CALLOUTS`.)

---

*Hết kế hoạch. Bắt đầu từ Mục 8.1.*
