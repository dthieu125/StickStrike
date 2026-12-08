/* =========================================================
 * NET — nối mạng LAN 2 người (server relay là server.js chạy bằng Node)
 * • MÁY HOST: chạy toàn bộ mô phỏng (quái/wave/đạn/damage) — như chơi đơn,
 *   thêm: nhận PHÍM của bạn 2 đút vào người chơi 2, gửi SNAPSHOT ~20 lần/s
 * • MÁY GUEST: gửi phím + nhận snapshot → xây lại thế giới bằng CHÍNH
 *   các object/draw code sẵn có (không cần renderer riêng), đạn tự đà theo quán tính
 * • Tiện ích: Net.fx() gom hiệu ứng/tiếng → gửi sang máy kia phát lại
 * ========================================================= */
window.Net = {
  mode: 'off',        // 'off' | 'host' | 'guest'
  ws: null,
  peer: false,        // đã thấy máy kia (host: guest đã vào; guest: đã nối được host)
  status: '',
  room: '',           // 🔑 mã phòng (host được server cấp, guest gõ đúng mã)
  localIdx: 0,        // máy mình điều khiển người chơi thứ mấy (host=0, guest=1)
  token: '',          // 🔌 token giữ slot để vào lại sau khi rớt (tính năng 8)
  _peerGrace: 0,      // giây còn giữ chỗ cho bạn 2

  /* ── GOM EVENT hiệu ứng trong 1 frame (host) → gửi kèm snapshot ── */
  _fxQueue: [],
  fx(ev) {
    if (this.mode === 'host') this._fxQueue.push(ev);
  },

  /* ═══ KẾT NỐI ═══ */
  /* Cổng mặc định: dùng đúng cổng trang đang mở (server.js phục vụ game + relay
   * cùng 1 cổng) — nhờ vậy đổi PORT hay chạy qua tunnel HTTPS vẫn nối đúng.
   * Mở thẳng file:// thì quay về 7331 như cũ. */
  defaultPort() {
    return (location.port && +location.port > 0) ? +location.port : 7331;
  },
  host() {
    this._reset('host');
    const secure = location.protocol === 'https:';
    const scheme = secure ? 'wss://' : 'ws://';
    // ?room=AUTO → server cấp mã phòng mới (4 ký tự) rồi trả trong tin 'role'
    return this._open(scheme + (location.hostname || 'localhost') + ':' + this.defaultPort() + '?room=AUTO', 'host');
  },
  join(ip, roomCode) {
    this._reset('guest');
    if (!ip || !ip.trim()) return false;
    // gõ được: IP LAN · IP Tailscale (100.x…) · "ip:cổng" · tên miền tunnel
    // (ngrok/Playit/bore cho kiểu 0.tcp.ngrok.io:12345 — có cổng riêng)
    // gõ sẵn ws:// hay wss:// (tunnel HTTPS) thì GIỮ NGUYÊN giao thức đó
    const scheme = /^wss:\/\//.test(ip.trim()) ? 'wss://' : 'ws://';
    const addr = ip.trim().replace(/^wss?:\/\//, '');
    let url = /:\d+$/.test(addr) ? scheme + addr : scheme + addr + ':' + this.defaultPort();
    // 🔑 mã phòng: có mã → join đúng phòng; không mã → phòng mặc định MAIN (bản cũ)
    const code = String(roomCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    // 💾 nhớ IP đã gõ — mở thẳng file:// rồi F5 vẫn vào lại được
    try { window.localStorage.setItem('ss_netHost', ip.trim()); } catch (e) { /* bỏ qua */ }
    const sep = url.indexOf('?') === -1 ? '?' : '&';
    url += sep + (code ? 'room=' + encodeURIComponent(code) + '&join=1' : 'room=MAIN');
    return this._open(url, 'guest');
  },

  /* 💾 PHIÊN GUEST — F5 / mở lại trang thì tự vào lại đúng phòng (tính năng 8) */
  _saveSession(room, token) {
    try {
      window.localStorage.setItem('ss_netRoom', room || '');
      window.localStorage.setItem('ss_netToken', token || '');
      window.localStorage.setItem('ss_netAt', String(Date.now()));
    } catch (e) { /* chế độ riêng tư / hết chỗ */ }
  },
  _clearSession() {
    try {
      window.localStorage.removeItem('ss_netRoom');
      window.localStorage.removeItem('ss_netToken');
      window.localStorage.removeItem('ss_netAt');
      window.localStorage.removeItem('ss_netHost');
    } catch (e) { /* bỏ qua */ }
  },
  /* tự vào lại bằng token đã lưu — gọi lúc mở trang */
  resume() {
    let room = '', token = '', at = 0, host = '';
    try {
      room = window.localStorage.getItem('ss_netRoom') || '';
      token = window.localStorage.getItem('ss_netToken') || '';
      at = +window.localStorage.getItem('ss_netAt') || 0;
      host = window.localStorage.getItem('ss_netHost') || '';
    } catch (e) { return false; }
    if (!room || !token) return false;
    // quá 10 phút coi như phiên cũ — bỏ, tránh tự vào phòng lạ
    if (at && Date.now() - at > 10 * 60 * 1000) { this._clearSession(); return false; }

    this._reset('guest');
    // trang do server phục vụ → dùng đúng host hiện tại; file:// → IP đã lưu
    let base;
    const served = location.protocol === 'http:' || location.protocol === 'https:';
    if (served) {
      const scheme = location.protocol === 'https:' ? 'wss://' : 'ws://';
      base = scheme + (location.hostname || 'localhost') + ':' + this.defaultPort();
    } else {
      if (!host) { this._clearSession(); return false; }
      const scheme = /^wss:\/\//.test(host) ? 'wss://' : 'ws://';
      const addr = host.replace(/^wss?:\/\//, '');
      base = /:\d+$/.test(addr) ? scheme + addr : scheme + addr + ':' + this.defaultPort();
    }
    this.status = '🔄 Đang kết nối lại phòng ' + room + '...';
    const ok = this._open(base + '?room=' + encodeURIComponent(room)
      + '&join=1&token=' + encodeURIComponent(token), 'guest');
    if (!ok) this._clearSession();
    return ok;
  },
  _reset(mode) {
    this.mode = mode; this.peer = false; this._fxQueue = [];
    this._peerGrace = 0;
    this.localIdx = mode === 'host' ? 0 : 1;
    this.room = '';
    if (this.ws) { try { this.ws.close(); } catch (e) { /* bỏ qua */ } }
    this.ws = null;
  },
  _open(url, role) {
    try { this.ws = new WebSocket(url); } catch (e) { this.status = 'Lỗi: ' + e.message; return false; }
    this.status = 'Đang nối tới máy chủ...';
    this.ws.onopen = () => this.ws.send(JSON.stringify({ t: 'hello', role }));
    this.ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m.t === 'full') {
        this.status = '❌ Phòng ' + (m.code || this.room || '') + ' đã đủ 2 người!';
        this.mode = 'off'; return;
      }
      if (m.t === 'no-room') {
        this.status = '❌ Không tìm thấy phòng ' + (m.code || '') + ' — nhờ máy chủ TẠO PHÒNG trước.';
        this._clearSession();
        this.mode = 'off'; this.ws = null; return;
      }
      if (m.t === 'bad-token') {
        // 🔌 slot đã bị người khác chiếm hoặc token cũ → không vào lại được
        this.status = '❌ Phiên cũ không còn hiệu lực — vào phòng lại từ đầu.';
        this._clearSession();
        this.mode = 'off'; this.ws = null; return;
      }
      if (m.t === 'role') {
        if (m.code) this.room = m.code;
        if (m.token) this.token = m.token;
        if (role === 'guest' && m.token && m.code) this._saveSession(m.code, m.token);
        this.status = role === 'host'
          ? (this.room ? '✅ Đã mở phòng ' + this.room + ' — chờ bạn 2...' : '✅ Phòng đã mở — chờ bạn 2...')
          : (m.resume
            ? '🔄 Đã vào lại phòng ' + (this.room || '') + ' — chờ máy chủ dựng lại trận...'
            : '✅ Đã vào phòng ' + (this.room || '') + ' — chờ máy chủ bắt đầu...');
        return;
      }
      if (m.t === 'peer') { this.peer = true; if (window.showToast) showToast('👥 Bạn 2 đã vào phòng — chọn map rồi bấm SINH TỔN!'); return; }
      if (m.t === 'peer-gone') {
        // ⚠️ bạn 2 rớt mạng — GIỮ trận, chờ họ vào lại trong grace giây
        this.peer = false;
        this._peerGrace = m.grace || 45;
        this.clearRemoteInput(); // đừng để người 2 chạy theo input cũ
        if (window.showToast) showToast('⚠️ Bạn 2 mất kết nối — giữ chỗ ' + this._peerGrace + 's, đang chờ vào lại...');
        return;
      }
      if (m.t === 'peer-expire') {
        this.peer = false; this._peerGrace = 0;
        if (window.showToast) showToast('⏳ Bạn 2 không vào lại — phòng đã trả slot trống.');
        return;
      }
      if (m.t === 'resume') {
        // 🔄 bạn 2 vào lại — host dựng lại màn hình cho họ (main.js nghe tin này)
        this.peer = true; this._peerGrace = 0;
        if (window.showToast) showToast('🔄 Bạn 2 đã kết nối lại!');
        if (this.onMsg) this.onMsg(m);
        return;
      }
      if (m.t === 'bye') { this.onDisconnect(); return; }
      if (this.onMsg) this.onMsg(m);
    };
    this.ws.onclose = () => { if (this.mode !== 'off') this.onDisconnect(); };
    this.ws.onerror = () => { this.status = '❌ Không nối được máy chủ — chạy node server.js chưa?'; };
    return true;
  },
  onDisconnect() {
    const wasInGame = this.peer && this.mode !== 'off';
    this.off(true); // 🔌 GIỮ token phiên — F5/mở lại trang sẽ tự vào lại
    if (window.showToast && wasInGame) showToast('🔌 Mất kết nối mạng!');
    if (window.Menu && wasInGame) { window.Game && Game.toMenu(); Menu.show('menu'); }
  },
  /* host xoá input cũ của bạn 2 để nhân vật không chạy theo phím đã nhả */
  clearRemoteInput() {
    const r = this.remoteInp;
    if (!r) return;
    for (const k in r._down) r._down[k] = false;
    for (const k in r._prev) r._prev[k] = false;
    r._pressed = {};
    r.mouse.down = false; r.mouse.pressed = false;
    r.mouse.rdown = false; r.mouse.rpressed = false;
    r._prevMP = false; r._prevRP = false;
  },
  off(keepSession) {
    // báo máy kia mình đi rồi mới đứt (guest về menu / host đóng trận)
    if (this.ws && this.ws.readyState === 1) {
      try { this.ws.send(JSON.stringify({ t: 'bye' })); } catch (e) { /* bỏ qua */ }
    }
    if (!keepSession) this._clearSession(); // chủ động thoát → xoá phiên
    this.mode = 'off'; this.peer = false; this.status = ''; this._fxQueue = [];
    this._peerGrace = 0; this.token = '';
    this.room = '';
    this._monMap = {}; this._botMap = {}; this.snap = null;
    if (this.ws) { try { this.ws.close(); } catch (e) { /* bỏ qua */ } }
    this.ws = null; this.onMsg = null;
  },
  send(obj) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj));
  },

  /* ═══════════════════ BÊN HOST ═══════════════════ */

  /* input ẢNH của bạn 2 — cùng "hình dạng" với window.Input nên Player.update xài được */
  remoteInp: null,
  _snapT: 0,      // đồng hồ gửi snapshot
  _inT: 0,        // (guest) đồng hồ gửi input

  initRemoteInp() {
    this.remoteInp = {
      _down: {}, _pressed: {}, _prev: {},
      mouse: { x: 0, y: 0, down: false, pressed: false, rdown: false, rpressed: false, wheel: 0 },
      isDown(a) { return !!this._down[a]; },
      wasPressed(a) { return !!this._pressed[a]; },
      endFrame() { this._pressed = {}; this.mouse.pressed = false; this.mouse.rpressed = false; this.mouse.wheel = 0; },
    };
  },

  /* host nhận 1 gói input từ guest → cập nhật input ẢNH (bắt CẠNH phím) */
  applyRemoteInput(msg) {
    const r = this.remoteInp;
    if (!r) return;
    const A = msg.a;
    for (const k in A) {
      const v = !!A[k];
      r._pressed[k] = v && !r._prev[k]; // vừa nhấn = có giờ, không có trước đó
      r._prev[k] = v;
      r._down[k] = v;
    }
    const mx = msg.mx, my = msg.my;
    r.mouse.pressed = !!(msg.mp && !r._prevMP); r._prevMP = !!msg.mp;
    r.mouse.rpressed = !!(msg.rp && !r._prevRP); r._prevRP = !!msg.rp;
    r.mouse.down = !!msg.md; r.mouse.rdown = !!msg.rd;
    r.mouse.x = mx || 0; r.mouse.y = my || 0;
    // 🎨 co-op: bạn 2 đổi đồ ở menu → host mặc hộ để thấy đúng mũ/skin/vệt
    if (msg.cos && window.Cosmetics && window.Player) {
      const p2 = Player.list[1];
      if (p2) Cosmetics.applyCos(p2, msg.cos);
    }
  },

  /* host tick mỗi frame: gửi snapshot đều ~20Hz + xả event đã gom */
  tickHost(dt) {
    this._snapT -= dt;
    if (this._snapT <= 0) {
      this._snapT = 0.05; // 20 lần/giây — LAN rất nhanh nên đủ mượt
      const snap = this.buildSnap();
      snap.fx = this._fxQueue;
      this._fxQueue = [];
      this.send(snap);
    }
  },

  /* ═══ SNAPSHOT — "ảnh chụp" thế giới của host để máy guest dựng lại ═══
   * Chụp ĐỦ thứ guest cần để vẽ: camera, wave/bản đồ, modifier, tiệm,
   * người chơi (kể cả túi tiền/gear/đang được cứu), quái + BOT (đối đầu) theo id,
   * vệt đạn + đạn bay, đồ lụm/vật thể/túi máu, điểm số trận, rồi hàng hiệu ứng đang gom. */
  _monSeq: 0,
  _botSeq: 0,

  /* gom 1 object thành "dữ liệu trần" — bỏ HẲN hàm/method, Set→mảng, ∞→-1 */
  _snapObj(o) {
    const out = {};
    for (const k in o) {
      const v = o[k];
      if (typeof v === 'function' || k[0] === '_') continue; // method + biến nội bộ
      if (v instanceof Set) out[k] = Array.from(v);
      else if (v === Infinity) out[k] = -1;
      else if (Array.isArray(v)) out[k] = v.map((x) => (x === Infinity ? -1 : x));
      else if (v && typeof v === 'object') {
        out[k] = (v instanceof Set) ? Array.from(v)
          : { ...v }; // object nhỏ (muzzle/mouseW/gear) — chép nông là đủ
      } else out[k] = v;
    }
    return out;
  },

  buildSnap() {
    const snap = {
      t: 'snap',
      cam: { x: Camera.x, y: Camera.y },
      wave: {
        state: Wave.state, num: Wave.num, timer: Wave.timer,
        score: Wave.score, kills: Wave.kills, over: Wave.over,
        bossCleared: Wave.bossCleared, nodeOpen: Wave.nodeOpen, resting: Wave.resting,
      },
      event: Wave.event ? Wave.event.id : null,
      grav: (window.Level ? Math.round((Level.gravT || 0) * 100) / 100 : 0),
      ult: (window.Ultimate ? Math.round(Ultimate.stopT * 100) / 100 : 0), // ⏳ hiệu ứng time stop cho guest
      /* 🧱 C2: tường phá được — máu các ô nứt + danh sách ô đã vỡ */
      tiles: (window.Level ? {
        hp: { ...(Level.tileHp || {}) },
        broken: { ...(Level.brokenTiles || {}) },
      } : null),
      nodes: Wave.nextNodes ? Wave.nextNodes.map((n) => ({ ...n })) : null,
      offers: Wave.offers ? Wave.offers.map((o) => ({ ...o })) : null,
      perks: (window.RunPerk && RunPerk.offers) ? RunPerk.offers.map((p) => ({ ...p })) : null,
      shopOpen: !!(window.Shop && Shop.open),
      players: Player.list.map((p) => this._snapObj(p)),
      monsters: Monsters.list.map((m) => {
        if (!m._netId) m._netId = 'm' + (++this._monSeq);
        const s = this._snapObj(m);
        s.id = m._netId; // guest ghép quái theo id này
        delete s.lastHitBy; // tham chiếu entity — không gửi được (guest tự tính lại)
        return s;
      }),
      /* 🆚 đối đầu: bot cũng chụp theo id như quái — guest dựng lại để vẽ + thấy chúng bắn nhau */
      bots: (window.Match && Match.state !== 'idle' ? Bots.list
        : (window.Companion && Companion.bot ? [Companion.bot] : [])).map((b) => {
        if (!b._netId) b._netId = 'b' + (++this._botSeq);
        const s = this._snapObj(b);
        s.id = b._netId;
        delete s.target; // tham chiếu entity — không gửi được
        s.weapon = b.weapon ? b.weapon.id : 'pistol'; // object súng → chỉ gửi id
        return s;
      }),
      /* túi máu hồi (DM rải ngẫu nhiên) — guest dựng lại từ đây */
      health: (window.Pickups ? Pickups.health.map((h) => ({
        x: Math.round(h.x * 10) / 10, y: Math.round(h.y * 10) / 10,
        pct: h.pct || 50, bob: h.bob || 0,
      })) : []),
      /* điểm số trận đối đầu — guest đọc để vẽ HUD + biết trận kết thúc */
      match: (window.Match ? { scoreA: Match.scoreA, scoreB: Match.scoreB, state: Match.state } : null),
      tracers: Bullets.tracers.map((tr) => ({ ...tr })),
      proj: Bullets.projectiles.map((b) => ({
        x: b.x, y: b.y, vx: b.vx, vy: b.vy, g: b.g || 0, dist: b.dist || 0,
        angle: b.angle || 0, team: b.shooterTeam, id: b.w.id, acid: !!b.w.acid,
      })),
      pickups: (window.Pickups ? Pickups.list.map((pk) => ({
        x: Math.round(pk.x * 10) / 10, y: Math.round(pk.y * 10) / 10,
        kind: pk.kind, amount: pk.amount || 0,
        wId: pk.w ? pk.w.id : null, taken: !!pk.taken,
        respawnT: Math.round((pk.respawnT || 0) * 10) / 10, bob: pk.bob || 0,
      })) : []),
      props: (window.Props ? Props.list.map((pr) => ({
        type: pr.type, x: pr.x, baseY: pr.baseY, w: pr.w, h: pr.h,
        hp: pr.hp, maxHp: pr.maxHp, gone: !!pr.gone, shake: Math.round((pr.shake || 0) * 100) / 100,
      })) : []),
      /* 🛠️ C3: gadget đã đặt + trạng thái giữ lõi */
      gadgets: (window.Gadgets ? Gadgets.snap() : []),
      cored: (window.CoreDefense ? CoreDefense.snap() : null),
      raid: (window.Raid ? Raid.snap() : null),
    };
    return snap;
  },

  /* ═══════════════════ BÊN GUEST ═══════════════════ */
  snap: null,        // snapshot mới nhất (chưa áp)
  SNAP_DT: 0.05,     // host gửi ~20Hz → trượt vị trí trong đúng khoảng này

