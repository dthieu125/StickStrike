/* =========================================================
 * GLOBALS.D.TS — KHAI BÁO TÊN cho công cụ (tsc / VS Code)
 *
 * Game chạy bằng global `window.X` + gọi trần `X` (không module). Trình duyệt
 * hiểu điều đó, còn TypeScript thì không → khi bật `// @ts-check` ở 1 file,
 * tsc báo "Cannot find name 'Config'" cho MỌI global của game, làm cảnh báo
 * thật bị chìm trong nhiễu.
 *
 * File này chỉ KHAI BÁO TÊN (kiểu `any`) — không logic, không ảnh hưởng game
 * (không được nạp bằng <script>). Nhờ vậy `// @ts-check` chỉ còn báo lỗi
 * thật: gõ sai tên thuộc tính, sai kiểu tham số...
 * ========================================================= */

/* ── module toàn cục của game (window.X) ── */
declare const Config: any;
declare const Save: any;
declare const Settings: any;
declare const AudioFX: any;
declare const Input: any;
declare const Camera: any;
declare const GameLoop: any;
declare const Time: any;
declare const Feedback: any;
declare const Maps: any;
declare const Level: any;
declare const Physics: any;
declare const Combatants: any;
declare const Weapons: any;
declare const GunUp: any;
declare const Bullets: any;
declare const Particles: any;
declare const Monsters: any;
declare const Bots: any;
declare const Wave: any;
declare const Match: any;
declare const BossRush: any;
declare const Stats: any;
declare const Pickups: any;
declare const Trees: any;
declare const Practice: any;
declare const Props: any;
declare const Hazards: any;
declare const MapEdit: any;
declare const MapEditor: any;
declare const Player: any;
declare const Shop: any;
declare const Market: any;
declare const MarketGuns: any;
declare const Gold: any;
declare const Gear: any;
declare const Keeper: any;
declare const Achievements: any;
declare const KeySettings: any;
declare const Nodes: any;
declare const Net: any;
declare const Mobile: any;
declare const PWA: any;
declare const Grapple: any;
declare const Gadgets: any;
declare const CoreDefense: any;
declare const Ghost: any;
declare const DebugOverlay: any;
declare const Rng: any;
declare const Menu: any;

/* ── hàm tiện ích dùng chung ── */
declare function drawStickman(ctx: CanvasRenderingContext2D, opts: any): void;
declare function shadeColor(hex: string, amount: number): string;
declare function showToast(text: string): void;

interface Window {
  Config: any; Save: any; Settings: any; AudioFX: any; Input: any; Camera: any;
  GameLoop: any; Time: any; Feedback: any; Maps: any; Level: any; Physics: any;
  Combatants: any; Weapons: any; GunUp: any; Bullets: any; Particles: any;
  Monsters: any; Bots: any; Wave: any; Match: any; BossRush: any; Stats: any;
  Pickups: any; Trees: any; Practice: any; Props: any; Hazards: any; MapEdit: any;
  MapEditor: any; Player: any; Shop: any; Market: any; MarketGuns: any;
  Gold: any; Gear: any; Keeper: any; Achievements: any; KeySettings: any;
  Nodes: any; Net: any; Mobile: any; PWA: any; Menu: any; Game: any;
  Grapple: any; Gadgets: any; CoreDefense: any; Ghost: any; DebugOverlay: any; Rng: any;
  drawStickman: any; shadeColor: any; showToast: any;
}

/* ── trình duyệt / service worker: hàm có sẵn, khai báo cho chắc ── */
declare function requestAnimationFrame(cb: (t: number) => void): number;
