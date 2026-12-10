/* =========================================================
 * MAIN — bộ não điều phối trò chơi
 * Trạng thái: menu → (wave | deathmatch) → pause/gameover/matchend
 * ========================================================= */
(function () {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const viewH = Config.CANVAS_H;
  let viewW = Config.CANVAS_W; // 🪟 tính lại theo tỉ lệ cửa sổ bên dưới

  let mode = 'menu'; // 'menu' | 'wave' | 'dm'
  let paused = false;
  let mapDef = Maps.deck;
  let fps = 60;
  let toastTimer = 0, toastText = '', errShown = false;
  let _alarmT = 0; // 🚨 đồng hồ CÒI BÁO ĐỘNG hazard (wave >= ALARM_AT)
  let _fbMode = ''; // 🎯 đổi chế độ → xoá hitmarker/kill feed cũ
  let time = 0;

  /* ═════════ 🪟 KHUNG NHÌN CO GIÃN THEO CỬA SỔ ═════════
   * Cửa sổ càng rộng (tỉ lệ ngang) → khung nhìn thế giới càng rộng.
   * Level.load/refit đắp thêm cột ở 2 bên map để không lộ khoảng trống,
   * spawn/hazard/cây cũng dời theo nên mọi thứ vẫn khớp. */
  function _viewWanted() {
    const V = Config.VIEW || {};
    const ww = window.innerWidth || Config.CANVAS_W;
    const wh = window.innerHeight || Config.CANVAS_H;
    const ar = Math.max(V.MIN_ASPECT || 1.25,
      Math.min(V.MAX_ASPECT || 3.2, ww / Math.max(1, wh)));
    return Math.max(V.MIN_W || 1024, Math.min(V.MAX_W || 2880, Math.round(viewH * ar)));
  }

  function _applyCanvasSize() {
    if (canvas.width !== viewW) canvas.width = viewW;
    if (canvas.height !== viewH) canvas.height = viewH;
    const wrap = document.querySelector('.game-wrap');
    if (wrap) wrap.style.setProperty('--gw-aspect', String(viewW / viewH));
  }

  /* Dời toàn bộ thực thể theo dx khi map được nới/thu 2 bên */
  function _shiftWorld(dx) {
    if (!dx) return;
    const mv = (arr) => { for (const o of arr) if (o && typeof o.x === 'number') o.x += dx; };
    mv(Player.list); mv(Bots.list); mv(Monsters.list);
    mv(Pickups.list); mv(Pickups.health); mv(Trees.list);
    if (window.Practice) { // 🎯 bia/bù nhìn/boss tập dời theo map
      mv(Practice.list);
      for (const t of Practice.list) if (typeof t.cx === 'number') t.cx += dx;
    }
    if (window.Props) mv(Props.list);
    if (window.Gadgets) Gadgets.shift(dx);       // 🛠️ C3: gadget đã đặt dời theo map
    if (window.CoreDefense) CoreDefense.shift(dx); // 🛡️ C3: lõi + điểm spawn dời theo map
    mv(Particles.list);
    for (const b of Bullets.projectiles) b.x += dx;
    for (const t of Bullets.tracers) { t.x1 += dx; t.x2 += dx; }
    if (window.Hazards) {
      for (const h of Hazards.list) {
        if (h.kind === 'zap') { h.x1 += dx; h.x2 += dx; }
        else h.x += dx;
      }
    }
    for (const b of Bots.list) {
      if (typeof b.roamX === 'number') b.roamX += dx;
      if (typeof b.lastEnemyX === 'number') b.lastEnemyX += dx;
    }
    // map thu hẹp → kẹp người chơi trong biên mới (khỏi quấn sang mép kia)
    const clampX = (e) => {
      if (e && typeof e.x === 'number' && typeof e.w === 'number') {
        e.x = Math.max(0, Math.min(Level.pxW - e.w, e.x));
      }
    };
    for (const pl of Player.list) clampX(pl);
    for (const b of Bots.list) clampX(b);
    for (const sp of (Wave.spawnPoints || [])) if (Array.isArray(sp)) sp[0] += dx;
    Camera.x += dx;
    Level.camX += dx;
  }

  let _refitTimer = 0;
  /* 🌐 guest: nhận khung nhìn của host → dùng đúng để map 2 máy GIỐNG NHAU */
  function _syncNetView(w) {
    if (!w) return;
    const V = Config.VIEW || {};
    viewW = Math.max(V.MIN_W || 1024, Math.min(V.MAX_W || 2880, w | 0));
    _applyCanvasSize();
  }

  /* Áp bề rộng mới vào map (gọi sau khi người chơi ngừng kéo cửa sổ) */
  function _refitView() {
    const netGuest = window.Net && Net.mode === 'guest' && mode !== 'menu';
    const dx = Level.refit(viewW);
    if (mode !== 'menu' && dx) _shiftWorld(dx);
    // 🌐 host đổi cỡ cửa sổ → báo guest dùng đúng khung nhìn (map 2 máy giống nhau)
    if (!netGuest && window.Net && Net.mode === 'host' && Net.peer && mode !== 'menu') {
      Net.send({ t: 'view', w: viewW });
    }
  }

  window.addEventListener('resize', () => {
    // guest đang trong trận: khung nhìn do host quyết định (tránh lệch map)
    if (window.Net && Net.mode === 'guest' && mode !== 'menu') return;
    const nw = _viewWanted();
    if (nw === viewW) return;
    viewW = nw;
    _applyCanvasSize();
    clearTimeout(_refitTimer);
    _refitTimer = setTimeout(_refitView, 130);
  });

  /* ⏸ TỰ TẠM DỪNG khi chuyển tab / thu nhỏ cửa sổ (bật/tắt ở ⚙️ Cài đặt).
   * Tránh cảnh quay lại thì đã chết vì bot/quái bắn trong lúc vắng mặt. */
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    if (window.Settings && Settings.v && !Settings.v.pauseHidden) return;
    if (mode === 'menu' || paused) return;
    const vis = (id) => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); };
    if (vis('gameover') || vis('matchend') || vis('pause')) return; // đang ở màn kết quả
    paused = true;
    Menu.show('pause');
  });

  /* 💾 ÁP checkpoint vào trận vừa dựng (gọi từ startWave khi run != null).
   * Thứ tự quan trọng: wave trước (num/seed/mods) rồi tới người (máu/súng). */
  function _applyRun(run) {
    Wave.num = run.num;
    Wave.score = run.score;
    Wave.kills = run.kills || 0;
    Wave.nodeType = run.nodeType || null;
    Wave.lastRest = !!run.lastRest;
    Wave.bossCleared = !!run.bossCleared;
    Wave.mods = Object.assign({}, run.mods || {});
    // trạng thái về CHỌN ĐƯỜNG như lúc rời đi (người chơi tự chọn trận kế tiếp)
    Wave.state = 'intermission';
    Wave.timer = Config.WAVE.INTERMISSION;
    Wave.nodeOpen = false;
    Wave.resting = false;
    Wave.over = false;
    Wave.bossCleared = !!run.bossCleared;
    Wave._buildNodes();
    if (window.Nodes) Nodes.show();

    const apply = (p, d) => {
      if (!p || !d) return;
      if (Number.isFinite(d.maxHp)) p.maxHp = d.maxHp;
      if (Number.isFinite(d.hp)) p.hp = Math.max(1, Math.min(p.maxHp, d.hp));
      if (Number.isFinite(d.money)) p.money = d.money;
    };
    apply(Player.list[0], run);
    apply(Player.list[1], run.p2);

    // 🔫 súng: mở khoá đúng những khẩu đã có + băng/đạn dự trữ
    for (const item of (run.weapons || [])) {
      const i = Weapons.list.findIndex((w) => w.id === item.id);
      if (i < 0) continue;
      const p = Player.list[0];
      p.owned.add(item.id);
      if (Number.isFinite(item.mag)) p.mags[i] = item.mag;
      if (Number.isFinite(item.spare)) p.spare[i] = item.spare < 0 ? Infinity : item.spare;
    }
    if (Number.isFinite(run.wi)) Player.obj.wi = Math.max(0, Math.min(Weapons.list.length - 1, run.wi));
    // 🎯 perk đầu run đã lưu trong checkpoint — áp lại cho cả 2 người
    if (window.RunPerk && run.perk) {
      RunPerk.picked = run.perk;
      RunPerk.offers = null;
      RunPerk.applyAll();
    }
    if (window.Feedback) Feedback.reset();
  }

  /* ============ API cho menu (DOM) gọi vào ============ */
  window.Game = {
    startWave(mapId, run, seed, custom) {
      AudioFX.ensure();
      mode = 'wave'; paused = false;
      /* 🧱 MAP VÔ TẬN: startEndless() đặt cờ này trước khi gọi startWave —
       * giữ qua bước reset cờ bên dưới (nếu không sẽ bị xoá như mode thường). */
      const pendingEndless = this._pendingEndless || null;
      this._pendingEndless = null;
      this._ffaMode = false; this._ggMode = false; this._bossRush = false; this._coreMode = false; this._raidMode = false; this._endlessMode = false;
      this._soloMode = false;
      this._endlessMode = !!pendingEndless;
      this._customRun = custom || null; // 🎛️ mutator của CHẠY TÙY CHỈNH (null = thường)
      // 🗺️ SINH TỔN chọn map được như Đấu Đội — nhớ lại map để "ĐÁNH LẠI" đúng chỗ
      this._waveMap = (run && run.map) || mapId || this._waveMap || 'deck';
      mapDef = Maps[this._waveMap] || Maps.deck; // map lạ/không có → Boong tàu cho an toàn
      if (!seed) this._dailyKey = null; // trận thường → không tính vào thử thách ngày
      _setupLevel(mapDef);
      const kit0 = (this._customRun && this._customRun.pistolOnly) ? ['pistol'] : false;
      Player.create(Level.spawn, 'P', kit0); // wave: súng lục + lục 6 viên (custom "lục only" → 1 khẩu)
      // 🌐 co-op LAN: máy host TẠO THÊM người 2 (máy guest gửi phím sang, host mô phỏng hộ)
      if (window.Net && Net.mode === 'host' && Net.peer) {
        Net.initRemoteInp();  // input ẢNH của bạn 2 bắt đầu từ số 0
        Net._monMap = {};     // dựng lại bảng ghép quái theo id
        Player.create({ x: Level.spawn.x + 46, y: Level.spawn.y }, 'P', kit0, 1);
        Player.list[1].color = '#ffb347'; // người 2 màu CAM để phân biệt
        // 🔧 Player.create gán Player.obj = người MỚI NHẤT — phải trả về NGƯỜI 1
        // (không thì host update nhầm người 2, người 1 đóng băng, input đè nhau!)
        Player.obj = Player.list[0];
        Net.send({
          t: 'start', mapId: mapDef.id, vw: viewW,
          endlessSeed: pendingEndless ? pendingEndless.seed : 0,
          endlessBatch: pendingEndless ? pendingEndless.batch : 0,
          endlessStart: pendingEndless ? pendingEndless.startRoom : 0,
        }); // gửi đúng map + khung nhìn đang chọn (+ seed vô tận nếu có)
      }
      // 🎯 PERK ĐẦU RUN: run mới mở 3 lựa chọn; TIẾP TỤC thì áp lại perk đã chọn
      if (window.RunPerk) RunPerk.start(run ? run.perk : null);
      if (window.Companion) Companion.spawn(Level.spawn); // 🤖 bot đồng đội (nếu bật ở Cài đặt)
      Pickups.spawnForMap(mapDef, false); // rải SÚNG cả map wave — lụm bằng G như DM (không rải túi máu, máu mua ở cửa hàng)
      Props.spawnForMap(mapDef); // 🛢️ vật thể phá được — chỉ chế độ Sinh tồn (vàng rơi chỉ nghiêng về wave)
      if (window.Hazards) Hazards.spawnForMap(mapDef); // ☠️ ống ga / cột điện — đọc từ mapDef
      // 👹 quái trồi tại các điểm spawn CỦA MAP (mặc định: bộ điểm của Boong tàu)
      const sp = mapDef.spawns;
      Wave.spawnPoints = (sp && sp.A)
        ? [...sp.A, ...sp.B].map((s) => [s[0] + Level.offsetX, s[1]]) // 🪟 dời theo map nới
        : Config.WAVE.SPAWNS;
      Wave.start(run ? run.seed : seed);
      if (run) _applyRun(run);           // 💾 TIẾP TỤC: áp tiến trình đã lưu
      Menu.hideAll();
      AudioFX.startMusic();
      showToast(run
        ? ('💾 TIẾP TỤC — Wave ' + Wave.num + ' · ' + Wave.score + ' điểm')
        : ('🌊 ' + mapDef.name + ' — Sống sót hết chồng quái nhé! Súng rải trên map — lụm bằng ' + Input.boundKey('pickup')));
    },
    /* 🎛️ CHẠY TÙY CHỈNH: mutator + seed, điểm cuối trận × hệ số khó */
    startCustom(mapId) {
      if (!window.CustomRun) { showToast('❌ Thiếu module CustomRun'); return false; }
      const o = CustomRun.begin(CustomRun.current());
      const seed = CustomRun.seedNum(o);
      this.startWave(mapId || this._waveMap || 'deck', null, seed, o);
      showToast('🎛️ CHẠY TÙY CHỈNH — ' + CustomRun.summary(o) +
        ' · điểm ×' + CustomRun.scoreMul(o).toFixed(2));
      return true;
    },
    /* 🧱 MAP VÔ TẬN (tính năng 10) — ghép phòng bằng cửa, seed chia sẻ,
     * checkpoint mỗi 5 phòng. `resume` = vào lại checkpoint đã lưu. */
    startEndless(seed, resume) {
      if (!window.Endless) { showToast('❌ Thiếu module Endless'); return false; }
      const E = Config.ENDLESS;
      let s = 0, batch = 0, startRoom = 0;
      if (resume) {
        const cp = Endless.checkpoint();
        if (cp) {
          s = cp.seed;
          batch = cp.batch;
          startRoom = cp.room - batch * E.ROOMS;
          if (!(startRoom >= 0 && startRoom < E.ROOMS)) startRoom = 0;
        } else {
          showToast('🔁 Chưa có checkpoint vô tận — bắt đầu run mới');
        }
      }
      if (!s) s = Endless.seedNum(seed) || Endless.randomSeed();
      const def = Endless.gen(s, { batch, startRoom });
      Maps.endless = def;                       // 🗺️ map SINH RA dùng như map thường
      this._pendingEndless = { seed: s, batch, startRoom };
      this.startWave('endless', null, s);       // tái dùng toàn bộ máy SINH TỒN
      Endless.begin(s, { batch, startRoom, def });
      Endless.tick(Level.spawn.x - Level.offsetX, true); // đếm phòng xuất phát (không toast)
      this._endlessSeed = s;
      this._dailyKey = null; // 🧱 không tính vào thử thách ngày
      showToast('🧱 VÔ TẬN ' + Endless.code(s) + ' — phòng ' +
        (batch * E.ROOMS + startRoom + 1) + ' · qua cửa bên phải để đi tiếp!');
      return true;
    },
    /* 💾 TIẾP TỤC trận SINH TỒN đang dở (nút ở menu chính) */
    continueWave() {
      const run = (window.RunSave) ? RunSave.restore() : null;
      if (!run) { showToast('❌ Không có trận nào đang dở để tiếp tục'); return false; }
      this.startWave(run.map, run);
      return true;
    },
    /* 📅 THỬ THÁCH NGÀY: cùng seed cho mọi máy trong ngày → so kỷ lục */
    startDaily(mapId) {
      if (!window.Daily) { showToast('❌ Thiếu module Daily'); return false; }
      const t = Daily.today();
      this._dailyKey = t.key;
      this.startWave(mapId || this._waveMap, null, t.seed); // seed-only (không phải checkpoint)
      showToast('📅 THỬ THÁCH NGÀY ' + t.key + ' — mọi người cùng seed, so kỷ lục nhé!');
      return true;
    },
    startDM(mapId) {
      AudioFX.ensure();
      mode = 'dm'; paused = false;
      this._customRun = null; // 🎛️ rời chế độ custom
      this._netDMMap = null; // chơi đơn — ĐẤU LẠI sẽ về DM thường
      this._soloMode = false; // không phải 1 vs NHIỀU — ĐẤU LẠI về ĐẤU ĐỘI thường
      this._ffaMode = false; this._ggMode = false; this._bossRush = false; this._coreMode = false; this._raidMode = false; this._endlessMode = false;
      mapDef = Maps[mapId];
      _setupLevel(mapDef);
      // bạn đứng vào đội hình đội A (điểm spawn đầu tiên của đội)
      // chỉ có SÚNG LỤC — 9 khẩu còn lại rải trên map, đi lụm bằng G
      const sp = mapDef.spawns.A[0];
      Player.create({ x: sp[0] + Level.offsetX, y: sp[1] - 52 }, 'A', ['pistol']);
      Pickups.spawnForMap(mapDef);
      Trees.spawnForMap(mapDef); // map rừng → dựng cây phá được (map khác không có cây)
      if (window.Hazards) Hazards.spawnForMap(mapDef); // ☠️ ống ga / cột điện — đọc từ mapDef
      Match.start(mapDef);
      Menu.hideAll();
      AudioFX.startMusic();
      showToast('🤖 Đội ' + Config.DM.WIN_KILLS + ' kill thắng — Lụm súng rải trên map bằng phím G!');
    },
    /* 🎯 1 vs NHIỀU — MỘT mình bạn vs cả đội bot đỏ trên map ĐẤU TRƯỜNG RỘNG:
     * map rộng GẤP ĐÔI + chướng ngại dày (thêm Props — thùng nổ/thùng gỗ/ống ga) */
    startSolo() {
      AudioFX.ensure();
      mode = 'dm'; paused = false;
      this._customRun = null;
      this._netDMMap = null; // chơi đơn — ĐẤU LẠI dựng lại trận solo này
      this._soloMode = true; // ĐẤU LẠI = 1 vs NHIỀU lại (menu.js đọc cờ này)
      this._ffaMode = false; this._ggMode = false; this._bossRush = false; this._coreMode = false; this._raidMode = false; this._endlessMode = false;
      mapDef = Maps.colosseum;
      _setupLevel(mapDef);
      const sp = mapDef.spawns.A[0]; // góc trái — bot đỏ spawn DÃI khắp map rộng
      Player.create({ x: sp[0] + Level.offsetX, y: sp[1] - 52 }, 'A', ['pistol']);
      Pickups.spawnForMap(mapDef);   // súng rải map — lụm bằng G
      Trees.spawnForMap(mapDef);     // (colosseum không cây — không sao)
      if (window.Hazards) Hazards.spawnForMap(mapDef); // ☠️ ống ga / cột điện
      Props.spawnForMap(mapDef);     // 🛢️ THÊM chướng ngại phá được — "nhiều chướng ngại hơn"
      Match.start(mapDef, undefined, true); // solo: đội A chỉ có bạn · đội B = SOLO.ENEMIES bot
      Menu.hideAll();
      AudioFX.startMusic();
      showToast('🎯 MỘT MÌNH bạn vs ' + Config.SOLO.ENEMIES + ' bot đỏ — Đấu Trường rộng, chúc may mắn! ' +
        Config.DM.WIN_KILLS + ' kill thắng · lụm súng bằng phím G');
    },
    /* 🎲 FFA — TỰ DO: mọi người que (bạn + bot) đều là kẻ địch, mỗi người 1 màu.
     * Ai đạt đủ kill trước là vô địch (dùng chung mốc Config.DM.WIN_KILLS). */
    startFFA(mapId) {
      AudioFX.ensure();
      mode = 'dm'; paused = false;
      this._customRun = null;
      this._ffaMode = true; this._ggMode = false; this._bossRush = false; this._coreMode = false; this._raidMode = false; this._endlessMode = false;
      this._soloMode = false; this._netDMMap = null;
      mapDef = Maps[mapId] || Maps.deck;
      _setupLevel(mapDef);
      const sp = mapDef.spawns.A[0];
      Player.create({ x: sp[0] + Level.offsetX, y: sp[1] - 52 }, 'P', ['pistol']);
      Pickups.spawnForMap(mapDef);
      Trees.spawnForMap(mapDef);
      if (window.Hazards) Hazards.spawnForMap(mapDef);
      Match.start(mapDef, undefined, false, 'ffa');
      Menu.hideAll();
      AudioFX.startMusic();
      showToast('🎲 FFA: MỌI NGƯỜI là kẻ địch — ' + Config.DM.WIN_KILLS + ' kill thắng!');
    },
    /* 🔫 GUN GAME: bắt đầu Súng lục, mỗi mạng hạ gục tự đôn lên khẩu kế tiếp.
     * Hạ gục bằng khẩu CUỐI (Gatling) = VÔ ĐỊCH. */
    startGunGame(mapId) {
      AudioFX.ensure();
      mode = 'dm'; paused = false;
      this._customRun = null;
      this._ffaMode = false; this._ggMode = true; this._bossRush = false; this._coreMode = false; this._raidMode = false; this._endlessMode = false;
      this._soloMode = false; this._netDMMap = null;
      mapDef = Maps[mapId] || Maps.deck;
      _setupLevel(mapDef);
      const sp = mapDef.spawns.A[0];
      Player.create({ x: sp[0] + Level.offsetX, y: sp[1] - 52 }, 'P', ['pistol']);
      Trees.spawnForMap(mapDef);
      if (window.Hazards) Hazards.spawnForMap(mapDef);
      Match.start(mapDef, undefined, false, 'gungame');
      // đảm bảo mọi người bắt đầu đúng khẩu đầu tiên trong ladder
      if (Match.ggLadder && Match.ggLadder.length) {
        Match._giveGG(Player.obj, 0);
        for (const b of Bots.list) Match._giveGG(b, 0);
      }
      Menu.hideAll();
      AudioFX.startMusic();
      showToast('🔫 GUN GAME: hạ gục để LÊN CẤP — khẩu cuối là GATLING!');
    },
    /* 🎯 PHÒNG TẬP BẮN THỬ — map riêng, mọi súng + đạn ∞, bia vòng đồng tâm,
     * bù nhìn tự dựng lại, boss giả lập tự hồi máu, cây tự mọc lại. */
    startPractice() {
      AudioFX.ensure();
      mode = 'practice'; paused = false;
      this._customRun = null;
      this._ffaMode = false; this._ggMode = false; this._bossRush = false; this._coreMode = false; this._raidMode = false; this._endlessMode = false;
      this._soloMode = false; this._netDMMap = null;
      mapDef = Maps.practice;
      _setupLevel(mapDef);
      Wave.reset(); Match.reset();
      if (window.BossRush) BossRush.reset();
      if (window.Stats) Stats.stop(); // không tính phát bắn tập vào thống kê dài hạn
      // mở khoá TOÀN BỘ súng + băng đầy + dự trữ ∞
      const p = Player.create(Level.spawn, 'P', true);
      Weapons.list.forEach((w, i) => {
        p.owned.add(w.id);
        p.mags[i] = (window.GunUp ? GunUp.mag(w) : w.mag);
        p.spare[i] = Infinity;
      });
      Trees.spawnForMap(mapDef);          // 🌲 rừng tự mọc lại
      if (window.Practice) Practice.spawnForMap(mapDef); // bia + bù nhìn + boss giả
      Menu.hideAll();
      AudioFX.startMusic();
      showToast('🎯 TRƯỜNG BẮN TẬP — mọi súng + đạn ∞ · bia vòng · bù nhìn · boss tự hồi máu · cây mọc lại');
    },
    /* ⏱️ BOSS RUSH — đấu trùm liên tục, tính giờ, lưu bảng xếp hạng local */
    startBossRush() {
      AudioFX.ensure();
      mode = 'bossrush'; paused = false;
      this._customRun = null;
      this._ffaMode = false; this._ggMode = false; this._bossRush = true; this._coreMode = false; this._raidMode = false; this._endlessMode = false;
      this._soloMode = false; this._netDMMap = null;
      mapDef = Maps.colosseum || Maps.deck;
      _setupLevel(mapDef);
      Wave.reset(); Wave.over = false;
      // ⏱️ đấu trùm liên tục → trang bị sẵn dàn súng mạnh (trừ GATLING độc quyền chợ)
      const BOSS_KIT = ['pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'plasma',
        'minigun', 'sniper', 'rail', 'rocket'];
      Player.create(Level.spawn, 'P', BOSS_KIT);
      Pickups.spawnForMap(mapDef); // vài túi máu tiếp sức giữa các boss
      Trees.spawnForMap(mapDef);
      if (window.Hazards) Hazards.spawnForMap(mapDef);
      if (window.BossRush) BossRush.start(mapDef);
      Menu.hideAll();
      AudioFX.startMusic();
      showToast('⏱️ BOSS RUSH: hạ ' + Config.BOSSRUSH.COUNT + ' boss nhanh nhất có thể!');
    },
    /* 🛡️ GIỮ LÕI (C3) — bảo vệ lõi năng lượng qua các đợt quái.
     * Quái ưu tiên lao vào lõi; chỉ quay sang cắn người chơi khi đứng GẦN.
     * Người chơi đặt GADGET (trụ súng / khiên / trạm hồi máu / drone) + bắn tỉa. */
    startCoreDefense(mapId) {
      AudioFX.ensure();
      mode = 'cored'; paused = false;
      this._customRun = null;
      this._coreMode = true;
      this._raidMode = false; this._endlessMode = false;
      /* map RIÊNG cho giữ lõi: sàn liền mạch, không tường cao làm quái kẹt */
      this._coreMap = 'cored';
      this._ffaMode = false; this._ggMode = false; this._bossRush = false;
      this._soloMode = false; this._netDMMap = null;
      mapDef = Maps.cored || Maps[mapId] || Maps.deck;
      _setupLevel(mapDef);
      Wave.reset(); Match.reset();
      if (window.BossRush) BossRush.reset();
      if (window.CoreDefense) CoreDefense.reset();
      _coreEndShown = false;
      // trang bị sẵn dàn súng mạnh + đạn ∞ để lo giữ lõi (không có cửa hàng giữa trận)
      const CORE_KIT = ['pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'plasma',
        'minigun', 'sniper', 'rail', 'rocket'];
      const p = Player.create(Level.spawn, 'P', CORE_KIT);
      Weapons.list.forEach((w, i) => {
        if (p.owned.has(w.id)) {
          p.mags[i] = window.GunUp ? GunUp.mag(w) : w.mag;
          p.spare[i] = Infinity;
        }
      });
      // 🌐 co-op LAN: máy host TẠO THÊM người 2 (guest gửi phím sang, host mô phỏng hộ)
      if (window.Net && Net.mode === 'host' && Net.peer) {
        Net.initRemoteInp(); Net._monMap = {};
        const p2 = Player.create({ x: Level.spawn.x + 46, y: Level.spawn.y }, 'P', CORE_KIT, 1);
        p2.color = '#ffb347';
        Weapons.list.forEach((w, i) => {
          if (p2.owned.has(w.id)) { p2.mags[i] = window.GunUp ? GunUp.mag(w) : w.mag; p2.spare[i] = Infinity; }
        });
        Player.obj = Player.list[0]; // create gán obj = người mới nhất → trả về NGƯỜI 1
        Net.send({ t: 'start-cored', mapId: mapDef.id, vw: viewW });
      }
      Trees.spawnForMap(mapDef);
      if (window.Hazards) Hazards.spawnForMap(mapDef);
      if (window.Props) Props.spawnForMap(mapDef);
      if (window.CoreDefense) CoreDefense.start(mapDef);
      if (window.Companion) Companion.spawn(Level.spawn); // 🤖 bot đồng đội giữ lõi
      Menu.hideAll();
      AudioFX.startMusic();
      showToast('🛡️ GIỮ LÕI — ' + Config.CORED.WAVES + ' đợt quái lao vào lõi · đặt gadget bằng ' +
        Input.boundKey('gadget') + ' · đổi món bằng ' + Input.boundKey('gadgetNext'));
    },
    /* 🐲 RAID BOSS (tính năng 7) — 1 trùm lớn, 2 khiên phụ, 2 người.
     * Host mô phỏng toàn bộ; guest nhận snapshot để vẽ. Solo vẫn chơi được. */
    startRaid(mapId) {
      AudioFX.ensure();
      mode = 'raid'; paused = false;
      this._customRun = null;
      this._coreMode = false;
      this._raidMode = true;
      this._endlessMode = false;
      this._raidMap = 'raid';
      this._ffaMode = false; this._ggMode = false; this._bossRush = false;
      this._soloMode = false; this._netDMMap = null;
      mapDef = Maps.raid || Maps[mapId] || Maps.deck;
      _setupLevel(mapDef);
      Wave.reset(); Match.reset();
      if (window.BossRush) BossRush.reset();
      if (window.CoreDefense) CoreDefense.reset();
      if (window.Raid) Raid.reset();
      _raidEndShown = false;
      const RAID_KIT = ['pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'plasma',
        'minigun', 'sniper', 'rail', 'rocket'];
      const p = Player.create(Level.spawn, 'P', RAID_KIT);
      Weapons.list.forEach((w, i) => {
        if (p.owned.has(w.id)) {
          p.mags[i] = window.GunUp ? GunUp.mag(w) : w.mag;
          p.spare[i] = Infinity;
        }
      });
      if (window.Net && Net.mode === 'host' && Net.peer) {
        Net.initRemoteInp(); Net._monMap = {};
        const p2 = Player.create({ x: Level.spawn.x + 46, y: Level.spawn.y }, 'P', RAID_KIT, 1);
        p2.color = '#ffb347';
        Weapons.list.forEach((w, i) => {
          if (p2.owned.has(w.id)) { p2.mags[i] = window.GunUp ? GunUp.mag(w) : w.mag; p2.spare[i] = Infinity; }
        });
        Player.obj = Player.list[0];
        Net.send({ t: 'start-raid', mapId: mapDef.id, vw: viewW });
      }
      Trees.spawnForMap(mapDef);
      if (window.Hazards) Hazards.spawnForMap(mapDef);
      if (window.Props) Props.spawnForMap(mapDef);
      if (window.Raid) Raid.start(mapDef);
      Menu.hideAll();
      AudioFX.startMusic();
      showToast('🐲 RAID BOSS — 2 khiên phải sập trong ' + Config.RAID.SYNC +
        's để mở lõi · né tia/bom/lính!');
    },
    /* ⚔️ ĐỐI ĐẦU 1v1 QUA MẠNG (máy host bấm): BẠN vs BẠN 2, mỗi đội có bot như chơi đơn */
    startNetDM(mapId) {
      if (!(window.Net && Net.mode === 'host' && Net.peer)) {
        showToast('❌ Cần 2 người trong phòng mới đối đầu qua mạng được!');
        return;
      }
      AudioFX.ensure();
      mode = 'dm'; paused = false;
      this._customRun = null;
      this._netDMMap = mapId; // nhớ map trận MẠNG — ĐẤU LẠI dựng lại đúng map này
      this._soloMode = false; // trận MẠNG — ĐẤU LẠI về luồng mạng, không phải 1 vs NHIỀU
      this._ffaMode = false; this._ggMode = false; this._bossRush = false; this._coreMode = false; this._raidMode = false; this._endlessMode = false;
      mapDef = Maps[mapId];
      _setupLevel(mapDef);
      // MÁY HOST = ĐỘI A (xanh lá) · MÁY GUEST = ĐỘI B (đỏ) — mỗi đội 1 người thật
      const spA = mapDef.spawns.A[0], spB = mapDef.spawns.B[0];
      Player.create({ x: spA[0] + Level.offsetX, y: spA[1] - 52 }, 'A', ['pistol']);
      Player.create({ x: spB[0] + Level.offsetX, y: spB[1] - 52 }, 'B', ['pistol'], 1);
      Player.list[1].color = '#f43f5e'; // bạn 2 = ĐỘI B → áo ĐỎ (dù host chọn màu gì)
      Player.obj = Player.list[0]; // 🔧 host = ĐỘI A (người 1) — create gán obj = người mới nhất
      Net.initRemoteInp();            // input ẢNH của bạn 2 bắt đầu từ số 0
      Net._monMap = {}; Net._botMap = {}; // dựng lại bảng ghép quái + bot theo id
      Pickups.spawnForMap(mapDef);    // súng + túi máu rải cả map (guest nhận qua snapshot)
      Trees.spawnForMap(mapDef);      // cây dựng từ mapDef — 2 máy tự dựng GIỐNG nhau
      if (window.Hazards) Hazards.spawnForMap(mapDef); // ☠️ hazard — 2 máy tự dựng GIỐNG nhau (cùng mapDef)
      Match.start(mapDef, Config.DM.TEAM_SIZE - 1); // mỗi đội bớt 1 bot (slot đó là NGƯỜI THẬT)
      Net.send({ t: 'start-dm', mapId, teamSize: Config.DM.TEAM_SIZE, winKills: Config.DM.WIN_KILLS, vw: viewW });
      Menu.hideAll();
      AudioFX.startMusic();
      showToast('⚔️ BẠN (ĐỘI A xanh) vs BẠN 2 (ĐỘI B đỏ) — ' + Config.DM.WIN_KILLS + ' kill thắng!');
    },
    resume() {
      paused = false;
      Menu.hideAll();
    },
    /* 🧱 đi hết dải phòng → sinh dải kế tiếp, dời cả đội sang đầu dải mới */
    endlessNextBatch() {
      if (!this._endlessMode || !window.Endless) return false;
      const def = Endless.nextBatch();
      if (!def) return false;
      Maps.endless = def;
      mapDef = def;
      Level.load(def, viewW);
      Bullets.clear(); Monsters.clear(); Pickups.clear(); Trees.clear();
      if (window.Props) Props.clear();
      if (window.Hazards) Hazards.clear();
      if (window.Gadgets) Gadgets.clear();
      Trees.spawnForMap(def);
      if (window.Props) Props.spawnForMap(def);
      if (window.Hazards) Hazards.spawnForMap(def);
      Pickups.spawnForMap(def, false);
      const sp = def.spawns;
      Wave.spawnPoints = (sp && sp.A)
        ? [...sp.A, ...sp.B].map((s) => [s[0] + Level.offsetX, s[1]])
        : Config.WAVE.SPAWNS;
      /* giữ nguyên máu/vàng/súng — chỉ DỜI VỊ TRÍ sang đầu dải mới */
      for (let i = 0; i < Player.list.length; i++) {
        const pl = Player.list[i];
        pl.x = Level.spawn.x + i * 46;
        pl.y = Level.spawn.y;
        pl.vx = 0; pl.vy = 0;
      }
      Player.obj = Player.list[0];
      if (window.Companion) Companion.reset(Level.spawn); // 🤖 bot theo sang dải mới
      if (window.Net && Net.mode === 'host' && Net.peer) {
        Net.send({ t: 'endless-next', seed: Endless.seed, batch: Endless.batch, vw: viewW });
      }
      showToast('🧱 DẢI MỚI — phòng ' +
        (Endless.batch * Config.ENDLESS.ROOMS + 1) + ' · đi tiếp nào!');
      if (window.AudioFX) AudioFX._tone(300, 700, 0.4, 'triangle', 0.12);
      return true;
    },
    toMenu() {
      mode = 'menu'; paused = false;
      this._endlessMode = false;
      if (window.Stats) Stats.stop(); // 📊 thoát giữa trận: không cộng vào tổng
      if (window.Mobile) { Mobile._resetTouch(); Mobile.setVisible(false); } // 📱 tắt nút cảm ứng + xoá phím ma
      Wave.reset(); Match.reset();
      if (window.BossRush) BossRush.reset();
      if (window.Raid) Raid.reset();
      Monsters.clear(); Bots.clear(); Bullets.clear();
      if (window.Practice) Practice.clear();
      if (window.Gadgets) Gadgets.clear();          // 🛠️ C3: dọn gadget
      if (window.CoreDefense) CoreDefense.reset();  // 🛡️ C3: dọn lõi
      if (window.Ghost) Ghost.reset();              // 👻 C6: bỏ bản ghi dở khi thoát giữa trận
      Combatants.reset();
      Player.obj = null; Player.list = [];
      Level.splatterClear && Level.splatterClear();
      if (window.Net && Net.mode !== 'off') Net.off(); // rời trận → đứt kết nối (máy kia nhận 'bye' → về menu)
      AudioFX.stopMusic();
      Menu.refreshScores();
      Menu.show('menu');
    },
  };

  function _setupLevel(def, forceViewW) {
    Level.load(def, forceViewW || viewW);
    if (window.Stats) Stats.start(mode); // 📊 bắt đầu đo thống kê trận mới
    if (window.Achievements) Achievements.pending = []; // 🏆 bỏ thông báo mở khóa của trận trước
    Bullets.clear();
    Monsters.clear();
    Bots.clear();
    Pickups.clear();
    Trees.clear();
    if (window.Practice) Practice.clear();
    if (window.Props) Props.clear();
    if (window.Hazards) Hazards.clear();
    if (window.Gadgets) Gadgets.clear();          // 🛠️ C3: gadget của trận trước
    if (window.CoreDefense) CoreDefense.reset();  // 🛡️ C3: lõi của trận trước
    if (window.Raid) Raid.reset();                // 🐲 tính năng 7: boss/khiên của trận trước
    if (window.Ghost) Ghost.reset();              // 👻 C6: dừng ghi bóng ma trận cũ
    if (window.Ping) Ping.reset();                // 📢 xoá marker của trận trước
    if (window.Ultimate) { Ultimate.stopT = 0; Ultimate.flashT = 0; } // ⚡ xoá hiệu ứng thần kỹ
    if (window.Companion) Companion.bot = null; // 🤖 bot cũ đã bị Bots.clear() xoá
    Combatants.reset();
    Time.reset();
  }

  // xoá vết máu khi đổi map (tái tạo canvas stains)
  // (Level.load đã tạo stains mới mỗi lần nạp — đủ dùng)

  /* ═════════ 🌐 MẠNG LAN — luồng tin nhắn giữa 2 máy ═════════ */

  /* MÁY GUEST nhận "bắt đầu trận" → dựng map + 2 người que (chỉ để VẼ — mô phỏng do host lo) */
  function _guestStart(m) {
    AudioFX.ensure();
    mode = 'wave'; paused = false;
    if (window.Game) window.Game._endlessMode = !!m.endlessSeed; // 🧱 biết đây là vô tận hay không
    if (m.endlessSeed && window.Endless) {
      /* 🧱 host chơi VÔ TẬN → guest tự sinh lại y hệt từ seed + batch */
      const def = Endless.gen(m.endlessSeed, {
        batch: m.endlessBatch | 0 || 0, startRoom: m.endlessStart | 0 || 0,
      });
      Maps.endless = def;
      mapDef = def;
    } else {
      mapDef = Maps[m.mapId] || Maps.deck;
    }
    _syncNetView(m.vw);          // 🪟 cùng khung nhìn với host
    _setupLevel(mapDef);
    // 2 entity người que ĐỂ VẼ: số 1 là đồng đội, số 2 là MÌNH (snapshot host sẽ ghi đè dữ liệu)
    Player.create(Level.spawn, 'P', false);
    Player.create({ x: Level.spawn.x + 46, y: Level.spawn.y }, 'P', false, 1);
    Player.list[1].color = '#ffb347'; // người 2 màu CAM
    Player.obj = Player.list[1]; // 🔧 máy guest = NGƯỜI 2 (chắc chắn đúng, không phụ thuộc create)
    if (window.RunPerk) RunPerk.reset(); // 🎯 chờ snapshot host gửi perk/offers
    Wave.start();            // trạng thái ban đầu (snapshot máy host sẽ đè lên ngay)
    Net._monMap = {};        // dựng lại bảng ghép quái
    if (window.Hazards) Hazards.spawnForMap(mapDef); // ☠️ hazard CHỈ ĐỂ VẼ (host mô phỏng damage — guest không tự trừ máu!)
    _gNodeOpen = false; _gOverShown = false;
    // gửi BỘ TRANG BỊ MARKET của mình sang host (host mô phỏng damage GIỮ HỘ)
    const g = (window.Gear && Gear.state) ? Gear.state : {};
    Net.send({ t: 'gear', g: { helmet: !!g.helmet, armor: !!g.armor, shield: g.shield || 0 } });
    // 🔫 súng ĐỘC QUYỀN mình mua ở chợ — host mở khoá GIỮ HỘ (đạn giới hạn)
    if (window.MarketGuns) Net.send({ t: 'guns', ids: MarketGuns.owned() });
    if (window.Ultimate) Net.send({ t: 'ultsel', id: Ultimate.selected() }); // ⚡ chiêu đã chọn của mình
    if (window.Meta) Net.send({ t: 'meta', s: Meta.stats() }); // 🌳 chỉ số cây kỹ năng của mình
    Menu.hideAll();
    AudioFX.startMusic();
    showToast('🤝 Đã vào trận! Bạn là NGƯỜI 2 (màu cam) — giữ gần đồng đội để cứu nhau.');
  }

  /* 🧱 MÁY GUEST: host sang DẢI PHÒNG kế → sinh lại map từ seed + batch */
  function _guestEndlessNext(m) {
    if (!window.Endless) return;
    const def = Endless.gen(m.seed, { batch: m.batch | 0 || 0, startRoom: 0 });
    Maps.endless = def;
    mapDef = def;
    _syncNetView(m.vw);
    Level.load(def, viewW);
    Endless._use(def);
    Endless.seed = def.endless.seed;
    Endless.batch = def.endless.batch;
    Bullets.clear(); Monsters.clear(); Pickups.clear(); Trees.clear();
    if (window.Props) Props.clear();
    if (window.Hazards) Hazards.clear();
    if (window.Gadgets) Gadgets.clear();
    Trees.spawnForMap(def);
    if (window.Hazards) Hazards.spawnForMap(def);
    for (let i = 0; i < Player.list.length; i++) {
      const pl = Player.list[i];
      pl.x = Level.spawn.x + i * 46;
      pl.y = Level.spawn.y;
      pl.vx = 0; pl.vy = 0;
    }
    Player.obj = Player.list[Math.min(1, Player.list.length - 1)] || Player.list[0];
    Net._monMap = {}; Net._botMap = {};
    showToast('🧱 DẢI MỚI — phòng ' + ((m.batch | 0) * Config.ENDLESS.ROOMS + 1) + ' (đồng bộ máy chủ)');
  }

  /* ⚔️ MÁY GUEST nhận "bắt đầu ĐỐI ĐẦU" → dựng map + 2 người que đội A/B (chỉ để VẼ) */
  function _guestStartDM(m) {
    AudioFX.ensure();
    mode = 'dm'; paused = false;
    mapDef = Maps[m.mapId] || Maps.deck;
    _syncNetView(m.vw);          // 🪟 cùng khung nhìn với host
    _setupLevel(mapDef);
    if (m.teamSize) Config.DM.TEAM_SIZE = m.teamSize;   // nhận cấu hình từ máy host
    if (m.winKills) Config.DM.WIN_KILLS = m.winKills;
    // 2 entity người que ĐỂ VẼ — THỨ TỰ PHẢI KHỚP host: số 1 đội A (địch), số 2 = MÌNH đội B
    const spA = mapDef.spawns.A[0], spB = mapDef.spawns.B[0];
    Player.create({ x: spA[0] + Level.offsetX, y: spA[1] - 52 }, 'A', ['pistol']);
    Player.create({ x: spB[0] + Level.offsetX, y: spB[1] - 52 }, 'B', ['pistol'], 1);
    Player.obj = Player.list[1]; // 🔧 máy guest = ĐỘI B (người 2 — chỉ để vẽ + đọc snapshot)
    Net._guestColor = Player.obj.color; // giữ MÀU ÁO mình chọn (snapshot host sẽ đè, khôi phục sau)
    Trees.spawnForMap(mapDef);          // cây dựng từ mapDef — giống hệt máy host
    if (window.Hazards) Hazards.spawnForMap(mapDef); // ☠️ hazard CHỈ ĐỂ VẼ (host mô phỏng damage)
    // gửi BỘ TRANG BỊ MARKET của mình sang host (host mô phỏng damage GIỮ HỘ)
    const g = (window.Gear && Gear.state) ? Gear.state : {};
    Net.send({ t: 'gear', g: { helmet: !!g.helmet, armor: !!g.armor, shield: g.shield || 0 } });
    // 🔫 súng ĐỘC QUYỀN mình mua ở chợ — host mở khoá GIỮ HỘ (đạn giới hạn)
    if (window.MarketGuns) Net.send({ t: 'guns', ids: MarketGuns.owned() });
    if (window.Ultimate) Net.send({ t: 'ultsel', id: Ultimate.selected() }); // ⚡ chiêu đã chọn của mình
    if (window.Meta) Net.send({ t: 'meta', s: Meta.stats() }); // 🌳 chỉ số cây kỹ năng của mình
    Match.start(mapDef, 0);  // KHÔNG tạo bot — bot thật do host mô phỏng, snapshot dựng lại
    Net._monMap = {}; Net._botMap = {};
    _gNodeOpen = false; _gOverShown = false; _gEndShown = false;
    Menu.hideAll();
    AudioFX.startMusic();
    showToast('⚔️ ĐỐI ĐẦU! Bạn là ĐỘI B (đỏ) — hạ ' + Config.DM.WIN_KILLS + ' kill để thắng!');
  }

  /* 🛡️ MÁY GUEST nhận "bắt đầu GIỮ LÕI" → dựng map + 2 người que (chỉ để VẼ) */
  function _guestStartCore(m) {
    AudioFX.ensure();
    mode = 'cored'; paused = false;
    mapDef = Maps[m.mapId] || Maps.deck;
    _syncNetView(m.vw);
    _setupLevel(mapDef);
    const CORE_KIT = ['pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'plasma',
      'minigun', 'sniper', 'rail', 'rocket'];
    Player.create(Level.spawn, 'P', CORE_KIT);
    Player.create({ x: Level.spawn.x + 46, y: Level.spawn.y }, 'P', CORE_KIT, 1);
    Player.list[1].color = '#ffb347';
    Player.obj = Player.list[1]; // máy guest = NGƯỜI 2 (chỉ để vẽ + đọc snapshot)
    Wave.reset(); Match.reset(); // tránh trạng thái "đã thua" của trận trước còn sót
    if (window.BossRush) BossRush.reset();
    Net._monMap = {};
    Trees.spawnForMap(mapDef);
    if (window.Hazards) Hazards.spawnForMap(mapDef);
    if (window.Props) Props.spawnForMap(mapDef);
    if (window.CoreDefense) CoreDefense.reset(); // chờ snapshot host dựng lõi
    _gOverShown = false; _gEndShown = false; _coreEndShown = false;
    // gửi bộ trang bị Market + súng độc quyền của mình sang host (host mô phỏng giữ hộ)
    const g = (window.Gear && Gear.state) ? Gear.state : {};
    Net.send({ t: 'gear', g: { helmet: !!g.helmet, armor: !!g.armor, shield: g.shield || 0 } });
    if (window.MarketGuns) Net.send({ t: 'guns', ids: MarketGuns.owned() });
    if (window.Ultimate) Net.send({ t: 'ultsel', id: Ultimate.selected() }); // ⚡ chiêu đã chọn của mình
    if (window.Meta) Net.send({ t: 'meta', s: Meta.stats() }); // 🌳 chỉ số cây kỹ năng của mình
    Menu.hideAll();
    AudioFX.startMusic();
    showToast('🛡️ GIỮ LÕI — bạn là NGƯỜI 2 (cam) · quái lao vào lõi, đặt gadget để chặn!');
  }

  /* 🐲 MÁY GUEST nhận "bắt đầu RAID" → dựng map + 2 người que (chỉ để VẼ) */
  function _guestStartRaid(m) {
    AudioFX.ensure();
    mode = 'raid'; paused = false;
    mapDef = Maps[m.mapId] || Maps.raid || Maps.deck;
    _syncNetView(m.vw);
    _setupLevel(mapDef);
    const RAID_KIT = ['pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'plasma',
      'minigun', 'sniper', 'rail', 'rocket'];
    Player.create(Level.spawn, 'P', RAID_KIT);
    Player.create({ x: Level.spawn.x + 46, y: Level.spawn.y }, 'P', RAID_KIT, 1);
    Player.list[1].color = '#ffb347';
    Player.obj = Player.list[1];
    Wave.reset(); Match.reset();
    if (window.BossRush) BossRush.reset();
    if (window.CoreDefense) CoreDefense.reset();
    if (window.Raid) Raid.reset(); // chờ snapshot host dựng boss + khiên
    Net._monMap = {};
    Trees.spawnForMap(mapDef);
    if (window.Hazards) Hazards.spawnForMap(mapDef);
    if (window.Props) Props.spawnForMap(mapDef);
    _gOverShown = false; _gEndShown = false; _coreEndShown = false; _raidEndShown = false;
    const g = (window.Gear && Gear.state) ? Gear.state : {};
    Net.send({ t: 'gear', g: { helmet: !!g.helmet, armor: !!g.armor, shield: g.shield || 0 } });
    if (window.MarketGuns) Net.send({ t: 'guns', ids: MarketGuns.owned() });
    if (window.Ultimate) Net.send({ t: 'ultsel', id: Ultimate.selected() });
    if (window.Meta) Net.send({ t: 'meta', s: Meta.stats() });
    Menu.hideAll();
    AudioFX.startMusic();
    showToast('🐲 RAID BOSS — bạn là NGƯỜI 2 (cam) · sập 2 khiên trong ' +
      Config.RAID.SYNC + 's để mở lõi!');
  }

  /* MÁY GUEST mỗi frame: bấm chọn lá/modifier/tiệm/lụm → GỬI YÊU CẦU (không tự quyết) */
  function _guestUi() {
    const inp = Input;
    // 🗺️ bảng chọn đường: host đóng/mở → mình mở/đóng panel theo snapshot
    if (Wave.nodeOpen !== _gNodeOpen) {
      _gNodeOpen = Wave.nodeOpen;
      if (_gNodeOpen) Nodes.show(); else Nodes.hide();
    }
    if (Wave.nodeOpen) { // phím 1/2/3 chọn lá
      if (inp.wasPressed('slot0')) Net.send({ t: 'node', i: 0 });
      else if (inp.wasPressed('slot1')) Net.send({ t: 'node', i: 1 });
      else if (inp.wasPressed('slot2')) Net.send({ t: 'node', i: 2 });
    }
    // ⚡ modifier 1/2/3 (lựa chọn CHUNG cả 2 người)
    if (Wave.offers && (Wave.state === 'countdown' || Wave.state === 'intermission')) {
      if (inp.wasPressed('slot0')) Net.send({ t: 'offer', i: 0 });
      else if (inp.wasPressed('slot1')) Net.send({ t: 'offer', i: 1 });
      else if (inp.wasPressed('slot2')) Net.send({ t: 'offer', i: 2 });
    }
    // 🎯 perk đầu run (host bốc hộ — 2 người dùng chung 1 perk)
    if (window.RunPerk && RunPerk.offers && Wave.state === 'countdown') {
      if (inp.wasPressed('slot0')) Net.send({ t: 'perk', i: 0 });
      else if (inp.wasPressed('slot1')) Net.send({ t: 'perk', i: 1 });
      else if (inp.wasPressed('slot2')) Net.send({ t: 'perk', i: 2 });
    }
    // 🏪 tiệm: phím B + CLICK (nuốt click → gửi yêu cầu MUA sang host)
    // 🎨 GĐ 23: bấm Ô grid = CHỌN XEM (đổi sel, không gửi gì); bấm nút MUA = gửi {t:'buy'}
    if (Wave.state === 'intermission') {
      if (inp.wasPressed('buy')) Net.send({ t: 'shop' });
      if (Shop.open && inp.mouse.pressed) {
        const hit = Shop.rows.find((r) =>
          inp.mouse.x >= r.x && inp.mouse.x <= r.x + r.w && inp.mouse.y >= r.y && inp.mouse.y <= r.y + r.h);
        if (hit) {
          if (hit.action === 'close') Net.send({ t: 'shop' });
          else if (hit.action === 'buy' && Shop.sel) {
            const it = Shop.sel;
            Net.send({ t: 'buy', kind: it.kind, w: it.kind === 'weapon' ? it.w.id : null });
          } else if (typeof hit.action === 'object') {
            Shop.sel = hit.action; // xem trước món ở khung phóng lớn — MUA rồi mới gửi
            AudioFX.click();
          }
        }
      }
    }
    // phím G lụm súng
    const p = Player.obj;
    if (inp.wasPressed('pickup') && p && p.hp > 0 && !p.dead) Net.send({ t: 'pickup' });
    // T đường ngắm + M tiếng: đồ của MÁY MÌNH — vẫn cho phép
    if (inp.wasPressed('guide')) {
      Config.AIM_GUIDE = !Config.AIM_GUIDE;
      showToast(Config.AIM_GUIDE ? '📍 BẬT đường ngắm' : 'Đã ẩn đường ngắm');
    }
    if (inp.wasPressed('mute')) {
      AudioFX.toggleMute();
      showToast(AudioFX.muted ? '🔇 Đã tắt tiếng' : '🔊 Đã bật tiếng');
    }
    // Escape KHÔNG pause được — máy host điều phối
    if (inp.wasPressed('pause')) showToast('🔒 Chế độ mạng: máy CHỦ điều phối — không pause được');
  }

  /* 🔌 bạn 2 vào lại (server báo 'resume') → gửi LẠI gói bắt đầu để máy nó
   * dựng lại đúng map/chế độ, còn trạng thái trận vẫn do snapshot host đè lên.
   * KHÔNG reset wave/quái → không tạo trận mới. */
  function _resendStart() {
    if (!(window.Net && Net.mode === 'host' && Net.peer)) return;
    if (mode === 'wave') {
      const endless = (window.Game && window.Game._endlessMode && window.Endless) ? true : false;
      Net.send({
        t: 'start', mapId: mapDef.id, vw: viewW,
        endlessSeed: endless ? Endless.seed : 0,
        endlessBatch: endless ? Endless.batch : 0,
        endlessStart: 0,
      });
    }
    else if (mode === 'cored') Net.send({ t: 'start-cored', mapId: mapDef.id, vw: viewW });
    else if (mode === 'raid') Net.send({ t: 'start-raid', mapId: mapDef.id, vw: viewW });
    else if (mode === 'dm') Net.send({
      t: 'start-dm', mapId: mapDef.id, teamSize: Config.DM.TEAM_SIZE,
      winKills: Config.DM.WIN_KILLS, vw: viewW,
    });
  }

  /* BỘ PHÂN TIN NHẮN — host nhận input/yêu cầu của guest, guest nhận snapshot/lệnh */
  function _netMsg(m) {
    if (Net.mode === 'host') {
      switch (m.t) {
        case 'in': Net.applyRemoteInput(m); break;   // phím + chuột của bạn 2
        case 'resume': _resendStart(); break;        // 🔌 bạn 2 vào lại → dựng lại màn
        case 'node': Wave.chooseNode(m.i); break;    // bạn 2 chọn lá 🗺️
        case 'offer': Wave.chooseOffer(m.i); break;  // bạn 2 chọn modifier ⚡
        case 'perk': if (window.RunPerk) RunPerk.choose(m.i); break; // bạn 2 chọn perk 🎯
        case 'ping': { // 📢 bạn 2 ping — host vẽ hộ marker tại toạ độ nó gửi
          if (!window.Ping) break;
          const p2 = Player.list[1];
          const px = Number.isFinite(m.x) ? m.x : (p2 ? p2.x + p2.w / 2 : 0);
          const py = Number.isFinite(m.y) ? m.y : (p2 ? p2.y - 8 : 0);
          Ping.remoteAt(m.id, px, py, 'BẠN 2');
          break;
        }
        case 'ultact': { // ⚡ bạn 2 bấm Y — host mô phỏng thần kỹ cho người 2
          const p2 = Player.list[1];
          if (window.Ultimate && p2) Ultimate.activate(p2, { x: m.x, y: m.y });
          break;
        }
        case 'ultsel': { // ⚡ bạn 2 đổi chiêu ở Cài đặt → host dùng đúng chiêu đó
          const p2 = Player.list[1];
          if (window.Ultimate && p2) p2.ultSkill = Ultimate.def(m.id).id;
          break;
        }
        case 'meta': { // 🌳 chỉ số cây kỹ năng của bạn 2 → host mô phỏng đúng
          const p2 = Player.list[1];
          if ( window.Meta && p2 && m.s) Meta.apply(p2, m.s);
          break;
        }
        case 'melee': { // 🗡️ bạn 2 bấm J — host chém/đỡ hộ
          const p2 = Player.list[1];
          if (window.Melee && p2) Melee.attack(p2, { x: m.x, y: m.y });
          break;
        }
        case 'shop': // bạn 2 bấm B / nút đóng tiệm
          if (Wave.state === 'intermission') {
            if (Wave.resting) Shop.setOpen(false);
            else if (!Wave.nodeOpen) Shop.setOpen(!Shop.open);
          }
          break;
        case 'buy': { // bạn 2 mua hàng — host MUA HỘ vào túi người 2
          const p2 = Player.list[1];
          if (!p2 || !Shop.open) break;
          const item = Shop.items(p2).find((it) => it.kind === m.kind
            && (it.kind !== 'weapon' || (it.w && it.w.id === m.w)));
          if (item) Shop.buy(item, p2);
          break;
        }
        case 'pickup': { // bạn 2 bấm G lụm súng
          const p2 = Player.list[1];
          if (p2 && p2.hp > 0 && !p2.dead) Pickups.tryPickup(p2);
          break;
        }
        case 'gear': // bộ trang bị Market của bạn 2 (host mô phỏng GIỮ HỘ)
          if (Player.list[1]) {
            Player.list[1].gear = { helmet: !!m.g.helmet, armor: !!m.g.armor, shield: m.g.shield || 0 };
          }
          break;
        case 'guns': { // 🔫 súng ĐỘC QUYỀN Market của bạn 2 — host mở khoá GIỮ HỘ (đạn giới hạn)
          const p2 = Player.list[1];
          if (p2 && Array.isArray(m.ids)) {
            for (const gid of m.ids) {
              const G = Config.MARKET_GUNS[gid];
              const gw = Weapons.list.find((x) => x.id === gid);
              if (!G || !gw || p2.owned.has(gid)) continue;
              const gi = Weapons.list.indexOf(gw);
              p2.owned.add(gid);
              p2.mags[gi] = (window.GunUp ? GunUp.mag(gw) : gw.mag);
              p2.spare[gi] = G.startAmmo;
            }
          }
          break;
        }
        case 'wi': { // 🔫 bạn 2 đổi súng (số 1-0 / bấm thanh súng ở máy nó)
          const p2 = Player.list[1];
          if (p2 && p2.hp > 0) Player.selectWeapon(p2, m.i);
          break;
        }
        case 'wiw': { // 🔫 bạn 2 lăn chuột đổi súng
          const p2 = Player.list[1];
          if (p2 && p2.hp > 0) Player.selectWeapon(p2, Player.nextOwned(p2, m.d));
          break;
        }
      }
    } else if (Net.mode === 'guest') {
      switch (m.t) {
        case 'start': _guestStart(m); break; // host bắt đầu trận co-op
        case 'start-dm': _guestStartDM(m); break; // ⚔️ host bắt đầu trận ĐỐI ĐẦU
        case 'start-cored': _guestStartCore(m); break; // 🛡️ host bắt đầu GIỮ LÕI
        case 'start-raid': _guestStartRaid(m); break; // 🐲 host bắt đầu RAID BOSS
        case 'endless-next': _guestEndlessNext(m); break; // 🧱 host sang dải phòng kế
        case 'view': { // 🪟 host kéo cửa sổ → guest dùng cùng khung nhìn, map không lệch
          _syncNetView(m.w);
          const dx = Level.refit(viewW);
          if (dx) _shiftWorld(dx);
          break;
        }
        case 'snap': Net.snap = m; break;    // "ảnh chụp" thế giới — tickGuest sẽ áp
      }
    }
  }

  /* ============ UPDATE ============ */
  let _gNodeOpen = false, _gOverShown = false, _gEndShown = false; // (guest) trạng thái UI đang hiển thị
  let _coreEndShown = false; // 🛡️ C3: đã hiện màn kết thúc GIỮ LÕI chưa
  let _raidEndShown = false; // 🐲 tính năng 7: đã hiện màn kết thúc RAID chưa

  function update(rawDt) {
    time += rawDt;
    if (window.Gamepad) Gamepad.poll(rawDt); // 🎮 đọc tay cầm → phím ảo
    if (mode !== _fbMode) { // 🎯 vào/ra trận mới → dọn hitmarker + kill feed
      _fbMode = mode;
      if (window.Feedback) Feedback.reset();
    }
    const dt = Time.step(rawDt); // hitstop làm chậm thời gian trong tích tắc
    if (window.Melee) Melee.update(dt); // 🗡️ đếm ngược hồi chiêu / cửa sổ đỡ
    if (window.Level && Level.update) Level.update(dt); // 🌀 đếm ngược vùng không trọng lực

    if (fps > 0) fps += (1 / Math.max(window.GameLoop && GameLoop.frameDt, 0.0001) - fps) * 0.05;

    if (mode === 'menu') {
      // 🏪 CỬA HÀNG (canvas) — bấm chuột/tap + ESC đóng tiệm
      if (window.Market && Market.open) {
        if (Input.wasPressed('pause')) Market.hide();
        else if (Input.mouse.pressed) Market.handleClick(Input.mouse.x, Input.mouse.y);
        // tiệm vừa ĐÓNG (ESC hoặc nút ‹ VỀ MENU) → mở lại MENU DOM
        // (bug: chỉ ẩn tiệm mà không mở menu → màn hình chỉ còn nền map trống)
        if (!Market.open) { Menu.show('menu'); AudioFX.click(); }
      }
      // camera trôi chậm nhìn quanh map làm nền menu
      Camera.x = (Math.sin(time * 0.1) * 0.5 + 0.5) * Math.max(0, Level.pxW - viewW);
      Camera.y = Math.max(0, Math.min(Level.pxH - viewH, Camera.y));
      Camera.x = Math.max(0, Math.min(Level.pxW - viewW, Camera.x));
      Level.camX = Camera.x; Level.camY = Camera.y;
      Particles.update(dt);
      if (toastTimer > 0) toastTimer -= rawDt;
      return;
    }

    /* ── 🌐 MÁY GUEST: KHÔNG mô phỏng gì cả — chỉ gửi phím + áp "ảnh chụp" máy host ── */
    if (window.Net && Net.mode === 'guest') {
      // ⚔️ ĐỐI ĐẦU: camera tự bám NGƯỜI MÌNH (không dùng camera co-op từ snapshot —
      // mỗi máy nhìn từ phía đội mình). tickGuest gửi chuột theo toạ độ thế giới
      // nên camera phải đúng TRƯỚC khi gửi input.
      if (mode === 'dm' && Player.obj) {
        Camera.follow(Player.obj, viewW, viewH, Level, dt);
        Level.camX = Camera.x; Level.camY = Camera.y;
      }
      // 📢 guest vẫn tự mở bánh ping + gửi {t:'ping'} sang host
      const ginp = (window.Mobile && Mobile.active()) ? Mobile.input : Input;
      const gmw = { x: ginp.mouse.x + Camera.x, y: ginp.mouse.y + Camera.y };
      if (window.Ping && Player.obj) Ping.update(dt, Player.obj, ginp, gmw);
      // ⚡ guest bấm Y → gửi yêu cầu sang host (host mô phỏng + báo lại hiệu ứng)
      if (window.Ultimate && Player.obj && ginp.wasPressed('ult')) {
        Ultimate.activate(Player.obj, gmw);
      }
      // 🗡️ guest bấm J → gửi {t:'melee'} (host chém hộ + báo hiệu ứng)
      if (window.Melee && Player.obj && ginp.wasPressed('melee')) Melee.attack(Player.obj, gmw);
      Net.tickGuest(dt);       // gửi input ~30Hz + áp snapshot mới nhất
      Particles.update(dt);    // hạt hiệu ứng riêng của máy mình
      _guestUi();              // bấm lá/modifier/tiệm → GỬI YÊU CẦU sang host
      // host báo trận kết thúc (snapshot Wave.over) → màn hình kết quả
      if (Wave.over && !_gOverShown) {
        _gOverShown = true;
        Menu.showGameOver(Wave.num, Wave.score, false, false);
      }
      // ⚔️ host báo trận đối đầu kết thúc (snapshot Match.state) → bảng kết quả
      //   mình là ĐỘI B → thắng khi scoreB > scoreA
      if (mode === 'dm' && Match.state === 'ended' && !_gEndShown) {
        _gEndShown = true;
        Menu.showMatchEnd(Match.scoreB > Match.scoreA, Match.scoreA, Match.scoreB);
      }
      // 🛡️ host báo LÕI VỠ / GIỮ XONG → màn kết thúc
      if (mode === 'cored' && window.CoreDefense
        && (CoreDefense.state === 'won' || CoreDefense.state === 'lost') && !_coreEndShown) {
        _coreEndShown = true;
        Menu.showCoreEnd(CoreDefense.state === 'won');
      }
      if (toastTimer > 0) toastTimer -= rawDt;
      if (GameLoop.error && !errShown) {
        errShown = true;
        showToast('🐞 Lỗi: ' + GameLoop.error.message + ' (xem console F12)');
      }
      return;
    }

    if (paused) return;

    /* ── TRẬN ĐÃ KẾT THÚC → mọi thứ ĐỨNG IM ngay (góp ý người chơi):
     *    không ai chạy/bắn tiếp, chỉ còn hạt hiệu ứng tàn dư + HUD ── */
    const over = (mode === 'dm' && Match.state === 'ended')
      || (mode === 'wave' && Wave.over)
      || (mode === 'cored' && window.CoreDefense
        && (CoreDefense.state === 'won' || CoreDefense.state === 'lost'))
      || (mode === 'raid' && window.Raid
        && (Raid.state === 'won' || Raid.state === 'lost'))
      || (mode === 'bossrush' && window.BossRush && BossRush.state === 'done');
    if (over) {
      Particles.update(dt);
      if (toastTimer > 0) toastTimer -= rawDt;
      return;
    }

    const p = Player.obj;
    // 📱 chế độ mobile → dùng input ẢO (nút cảm ứng OR bàn phím); PC → Input thường
    const inp = (window.Mobile && Mobile.active()) ? Mobile.input : Input;
    const mw = { x: inp.mouse.x + Camera.x, y: inp.mouse.y + Camera.y };

    // 📢 PING — chạy TRƯỚC Player.update để bánh đang mở chặn bắn
    if (window.Ping && p) Ping.update(dt, p, inp, mw);
    // ⚡ THẦN KỸ — đầy thanh nạp + bấm Y (không dùng khi đang mở bánh ping)
    if (window.Ultimate && p && inp.wasPressed('ult') && !(window.Ping && Ping.open)) {
      Ultimate.activate(p, mw);
    }
    if (window.Ultimate) Ultimate.update(dt); // đếm ngược NGỪNG THỜI GIAN / CUỒNG NỘ
    // 🗡️ CHÉM / ĐỠ ĐẠN — bấm J (chặn khi đang mở bánh ping)
    if (window.Melee && p && inp.wasPressed('melee') && !(window.Ping && Ping.open)) {
      Melee.attack(p, mw);
    }
    // 🤖 đổi lệnh bot đồng đội (THEO TÔI → GIỮ VỊ TRÍ → TỰ DO)
    if (window.Companion && Companion.bot && inp.wasPressed('command')) {
      const id = Companion.cycle();
      const d = Companion.cmdDef(id);
      if (window.showToast) showToast('🤖 Đồng đội: ' + d.icon + ' ' + d.name + ' — ' + d.hint);
      AudioFX.click();
    }

    /* 🤝 CO-OP/⚔️ ĐỐI ĐẦU LAN: host chạy mô phỏng CHO CẢ 2 người — mỗi người 1 bộ input riêng */
    const coop = window.Net && Net.mode === 'host' && Net.peer && Player.list.length > 1;
    if (coop) {
      Player.update(p, Level, dt, mw, inp); // người 1: chuột + phím của máy này
      const r = Net.remoteInp;         // người 2: input ẢNH gửi từ máy guest
      // guest gửi chuột theo TOẠ ĐỘ THẾ GIỚI (tự cộng camera máy nó) → host dùng NGUYÊN
      Player.update(Player.list[1], Level, dt, { x: r.mouse.x, y: r.mouse.y }, r);
      // 🔧 "ăn" xong cạnh phím ẢNH phải XOÁ NGAY trong frame (input guest ~30Hz sẽ đặt lại)
      r.endFrame();
    } else {
      Player.update(p, Level, dt, mw, inp);
    }
    Monsters.update(dt * (window.Ultimate ? Ultimate.enemyScale() : 1)); // ⏳ time stop làm quái chậm
    Bots.update(dt * (window.Ultimate ? Ultimate.enemyScale() : 1));
    Bullets.update(dt);
    if (window.Gadgets) Gadgets.update(dt); // 🛠️ C3: trụ súng/khiên/trạm hồi máu/drone
    Particles.update(dt);
    if (window.Feedback) Feedback.update(dt); // 🎯 hitmarker / cung hướng bị bắn / kill feed

    Pickups.update(dt); // súng rải trên map (cả wave lẫn DM) + túi máu (DM)
    Trees.update(dt);   // cây rung lắc (map rừng)
    if (window.Props) Props.update(dt); // 🛢️ vật thể rung + rò ga
    // ☠️ hazard đốt máu (host + chơi đơn — guest chỉ vẽ, damage do host mô phỏng)
    if (window.Hazards && !(window.Net && Net.mode === 'guest')) Hazards.update(dt);

    if (mode === 'wave') {
      Wave.update(dt);
      if (window.Ghost) Ghost.update(dt, Wave); // 👻 C6: ghi + phát lại bóng ma kỷ lục
      /* 🧱 MAP VÔ TẬN: đếm phòng (checkpoint mỗi 5 phòng) + hết dải → sinh dải kế.
       * Chỉ host/chơi đơn mô phỏng — guest nhận 'endless-next' từ host. */
      if (window.Endless && window.Game && window.Game._endlessMode
        && !(window.Net && Net.mode === 'guest') && p) {
        let ex = p.x - Level.offsetX;
        for (const pl of Player.list) ex = Math.max(ex, pl.x - Level.offsetX); // 🤝 đi xa nhất
        Endless.tick(ex);
        if (Endless.needsNext(ex)) window.Game.endlessNextBatch();
      }
      // bấm B mở cửa hàng khi đang nghỉ giữa các đợt (đang chọn lá 🗺️ thì KHÔNG)
      if (inp.wasPressed('buy') && Wave.state === 'intermission') {
        if (Wave.resting) Shop.setOpen(false); // 🏪 đang NGHỈ tiệm: B = đóng tiệm → chọn lại đường
        else if (!Wave.nodeOpen) Shop.toggle();
      }
      Shop.setOpen(Shop.open && Wave.state === 'intermission');
      if (Wave.state === 'intermission' && Wave.timer <= 0) Shop.setOpen(false);
      // 🚨 CÒI BÁO ĐỘNG hazard — wave đủ hạn: bíp bíp đều đặn + viền đỏ nhấp nháy (vẽ ở drawVignette)
      if (Wave.state === 'active' && Wave.num >= Config.HAZARD.ALARM_AT) {
        _alarmT -= dt;
        if (_alarmT <= 0) { AudioFX._tone(760, 150, 0.1, 'square', 0.05); _alarmT = 2.6; }
      }
      // 🛒 CLICK chuột vào món hàng / nút "RA ĐÁNH TIẾP" — cửa hàng vẽ bằng canvas
      // nên phải tự soi toạ độ click qua Shop.handleClick (nuốt luôn click để không bắn súng)
      if (Shop.open && Input.mouse.pressed) Shop.handleClick(Input.mouse.x, Input.mouse.y);
      // 🌐 host tick: gửi snapshot ~20Hz cho máy guest
      if (coop) Net.tickHost(dt);
    } else if (mode === 'dm') {
      Match.update(dt);
      // 🌐 host tick: gửi snapshot ~20Hz cho máy guest (co-op lẫn đối đầu)
      if (coop) Net.tickHost(dt);
    } else if (mode === 'bossrush' && window.BossRush) {
      BossRush.update(dt);
      // 💀 gục giữa Boss Rush = thất bại (không hồi sinh)
      if (p && p.hp <= 0 && BossRush.state !== 'done' && BossRush.state !== 'idle') BossRush.fail();
    } else if (mode === 'practice' && window.Practice) {
      Practice.update(dt); // bù nhìn dựng lại + boss hồi máu + tự cứu khi lỡ nổ
    } else if (mode === 'cored' && window.CoreDefense) {
      CoreDefense.update(dt); // 🛡️ C3: đợt quái lao vào lõi + hồi sinh người chơi
      if (coop) Net.tickHost(dt); // 🌐 host gửi snapshot lõi + gadget cho guest
      if (!_coreEndShown && (CoreDefense.state === 'won' || CoreDefense.state === 'lost')) {
        _coreEndShown = true;
        Menu.showCoreEnd(CoreDefense.state === 'won');
      }
    } else if (mode === 'raid' && window.Raid) {
      if (!(window.Net && Net.mode === 'guest')) {
        Raid.update(dt); // 🐲 host/chơi đơn mô phỏng boss + 3 đòn + hồi sinh
        if (coop) Net.tickHost(dt); // 🌐 gửi snapshot boss/khiên cho guest
      }
      if (!_raidEndShown && (Raid.state === 'won' || Raid.state === 'lost')) {
        _raidEndShown = true;
        Menu.showRaidEnd(Raid.result || {
          won: Raid.state === 'won',
          time: Raid.state === 'won' ? Raid.timer : null,
          list: Raid.load(),
        });
      }
    }

    // phím G — lụm súng đang nằm gần người (CẢ wave lẫn DM) · 🌐 chỉ NGƯỜI MÌNH
    // bấm mới lụm — bạn 2 bấm G ở máy nó → gửi tin nhắn 'pickup' riêng sang đây
    if (inp.wasPressed('pickup') && p.hp > 0 && !p.deadTimer) Pickups.tryPickup(p);

    // Escape / nút ⏸ → pause
    if (inp.wasPressed('pause')) {
      paused = true;
      Menu.show('pause');
    }

    // phím T / nút 🎯 — đường ngắm
    if (inp.wasPressed('guide')) {
      Config.AIM_GUIDE = !Config.AIM_GUIDE;
      showToast(Config.AIM_GUIDE ? '📍 BẬT đường ngắm' : 'Đã ẩn đường ngắm');
    }
    // phím M — tiếng
    if (inp.wasPressed('mute')) {
      AudioFX.toggleMute();
      showToast(AudioFX.muted ? '🔇 Đã tắt tiếng' : '🔊 Đã bật tiếng');
    }

    // rơi khỏi map (wave) → hồi sinh trừ máu; (dm) → tự hồi sinh hệ thống match
    for (const pl of (coop ? Player.list : [p])) {
      if (pl.y > Level.pxH + 150 && pl.hp > 0) {
        if (mode === 'wave' || mode === 'bossrush' || mode === 'cored' || mode === 'raid') {
          pl.takeDamage(15, pl.x);
          pl.x = Level.spawn.x; pl.y = Level.spawn.y;
          pl.vx = 0; pl.vy = 0;
          if (pl === p) showToast('Rơi khỏi tàu! -15 máu');
        }
      }
    }

    // camera bám: co-op SINH TỐN → ĐIỂM GIỮA 2 người (cả 2 cùng 1 khung hình);
    // ⚔️ ĐỐI ĐẦU → bám NGƯỜI MÌNH (2 máy 2 phía map, guest cũng tự bám người nó)
    let camTarget = p;
    if (coop && (mode === 'wave' || mode === 'cored' || mode === 'raid')) {
      const a = Player.list[0], b = Player.list[1];
      camTarget = {
        x: (a.x + a.w / 2 + b.x + b.w / 2) / 2,
        y: (a.y + a.h / 2 + b.y + b.h / 2) / 2,
        w: 0, h: 0, // "điểm" chứ không phải entity — follow chỉ cần toạ độ tâm
      };
    }
    Camera.follow(camTarget, viewW, viewH, Level, dt);
    Level.camX = Camera.x; Level.camY = Camera.y;

    if (toastTimer > 0) toastTimer -= rawDt;

    // hiện lỗi (nếu vòng lặp bắt được bug) — game vẫn chạy
    if (GameLoop.error && !errShown) {
      errShown = true;
      showToast('🐞 Lỗi: ' + GameLoop.error.message + ' (xem console F12)');
    }
  }

  /* ============ RENDER ============ */
  function render() {
    Level.drawBackground(ctx, viewW, viewH, time);

    ctx.save();
    Camera.apply(ctx);

    Level.draw(ctx, Camera.x, Camera.y, viewW, viewH, time);
    Trees.draw(ctx); // cây map rừng — vẽ sau nền, trước người (đi trước cây là được)
    if (window.Practice) Practice.draw(ctx); // 🎯 bia vòng / bù nhìn / boss giả lập
    if (window.Props) Props.draw(ctx); // 🛢️ thùng nổ / thùng gỗ / ống ga
    if (window.Hazards) Hazards.draw(ctx, time); // ☠️ ống ga mây độc + cột điện tia
    if (window.CoreDefense) CoreDefense.draw(ctx, time); // 🛡️ C3: lõi năng lượng
    if (window.Gadgets) Gadgets.draw(ctx, time); // 🛠️ C3: trụ súng/khiên/trạm hồi máu/drone

    if (mode !== 'menu' && Player.obj) {
      Monsters.draw(ctx, time);
      if (window.Raid && mode === 'raid') Raid.draw(ctx, time); // 🐲 boss + khiên + tia/bom
      Bots.draw(ctx);
      Pickups.draw(ctx); // súng rải + túi máu (cả wave lẫn DM)
      if (window.Ghost && mode === 'wave') Ghost.draw(ctx, time); // 👻 C6: bóng ma kỷ lục (chỉ SINH TỒN)

      // 🪝 dây móc câu — vẽ TRƯỚC người (nằm sau nhân vật)
      if (window.Grapple) Grapple.draw(ctx);

      // 🤝 co-op: vẽ CẢ 2 người — người gục nằm SƠN SẶT để đồng đội biết đường mà chạy tới cứu
      for (const pl of Player.list) {
        const isLocal = pl === Player.obj || (window.Net && pl.idx === Net.localIdx);
        drawStickman(ctx, {
          cx: pl.x + pl.w / 2, feetY: pl.y + pl.h, h: pl.h,
          facing: pl.facing, runPhase: pl.runPhase,
          moving: Math.abs(pl.vx) > 15, onGround: pl.onGround, crouch: pl.crouch,
          prone: pl.prone || (pl.dead || pl.hp <= 0),         // gục → vẽ NẰM SƠN SẶT
          visor: true,
          glow: !!(window.Gear && pl.idx === 0 && Gear.active()),
          color: (pl.dead || pl.hp <= 0) ? 'rgba(110,120,135,0.75)'
            : (window.A11y ? A11y.entityColor(pl, pl.hurtFlash > 0.25 ? '#ff8080' : pl.color)
              : (pl.hurtFlash > 0.25 ? '#ff8080' : pl.color)),
          hat: pl.hat, aimAngle: pl.aimAngle,
          skin: pl.cos && pl.cos.skinPal, // 🎨 sơn súng mua ở chợ
          gun: Weapons.list[pl.wi], gunKick: pl.gunKick,
        });
        if (window.Ultimate) Ultimate.drawAura(ctx, pl, time); // 🔥 vòng lửa CUỒNG NỘ
        if (window.Melee) { Melee.draw(ctx, pl, time); Melee.drawAura(ctx, pl, time); } // 🗡️ vệt chém + vòng đỡ
        if (isLocal && pl.hp > 0) { // đường ngắm + chớp nòng CHỈ của máy MÌNH
          drawAimGuide(pl);
          drawMuzzleFlash(pl);
        }
      }
      Bullets.draw(ctx);
      if (window.Ping) Ping.draw(ctx, time); // 📢 marker ping trong thế giới
      Particles.draw(ctx);
    } else {
      Particles.draw(ctx);
    }

    if (window.DebugOverlay) DebugOverlay.drawWorld(ctx); // 🐞 ?debug: hitbox thế giới

    ctx.restore();

    if (mode !== 'menu') {
      if (window.Ultimate) Ultimate.drawOverlay(ctx, viewW, viewH, time); // ⚡ time stop / chớp sáng
      if (window.Ping) Ping.drawOverlay(ctx, viewW, viewH, Player.obj, time); // 📢 mũi tên mép + bánh chọn
      // ♿ HUD scale: vẽ HUD trong hệ toạ độ thu/phóng, neo góc trên-trái
      const hs = (window.A11y ? A11y.hudScale() : 1);
      if (hs !== 1) {
        ctx.save();
        ctx.scale(hs, hs);
        drawHud(viewW / hs, viewH / hs);
        ctx.restore();
      } else drawHud(viewW, viewH);
      // thanh hàng súng DOM — ẩn khi ở menu, hiện khi vào game
      const bar = document.getElementById('wbar');
      bar.style.display = mode !== 'menu' ? 'flex' : 'none';
      // ♿ HUD scale: thanh súng DOM cũng phóng theo (neo đáy-giữa)
      const hsBar = (window.A11y ? A11y.hudScale() : 1);
      bar.style.transformOrigin = 'bottom center';
      bar.style.transform = hsBar !== 1 ? 'scale(' + hsBar + ')' : '';
      // 📱 nút điều khiển mobile — ẩn khi menu/pause (màn DOM đè canvas)
      if (window.Mobile) Mobile.setVisible(mode !== 'menu' && !paused);
      if (Shop.open) Shop.updateAndDraw(ctx, Input.mouse);
      // tâm ngắm ẩn khi cửa hàng trận mở — tiệm tự vẽ 🖱️ con trỏ riêng (cho dễ bấm)
      if (Player.obj && Player.obj.hp > 0 && !Shop.open) drawCrosshair();
      drawVignette();
      drawFog(); // 🎲 sương mù che ngoài tầm nhìn (vẽ cuối để phủ lên hết)
      drawZeroG(); // 🌀 mất trọng lực — phủ lớp xanh nhạt + đếm ngược
      if (window.Feedback) Feedback.draw(ctx, viewW, viewH); // 🎯 hitmarker + kill feed
      updateWeaponBar();
    }

    // 🏪 CỬA HÀNG (trước là MARKET) — vẽ ĐÈ lên nền menu khi mở từ menu chính
    if (mode === 'menu' && window.Market && Market.open) {
      Market.updateAndDraw(ctx, Input.mouse);
    }

    if (window.DebugOverlay) DebugOverlay.drawHud(ctx, viewW, viewH, fps); // 🐞 ?debug: FPS + số entity
  }

  /* viền đỏ khi bị đánh / máu thấp */
  let _vigCache = { key: '', grad: null }; // ⚡ B5: gradient viền tạo lại chỉ khi đổi màu/độ đậm/cỡ
  function drawVignette() {
    const p = Player.obj;
    if (!p) return;
    const hurt = Math.min(0.55, p.hurtFlash);
    const lowHp = p.hp > 0 && p.hp < 30 ? 0.22 + 0.1 * Math.sin(time * 6) : 0;
    let a = Math.max(hurt, lowHp);
    let color = 'rgba(255,0,30,';
    // ☠️ đứng TRONG MÂY ĐỘC → viền xanh lá phập phù (đẩy mình ra ngoài đi!)
    if (window.Hazards && p.hp > 0 && Hazards.gasAt(p.x + p.w / 2, p.y + p.h / 2)) {
      const g = 0.28 + 0.1 * Math.sin(time * 7);
      a = Math.max(a, g);
      color = 'rgba(110,240,60,';
    }
    // 🚨 ĐÈN BÁO ĐỘNG đỏ nhấp nháy từ wave đủ hạn — biết là map đang đầy hazard
    if (mode === 'wave' && Wave.state === 'active' && Wave.num >= Config.HAZARD.ALARM_AT) {
      const r = 0.16 + 0.1 * Math.max(0, Math.sin(time * 4));
      a = Math.max(a, r);
      color = 'rgba(255,0,30,';
    }
    if (a <= 0.01) return;
    // ⚡ B5: a đổi mỗi frame nhưng chỉ cần làm tròn 2 số → cache gradient theo khoá
    const key = color + a.toFixed(2) + '|' + viewW + 'x' + viewH;
    if (_vigCache.key !== key) {
      const g2 = ctx.createRadialGradient(viewW / 2, viewH / 2, viewH * 0.35, viewW / 2, viewH / 2, viewH * 0.75);
      g2.addColorStop(0, color + '0)');
      g2.addColorStop(1, color + a.toFixed(2) + ')');
      _vigCache = { key, grad: g2 };
    }
    ctx.fillStyle = _vigCache.grad;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  /* 🌀 C2: MẤT TRỌNG LỰC — lớp phủ xanh nhạt + đếm ngược cho biết còn bao lâu */
  function drawZeroG() {
    if (!(window.Level && Level.zeroGActive && Level.zeroGActive())) return;
    const left = Math.max(0, Level.gravT);
    const pulse = 0.06 + 0.04 * Math.sin(time * 5);
    ctx.save();
    ctx.fillStyle = 'rgba(90,210,255,' + pulse.toFixed(3) + ')';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.fillStyle = 'rgba(160,240,255,0.9)';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('🌀 KHÔNG TRỌNG LỰC  ' + left.toFixed(1) + 's', viewW / 2, 14);
    ctx.restore();
  }

  /* 🎲 event SƯƠNG MÙ: phủ lớp sương mờ ngoài tầm nhìn 300px quanh người chơi */
  let _fogGrad = null, _fogR = 0; // ⚡ B5: gradient sương tạo 1 lần, translate theo người chơi
  function drawFog() {
    if (!(mode === 'wave' && Wave.state === 'active' && Wave.event && Wave.event.id === 'fog')) return;
    const p = Player.obj;
    if (!p) return;
    const cx = p.x + p.w / 2 - Camera.x, cy = p.y + p.h / 2 - Camera.y;
    const R = Config.EVENT.FOG_RANGE;
    if (!_fogGrad || _fogR !== R) {
      _fogGrad = ctx.createRadialGradient(0, 0, R * 0.55, 0, 0, R * 1.25);
      _fogGrad.addColorStop(0, 'rgba(190,205,220,0)');
      _fogGrad.addColorStop(1, 'rgba(190,205,220,0.88)');
      _fogR = R;
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = _fogGrad;
    ctx.fillRect(-cx, -cy, viewW, viewH);
    ctx.restore();
  }

  function drawAimGuide(p) {
    if (!Config.AIM_GUIDE) return;
    const A = Config.AIM;
    const w = Weapons.list[p.wi];
    const m = Player.muzzlePos(p, w);
    const end = Bullets.previewEnd(m.x, m.y, p.aimAngle, w, p.team);

    ctx.save();
    ctx.globalAlpha = A.ALPHA;
    ctx.strokeStyle = A.COLOR;
    ctx.lineWidth = A.WIDTH;
    if (A.DASH && A.DASH !== '0') ctx.setLineDash(String(A.DASH).split(',').map(Number));
    /* vẽ theo `segs`: tia vòng mép map thì tách 2 đoạn rời, KHÔNG kẻ ngang
     * cả map (trước đây 1 nét thẳng từ đầu tới cuối trông như bị dội ngược) */
    const segs = (end.segs && end.segs.length) ? end.segs : [[m, end]];
    ctx.beginPath();
    for (const seg of segs) {
      if (!seg || seg.length < 2) continue;
      ctx.moveTo(seg[0].x, seg[0].y);
      for (let i = 1; i < seg.length; i++) ctx.lineTo(seg[i].x, seg[i].y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = A.COLOR;
    ctx.beginPath();
    ctx.arc(end.x, end.y, Math.max(2.5, A.WIDTH + 1), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const _muzzleGrads = Object.create(null); // ⚡ B5: gradient chớp nòng theo cỡ súng — tạo 1 lần
  function drawMuzzleFlash(p) {
    if (p.muzzleTimer <= 0) return;
    const w = Weapons.list[p.wi];
    const s = w.flash || 1;
    const m = p.muzzle;
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(p.aimAngle);
    const fl = p.cos && p.cos.flashCol; // 🎨 loé nòng mua ở chợ
    const key = (fl ? (p.cos.flash + '|') : '') + s;
    let g = _muzzleGrads[key];
    if (!g) {
      g = ctx.createRadialGradient(0, 0, 0, 0, 0, 16 * s);
      if (fl && fl.length >= 3) {
        g.addColorStop(0, fl[0]);
        g.addColorStop(0.4, fl[1]);
        g.addColorStop(1, fl[2]);
      } else {
        g.addColorStop(0, 'rgba(255,255,230,0.95)');
        g.addColorStop(0.4, 'rgba(255,200,80,0.75)');
        g.addColorStop(1, 'rgba(255,150,40,0)');
      }
      _muzzleGrads[key] = g;
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 16 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = (fl && fl[0]) ? fl[0] : 'rgba(255,240,180,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(2 * s, 0);
    ctx.lineTo(16 * s + Math.random() * 7, 0);
    ctx.stroke();
    ctx.restore();
  }

  function drawCrosshair() {
    // 📱 mobile: tâm ngắm theo "chuột ảo" từ joystick ngắm
    const m = (window.Mobile && Mobile.active()) ? Mobile.mouse : Input.mouse;
    const w = Weapons.list[Player.obj.wi];
    const gap = 7 + w.spread * 260 + Player.obj.gunKick * 14;
    const len = 7;
    ctx.strokeStyle = 'rgba(120,240,220,0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(m.x - gap - len, m.y); ctx.lineTo(m.x - gap, m.y);
    ctx.moveTo(m.x + gap, m.y); ctx.lineTo(m.x + gap + len, m.y);
    ctx.moveTo(m.x, m.y - gap - len); ctx.lineTo(m.x, m.y - gap);
    ctx.moveTo(m.x, m.y + gap); ctx.lineTo(m.x, m.y + gap + len);
    ctx.stroke();
    ctx.fillStyle = 'rgba(120,240,220,0.9)';
    ctx.beginPath(); ctx.arc(m.x, m.y, 1.4, 0, Math.PI * 2); ctx.fill();

    if (Player.obj.reloading > 0) {
      const wc = Weapons.list[Player.obj.wi];
      const q = 1 - Player.obj.reloading / wc.reload;
      ctx.strokeStyle = 'rgba(250,204,21,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(m.x, m.y, gap + 12, -Math.PI / 2, -Math.PI / 2 + q * Math.PI * 2);
      ctx.stroke();
    } else {
      /* ⚠️ CẢNH BÁO ĐẠN THẤP — chữ nhấp nháy ngay dưới tâm ngắm */
      const wc = Weapons.list[Player.obj.wi];
      const magMax = window.GunUp ? GunUp.mag(wc) : wc.mag;
      const mag = Player.obj.mags[Player.obj.wi];
      const lowAt = Math.max(1, Math.ceil(magMax * 0.25));
      if (magMax > 0 && mag <= lowAt) {
        const pulse = 0.55 + 0.45 * Math.sin(time * 12);
        ctx.save();
        ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = 'rgba(255,80,80,' + pulse.toFixed(2) + ')';
        ctx.fillText(mag <= 0 ? '⚠ HẾT ĐẠN — BẤM R' : '⚠ ĐẠN THẤP', m.x, m.y + gap + 22);
        ctx.restore();
      }
    }
  }

  /* ============ HUD ============ */
  function drawHud(viewW, viewH) {
    const p = Player.obj;
    ctx.textBaseline = 'top';

    /* máu + tiền (trái dưới) */
    const hw = 190;
    ctx.fillStyle = 'rgba(6,10,20,0.7)';
    ctx.fillRect(16, viewH - 74, hw + 16, 24);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(24, viewH - 68, hw, 12);
    const hpPct = Math.max(0, p.hp / p.maxHp);
    ctx.fillStyle = hpPct > 0.5 ? '#4ade80' : hpPct > 0.25 ? '#facc15' : '#f43f5e';
    ctx.fillRect(24, viewH - 68, hw * hpPct, 12);
    ctx.font = '700 12px Consolas, monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(Math.ceil(p.hp) + ' / ' + p.maxHp, 28, viewH - 66);
    if (window.Ultimate) Ultimate.drawHud(ctx, p, viewW, viewH, time); // ⚡ thanh nạp thần kỹ
    if (window.Melee) Melee.drawHud(ctx, p, viewW, viewH, time);       // 🗡️ trạng thái chém/đỡ
    // 🤖 đồng đội: tên lệnh + máu (góc trái trên, chỉ SINH TỒN / GIỮ LÕI)
    if (window.Companion && (mode === 'wave' || mode === 'cored')) {
      const ch = Companion.hud();
      if (ch) {
        ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = ch.dead ? 'rgba(255,255,255,0.5)' : '#7ef27a';
        ctx.fillText('🤖 ' + ch.icon + ' ' + ch.name +
          (ch.dead ? ' · hồi sinh ' + ch.respawn + 's' : ''), 16, 12);
        if (!ch.dead) {
          const cw = 84, cp = Math.max(0, Math.min(1, ch.hp / ch.maxHp));
          ctx.fillStyle = 'rgba(255,255,255,0.15)';
          ctx.fillRect(16, 28, cw, 5);
          ctx.fillStyle = cp > 0.4 ? '#4ade80' : '#f43f5e';
          ctx.fillRect(16, 28, cw * cp, 5);
        }
      }
    }

    if (mode === 'wave') {
      ctx.font = '600 16px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffe066';
      ctx.fillText('💰 ' + p.money, 16, viewH - 104);
      // 🎯 perk đầu run đang dùng
      const pd = window.RunPerk ? RunPerk.def(p.perk) : null;
      if (pd) {
        ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#f0abfc';
        ctx.fillText(pd.icon + ' ' + pd.name, 16, viewH - 88);
      }

      // 🤝 co-op: thanh máu ĐỒNG ĐỘI + tiến độ đang CỨU (gục = chạy tới cứu!)
      if (Player.list.length > 1) {
        const mate = Player.list[0] === p ? Player.list[1] : Player.list[0];
        if (mate) {
          const bx = 16, by = viewH - 132, bw = 190;
          ctx.fillStyle = 'rgba(6,10,20,0.7)';
          ctx.fillRect(bx, by, bw + 16, 24);
          const mp = mate.dead || mate.hp <= 0 ? 0 : Math.max(0, mate.hp / mate.maxHp);
          ctx.fillStyle = mp > 0.5 ? '#4ade80' : mp > 0.25 ? '#facc15' : '#f43f5e';
          ctx.fillRect(bx + 8, by + 12, bw * mp, 8);
          ctx.fillStyle = mate.dead || mate.hp <= 0 ? '#ff6b6b' : 'rgba(255,255,255,0.85)';
          ctx.font = '700 10px Consolas, monospace';
          ctx.fillText(mate.idx === 0 ? 'ĐỒNG ĐỘI · NGƯỜI 1' : 'ĐỒNG ĐỘI · NGƯỜI 2', bx + 8, by + 1);
          if (mate.dead || mate.hp <= 0) {
            // ⚠️ đồng đội gục: hiện thanh tiến độ CỨU nhấp nháy nhắc chạy tới
            const rp = Math.min(1, (mate.reviveT || 0) / Wave.REVIVE_NEED);
            ctx.fillStyle = 'rgba(20,0,0,0.6)';
            ctx.fillRect(bx + 8, by + 12, bw, 8);
            ctx.fillStyle = '#7ef27a';
            ctx.fillRect(bx + 8, by + 12, bw * rp, 8);
            ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
            ctx.fillStyle = (Math.floor(time * 3) % 2) ? '#ff6b6b' : '#ffe066';
            ctx.fillText('⚠️ ĐỒNG ĐỘI GỤC — ĐỨNG CẠNH ĐỂ CỨU ' + Math.round(rp * 100) + '%', bx, by - 20);
          }
        }
      }

      // trạng thái wave (giữa trên)
      ctx.textAlign = 'center';
      ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
      let waveText = '', sub = '';
      if (Wave.state === 'countdown') { waveText = 'WAVE 1 SẮP ĐẾN...'; sub = Math.ceil(Wave.timer) + 's'; }
      else if (Wave.state === 'active') {
        const left = Monsters.list.filter((m) => !m.dead).length + Wave.queue.length;
        waveText = 'WAVE ' + Wave.num; sub = 'Còn ' + left + ' quái';
      } else if (Wave.state === 'intermission') {
        waveText = 'WAVE ' + Wave.num + ' HOÀN THÀNH!';
        sub = 'Nghỉ ' + Math.ceil(Wave.timer) + 's — bấm B mua đồ';
      }
      ctx.fillStyle = 'rgba(230,240,255,0.95)';
      ctx.fillText(waveText, viewW / 2, 14);
      ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(160,200,240,0.8)';
      ctx.fillText(sub + '   ·   Điểm: ' + Wave.score, viewW / 2, 42);

      // 👻 C6: bóng ma đang hơn/kém mình bao nhiêu điểm
      const gh = window.Ghost ? Ghost.hudInfo() : null;
      if (gh) {
        ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = gh.delta >= 0 ? 'rgba(125,243,255,0.9)' : 'rgba(255,180,120,0.9)';
        ctx.fillText(gh.text, viewW / 2, 64);
      }

      /* 🎯 PERK ĐẦU RUN — hiện ở màn đếm ngược wave 1, chọn 1/2/3 */
      if (window.RunPerk && RunPerk.offers && Wave.state === 'countdown') {
        const midY = viewH / 2;
        ctx.textAlign = 'center';
        ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#f0abfc';
        ctx.fillText('🎯 PERK ĐẦU RUN — CHỌN 1 TRONG 3 (phím 1 / 2 / 3)', viewW / 2, midY - 84);

        const cw = 300, ch = 62, gap = 16;
        const total = RunPerk.offers.length * cw + (RunPerk.offers.length - 1) * gap;
        ctx.textAlign = 'left';
        RunPerk.offers.forEach((o, i) => {
          const x = (viewW - total) / 2 + i * (cw + gap);
          const y = midY - 58;
          const hov = Input.mouse.x >= x && Input.mouse.x <= x + cw && Input.mouse.y >= y && Input.mouse.y <= y + ch;
          ctx.fillStyle = hov ? 'rgba(240,171,252,0.18)' : 'rgba(24,12,34,0.88)';
          ctx.fillRect(x, y, cw, ch);
          ctx.strokeStyle = hov ? '#f0abfc' : 'rgba(240,171,252,0.45)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, cw, ch);
          ctx.fillStyle = '#f0abfc';
          ctx.fillRect(x + 10, y + 10, 22, 22);
          ctx.font = '700 15px Consolas, monospace';
          ctx.fillStyle = '#2a0a33';
          ctx.fillText(String(i + 1), x + 15, y + 14);
          ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
          ctx.fillStyle = '#ffe066';
          ctx.fillText(o.icon + ' ' + o.name, x + 42, y + 11);
          ctx.font = '400 12px "Segoe UI", system-ui, sans-serif';
          ctx.fillStyle = 'rgba(235,220,245,0.85)';
          ctx.fillText(o.desc, x + 42, y + 34);
        });
        if (Wave.timer <= 6) {
          ctx.textAlign = 'center';
          ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
          ctx.fillStyle = 'rgba(255,180,120,0.85)';
          ctx.fillText('Tự bốc ngẫu nhiên sau ' + Math.max(0, Math.ceil(Wave.timer)) + 's', viewW / 2, midY + 16);
        }
        ctx.textAlign = 'left';
      }

      /* ── bảng chọn 1/3 modifier cho trận NÀY — hiện trong lúc chọn lá xong (countdown)
       *    hoặc giữa 2 wave (intermission). Đặt GIỮA MÀN HÌNH (góp ý người chơi:
       *    đừng đè lên chữ WAVE + điểm ở góc trên) ── */
      if ((Wave.state === 'intermission' || Wave.state === 'countdown') && Wave.offers) {
        const midY = viewH / 2;
        ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#7df3ff';
        ctx.fillText('⚡ WAVE KẾ TIẾP — CHỌN 1 TRONG 3 (phím 1 / 2 / 3)', viewW / 2, midY - 84);

        const cw = 300, ch = 62, gap = 16;
        const total = Wave.offers.length * cw + (Wave.offers.length - 1) * gap;
        ctx.textAlign = 'left'; // chữ TRONG thẻ căn trái — căn giữa sẽ chĩa ra ngoài khung
        Wave.offers.forEach((o, i) => {
          const x = (viewW - total) / 2 + i * (cw + gap);
          const y = midY - 58;
          const hov = Input.mouse.x >= x && Input.mouse.x <= x + cw && Input.mouse.y >= y && Input.mouse.y <= y + ch;
          ctx.fillStyle = hov ? 'rgba(34,211,238,0.18)' : 'rgba(12,20,34,0.85)';
          ctx.fillRect(x, y, cw, ch);
          ctx.strokeStyle = hov ? '#22d3ee' : 'rgba(34,211,238,0.4)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, cw, ch);
          // ô phím
          ctx.fillStyle = '#22d3ee';
          ctx.fillRect(x + 10, y + 10, 22, 22);
          ctx.font = '700 15px Consolas, monospace';
          ctx.fillStyle = '#06222e';
          ctx.fillText(String(i + 1), x + 15, y + 14);
          // tên + mô tả
          ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
          ctx.fillStyle = '#ffe066';
          ctx.fillText(o.name, x + 42, y + 11);
          ctx.font = '400 12px "Segoe UI", system-ui, sans-serif';
          ctx.fillStyle = 'rgba(200,220,245,0.85)';
          ctx.fillText(o.desc, x + 42, y + 34);
        });
        if (Wave.timer <= 6) {
          ctx.textAlign = 'center';
          ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
          ctx.fillStyle = 'rgba(255,180,120,0.85)';
          ctx.fillText('Tự chọn ngẫu nhiên sau ' + Math.max(0, Math.ceil(Wave.timer - 2)) + 's', viewW / 2, midY + 16);
        }
      }

      ctx.textAlign = 'left';
    } else if (mode === 'dm') {
      const guest = window.Net && Net.mode === 'guest';
      if (Match.variant === 'ffa' || Match.variant === 'gungame') {
        /* 🎲 FFA / 🔫 GUN GAME — mọi người là kẻ địch */
        const target = Match.target();
        const my = Match.myScore();
        ctx.textAlign = 'center';
        ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#ffe066';
        if (Match.variant === 'gungame' && Match.ggLadder) {
          const lvl = (Match.ggLevels && Match.ggLevels[Match.playerTeam]) || 0;
          const w = Match.ggLadder[Math.min(lvl, Match.ggLadder.length - 1)];
          const done = lvl >= Match.ggLadder.length;
          ctx.fillText('🔫 ' + (done ? 'GATLING — SẮP VÔ ĐỊCH' : (w ? w.name : '')) +
            ' · CẤP ' + Math.min(lvl + 1, Match.ggLadder.length) + '/' + Match.ggLadder.length, viewW / 2, 10);
          ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
          ctx.fillStyle = 'rgba(160,200,240,0.85)';
          ctx.fillText('Hạ gục để LÊN CẤP · bạn có ' + my + ' kill', viewW / 2, 40);
        } else {
          ctx.fillText('🎲 FFA — ' + my + ' / ' + target + ' kill', viewW / 2, 10);
          ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
          ctx.fillStyle = 'rgba(160,200,240,0.85)';
          ctx.fillText('MỌI NGƯỜI là kẻ địch — ai đủ ' + target + ' kill trước là vô địch', viewW / 2, 40);
        }
        // BXH 3 người dẫn đầu (góc phải trên)
        const list = Match.board();
        ctx.textAlign = 'right';
        ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
        for (let i = 0; i < Math.min(3, list.length); i++) {
          const o = list[i];
          ctx.fillStyle = o.team === Match.playerTeam ? '#7ef27a' : o.color;
          ctx.fillText((i + 1) + '. ' + o.name + ' — ' + o.score, viewW - 16, 12 + i * 18);
        }
        ctx.textAlign = 'left';
      } else {
        // tỷ số 2 đội (giữa trên) — 🌐 mạng: mỗi máy nhìn từ góc ĐỘI MÌNH
        //   host (đội A): xanh lá trái · guest (đội B): đỏ trái
        const myScore = guest ? Match.scoreB : Match.scoreA;
        const enScore = guest ? Match.scoreA : Match.scoreB;
        const myCol = guest ? (window.A11y ? A11y.teamColor('B', '#f43f5e') : '#f43f5e')
          : (window.A11y ? A11y.teamColor('A', '#4ade80') : '#4ade80');
        const enCol = guest ? (window.A11y ? A11y.teamColor('A', '#4ade80') : '#4ade80')
          : (window.A11y ? A11y.teamColor('B', '#f43f5e') : '#f43f5e');
        ctx.textAlign = 'center';
        ctx.font = '700 26px Consolas, monospace';
        ctx.fillStyle = myCol;
        ctx.fillText(String(myScore), viewW / 2 - 60, 12);
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillText('—', viewW / 2, 12);
        ctx.fillStyle = enCol;
        ctx.fillText(String(enScore), viewW / 2 + 60, 12);
        ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = 'rgba(160,180,220,0.7)';
        ctx.fillText('ĐỘI BẠN (' + Config.DM.WIN_KILLS + ' kill thắng) — ĐỘI ĐỊCH', viewW / 2, 44);
        ctx.textAlign = 'left';
      }

      if (p.deadTimer > 0) {
        ctx.textAlign = 'center';
        ctx.font = '700 30px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = 'rgba(255,90,90,0.95)';
        ctx.fillText('BẠN ĐÃ GỤC — hồi sinh sau ' + Math.ceil(p.deadTimer) + 's', viewW / 2, viewH / 2 - 40);
        ctx.textAlign = 'left';
      }
    } else if (mode === 'bossrush' && window.BossRush) {
      /* ⏱️ BOSS RUSH — đồng hồ + tiến độ boss + kỷ lục */
      const br = BossRush;
      ctx.textAlign = 'center';
      ctx.font = '700 26px Consolas, monospace';
      ctx.fillStyle = '#ffe066';
      ctx.fillText(br.fmt(br.time), viewW / 2, 10);
      ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(160,200,240,0.85)';
      let sub;
      if (br.state === 'ready') sub = 'CHUẨN BỊ... ' + Math.ceil(br.readyT) + 's';
      else sub = '👑 BOSS ' + Math.min(br.idx + 1, br.total) + ' / ' + br.total;
      ctx.fillText(sub, viewW / 2, 42);
      const best = br.best();
      if (best != null) {
        ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = 'rgba(160,180,220,0.7)';
        ctx.fillText('🥇 Kỷ lục local: ' + br.fmt(best), viewW / 2, 62);
      }
      ctx.textAlign = 'left';
      if (p.deadTimer > 0 || p.hp <= 0) {
        ctx.textAlign = 'center';
        ctx.font = '700 30px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = 'rgba(255,90,90,0.95)';
        ctx.fillText('BẠN ĐÃ GỤC — hết lượt!', viewW / 2, viewH / 2 - 40);
        ctx.textAlign = 'left';
      }
    } else if (mode === 'cored' && window.CoreDefense) {
      /* 🛡️ GIỮ LÕI — đợt hiện tại + máu lõi + quái còn lại */
      const cd = CoreDefense;
      ctx.textAlign = 'center';
      ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#7df3ff';
      let t = '', sub = '';
      if (cd.state === 'countdown') {
        t = '🛡️ GIỮ LÕI — ĐỢT 1 SẮP TỚI';
        sub = Math.ceil(cd.timer) + 's · đặt gadget bằng ' + Input.boundKey('gadget');
      } else if (cd.state === 'active') {
        t = '🛡️ ĐỢT ' + cd.wave + ' / ' + cd.total;
        sub = 'Còn ' + cd.monstersLeft() + ' quái · Lõi ' + Math.ceil(cd.core ? cd.core.hp : 0) + ' HP';
      } else if (cd.state === 'gap') {
        t = '✅ DỌN SẠCH ĐỢT ' + cd.wave;
        sub = 'Đợt kế sau ' + Math.ceil(cd.timer) + 's — đặt lại gadget!';
      } else if (cd.state === 'won') {
        t = '🏆 LÕI AN TOÀN!';
        sub = 'Bạn đã giữ qua ' + cd.total + ' đợt';
      } else if (cd.state === 'lost') {
        t = '💥 LÕI ĐÃ VỠ';
        sub = 'Đợt ' + Math.max(1, cd.wave) + ' / ' + cd.total + ' — thử lại nhé!';
      }
      ctx.fillText(t, viewW / 2, 14);
      ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(160,200,240,0.85)';
      ctx.fillText(sub, viewW / 2, 42);
      ctx.textAlign = 'left';
      if (p.dead || p.hp <= 0) {
        const wait = Math.max(0, Config.CORED.PLAYER_RESPAWN - (p._cdRespawnT || 0));
        ctx.textAlign = 'center';
        ctx.font = '700 26px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = 'rgba(255,90,90,0.95)';
        ctx.fillText('BẠN ĐÃ GỤC — hồi sinh sau ' + Math.ceil(wait) + 's', viewW / 2, viewH / 2 - 40);
        ctx.textAlign = 'left';
      }
    } else if (mode === 'raid' && window.Raid) {
      /* 🐲 RAID BOSS — đồng hồ, trạng thái khiên/lõi, máu trùm */
      const r = Raid;
      ctx.textAlign = 'center';
      ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ff6b8a';
      let t = '🐲 RAID BOSS';
      if (r.state === 'active' || r.state === 'won' || r.state === 'lost') t += ' — ' + Raid.fmt(r.timer);
      ctx.fillText(t, viewW / 2, 14);
      let sub = '';
      if (r.state === 'countdown') sub = 'TRÙM THỨC GIẤC SAU ' + Math.ceil(r.countdown) + 's';
      else if (r.state === 'active') {
        if (r.coreOpen) sub = '💥 LÕI MỞ ' + r.coreT.toFixed(1) + 's — DỒN SÁT THƯƠNG!';
        else if (r.syncPending) sub = '🛡️ ĐỒNG BỘ KHIÊN — bắn sập khiên còn lại trong ' + r.syncT.toFixed(1) + 's';
        else sub = 'Bắn sập CẢ 2 khiên trong ' + Config.RAID.SYNC + 's để mở lõi';
        if (r.boss) sub += '   ·   Trùm ' + Math.ceil(r.boss.hp) + ' HP';
      } else if (r.state === 'won') sub = '🏆 HẠ GỤC! ' + Raid.fmt(r.timer);
      else if (r.state === 'lost') sub = '💀 CẢ ĐỘI ĐÃ GỤC';
      ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,190,205,0.9)';
      ctx.fillText(sub, viewW / 2, 42);
      if (p && (p.dead || p.hp <= 0) && r.state === 'active') {
        ctx.font = '700 24px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = 'rgba(255,90,90,0.95)';
        ctx.fillText('BẠN GỤC — hồi sinh sau ' + Math.ceil(Math.max(0, p.raidRespawnT || 0)) + 's' +
          (Player.list.length > 1 ? ' (đồng đội phải sống)' : ''),
          viewW / 2, viewH / 2 - 40);
      }
      ctx.textAlign = 'left';
    } else if (mode === 'practice') {
      /* 🎯 PHÒNG TẬP BẮN THỬ — tổng sát thương + số lần boss hồi máu */
      const S = (window.Practice && Practice.stats) || { dmg: 0, hits: 0, best: 0, heals: 0, downs: 0 };
      ctx.textAlign = 'center';
      ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#7df3ff';
      ctx.fillText('🎯 TRƯỜNG BẮN TẬP — THỬ MỌI LOẠI SÚNG', viewW / 2, 10);
      ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(200,230,255,0.9)';
      ctx.fillText('ĐẠN ∞ · Tổng sát thương ' + Math.round(S.dmg) +
        ' · Trúng ' + S.hits + ' · Đòn mạnh nhất ' + Math.round(S.best), viewW / 2, 40);
      ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(160,200,240,0.8)';
      ctx.fillText('Bù nhìn gục ' + S.downs + ' lần · Boss hồi máu ' + S.heals + ' lần · Cây tự mọc lại sau 2.2s',
        viewW / 2, 62);
      ctx.textAlign = 'left';
    }

    // hướng dẫn
    ctx.font = '400 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(180,195,225,0.6)';
    // gợi ý phím ĐỘNG theo bind hiện tại (đổi phím ở menu → chữ tự đổi theo)
    const K = (a) => Input.boundKey(a);
    const hint = K('pause') + ' pause · ' + K('guide') + ' đường ngắm · ' + K('prone') + ' nằm · ' + K('pickup') + ' lụm súng'
      + (mode === 'wave' ? ' · ' + K('buy') + ' cửa hàng' : '')
      + ' · ' + K('gadgetNext') + '/' + K('gadget') + ' gadget · ' + K('mute') + ' tắt tiếng';
    ctx.fillText(hint, 20, viewH - 96);

    drawGadgets(); // 🛠️ C3: thanh chọn gadget (X đổi · V đặt)

    if (toastTimer > 0) {
      ctx.font = '600 15px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(255,180,120,${Math.min(1, toastTimer).toFixed(2)})`;
      ctx.fillText(toastText, viewW / 2, 84);
      ctx.textAlign = 'left';
    }
  }

  /* 🛠️ C3: thanh chọn GADGET (X đổi · V đặt) — hiện ở mọi chế độ có người chơi */
  function drawGadgets() {
    if (!window.Gadgets) return;
    const p = Player.obj;
    if (!p || !p.gadgetCd) return;
    const ord = Gadgets.order();
    const cur = Gadgets.current(p);
    const bw = 62, gap = 6, bh = 40;
    const total = ord.length * bw + (ord.length - 1) * gap;
    const x0 = viewW - total - 18, y0 = viewH - 66;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ord.forEach((kind, i) => {
      const def = Gadgets.cfg(kind) || { name: '?', short: '' };
      const x = x0 + i * (bw + gap);
      const sel = cur && cur.kind === kind;
      const cd = (p.gadgetCd && p.gadgetCd[kind]) || 0;
      ctx.fillStyle = sel ? 'rgba(125,243,255,0.22)' : 'rgba(6,10,20,0.66)';
      ctx.fillRect(x, y0, bw, bh);
      ctx.strokeStyle = sel ? '#7df3ff' : 'rgba(125,243,255,0.22)';
      ctx.lineWidth = sel ? 2 : 1;
      ctx.strokeRect(x + 0.5, y0 + 0.5, bw - 1, bh - 1);
      ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = cd > 0 ? 'rgba(200,220,240,0.45)' : '#dffbff';
      ctx.fillText((def.name || '?').split(' ')[0], x + bw / 2, y0 + 3);
      ctx.font = '600 9px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = cd > 0 ? '#facc15' : 'rgba(180,220,240,0.8)';
      ctx.fillText(cd > 0 ? Math.ceil(cd) + 's' : (def.short || ''), x + bw / 2, y0 + 24);
    });
    ctx.restore();
  }

  /* ============ HÀNG SÚNG — thanh DOM NGỎI DƯỚI CANVAS ============
   * Không vẽ đè lên map nữa. Ô khóa hiện giá (wave — mua ở cửa hàng)
   * hoặc "tìm trên map" (deathmatch — lụm bằng G). Bấm chuột vào ô để đổi súng. */
  let wbarSlots = null, wbarInfo = null, wbarSig = '';

  function updateWeaponBar() {
    const p = Player.obj;
    if (!p) return;
    if (!wbarSlots) buildWeaponBar();

    // chỉ đụng DOM khi có gì đó thay đổi (đỡ reflow mỗi frame)
    let sig = p.wi + '|' + Math.ceil(p.reloading) + '|' + Math.ceil((p.grenCd || 0) * 10) + '|';
    // 🪝 móc câu + ⛽ nhiên liệu jetpack (C1) — đổi là cập nhật thanh
    sig += (p.grapState || 'idle') + ',' + Math.ceil((p.grapCd || 0) * 10) + ','
      + Math.ceil((p.jetFuel || 0) * 10) + ';';
    Weapons.list.forEach((w, i) => {
      const sp = p.spare ? p.spare[i] : Infinity;
      sig += (p.owned.has(w.id) ? 1 : 0) + ',' + p.mags[i] + ',' + (sp === Infinity ? '∞' : sp) + ';';
    });
    if (sig === wbarSig) return;
    wbarSig = sig;

    Weapons.list.forEach((w, i) => {
      const d = wbarSlots[i];
      const owned = p.owned.has(w.id);
      const active = i === p.wi;
      // 🔫 khẩu thứ 11+ (Gatling — mua ở 🏪 Market) không còn phím số → đánh dấu ★
      const num = i < 9 ? String(i + 1) : (i === 9 ? '0' : '★');
      d.className = 'wslot' + (active ? ' active' : '') + (owned ? '' : ' locked');
      if (owned) {
        const sp = p.spare ? p.spare[i] : Infinity;
        const ammoText = p.mags[i] + (sp === Infinity ? '/∞' : '+' + sp);
        d.innerHTML = '<span class="num">' + num + '</span>' +
          '<span class="nm">' + w.short + '</span>' +
          '<span class="ammo">' + ammoText + '</span>';
      } else if (mode === 'wave') {
        d.innerHTML = '<span class="num">' + num + '</span>' +
          '<span class="nm">🔒</span><span class="ammo">' + (w.marketOnly ? '🏪 C.Hàng' : w.price + '💰') + '</span>';
      } else if (mode === 'dm' && window.Match && Match.variant === 'gungame') {
        // 🔫 GUN GAME: chưa có khẩu này → hạ gục để LÊN CẤP (không lụm map)
        d.innerHTML = '<span class="num">' + num + '</span>' +
          '<span class="nm">🔒</span><span class="ammo">lên cấp</span>';
      } else {
        d.innerHTML = '<span class="num">' + num + '</span>' +
          '<span class="nm">🔒</span><span class="ammo">lụm trên map</span>';
      }
    });

    const cur = Weapons.list[p.wi];
    const curSp = p.spare ? p.spare[p.wi] : Infinity;
    wbarInfo.querySelector('.wname').textContent = cur.name;
    wbarInfo.querySelector('.wammo').textContent =
      p.reloading > 0 ? '⟳ NẠP...' :
      p.mags[p.wi] + ' / ' + (curSp === Infinity ? '∞' : curSp + ' dự trữ');
    // dòng BẮN PHỤ (alt-fire) — hiện khi đã mở ở nâng cấp cấp 3
    const altEl = wbarInfo.querySelector('.walt');
    if (window.GunUp && GunUp.altOpen(cur) && cur.alt) {
      const key = (window.Input && Input.boundKey) ? Input.boundKey('altfire') : 'E';
      altEl.textContent = '⓶ ALT [' + key + ']: ' + cur.alt.name;
      altEl.style.display = '';
    } else {
      altEl.textContent = '';
      altEl.style.display = 'none';
    }
    // dòng 💣 LỰU ĐẠN (Q) — hiện hồi chiêu, sẵn sàng thì sáng
    const grenEl = wbarInfo.querySelector('.wgren');
    const gkey = (window.Input && Input.boundKey) ? Input.boundKey('grenade') : 'Q';
    if (p.grenCd > 0) {
      grenEl.textContent = '💣 ' + p.grenCd.toFixed(1) + 's';
      grenEl.className = 'wgren wait';
    } else {
      grenEl.textContent = '💣 [' + gkey + '] SẴN SÀNG';
      grenEl.className = 'wgren ready';
    }
    // dòng 🪝 MÓC CÂU + ⛽ JETPACK (C1) — dây đang kéo thì sáng, nhiên liệu hiện %
    const grapEl = wbarInfo.querySelector('.wgrap');
    if (grapEl) {
      const fkey = (window.Input && Input.boundKey) ? Input.boundKey('grapple') : 'F';
      const JP = Config.JETPACK;
      const fuelPct = Math.round(100 * Math.max(0, Math.min(1, (p.jetFuel || 0) / JP.MAX_FUEL)));
      let s = '🪝 [' + fkey + '] ';
      if (p.grapState === 'pull') s += 'ĐANG KÉO';
      else if (p.grapState === 'fly') s += 'BẮN MÓC...';
      else if (p.grapCd > 0) s += p.grapCd.toFixed(1) + 's';
      else s += 'SẴN SÀNG';
      const cls = (p.grapState !== 'idle') ? 'ready' : (p.grapCd > 0 ? 'wait' : 'ready');
      grapEl.innerHTML = '<span class="' + cls + '">' + s + '</span>' +
        ' · ⛽ ' + fuelPct + '%' + (fuelPct <= 0 ? ' (chạm đất hồi)' : '');
    }
  }

  function buildWeaponBar() {
    const bar = document.getElementById('wbar');
    bar.innerHTML = '';
    wbarSlots = [];
    Weapons.list.forEach((w, i) => {
      const d = document.createElement('div');
      d.className = 'wslot';
      d.onclick = () => {
        const pl = Player.obj;
        if (pl && pl.hp > 0) {
          // 🌐 máy guest: bấm thanh súng = GỬI YÊU CẦU (host đổi hộ — view theo snapshot)
          if (window.Net && Net.mode === 'guest') Net.send({ t: 'wi', i });
          else Player.selectWeapon(pl, i);
        }
      };
      bar.appendChild(d);
      wbarSlots.push(d);
    });
    const info = document.createElement('div');
    info.className = 'winfo';
    info.innerHTML = '<div class="wname"></div><div class="wammo"></div><div class="walt"></div><div class="wgren"></div><div class="wgrap"></div>';
    bar.appendChild(info);
    wbarInfo = info;
  }

  function showToast(text) {
    toastText = text;
    toastTimer = 2.2;
  }
  window.showToast = showToast; // shop.js dùng chung

  /* ── Khởi động ── */
  if (window.Save) Save.migrate();          // 💾 đóng dấu phiên bản (khoá cũ giữ nguyên)
  if (window.Settings) Settings.load();     // ⚙️ âm lượng / hạt / rung / tự nạp
  Market.init();              // nạp ví vàng + trang bị đã lưu (🏪 Market)
  if (window.Meta) Meta.load();                   // 🌳 cây kỹ năng vĩnh viễn (ss_meta)
  if (window.Stats) Stats.load();                 // 📊 tổng thống kê dài hạn
  if (window.Achievements) {                      // 🏆 thành tựu đã mở
    Achievements.load();
    Achievements.syncGold();                      // đồng bộ mốc vàng từ ví
  }
  if (window.Cosmetics) Cosmetics.load();         // 🎨 đồ trang trí đã mua + đang mặc
  if (window.Dailies) Dailies.load();             // 🎯 3 nhiệm vụ của hôm nay
  if (window.Ghost) Ghost.init();                 // 👻 bóng ma kỷ lục (bật/tắt đã lưu)
  KeySettings.init();         // nạp phím đã đổi (⌨️ PHÍM CHỨC NĂNG)
  Nodes.init();               // 🗺️ bảng chọn đường roguelite (ẩn mặc định)
  if (window.Mobile) Mobile.init(); // 📱 chọn thiết bị (máy cảm ứng → tự bật mobile)
  if (window.PWA) PWA.init();       // 📲 nút toàn màn hình + rung máy + service worker
  if (window.Net) Net.onMsg = _netMsg; // 🌐 mạng LAN: bộ phân tin nhắn 2 máy
  viewW = _viewWanted();                    // 🪟 khung nhìn theo tỉ lệ cửa sổ hiện tại
  _applyCanvasSize();
  Level.load(Maps.deck, viewW);      // map nền cho menu (nới theo khung nhìn)
  Menu.init(window.Game);
  Menu.show('menu');
  // 🔌 F5 / mở lại trang khi đang là BẠN 2 → tự vào lại phòng cũ bằng token
  if (window.Net && Net.resume() && window.Menu && Menu._netPoll) Menu._netPoll();
  GameLoop.start(update, render);
})();