/* guest tick: gửi input ~30Hz + áp snapshot mới (nếu có) + nội suy cho mượt */
  tickGuest(dt) {
    this._inT -= dt;
    if (this._inT <= 0 && window.Input) {
      this._inT = 1 / 30;
      // 📱 guest mobile: gửi input từ nút cảm ứng; PC: từ chuột+phím
      const inp = (window.Mobile && Mobile.active()) ? Mobile.input : Input;
      // 🔫 đổi súng: số 1-0 / lăn chuột → GỬI YÊU CẦU (host đổi hộ, view theo snapshot)
      //   đang chọn lá 🗺️ / modifier ⚡ (phím 1/2/3 cho việc khác) thì KHÔNG đổi súng
      const slotBusy = (window.Wave && Wave.state === 'intermission' && (Wave.offers || Wave.nodeOpen))
        || (window.RunPerk && RunPerk.offers);
      if (!slotBusy) {
        for (let i = 0; i < 10; i++) if (inp.wasPressed('slot' + i)) this.send({ t: 'wi', i });
        if (inp.mouse.wheel !== 0) this.send({ t: 'wiw', d: inp.mouse.wheel > 0 ? 1 : -1 });
      }
      this.send({
        t: 'in',
        a: {
          left: inp.isDown('left'), right: inp.isDown('right'), jump: inp.isDown('jump'),
          crouch: inp.isDown('crouch'), prone: inp.isDown('prone'), reload: inp.isDown('reload'),
          pickup: inp.isDown('pickup'), altfire: inp.isDown('altfire'),
          dash: inp.isDown('dash'), grenade: inp.isDown('grenade'), buy: inp.isDown('buy'),
          grapple: inp.isDown('grapple'), // 🪝 móc câu + giữ NHẢY = jetpack (host mô phỏng hộ)
          // 🛠️ C3: gadget gửi CẠNH (bấm 1 lần) để host đặt/đổi đúng 1 lần mỗi tap
          gadget: inp.wasPressed('gadget'), gadgetNext: inp.wasPressed('gadgetNext'),
        },
        /* 🌐 gửi chuột theo TOẠ ĐỘ THẾ GIỚI (cộng camera của MÁY MÌNH):
         *  • co-op  : camera guest = camera host → chính xác như cũ
         *  • đối đầu: mỗi máy tự theo camera người MÌNH → host thấy đúng chỗ
         *    bạn 2 đang ngắm trên màn hình của bạn 2 */
        mx: Math.round(inp.mouse.x + Camera.x), my: Math.round(inp.mouse.y + Camera.y),
        md: inp.mouse.down, mp: inp.mouse.pressed,
        rd: inp.mouse.rdown, rp: inp.mouse.rpressed,
        cos: window.Cosmetics ? Cosmetics.worn() : null, // 🎨 đồ đang mặc (host vẽ hộ)
      });
    }
    if (this.snap) { this._applySnap(this.snap); this.snap = null; }
    this._interpolate(dt); // 🎞️ trượt vị trí giữa 2 snapshot (20Hz → mượt)
  },

  /* ── NỘI SUY VỊ TRÍ ──
   * Host gửi snapshot 20Hz. Mỗi lần nhận, ghi "đang ở đâu" (from) và "sẽ tới đâu"
   * (to), rồi mỗi frame trượt dần trong SNAP_DT. Nhảy xa bất thường (hồi sinh,
   * dịch map) thì đặt thẳng để khỏi trượt xuyên map. */
  _trackMotion(dst, src) {
    if (typeof src.x !== 'number' || typeof src.y !== 'number') return;
    if (typeof dst._netFromX !== 'number') { // lần đầu thấy → đặt thẳng
      dst._netFromX = src.x; dst._netFromY = src.y;
    } else {
      dst._netFromX = dst.x; dst._netFromY = dst.y;
    }
    dst._netToX = src.x; dst._netToY = src.y;
    dst._netT = 0;
  },

  _interpolate(dt) {
    const S = this.SNAP_DT > 0 ? this.SNAP_DT : 0.05;
    const lists = [
      window.Player && Player.list,
      window.Monsters && Monsters.list,
      window.Bots && Bots.list,
    ];
    for (const list of lists) {
      if (!list) continue;
      for (const e of list) {
        if (!e || typeof e._netToX !== 'number') continue;
        e._netT = (e._netT || 0) + dt;
        const a = Math.min(1, e._netT / S);
        const dx = e._netToX - e._netFromX;
        const dy = e._netToY - e._netFromY;
        // nhảy > 400px = hồi sinh/dịch map → đặt thẳng, không trượt
        if (Math.abs(dx) > 400 || Math.abs(dy) > 400) {
          e.x = e._netToX; e.y = e._netToY;
        } else {
          e.x = e._netFromX + dx * a;
          e.y = e._netFromY + dy * a;
        }
      }
    }
  },

  /* ÁP snapshot: ghi đè dữ liệu vào các entity đã tạo — draw code dùng lại nguyên xi */
  _applySnap(s) {
    const P = window.Player, M = window.Monsters, W = window.Wave, B = window.Bullets;
    if (!P || !M || !W || !B) return;

    /* camera: máy guest dùng NGUYÊN camera máy host (toạ độ chuột đổi ra world đúng) */
    if (window.Camera) { Camera.x = s.cam.x; Camera.y = s.cam.y; }
    if (window.Level) { Level.camX = s.cam.x; Level.camY = s.cam.y; }

    /* ── người chơi ── */
    this._applyPlayers(s.players);

    /* ── Wave + bản đồ node + modifier + cửa hàng ── */
    W.state = s.wave.state; W.num = s.wave.num; W.timer = s.wave.timer;
    W.score = s.wave.score; W.kills = s.wave.kills;
    W.over = s.wave.over; W.bossCleared = s.wave.bossCleared;
    W.nodeOpen = s.wave.nodeOpen; W.resting = s.wave.resting;
    W.event = s.event ? W.EVENTS.find((e) => e.id === s.event) || null : null;
    if (window.Level && s.grav !== undefined) Level.gravT = s.grav || 0;
    if (window.Ultimate && s.ult !== undefined) Ultimate.stopT = s.ult || 0; // ⏳ time stop host gửi
    if (window.Level && s.tiles && Level.applyTileState) Level.applyTileState(s.tiles);
    W.nextNodes = s.nodes || null;
    W.offers = s.offers || null;
    if (window.RunPerk && s.perks !== undefined) RunPerk.offers = s.perks || null;
    if (window.Shop) Shop.open = !!s.shopOpen;

    /* ── quái: map theo id — mới thì tạo, mất thì gỡ ── */
    const seen = new Set();
    for (const sm of s.monsters) {
      seen.add(sm.id);
      let m = this._monMap[sm.id];
      if (!m) {
        m = Monsters.spawn(sm.type, sm.x + sm.w / 2, sm.y + sm.h, 0, 1, 1,
          { bossKind: sm.bossKind, affix: sm.affix }); // tạo đúng "hình dạng" object (kể cả boss kind/affix)
        this._monMap[sm.id] = m;
        m._netId = sm.id;
      }
      this._copyFields(m, sm, true);
      this._trackMotion(m, sm);
      if (m.dead) m.deadT = Math.max(m.deadT || 0, sm.deadT || 0);
    }
    for (let i = M.list.length - 1; i >= 0; i--) {
      const m = M.list[i];
      if (m._netId && !seen.has(m._netId)) {
        Combatants.unregister(m);
        M.list.splice(i, 1);
        delete this._monMap[m._netId];
      }
    }

    /* ── đạn: tia = vệt vẽ ngay · đạn bay = tái tạo + tự đà theo quán tính ── */
    B.tracers = s.tracers || [];
    B.projectiles = (s.proj || []).map((pb) => ({
      x: pb.x, y: pb.y, vx: pb.vx, vy: pb.vy, g: pb.g || 0,
      dist: pb.dist || 0, angle: pb.angle || 0, shooterTeam: pb.team || 'M',
      w: { id: pb.id, kind: 'proj', acid: pb.acid || false, projSpeed: Math.hypot(pb.vx, pb.vy) || 1 },
      _viewOnly: true,
    }));

    /* ── đồ rải: host rải NGẪU NHIÊN → guest XÂY LẠI nguyên danh sách từ snapshot ── */
    if (window.Pickups) {
      Pickups.list = (s.pickups || []).map((pk) => ({
        x: pk.x, y: pk.y, kind: pk.kind, amount: pk.amount,
        w: pk.wId ? Weapons.list.find((w) => w.id === pk.wId) : null,
        taken: !!pk.taken, respawnT: pk.respawnT || 0, bob: pk.bob || 0,
      }));
      // túi máu hồi (Pickups.health) dựng riêng ở dưới — DM có dùng
    }
    if (window.Props) {
      Props.list = (s.props || []).map((pr) => ({
        type: pr.type, x: pr.x, baseY: pr.baseY, w: pr.w, h: pr.h,
        hp: pr.hp, maxHp: pr.maxHp, gone: !!pr.gone, shake: pr.shake || 0,
      }));
    }
    /* 🛠️ C3: gadget host đã đặt — guest dựng lại để vẽ */
    if (window.Gadgets && s.gadgets) Gadgets.applySnap(s.gadgets);
    if (window.CoreDefense && s.cored) CoreDefense.applySnap(s.cored);
    if (window.Raid && s.raid) Raid.applySnap(s.raid); // 🐲 boss/khiên/đòn của host

    /* ── bot đối đầu: map theo id — y hệt cách làm với quái ── */
    if (s.bots) {
      const seenB = new Set();
      for (const sb of s.bots) {
        seenB.add(sb.id);
        let b = this._botMap[sb.id];
        if (!b) {
          // tạo đúng "hình dạng" object: Bots.spawn trừ đi 10/52 → cộng lại vào đây
          const wId = sb.weapon || 'pistol';
          b = Bots.spawn(sb.team, sb.x + 10, sb.y + 52, wId, sb.color);
          this._botMap[sb.id] = b;
          b._netId = sb.id;
        }
        this._copyFields(b, sb, true);
        this._trackMotion(b, sb);
        // tham chiếu súng phải trỏ lại OBJECT thật trong danh sách (copy chỉ gửi id)
        b.weapon = Weapons.list.find((w) => w.id === (sb.weapon || 'pistol')) || Weapons.list[0];
      }
      for (let i = Bots.list.length - 1; i >= 0; i--) {
        const b = Bots.list[i];
        if (b._netId && !seenB.has(b._netId)) {
          Combatants.unregister(b);
          Bots.list.splice(i, 1);
          delete this._botMap[b._netId];
        }
      }
    }

    /* ── túi máu hồi (DM) — host rải NGẪU NHIÊN → guest dựng lại từ snapshot ── */
    if (window.Pickups) {
      Pickups.health = (s.health || []).map((h) => ({
        x: h.x, y: h.y, pct: h.pct || 50, bob: h.bob || 0,
      }));
    }

    /* ── điểm số trận đối đầu (guest chỉ VẼ, host mới là người tính) ── */
    if (window.Match && s.match) {
      Match.scoreA = s.match.scoreA; Match.scoreB = s.match.scoreB;
      Match.state = s.match.state;
    }

    /* ── hiệu ứng/tiếng/tost gom từ host ── */
    if (s.fx && s.fx.length) this._playFx(s.fx);
  },

  /* ghi đè an toàn: chỉ các TRƯỜNG dữ liệu có trong bản chụp.
   * smooth=true → bỏ x/y (để _trackMotion nội suy thay vì nhảy cứng). */
  _copyFields(dst, src, smooth) {
    for (const k in src) {
      if (k === 'id') continue;
      if (smooth && (k === 'x' || k === 'y')) continue;
      dst[k] = src[k];
    }
  },

  _applyPlayers(pls) {
    /* guest dùng CHÍNH Player.list (2 entity người que đã tạo khi nhận 'start') */
    for (let i = 0; i < Player.list.length && i < pls.length; i++) {
      const v = Player.list[i];
      const sp = pls[i];
      this._copyFields(v, sp, true);
      this._trackMotion(v, sp);
      // Set kho súng + mảng ∞ cần "giải mã" lại
      if (sp.owned) v.owned = new Set(sp.owned);
      if (sp.spare) v.spare = sp.spare.map((x) => (x === -1 ? Infinity : x));
      if (sp.mags) v.mags = sp.mags.slice();
      // 🆚 đối đầu: giữ MÀU ÁO guest tự chọn — snapshot host gửi màu
      //   cam (co-op) thì đè mất; màu riêng phải thắng snapshot
      if (this.mode === 'guest' && v === Player.obj && this._guestColor) v.color = this._guestColor;
    }
  },

  /* phát lại hiệu ứng host gửi sang (tiếng nổ/tost/vàng/...) */
  _playFx(list) {
    for (const ev of list) {
      if (ev.k === 'boom') {
        Particles.explosion(ev.x, ev.y, ev.r); // nổ lại y hệt (máy host tự thấy rồi)
        Camera.addShake(ev.shake || 4);
        AudioFX.explode();
      } else if (ev.k === 'toast') {
        window.showToast && showToast(ev.s);
      } else if (ev.k === 'gold') {
        window.Gold && Gold.add(ev.v);
        window.showToast && showToast('💰 +' + ev.v + ' vàng tích luỹ (Market)');
      } else if (ev.k === 'poof') {
        Particles.poof(ev.x, ev.y);
      } else if (ev.k === 'gear') {
        // độ bền khiên của MÌNH thay đổi trên máy host → lưu lại vào Market của mình
        if (window.Gear && Gear.state) { Gear.state.shield = ev.shield; Gear.save(); }
      } else if (ev.k === 'shot') {
        AudioFX.shot && AudioFX.shot(ev.w);
      } else if (ev.k === 'hit') {
        Particles.blood(ev.x, ev.y, ev.a || 0, 5, ev.c || '#e23b3b');
        AudioFX._tone && AudioFX._tone(220, 90, 0.08, 'square', 0.06);
      } else if (ev.k === 'mark' && window.Feedback) {
        // 🎯 bạn 2 bắn trúng (host mô phỏng) → máy guest hiện hitmarker
        Feedback.hit(ev.head, ev.kill);
      } else if (ev.k === 'feed' && window.Feedback) {
        Feedback.kill(ev.a, ev.b, ev.ca, ev.cb);
      } else if (ev.k === 'dmgdir' && window.Feedback) {
        Feedback.damageAngle(ev.a); // 🧭 cung đỏ chỉ hướng bị bắn
      } else if (ev.k === 'ping' && window.Ping) {
        // 📢 host ping → máy guest vẽ marker của ĐỒNG ĐỘI
        Ping.remoteAt(ev.id, ev.x, ev.y, 'BẠN');
      } else if (ev.k === 'ult' && window.Ultimate) {
        // ⚡ đồng đội dùng thần kỹ → guest thấy vòng sáng + thông báo
        Ultimate.onRemoteFx(ev);
      } else if (ev.k === 'melee' && window.Particles) {
        // 🗡️ đồng đội chém → vệt cung + tia lửa
        Particles.sparks(ev.x, ev.y, ev.a, 6, '#ffe066');
        Particles.ring && Particles.ring(ev.x, ev.y, 24, '#ffe066');
      } else if (ev.k === 'parry' && window.Particles) {
        // 🛡️ đồng đội đỡ đạn → vòng sáng + tiếng "keng"
        Particles.ring && Particles.ring(ev.x, ev.y, 26, '#ffe066');
        if (window.AudioFX) AudioFX._tone(1200, 600, 0.1, 'square', 0.12);
      }
    }
  },

  _monMap: {},
  _botMap: {},
};
