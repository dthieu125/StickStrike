/* =========================================================
 * HELPER TEST — nạp code game (chỉ logic, KHÔNG cần trình duyệt)
 *
 * Game viết kiểu global `window.X`, chạy bằng <script defer> nên không có
 * module. Để test logic thuần, ta chạy từng file trong `vm` với một `window`
 * giả + `document` giả (chỉ đủ cho code lúc NẠP file, không vẽ gì).
 *
 * Dùng:
 *   const { loadGame } = require('./helpers/load-game');
 *   const G = loadGame();            // nạp config + weapons + gunup + level...
 *   G.Config.WAVE.BOSS.kindForWave(10);
 * ========================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');

/* ── canvas 2D giả: mọi hàm vẽ là no-op, đủ để Level._rebuild chạy ── */
function fakeCtx() {
  const noop = () => {};
  const ctx = {
    canvas: null,
    fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
    font: '', textAlign: '', textBaseline: '', lineCap: '', lineJoin: '',
    shadowBlur: 0, shadowColor: '', globalCompositeOperation: 'source-over',
    fillRect: noop, strokeRect: noop, clearRect: noop, beginPath: noop, closePath: noop,
    moveTo: noop, lineTo: noop, arc: noop, ellipse: noop, rect: noop, fill: noop,
    stroke: noop, save: noop, restore: noop, translate: noop, rotate: noop, scale: noop,
    drawImage: noop, fillText: noop, strokeText: noop, setLineDash: noop, clip: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createPattern: () => null, measureText: () => ({ width: 0 }),
    getImageData: () => ({ data: [] }), putImageData: noop,
  };
  return ctx;
}

function fakeCanvas() {
  const ctx = fakeCtx();
  const cv = { width: 1, height: 1, style: {}, getContext: () => ctx };
  ctx.canvas = cv;
  return cv;
}

/* ── window giả: localStorage trong RAM, addEventListener no-op ── */
function fakeWindow(opts) {
  const store = new Map();
  const win = {
    document: null,
    location: { href: 'http://localhost/', hostname: 'localhost', port: '7331', protocol: 'http:', search: (opts && opts.search) || '' },
    navigator: { vibrate: () => true, maxTouchPoints: 0 },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
      key: (i) => Array.from(store.keys())[i],
      get length() { return store.size; },
    },
    performance: { now: () => Date.now() },
    addEventListener: () => {},
    removeEventListener: () => {},
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
    AudioContext: undefined,
    innerWidth: 1280, innerHeight: 720,
    _store: store, // để test soi localStorage
  };
  win.window = win;
  win.self = win;
  win.globalThis = win;
  return win;
}

/* ── nạp 1 file JS của game vào sandbox (giống <script defer>) ── */
function runFile(sandbox, rel) {
  const file = path.join(ROOT, rel);
  const code = fs.readFileSync(file, 'utf8');
  vm.runInContext(code, sandbox.context, { filename: rel });
}

/**
 * Nạp các file game cần cho test logic.
 * @param {string[]} [files] danh sách đường dẫn tương đối (mặc định: bộ tối thiểu)
 * @param {{search?: string}} [opts] tuỳ chọn môi trường (vd. query string cho ?debug)
 */
function loadGame(files, opts) {
  const win = fakeWindow(opts);
  const doc = {
    createElement: (tag) => (tag === 'canvas' ? fakeCanvas() : { style: {}, appendChild() {}, setAttribute() {} }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    body: { appendChild() {}, classList: { add() {}, remove() {}, contains: () => false } },
    documentElement: { classList: { add() {}, remove() {}, contains: () => false } },
    hidden: false,
  };
  win.document = doc;
  const sandbox = { window: win, document: doc, location: win.location, console, Math, Date, JSON };
  /* Code game đọc global trực tiếp (`Config`, `Weapons`...) lẫn qua `window.X`.
   * Trình duyệt gộp 2 thứ làm một; ở đây phải tự soi lại sau mỗi file. */
  sandbox.mirror = () => {
    for (const k of Object.keys(win)) {
      if (!(k in sandbox) && typeof win[k] === 'object' && win[k] !== null) sandbox[k] = win[k];
      else if (k in sandbox && win[k] !== sandbox[k] && typeof win[k] === 'object' && win[k] !== null) {
        sandbox[k] = win[k];
      }
    }
  };
  sandbox.context = vm.createContext(sandbox);

  const list = files || [
    'js/engine/rng.js',
    'js/config.js',
    'js/engine/save.js',
    'js/weapons/weapons.js',
    'js/weapons/gunup.js',
    'js/world/maps.js',
    'js/world/level.js',
    'js/game/combatants.js',
    'js/game/runsave.js',
    'js/game/daily.js',
    'js/game/training.js',
    'js/game/ghost.js',
    'js/game/gadgets.js',
    'js/game/cored.js',
    'js/entities/monster.js',
    'js/game/cosmetics.js',
    'js/game/dailies.js',
  ];
  for (const f of list) { runFile(sandbox, f); sandbox.mirror(); }
  /* Test cần "giả lập" global của game (Player, Wave, Game...) thì phải gán
   * TRONG context của vm — gán lên object trả về là không thấy được. */
  win.setGlobal = (name, val) => { sandbox[name] = val; win[name] = val; return val; };
  win.evalInGame = (code) => vm.runInContext(code, sandbox.context);
  return win;
}

module.exports = { loadGame, fakeWindow, fakeCanvas, fakeCtx, ROOT };
