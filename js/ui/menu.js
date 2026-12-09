/* =========================================================
 * MENU — giao diện DOM (menu chính, pause, game over, kết thúc trận)
 * Hiệu ứng CSS thuần (không phụ thuộc thư viện ngoài — chơi offline vẫn ổn);
 * muốn "xa xỉ" hơn sau này có thể cắm Anime.js v4 animate các panel này.
 * ========================================================= */
window.Menu = {
  /* 🗺️ MAP dùng chung cho SINH TỔN lẫn ĐẤU ĐỘI — chọn 1 phát, chế độ nào cũng xài */
  maps: ['deck', 'well', 'hangar', 'reactor', 'cargo', 'forest', 'colosseum'],
  mapIndex: 0,
  game: null, // API từ main.js: { startWave, startDM, startSolo, resume, toMenu, restartWave, restartDM }
  previewPhase: 0,

  init(game) {
    this.game = game;
    const $ = (id) => document.getElementById(id);
    this.el = {
      menu: $('menu'), pause: $('pause'), gameover: $('gameover'), matchend: $('matchend'), tips: $('tips'), market: $('market'), keys: $('keys'), net: $('net'), settings: $('settings'), mymaps: $('mymaps'), mapeditor: $('mapeditor'), setModal: $('setModal'), achievements: $('achievements'), training: $('training'), missions: $('missions'), meta: $('meta'), custom: $('custom'), endless: $('endless'),
      mapName: $('mapName'), records: $('records'), hatBtn: $('hatBtn'),
      goTitle: $('goTitle'), goStats: $('goStats'),
      meTitle: $('meTitle'), meStats: $('meStats'),
      netStatus: $('netStatus'), netStart: $('btnNetStart'),
    };

    // nút menu chính
    // 🗺️ map chọn 1 lần — SINH TỔN lẫn ĐẤU ĐỘI đều chơi trên map đang chọn
    $('btnWave').onclick = () => { AudioFX.click(); this.game.startWave(this.maps[this.mapIndex]); };
    // 💾 TIẾP TỤC trận SINH TỒN đang dở (chỉ hiện khi có checkpoint)
    $('btnContinue').onclick = () => { AudioFX.click(); this.game.continueWave(); };
    // 📅 THỬ THÁCH NGÀY — cùng seed mọi máy trong ngày
    $('btnDaily').onclick = () => { AudioFX.click(); this.game.startDaily(this.maps[this.mapIndex]); };
    // 🎛️ CHẠY TÙY CHỈNH — mở panel mutator + seed
    $('btnCustom').onclick = () => { AudioFX.click(); this.show('custom'); this._customRender(true); };
    $('btnCustomBack').onclick = () => { AudioFX.click(); this.show('menu'); };
    $('btnCustomStart').onclick = () => {
      AudioFX.click();
      if (!window.CustomRun) return;
      CustomRun.save(this._customForm());
      this.game.startCustom(this.maps[this.mapIndex]);
    };
    ['cusHp', 'cusSpeed'].forEach((id) => {
      if ($(id)) $(id).oninput = () => this._customRender();
    });
    ['cusNoGadget', 'cusBossEarly', 'cusPistol'].forEach((id) => {
      if ($(id)) $(id).onchange = () => this._customRender();
    });
    // 🧱 MAP VÔ TẬN — panel seed + checkpoint + kỷ lục phòng
    $('btnEndless').onclick = () => { AudioFX.click(); this.show('endless'); this._endlessRender(); };
    $('btnEndlessBack').onclick = () => { AudioFX.click(); this.show('menu'); };
    $('btnEndlessStart').onclick = () => {
      AudioFX.click();
      const el = document.getElementById('endSeed');
      this.game.startEndless(el ? el.value : '', false);
    };
    $('btnEndlessResume').onclick = () => { AudioFX.click(); this.game.startEndless(null, true); };
    // 🤖 ĐẤU ĐỘI: bấm = MỞ/ĐÓNG panel thiết lập (số người · điểm thắng) — vào trận ở nút ▶ VÀO TRẬN
    $('btnDM').onclick = () => {
      AudioFX.click();
      const setup = document.getElementById('dmSetup');
      setup.classList.toggle('hidden');
      const br = document.getElementById('brSetup');
      if (br && !setup.classList.contains('hidden')) br.classList.add('hidden'); // mở panel này thì đóng panel kia
      this._updateMapName(); // lần đầu mở phải có tên map đúng
    };
    $('btnDMStart').onclick = () => { AudioFX.click(); this.game.startDM(this.maps[this.mapIndex]); };
    // 🎯 1 vs NHIỀU: một mình bạn vs cả đội bot đỏ trên map Đấu Trường RỘNG
    $('btnSolo').onclick = () => { AudioFX.click(); this.game.startSolo(); };
    // 🎲 FFA — mọi người là kẻ địch
    $('btnFFA').onclick = () => { AudioFX.click(); this.game.startFFA(this.maps[this.mapIndex]); };
    // 🔫 GUN GAME — hạ gục để đôn khẩu
    $('btnGG').onclick = () => { AudioFX.click(); this.game.startGunGame(this.maps[this.mapIndex]); };
    // ⏱️ BOSS RUSH — mở panel bảng xếp hạng local rồi mới vào trận
    $('btnBossRush').onclick = () => {
      AudioFX.click();
      const setup = document.getElementById('brSetup');
      if (setup) setup.classList.toggle('hidden');
      const dm = document.getElementById('dmSetup');
      if (dm && setup && !setup.classList.contains('hidden')) dm.classList.add('hidden'); // đóng panel Đấu Đội
      if (window.BossRush) BossRush.renderBoard('brBoard');
    };
    $('btnBossRushStart').onclick = () => { AudioFX.click(); this.game.startBossRush(); };
    // 🛡️ GIỮ LÕI (C3) — bảo vệ lõi qua các đợt quái, đặt gadget để chặn
    $('btnCore').onclick = () => { AudioFX.click(); this.game.startCoreDefense(this.maps[this.mapIndex]); };
    // 🐲 RAID BOSS (tính năng 7) — 1 trùm, 2 khiên, 2 người; solo vẫn chơi được
    $('btnRaid').onclick = () => { AudioFX.click(); this.game.startRaid(); };
    $('btnNet').onclick = () => { AudioFX.click(); this.show('net'); };
    $('btnNetBack').onclick = () => {
      AudioFX.click();
      if (window.Net && Net.mode !== 'off' && !Net.peer) Net.off(); // chưa vào trận → huỷ phòng
      this.show('menu');
    };
    // 🌐 LAN: tạo phòng (máy chủ) / vào phòng (máy 2)
    $('btnNetHost').onclick = () => {
      AudioFX.ensure(); AudioFX.click();
      if (!window.Net) return;
      Net.host();
      this._netPoll();
    };
    $('btnNetJoin').onclick = () => {
      AudioFX.ensure(); AudioFX.click();
      if (!window.Net) return;
      const ip = $('netIP').value;
      const room = ($('netRoom') && $('netRoom').value) || '';
      if (Net.join(ip, room)) this._netPoll();
    };
    // 🔑 COPY mã phòng — gửi nhanh cho bạn qua chat
    $('btnNetCopy').onclick = () => {
      AudioFX.click();
      const code = (window.Net && Net.room) || '';
      if (!code) return;
      const done = () => window.showToast && showToast('📋 Đã copy mã phòng ' + code);
      if (window.navigator && window.navigator.clipboard && window.navigator.clipboard.writeText) {
        window.navigator.clipboard.writeText(code).then(done, () => window.showToast && showToast('🔑 Mã phòng: ' + code));
      } else window.showToast && showToast('🔑 Mã phòng: ' + code);
    };
    // máy chủ bấm SINH TỔN khi đã đủ 2 người — dùng đúng map đang chọn ở menu
    this.el.netStart.onclick = () => {
      AudioFX.click();
      if (window.Net && Net.mode === 'host' && Net.peer) this.game.startWave(this.maps[this.mapIndex]);
    };
    // ⚔️ máy chủ bấm ĐỐI ĐẦU khi đã đủ 2 người — mỗi đội 1 người thật + bot đi kèm
    $('btnNetDM').onclick = () => {
      AudioFX.click();
      if (window.Net && Net.mode === 'host' && Net.peer) this.game.startNetDM(this.maps[this.mapIndex]);
    };
    // 🛡️ máy chủ bấm GIỮ LÕI co-op khi đã đủ 2 người
    $('btnNetCore').onclick = () => {
      AudioFX.click();
      if (window.Net && Net.mode === 'host' && Net.peer) this.game.startCoreDefense(this.maps[this.mapIndex]);
    };
    $('btnMarket').onclick = () => { AudioFX.click(); Market.show(); };
    $('btnMarketBack').onclick = () => { AudioFX.click(); Market.hide(); this.show('menu'); };
    $('btnMeta').onclick = () => {
      AudioFX.click();
      const el = document.getElementById('metaMsg');
      if (el) el.textContent = '';
      this.show('meta');
      this._metaRender();
    };
    $('btnMetaBack').onclick = () => { AudioFX.click(); this.show('menu'); };
    $('btnMetaRespec').onclick = () => {
      AudioFX.click();
      if (!window.Meta) return;
      if (!window.confirm('Đổi hướng cây kỹ năng?\nHoàn lại 70% vàng đã tiêu, mọi cấp về 0.')) return;
      const back = Meta.respec();
      if (window.showToast) window.showToast('↩️ Hoàn ' + back + ' 💰');
      this._metaRender();
    };
    // 🏆 THÀNH TỰU & THỐNG KÊ — tiến độ từng mốc + số liệu tổng hợp
    $('btnAchievements').onclick = () => {
      AudioFX.click();
      if (window.Achievements) Achievements.render();
      this.show('achievements');
    };
    $('btnAchBack').onclick = () => { AudioFX.click(); this.show('menu'); };
    // 🎯 NHIỆM VỤ NGÀY — 3 nhiệm vụ, xong nhận vàng
    $('btnMissions').onclick = () => {
      AudioFX.click();
      if (window.Dailies) { Dailies.load(); Dailies.render(); }
      this.show('missions');
    };
    $('btnMissionsBack').onclick = () => { AudioFX.click(); this.show('menu'); };
    $('btnTips').onclick = () => { AudioFX.click(); this.show('tips'); };
    // 🎯 PHÒNG TẬP — vào map bắn thử từ bảng DPS (bia vòng · bù nhìn · boss tự hồi máu · đạn ∞)
    $('btnTrainPlay').onclick = () => { AudioFX.click(); this.game.startPractice(); };
    // 🎯 PHÒNG TẬP · DPS — đo mọi súng rồi hiện bảng
    $('btnTraining').onclick = () => { AudioFX.click(); this.show('training'); this.trainingRender(); };
    $('btnTrainRun').onclick = () => { AudioFX.click(); this.trainingRender(); };
    $('btnTrainBack').onclick = () => { AudioFX.click(); this.show('menu'); };
    // 👻 C6 — bật/tắt bóng ma + chia sẻ/nhập mã với bạn bè
    $('btnGhost').onclick = () => {
      AudioFX.click();
      if (!window.Ghost) return;
      const on = Ghost.toggle();
      this._refreshGhost();
      if (window.showToast) {
        window.showToast(on
          ? '👻 Bóng ma BẬT — trận SINH TỒN sẽ ghi đường đi tốt nhất để đua lại'
          : '👻 Bóng ma TẮT — không ghi, không vẽ bóng ma');
      }
    };
    $('btnGhostExport').onclick = () => {
      AudioFX.click();
      if (!window.Ghost) return;
      const code = Ghost.shareCode(this.maps[this.mapIndex]);
      if (!code) {
        if (window.showToast) window.showToast('❌ Map này chưa có bóng ma — chơi 1 trận SINH TỒN trước đã');
        return;
      }
      const done = () => { if (window.showToast) window.showToast('📤 Đã copy mã bóng ma — gửi cho bạn bè!'); };
      const fallback = () => {
        if (window.prompt) window.prompt('📤 MÃ BÓNG MA — bấm Ctrl+C để copy:', code);
      };
      try {
        if (window.navigator && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).then(done, fallback);
        } else fallback();
      } catch (e) { fallback(); }
    };
    $('btnGhostImport').onclick = () => {
      AudioFX.click();
      if (!window.Ghost) return;
      const code = window.prompt ? window.prompt('📥 Dán mã bóng ma (SSG1:...) bạn bè gửi:') : null;
      if (!code) return;
      const r = Ghost.importShare(code);
      if (window.showToast) window.showToast(r.msg);
      this._refreshGhost();
    };
    $('btnTipsBack').onclick = () => { AudioFX.click(); this.show('menu'); };
    // ⚙️ CÀI ĐẶT — mỗi mục 1 DÒNG, bấm mở hộp thoại riêng (✔ OK lưu · ✖ HUỶ bỏ)
    $('btnSettings').onclick = () => { AudioFX.click(); this.show('settings'); this._setRefresh(); };
    $('btnSettingsBack').onclick = () => { AudioFX.click(); this.show('menu'); };
    $('btnKeysOpen').onclick = () => { AudioFX.click(); this.show('keys'); };
    // 🎮 THIẾT BỊ? không — đây là 🤖 BOT ĐỒNG ĐỘI: bật/tắt trực tiếp
    if ($('setCompRow')) $('setCompRow').onclick = () => {
      AudioFX.click();
      if (!window.Companion) return;
      const on = Companion.toggle();
      if (window.showToast) {
        showToast(on ? '🤖 Bot đồng đội BẬT — vào SINH TỒN sẽ có bạn đồng hành'
          : '🤖 Bot đồng đội TẮT');
      }
      this._setRefresh();
    };
    // ⚡ THẦN KỸ — bấm để xoay vòng 3 chiêu (lưu ss_ult)
    if ($('setUltRow')) $('setUltRow').onclick = () => {
      AudioFX.click();
      if (window.Ultimate) {
        const id = Ultimate.cycle();
        const d = Ultimate.def(id);
        if (window.showToast) window.showToast('⚡ Thần kỹ: ' + d.icon + ' ' + d.name);
      }
      this._setRefresh();
    };
    // 🗺️ BẢN ĐỒ CỦA TÔI — tải map mẫu / nhập map tự thiết kế
    $('btnMaps').onclick = () => { AudioFX.click(); this.show('mymaps'); this._myMapRender(); };
    $('btnMapsBack').onclick = () => { AudioFX.click(); this.show('menu'); };
    // 🛠️ mở trình thiết kế map ngay trong game
    $('btnMapEditor').onclick = () => {
      AudioFX.click();
      if (window.MapEditor) MapEditor.open(null, true);
    };
    $('btnMapEditCurrent').onclick = () => {
      AudioFX.click();
      if (window.MapEditor) MapEditor.open(this.maps[this.mapIndex]);
    };
    $('mapPrev').onclick = () => { this.mapIndex = (this.mapIndex + this.maps.length - 1) % this.maps.length; this._updateMapName(); AudioFX.click(); };
    $('mapNext').onclick = () => { this.mapIndex = (this.mapIndex + 1) % this.maps.length; this._updateMapName(); AudioFX.click(); };

    // ── tuỳ chọn ĐẤU ĐỘI (dùng chung cho chơi đơn lẫn ĐỐI ĐẦU qua mạng):
    // số người/đội (1-10) + điểm thắng (5-100, bước 5) — áp dụng cho trận tiếp theo
    const dmSizeRender = () => { $('dmSizeLabel').textContent = '👥 ' + Config.DM.TEAM_SIZE + ' người/đội'; };
    $('dmSizeMinus').onclick = () => { Config.DM.TEAM_SIZE = Math.max(1, Config.DM.TEAM_SIZE - 1); dmSizeRender(); AudioFX.click(); };
    $('dmSizePlus').onclick = () => { Config.DM.TEAM_SIZE = Math.min(10, Config.DM.TEAM_SIZE + 1); dmSizeRender(); AudioFX.click(); };
    const dmKillsRender = () => { $('dmKillsLabel').textContent = '🏁 ' + Config.DM.WIN_KILLS + ' kill thắng'; };
    $('dmKillsMinus').onclick = () => { Config.DM.WIN_KILLS = Math.max(5, Config.DM.WIN_KILLS - 5); dmKillsRender(); AudioFX.click(); };
    $('dmKillsPlus').onclick = () => { Config.DM.WIN_KILLS = Math.min(100, Config.DM.WIN_KILLS + 5); dmKillsRender(); AudioFX.click(); };
    dmSizeRender();
    dmKillsRender();

    // pause
    $('btnResume').onclick = () => { AudioFX.click(); this.game.resume(); };
    $('btnQuit').onclick = () => { AudioFX.click(); this.game.toMenu(); };

    // game over
    $('btnRetryWave').onclick = () => {
      AudioFX.click();
      // 🧱 vô tận: chết → vào lại CHECKPOINT gần nhất (mỗi 5 phòng)
      if (window.Game && Game._endlessMode && window.Endless) this.game.startEndless(Endless.seed, true);
      // 🎛️ đang chơi custom → chạy lại đúng mutator/seed vừa rồi
      else if (window.Game && Game._customRun && window.CustomRun) this.game.startCustom(Game._waveMap);
      else this.game.startWave();
    };
    $('btnGoMenu1').onclick = () => { AudioFX.click(); this.game.toMenu(); };

    // kết thúc trận
    $('btnRematch').onclick = () => {
      AudioFX.click();
      // ⏱️ vừa chơi BOSS RUSH → ĐẤU LẠI = chạy lại từ boss 1
      if (this.game._bossRush) {
        this.game.startBossRush();
      // 🔫 vừa chơi GUN GAME → ĐẤU LẠI = vào lại gun game
      } else if (this.game._ggMode) {
        this.game.startGunGame(this.maps[this.mapIndex]);
      // 🎲 vừa chơi FFA → ĐẤU LẠI = vào lại FFA
      } else if (this.game._ffaMode) {
        this.game.startFFA(this.maps[this.mapIndex]);
      // 🎯 1 vs NHIỀU: vừa chơi solo → ĐẤU LẠI = dựng lại trận solo (map Đấu Trường)
      } else if (this.game._soloMode) {
        this.game.startSolo();
      // 🛡️ GIỮ LÕI: vừa chơi core-defense → ĐẤU LẠI = vào lại đúng map đó
      } else if (this.game._coreMode) {
        this.game.startCoreDefense(this.game._coreMap);
      // 🐲 RAID BOSS: vừa chơi raid → ĐẤU LẠI = vào lại hang ổ
      } else if (this.game._raidMode) {
        this.game.startRaid();
      // 🧱 VÔ TẬN: vừa chơi vô tận → vào lại checkpoint gần nhất
      } else if (this.game._endlessMode && window.Endless) {
        this.game.startEndless(Endless.seed, true);
      // 🌐 mạng: vừa chơi ĐỐI ĐẦU LAN → ĐẤU LẠI = dựng lại trận MẠNG cùng map
      //   (máy guest nhận 'start-dm' mới → tự nhảy vào trận, không cần tạo phòng lại)
      } else if (window.Net && Net.mode === 'host' && Net.peer && this.game._netDMMap) {
        this.game.startNetDM(this.game._netDMMap);
      } else {
        this.game.startDM(this.maps[this.mapIndex]);
      }
    };
    $('btnGoMenu2').onclick = () => { AudioFX.click(); this.game.toMenu(); };

    // ── 👕 Trang phục — chấm màu + mũ (chỉ LƯU khi bấm ✔ OK trong hộp thoại) ──
    // khôi phục tuỳ chọn đã lưu
    const savedColor = Save.get('ss_color', null);
    if (savedColor && Config.TEAM_COLORS.includes(savedColor)) Config.PLAYER.COLOR = savedColor;
    const savedHat = Save.get('ss_hat', null);
    if (savedHat && Config.HATS.includes(savedHat)) Config.PLAYER.HAT = savedHat;

    const dots = $('colorDots');
    const dotEls = [];
    Config.TEAM_COLORS.forEach((col) => {
      const d = document.createElement('div');
      d.className = 'dot';
      d.style.background = col;
      d.onclick = () => {
        Config.PLAYER.COLOR = col;
        AudioFX.click();
        renderLook();
        this._lookPreview();
      };
      dots.appendChild(d);
      dotEls.push(d);
    });
    const renderLook = () => {
      dotEls.forEach((d, i) => d.classList.toggle('active', Config.TEAM_COLORS[i] === Config.PLAYER.COLOR));
      this.el.hatBtn.textContent = '🎩 Mũ: ' + Config.PLAYER.HAT;
    };
    this.el.hatBtn.onclick = () => {
      const hats = Config.HATS;
      Config.PLAYER.HAT = hats[(hats.indexOf(Config.PLAYER.HAT) + 1) % hats.length];
      AudioFX.click();
      renderLook();
      this._lookPreview();
    };
    renderLook();

    // ── 🎯 ĐƯỜNG NGẮM (⚙️ Cài Đặt) — khôi phục 'ss_aim'; chỉ LƯU khi bấm OK ──
    try {
      const saved = Save.getJSON('ss_aim', null);
      if (saved) Object.assign(Config.AIM, saved);
    } catch (e) { /* hỏng file lưu thì dùng mặc định */ }
    const aim = Config.AIM;
    const aimW = $('aimWidth'), aimA = $('aimAlpha'), aimC = $('aimColor'), aimD = $('aimDash');
    const aimWl = $('aimWidthLabel'), aimAl = $('aimAlphaLabel');
    const syncAim = () => {
      aimW.value = aim.WIDTH;
      aimA.value = Math.round(aim.ALPHA * 100);
      aimC.value = aim.COLOR;
      aimD.value = String(aim.DASH);
      aimWl.textContent = aim.WIDTH + 'px';
      aimAl.textContent = Math.round(aim.ALPHA * 100) + '%';
    };
    syncAim();
    aimW.oninput = () => { aim.WIDTH = +aimW.value; aimWl.textContent = aim.WIDTH + 'px'; this._drawAimPreview(); };
    aimA.oninput = () => { aim.ALPHA = +aimA.value / 100; aimAl.textContent = aimA.value + '%'; this._drawAimPreview(); };
    aimC.oninput = () => { aim.COLOR = aimC.value; this._drawAimPreview(); };
    aimD.onchange = () => { aim.DASH = aimD.value; AudioFX.click(); this._drawAimPreview(); };

    // ── 📱 THIẾT BỊ (🖥️ PC / 📱 Mobile) — đổi chế độ điều khiển, lưu 'ss_device' ──
    // Mobile.init() đã tự chọn theo thiết bị; 2 nút này cho đổi tay bất cứ lúc nào
    const devRender = () => {
      const mob = !!(window.Mobile && Mobile.enabled);
      $('devPC').classList.toggle('active', !mob);
      $('devMobile').classList.toggle('active', mob);
      const cur = $('devCur');
      if (cur) cur.textContent = mob ? '📱 MOBILE' : '🖥️ MÁY TÍNH';
    };
    $('devPC').onclick = () => { AudioFX.click(); if (window.Mobile) Mobile.setEnabled(false); devRender(); };
    $('devMobile').onclick = () => {
      AudioFX.click();
      if (window.Mobile) {
        Mobile.setEnabled(true);
        if (window.showToast) window.showToast('📱 Chế độ MOBILE — nút cảm ứng trên màn hình');
      }
      devRender();
    };
    devRender();

    // ── 🤖 ĐỘ CHÍNH XÁC CỦA NPC (DỄ 50% · VỪA 75% · KHÓ 90% · SIÊU KHÓ 100%) ──
    // lưu 'ss_aiLv'; bot đọc Config.AI.accuracy() khi ngắm bắn (bot.js)
    let aiRender = () => {};
    if (window.Config && Config.AI) {
      Config.AI.load();
      const aiIds = ['aiEasy', 'aiNormal', 'aiHard', 'aiInsane'];
      aiRender = () => {
        aiIds.forEach((id, i) => $(id).classList.toggle('active', i === Config.AI.LEVEL));
        const lv = Config.AI.LEVELS[Config.AI.LEVEL] || Config.AI.LEVELS[1];
        const note = $('aiNote');
        if (note) note.textContent = 'NPC sẽ bắn trúng khoảng ' + Math.round(lv.acc * 100) +
          '% phát — ' + lv.desc + '.';
      };
      aiIds.forEach((id, i) => {
        $(id).onclick = () => {
          Config.AI.LEVEL = i;
          aiRender();
          AudioFX.click();
        };
      });
      aiRender();
    }

    /* ═══ HỘP THOẠI CÀI ĐẶT — mỗi mục 1 dòng, ✔ OK lưu · ✖ HUỶ trả lại như cũ ═══
     * Khi mở: chụp lại giá trị hiện tại. Slider/nút trong hộp thoại đổi TRỰC TIẾP
     * Config (để thấy ngay hiệu ứng) nhưng KHÔNG ghi localStorage — chỉ khi OK mới
     * lưu; HUỶ/ESC thì khôi phục ảnh chụp. */
    const setModal = $('setModal');
    const panes = { aim: 'paneAim', look: 'paneLook', ai: 'paneAi', device: 'paneDevice', juice: 'paneJuice', a11y: 'paneA11y', pace: 'panePace' };
    const titles = {
      aim: '🎯 ĐƯỜNG NGẮM BẮN',
      look: '👕 TRANG PHỤC',
      ai: '🤖 ĐỘ CHÍNH XÁC CỦA NPC',
      device: '📱 THIẾT BỊ ĐIỀU KHIỂN',
      juice: '🔊 ÂM THANH & HIỆU ỨNG',
      a11y: '♿ TRỢ NĂNG',
      pace: '🐢 NHỊP ĐỘ GAME',
    };
    let paneNow = null, snap = null;
    const openPane = (pane) => {
      snap = {
        aim: { WIDTH: aim.WIDTH, ALPHA: aim.ALPHA, COLOR: aim.COLOR, DASH: aim.DASH },
        color: Config.PLAYER.COLOR,
        hat: Config.PLAYER.HAT,
        ai: (window.Config && Config.AI) ? Config.AI.LEVEL : 1,
        mobile: !!(window.Mobile && Mobile.enabled),
        settings: window.Settings ? Object.assign({}, Settings.v) : null,
      };
      paneNow = pane;
      const tt = $('setModalTitle');
      if (tt) tt.textContent = titles[pane] || 'Cài đặt';
      Object.keys(panes).forEach((k) => {
        const el2 = $(panes[k]);
        if (el2 && el2.classList) el2.classList.toggle('hidden', k !== pane);
      });
      setModal.classList.remove('hidden');
      if (pane === 'aim') { syncAim(); this._drawAimPreview(); }
      else if (pane === 'look') { renderLook(); this._lookPreview(); }
      else if (pane === 'ai') aiRender();
      else if (pane === 'device') devRender();
      else if (pane === 'juice') juiceRender();
      else if (pane === 'a11y') a11yRender();
      else if (pane === 'pace') paceRender();
    };
    const closePane = () => { setModal.classList.add('hidden'); paneNow = null; };
    const applyPane = () => {
      if (paneNow === 'aim') {
        Save.setJSON('ss_aim', {
          WIDTH: aim.WIDTH, ALPHA: aim.ALPHA, COLOR: aim.COLOR, DASH: aim.DASH,
        });
      } else if (paneNow === 'look') {
        Save.set('ss_color', Config.PLAYER.COLOR);
        Save.set('ss_hat', Config.PLAYER.HAT);
      } else if (paneNow === 'ai' && window.Config && Config.AI) {
        Config.AI.save();
        const lv = Config.AI.LEVELS[Config.AI.LEVEL] || Config.AI.LEVELS[1];
        if (window.showToast) window.showToast('🤖 NPC bắn trúng ~' + Math.round(lv.acc * 100) + '% — ' + lv.desc);
      } else if (paneNow === 'juice' && window.Settings) {
        Settings.save(); // giá trị đã áp dụng trực tiếp lúc kéo slider — OK chỉ ghi lại
      } else if (paneNow === 'a11y' && window.Settings) {
        Settings.save(); // cỡ HUD / màu / aim assist đã áp dụng ngay — OK ghi lại
      } else if (paneNow === 'pace' && window.Settings) {
        Settings.save(); // mức nhịp độ đã áp dụng ngay lúc bấm — OK chỉ ghi lại
      }
      this._setRefresh();
      closePane();
    };
    const cancelPane = () => {
      if (snap) {
        if (paneNow === 'aim') {
          Object.assign(aim, snap.aim);
          syncAim();
          this._drawAimPreview();
        } else if (paneNow === 'look') {
          Config.PLAYER.COLOR = snap.color;
          Config.PLAYER.HAT = snap.hat;
          renderLook();
          this._lookPreview();
        } else if (paneNow === 'ai' && window.Config && Config.AI) {
          Config.AI.LEVEL = snap.ai;
          aiRender();
        } else if (paneNow === 'device' && window.Mobile) {
          Mobile.setEnabled(snap.mobile);
          devRender();
        } else if (paneNow === 'juice' && window.Settings && snap.settings) {
          Object.assign(Settings.v, snap.settings);
          Settings.apply();
          juiceRender();
        } else if (paneNow === 'a11y' && window.Settings && snap.settings) {
          Object.assign(Settings.v, snap.settings);
          Settings.apply();
          a11yRender();
        } else if (paneNow === 'pace' && window.Settings && snap.settings) {
          Object.assign(Settings.v, snap.settings);
          Settings.apply();
          paceRender();
        }
      }
      this._setRefresh();
      closePane();
    };
    $('setAimRow').onclick = () => { AudioFX.click(); openPane('aim'); };
    $('setLookRow').onclick = () => { AudioFX.click(); openPane('look'); };
    $('setAiRow').onclick = () => { AudioFX.click(); openPane('ai'); };
    $('setDeviceRow').onclick = () => { AudioFX.click(); openPane('device'); };
    $('setJuiceRow').onclick = () => { AudioFX.click(); openPane('juice'); };
    $('setA11yRow').onclick = () => { AudioFX.click(); openPane('a11y'); };
    $('setPaceRow').onclick = () => { AudioFX.click(); openPane('pace'); };
    $('btnSetOK').onclick = () => { AudioFX.click(); applyPane(); };
    $('btnSetCancel').onclick = () => { AudioFX.click(); cancelPane(); };
    if (setModal && setModal.addEventListener) {
      setModal.addEventListener('click', (e) => { if (e.target === setModal) cancelPane(); });
    }
    // ESC = HUỶ hộp thoại (chặn ở pha capture để main.js không mở pause/menu)
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && setModal && !setModal.classList.contains('hidden')) {
        e.preventDefault();
        e.stopPropagation();
        cancelPane();
      }
    }, true);

    /* ═══ 🗺️ BẢN ĐỒ CỦA TÔI — map tự thiết kế (JSON) ═══ */
    // thông báo ngay trong màn (toast vẽ trên canvas bị màn phủ che)
    const setMapMsg = (txt, bad) => {
      const el = $('mapMsg');
      if (!el) return;
      el.textContent = txt || '';
      el.style.color = bad ? '#f43f5e' : '#4ade80';
    };
    if (window.MapEdit) {
      MapEdit.loadAll();
      for (const m of MapEdit.list) if (!this.maps.includes(m.id)) this.maps.push(m.id);
    }
    $('btnMapTemplate').onclick = () => {
      AudioFX.click();
      if (!window.MapEdit) return;
      const ok = MapEdit.download(MapEdit.template(), 'stickstrike-map-mau.json');
      setMapMsg(ok ? '⬇️ Đã tải map mẫu — mở bằng Notepad / VS Code, sửa lưới rồi bấm NHẬP MAP'
        : '❌ Trình duyệt chặn tải file — thử lại nhé', !ok);
      if (window.showToast) {
        window.showToast(ok ? '⬇️ Đã tải map mẫu — mở bằng Notepad / VS Code để sửa'
          : '❌ Trình duyệt chặn tải file — thử lại nhé');
      }
    };
    $('btnMapExport').onclick = () => {
      AudioFX.click();
      if (!window.MapEdit) return;
      const id = this.maps[this.mapIndex];
      const obj = MapEdit.exportCurrent(id);
      if (!obj) {
        setMapMsg('❌ Map này không xuất được', true);
        return;
      }
      const ok = MapEdit.download(obj, 'stickstrike-' + id + '.json');
      setMapMsg(ok ? '📤 Đã tải map "' + obj.name + '"' : '❌ Trình duyệt chặn tải file', !ok);
      if (window.showToast) window.showToast(ok ? '📤 Đã tải map "' + obj.name + '"' : '❌ Trình duyệt chặn tải file');
    };
    $('btnMapImport').onclick = () => {
      AudioFX.click();
      const f = $('mapFile');
      if (!f) return;
      f.value = '';
      f.click();
    };
    $('mapFile').onchange = (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file || !window.MapEdit) return;
      const rd = new FileReader();
      rd.onload = () => {
        const r = MapEdit.importText(String(rd.result));
        if (!r.ok) {
          setMapMsg('❌ ' + r.error, true);
          return;
        }
        this._myMapRender();
        setMapMsg('✅ Đã nhập map "' + r.def.name + '" — đã chọn sẵn, bấm ‹ Về menu rồi vào trận');
        if (window.showToast) window.showToast('✅ Đã nhập map "' + r.def.name + '" — chọn sẵn trong menu');
      };
      rd.onerror = () => setMapMsg('❌ Không đọc được file', true);
      rd.readAsText(file);
    };
    // ── 🔊 ÂM THANH & HIỆU ỨNG — slider đổi TRỰC TIẾP (nghe thấy ngay),
    //    chỉ ghi localStorage khi bấm ✔ OK; ✖ HUỶ trả lại ảnh chụp lúc mở.
    let juiceRender = () => {};
    if (window.Settings) {
      Settings.load();
      const S = Settings.v;
      const bindRange = (id, labelId, key, pct) => {
        const el = $(id), lb = $(labelId);
        if (!el) return;
        const fmt = (v) => Math.round(v * 100) + '%';
        el.value = Math.round(S[key] * 100);
        if (lb) lb.textContent = fmt(S[key]);
        el.oninput = () => {
          S[key] = (+el.value) / 100;
          if (lb) lb.textContent = fmt(S[key]);
          Settings.apply();
        };
      };
      bindRange('optMaster', 'optMasterLabel', 'master');
      bindRange('optMusic', 'optMusicLabel', 'music');
      bindRange('optSfx', 'optSfxLabel', 'sfx');
      bindRange('optParticle', 'optParticleLabel', 'particles');
      bindRange('optHaptic', 'optHapticLabel', 'haptic');

      const bindPick = (ids, key, toVal) => {
        ids.forEach((id, i) => {
          const b = $(id);
          if (!b) return;
          b.onclick = () => {
            AudioFX.click();
            S[key] = toVal(i);
            Settings.apply();
            juiceRender();
          };
        });
      };
      bindPick(['optShake0', 'optShake1', 'optShake2'], 'shake', (i) => i * 0.5); // TẮT / NHẸ / MẠNH
      bindPick(['optDmg0', 'optDmg1'], 'dmgNum', (i) => i);
      bindPick(['optAuto0', 'optAuto1'], 'autoReload', (i) => i);
      bindPick(['optPause0', 'optPause1'], 'pauseHidden', (i) => i);

      juiceRender = () => {
        const set = (id, on) => { const b = $(id); if (b) b.classList.toggle('active', !!on); };
        set('optShake0', S.shake === 0); set('optShake1', S.shake === 0.5); set('optShake2', S.shake >= 1);
        set('optDmg0', !S.dmgNum); set('optDmg1', !!S.dmgNum);
        set('optAuto0', !S.autoReload); set('optAuto1', !!S.autoReload);
        set('optPause0', !S.pauseHidden); set('optPause1', !!S.pauseHidden);
        // đồng bộ lại thanh trượt (sau khi HUỶ hoặc mở lại hộp thoại)
        const sync = (id, labelId, key) => {
          const el = $(id), lb = $(labelId);
          if (el) el.value = Math.round(S[key] * 100);
          if (lb) lb.textContent = Math.round(S[key] * 100) + '%';
        };
        sync('optMaster', 'optMasterLabel', 'master');
        sync('optMusic', 'optMusicLabel', 'music');
        sync('optSfx', 'optSfxLabel', 'sfx');
        sync('optParticle', 'optParticleLabel', 'particles');
        sync('optHaptic', 'optHapticLabel', 'haptic');
      };
      juiceRender();
    }

    /* ── ♿ TRỢ NĂNG — cỡ HUD · bảng màu mù màu · aim assist (áp dụng ngay,
     *    chỉ ghi localStorage khi bấm ✔ OK). ── */
    const A11Y_HUD = [0.8, 1, 1.25, 1.5];
    let a11yRender = () => {};
    if (window.Settings) {
      const S = Settings.v;
      A11Y_HUD.forEach((val, i) => {
        const b = $('a11yHud' + i);
        if (b) b.onclick = () => { S.hudScale = val; Settings.apply(); AudioFX.click(); a11yRender(); };
      });
      [0, 1].forEach((v) => {
        const b = $('a11yCb' + v);
        if (b) b.onclick = () => { S.colorblind = v; Settings.apply(); AudioFX.click(); a11yRender(); };
      });
      [0, 1, 2].forEach((v) => {
        const b = $('a11yAa' + v);
        if (b) b.onclick = () => { S.aimAssist = v; Settings.apply(); AudioFX.click(); a11yRender(); };
      });
      a11yRender = () => {
        const hs = A11Y_HUD.indexOf(Number(S.hudScale)) !== -1 ? A11Y_HUD.indexOf(Number(S.hudScale)) : 1;
        A11Y_HUD.forEach((_, i) => {
          const b = $('a11yHud' + i);
          if (b) b.classList.toggle('active', i === hs);
        });
        [0, 1].forEach((v) => {
          const b = $('a11yCb' + v);
          if (b) b.classList.toggle('active', (S.colorblind ? 1 : 0) === v);
        });
        const aa = [0, 1, 2].indexOf(parseInt(S.aimAssist, 10)) !== -1 ? parseInt(S.aimAssist, 10) : 1;
        [0, 1, 2].forEach((v) => {
          const b = $('a11yAa' + v);
          if (b) b.classList.toggle('active', v === aa);
        });
        const note = $('a11yNote');
        if (note) {
          note.textContent = 'Đang dùng: HUD ' + Math.round(A11Y_HUD[hs] * 100) + '% · màu ' +
            (S.colorblind ? 'MÙ MÀU (xanh dương/cam)' : 'GỐC') + ' · aim assist ' +
            ['TẮT', 'NHẸ', 'MẠNH'][aa] + '.';
        }
      };
      a11yRender();
    }

    /* ── 🐢 NHỊP ĐỘ GAME — 5 mức, đổi là áp dụng NGAY (bấm nghe tiếng mẫu để
     *    cảm nhận độ dài co giãn), chỉ ghi localStorage khi bấm ✔ OK. ── */
    const PACE_STEPS = [0.6, 0.75, 0.85, 1, 1.2];
    const PACE_NAMES = ['RẤT CHẬM', 'CHẬM', 'CHẬM NHẸ', 'BÌNH THƯỜNG', 'NHANH'];
    const paceScaleNow = () => {
      const i = PACE_STEPS.findIndex((v) => Math.abs(v - (Settings.v.pace || 1)) < 0.001);
      return i === -1 ? 2 : i; // không khớp mức nào → coi như CHẬM NHẸ
    };
    let paceRender = () => {};
    if (window.Settings) {
      const S = Settings.v;
      PACE_STEPS.forEach((val, i) => {
        const b = $('pace' + i);
        if (!b) return;
        b.onclick = () => {
          S.pace = val;
          Settings.apply();
          AudioFX.click();
          paceRender();
        };
      });
      paceRender = () => {
        const cur = paceScaleNow();
        PACE_STEPS.forEach((_, i) => {
          const b = $('pace' + i);
          if (b) b.classList.toggle('active', i === cur);
        });
        const note = $('paceNote');
        if (note) {
          note.textContent = 'Đang dùng: ' + PACE_NAMES[cur] + ' (×' + PACE_STEPS[cur].toFixed(2) +
            ') — mọi thứ chạy ' + Math.round(PACE_STEPS[cur] * 100) + '% tốc độ bình thường.';
        }
      };
      paceRender();
    }

    /* ═══ 💾 DỮ LIỆU & SAVE — xuất / nhập / xoá tiến trình ═══ */
    const saveMsg = (txt, bad) => {
      const el = $('saveMsg');
      if (!el) return;
      el.textContent = txt || '';
      el.style.color = bad ? '#f43f5e' : '#4ade80';
    };
    if (window.Save) {
      $('btnSaveExport').onclick = () => {
        AudioFX.click();
        try {
          const blob = new Blob([Save.export()], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'stickstrike-save-' + new Date().toISOString().slice(0, 10) + '.json';
          document.body.appendChild(a);
          a.click();
          setTimeout(() => {
            try { URL.revokeObjectURL(url); if (a.remove) a.remove(); } catch (e) { /* bỏ qua */ }
          }, 800);
          saveMsg('📤 Đã tải file save — cất kỹ nhé!');
        } catch (e) { saveMsg('❌ Trình duyệt chặn tải file', true); }
      };
      $('btnSaveImport').onclick = () => {
        AudioFX.click();
        const f = $('saveFile');
        if (f) { f.value = ''; f.click(); }
      };
      $('saveFile').onchange = (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const rd = new FileReader();
        rd.onload = () => {
          const r = Save.import(String(rd.result));
          saveMsg(r.msg, !r.ok);
          if (r.ok) setTimeout(() => location.reload(), 1200); // tải lại để mọi module nạp số mới
        };
        rd.onerror = () => saveMsg('❌ Không đọc được file', true);
        rd.readAsText(file);
      };
      $('btnSaveReset').onclick = () => {
        AudioFX.click();
        const ok = confirm('XOÁ TOÀN BỘ tiến trình StickStrike trên máy này?\n\n' +
          'Sẽ mất: vàng, súng đã mua, nâng cấp, thành tựu, map tự tạo, kỷ lục và cài đặt.\n' +
          'Không hoàn tác được — nên bấm XUẤT SAVE trước nếu muốn giữ.');
        if (!ok) return;
        Save.resetAll();
        saveMsg('🗑️ Đã xoá — đang tải lại...');
        setTimeout(() => location.reload(), 700);
      };
    }

    $('mapFile').accept = '.json,application/json';
    // xoá thông báo cũ mỗi lần mở lại màn
    $('btnMaps').addEventListener('click', () => setMapMsg(''));
    this._myMapRender();
    this._setRefresh();

    this.refreshScores();
    this._previewLoop();
  },

  /* chữ tóm tắt ở từng DÒNG trong ⚙️ Cài Đặt (cập nhật sau khi OK) */
  _setRefresh() {
    const $ = (id) => document.getElementById(id);
    const A = Config.AIM;
    if ($('aimCur')) $('aimCur').textContent = A.WIDTH + 'px · ' + Math.round(A.ALPHA * 100) + '%';
    if ($('lookCur')) $('lookCur').textContent = '🎩 ' + Config.PLAYER.HAT;
    if (window.Config && Config.AI && $('aiCur')) {
      const lv = Config.AI.LEVELS[Config.AI.LEVEL] || Config.AI.LEVELS[1];
      $('aiCur').textContent = lv.name + ' · ' + Math.round(lv.acc * 100) + '%';
    }
    if ($('devCur')) $('devCur').textContent = (window.Mobile && Mobile.enabled) ? '📱 MOBILE' : '🖥️ MÁY TÍNH';
    if ($('ultCur') && window.Ultimate) {
      const d = Ultimate.def(Ultimate.selected());
      $('ultCur').textContent = d.icon + ' ' + d.name;
    }
    if ($('compCur') && window.Companion) {
      $('compCur').textContent = Companion.enabled() ? 'BẬT' : 'TẮT';
    }
    if ($('a11yCur') && window.Settings && Settings.v) {
      const S = Settings.v;
      $('a11yCur').textContent = Math.round((S.hudScale || 1) * 100) + '% · ' +
        (S.colorblind ? 'MÙ MÀU' : 'MÀU GỐC') + ' · AA ' + ['TẮT', 'NHẸ', 'MẠNH'][S.aimAssist | 0];
    }
    if ($('juiceCur') && window.Settings && Settings.v) {
      const S = Settings.v;
      $('juiceCur').textContent = '🔊 ' + Math.round(S.master * 100) + '% · ✨ ' + Math.round(S.particles * 100) + '%';
    }
    if ($('paceCur') && window.Settings && Settings.v) {
      const PACE = [0.6, 0.75, 0.85, 1, 1.2];
      const NAME = ['RẤT CHẬM', 'CHẬM', 'CHẬM NHẸ', 'BÌNH THƯỜNG', 'NHANH'];
      let i = PACE.findIndex((v) => Math.abs(v - (Settings.v.pace || 1)) < 0.001);
      if (i === -1) i = 2;
      $('paceCur').textContent = NAME[i] + ' ×' + PACE[i].toFixed(2);
    }
  },

  /* 🎛️ FORM MUTATOR → object thô (CustomRun.validate sẽ kẹp giá trị) */
  _customForm() {
    const v = (id, d) => {
      const el = document.getElementById(id);
      return el ? parseFloat(el.value) : d;
    };
    const chk = (id) => {
      const el = document.getElementById(id);
      return !!(el && el.checked);
    };
    const txt = (id) => {
      const el = document.getElementById(id);
      return el ? el.value : '';
    };
    return {
      hpMul: v('cusHp', 1), speedMul: v('cusSpeed', 1),
      noGadgets: chk('cusNoGadget'), bossEarly: chk('cusBossEarly'), pistolOnly: chk('cusPistol'),
      seed: txt('cusSeed'), name: txt('cusName'),
    };
  },

  /* 🧱 VÔ TẬN: cập nhật checkpoint + kỷ lục phòng + ẩn/hiện nút TIẾP TỤC */
  _endlessRender() {
    if (!window.Endless) return;
    const cp = Endless.checkpoint();
    const best = Endless.best();
    const info = document.getElementById('endInfo');
    if (info) {
      let t = 'Phòng ghép từ hành lang · giếng · đấu trường · cầu treo. Qua cửa bên phải = phòng kế.';
      if (cp) t += '<br>💾 Checkpoint: <b>phòng ' + (cp.room + 1) + '</b> · mã <b>' + Endless.code(cp.seed) + '</b>';
      if (best) t += '<br>🏆 Kỷ lục của bạn: <b>phòng ' + best.room + '</b> · mã <b>' + best.code + '</b>';
      info.innerHTML = t;
    }
    const btn = document.getElementById('btnEndlessResume');
    if (btn) btn.classList.toggle('hidden', !cp);
    const seedEl = document.getElementById('endSeed');
    if (seedEl) {
      seedEl.placeholder = cp
        ? ('để trống = run mới · checkpoint ' + Endless.code(cp.seed))
        : 'số hoặc END-XXXX — để trống = ngẫu nhiên';
    }
  },

  /* 🎛️ đổ dữ liệu đã lưu vào form + cập nhật nhãn/hệ số điểm */
  _customRender(fromSave) {
    if (!window.CustomRun) return;
    if (fromSave) {
      const o = CustomRun.load();
      const put = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
      put('cusHp', o.hpMul); put('cusSpeed', o.speedMul);
      put('cusSeed', o.seed); put('cusName', o.name);
      const chk = (id, val) => { const el = document.getElementById(id); if (el) el.checked = val; };
      chk('cusNoGadget', o.noGadgets); chk('cusBossEarly', o.bossEarly); chk('cusPistol', o.pistolOnly);
    }
    const o = CustomRun.validate(this._customForm());
    const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    setTxt('cusHpCur', '×' + o.hpMul.toFixed(1));
    setTxt('cusSpeedCur', '×' + o.speedMul.toFixed(1));
    setTxt('cusScore', 'Hệ số điểm: ×' + CustomRun.scoreMul(o).toFixed(2) +
      ' — ' + CustomRun.summary(o));
    setTxt('customInfo', CustomRun.summary(o) + ' · điểm ×' + CustomRun.scoreMul(o).toFixed(2));
  },

  /* 🌳 CÂY KỸ NĂNG META — 3 nhánh × 4 node × 3 cấp, mua bằng vàng tích luỹ */
  _metaRender() {
    const box = document.getElementById('metaBranches');
    if (!box) return;
    const msg = (txt, bad) => {
      const el = document.getElementById('metaMsg');
      if (el) { el.textContent = txt || ''; el.style.color = bad ? '#f43f5e' : '#4ade80'; }
    };
    if (!window.Meta) return;
    const wallet = document.getElementById('metaWallet');
    if (wallet) wallet.textContent = '💰 Vàng của bạn: ' + (window.Gold ? Gold.balance : 0);
    const C = Config.META;
    box.innerHTML = C.BRANCHES.map((br) => {
      const cells = br.nodes.map((n) => {
        const lv = Meta.level(n.id), maxed = lv >= n.costs.length;
        const price = Meta.cost(n.id);
        const can = !maxed && window.Gold && Gold.balance >= price;
        const pips = n.costs.map((_, i) => '<i class="meta-pip' + (i < lv ? ' on' : '') + '"></i>').join('');
        return '<button class="meta-node' + (maxed ? ' maxed' : '') + (can ? ' can' : '') +
          '" data-meta="' + n.id + '" style="--bc:' + br.color + '">' +
          '<span class="mn-ico">' + n.icon + '</span>' +
          '<span class="mn-name">' + n.name + '</span>' +
          '<span class="mn-desc">' + n.desc + '</span>' +
          '<span class="mn-pips">' + pips + '</span>' +
          '<span class="mn-cost">' + (maxed ? '⭐ MAX' : ('▲ ' + price + ' 💰')) + '</span>' +
          '</button>';
      }).join('');
      return '<div class="meta-branch" style="--bc:' + br.color + '">' +
        '<h3>' + br.icon + ' ' + br.name + '</h3>' + cells + '</div>';
    }).join('');
    box.querySelectorAll('[data-meta]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-meta');
        if (Meta.buy(id)) {
          AudioFX.click();
          this._metaRender();
          msg('✅ Đã nâng ' + Meta.def(id).name + ' lên cấp ' + Meta.level(id) + '.');
        } else {
          AudioFX.empty();
          msg(Meta.maxed(id) ? '⭐ Node này đã MAX.' : '💸 Thiếu vàng — cày SINH TỒN thêm nhé!', true);
        }
      };
    });
  },

  /* 🗺️ danh sách map tự tạo — mỗi dòng: tên + kích thước + nút CHƠI/XUẤT/XOÁ */
  _myMapRender() {
    const box = document.getElementById('myMapList');
    if (!box) return;
    if (!window.MapEdit || !MapEdit.list.length) {
      box.innerHTML = '<p class="market-note">Chưa có map tự tạo nào — bấm <b>📥 NHẬP MAP (.json)</b> để thêm.</p>';
      return;
    }
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    box.innerHTML = MapEdit.list.map((m) => {
      const cols = m.rows[0].length, rows = m.rows.length;
      return '<div class="mymap-row">' +
        '<span class="mymap-name">' + esc(m.name) +
        '<small>' + cols + '×' + rows + ' ô · ' + (cols * 32) + '×' + (rows * 32) + 'px</small></span>' +
        '<button class="btn small primary" data-myplay="' + esc(m.id) + '">▶ CHƠI</button>' +
        '<button class="btn small" data-myedit="' + esc(m.id) + '">✏️ SỬA</button>' +
        '<button class="btn small" data-myexport="' + esc(m.id) + '">📤 XUẤT</button>' +
        '<button class="btn small" data-mydelete="' + esc(m.id) + '">🗑 XOÁ</button>' +
        '</div>';
    }).join('');
    box.querySelectorAll('button[data-myplay]').forEach((b) => {
      b.onclick = () => { AudioFX.click(); this._playMyMap(b.getAttribute('data-myplay')); };
    });
    // 🛠️ mở map đã lưu trong TRÌNH THIẾT KẾ để sửa tiếp
    box.querySelectorAll('button[data-myedit]').forEach((b) => {
      b.onclick = () => {
        AudioFX.click();
        if (window.MapEditor) MapEditor.open(b.getAttribute('data-myedit'));
      };
    });
    box.querySelectorAll('button[data-myexport]').forEach((b) => {
      b.onclick = () => {
        AudioFX.click();
        const id = b.getAttribute('data-myexport');
        const obj = MapEdit.exportCurrent(id);
        if (obj) MapEdit.download(obj, 'stickstrike-' + id + '.json');
        if (window.showToast) window.showToast(obj ? '📤 Đã tải map "' + obj.name + '"' : '❌ Không xuất được map');
      };
    });
    box.querySelectorAll('button[data-mydelete]').forEach((b) => {
      b.onclick = () => {
        AudioFX.click();
        const id = b.getAttribute('data-mydelete');
        const m = MapEdit.list.find((x) => x.id === id);
        if (m && window.confirm && !window.confirm('Xoá map "' + m.name + '"? Không khôi phục được.')) return;
        MapEdit.remove(id);
        this._myMapRender();
        if (window.showToast) window.showToast('🗑 Đã xoá map');
      };
    });
  },

  /* chọn map tự tạo làm map đang chơi rồi về menu */
  _playMyMap(id) {
    if (!Maps[id]) return;
    if (!this.maps.includes(id)) this.maps.push(id);
    this.mapIndex = this.maps.indexOf(id);
    this._updateMapName();
    if (window.showToast) {
      window.showToast('🗺️ Đã chọn "' + Maps[id].name + '" — bấm 🎮 SINH TỒN hoặc 🤖 ĐẤU ĐỘI');
    }
    this.show('menu');
  },

  /* 🎯 vẽ xem trước ĐƯỜNG NGẮM đúng cài đặt hiện tại (canvas #aimPrev) */
  _drawAimPreview() {
    const cv = document.getElementById('aimPrev');
    if (!cv) return;
    const c2 = cv.getContext('2d');
    const A = Config.AIM;
    c2.clearRect(0, 0, cv.width, cv.height);
    c2.save();
    c2.globalAlpha = A.ALPHA;
    c2.strokeStyle = A.COLOR;
    c2.lineWidth = A.WIDTH;
    if (A.DASH && A.DASH !== '0') c2.setLineDash(String(A.DASH).split(',').map(Number));
    c2.beginPath();
    c2.moveTo(18, cv.height / 2);
    c2.lineTo(cv.width - 26, cv.height / 2);
    c2.stroke();
    c2.setLineDash([]);
    c2.fillStyle = A.COLOR;
    c2.beginPath();
    c2.arc(cv.width - 26, cv.height / 2, Math.max(2.5, A.WIDTH + 1), 0, Math.PI * 2);
    c2.fill();
    c2.restore();
  },

  /* 👕 vẽ xem trước ÁO + MŨ hiện tại (canvas #lookPrev) */
  _lookPreview() {
    const cv = document.getElementById('lookPrev');
    if (!cv) return;
    const c2 = cv.getContext('2d');
    const cos = (window.Cosmetics) ? Cosmetics.worn() : null;
    c2.clearRect(0, 0, cv.width, cv.height);
    c2.strokeStyle = 'rgba(120,140,170,0.5)';
    c2.lineWidth = 2;
    c2.beginPath(); c2.moveTo(30, 122); c2.lineTo(170, 122); c2.stroke();
    drawStickman(c2, {
      cx: 100, feetY: 120, h: 62,
      facing: 1, runPhase: 2, moving: false, onGround: true, crouch: false, prone: false,
      color: Config.PLAYER.COLOR,
      hat: (cos && cos.hat) || Config.PLAYER.HAT,
      skin: cos && cos.skinPal, aimAngle: null, visor: true, glow: false,
    });
  },

  _updateMapName() {
    const def = Maps[this.maps[this.mapIndex]];
    this.el.mapName.textContent = def ? def.name : '❔ Map';
    this._refreshGhost();
  },

  /* 👻 C6: cập nhật nút bật/tắt + kỷ lục bóng ma của map đang chọn */
  _refreshGhost() {
    const b = document.getElementById('btnGhost');
    if (!b) return;
    const on = !!(window.Ghost && Ghost.enabled);
    b.textContent = '👻 BÓNG MA KỶ LỤC: ' + (on ? 'BẬT' : 'TẮT');
    b.title = on
      ? ('Đang đua với bóng ma: ' + (window.Ghost ? Ghost.label(this.maps[this.mapIndex]) : 'chưa có'))
      : 'Bật để ghi + đua với bóng ma tốt nhất của map';
  },

  /* Cập nhật CHỮ GỢI Ý PHÍM theo bind hiện tại — đổi phím ở menu là chữ tự đổi theo */
  refreshKeyHints() {
    const K = (a) => Input.boundKey(a);
    const h1 = document.getElementById('hintKeys');
    if (h1) {
      h1.innerHTML = K('left') + ' / ' + K('right') + ' chạy · ' + K('jump') + ' nhảy x2 · ' + K('crouch') + ' ngồi' +
        '<br>Chuột ngắm bắn · ' + K('reload') + ' nạp · ' + K('pickup') + ' lụm súng';
    }
    const h2 = document.getElementById('tipControlsP');
    if (h2) {
      h2.innerHTML = K('left') + ' / ' + K('right') + ' chạy · ' + K('jump') + ' nhảy (nhấn 2 lần = nhảy đôi) · ' +
        K('crouch') + ' ngồi thấp · <b>' + K('prone') + ' NẰM</b> (hitbox bé · bắn tĩnh −45% tản đạn · đi chậm) · ' +
        'Chuột ngắm + bắn · ' + K('reload') + ' nạp đạn · <b>' + K('altfire') + ' / chuột phải BẮN PHỤ</b> (cần nâng cấp súng cấp 3) · ' +
        '<b>' + K('dash') + ' DASH</b> né đạn (bất tử lúc lướt) · <b>' + K('grenade') + ' LỰU ĐẠN</b> (nổ trúng cả 2 bên!) · ' +
        '<b>' + K('grapple') + ' MÓC CÂU</b> (giữ ' + K('jump') + ' khi hết nhảy đôi = JETPACK) · ' +
        K('pickup') + ' lụm súng/hộp đạn · ' + K('buy') +
        ' cửa hàng (giữa wave) · 1–0 / lăn chuột đổi súng · ' + K('guide') + ' đường ngắm · ' + K('mute') +
        ' tắt tiếng · ' + K('pause') + ' tạm dừng. <b>Đổi được hết</b> ở menu ⌨️ PHÍM CHỨC NĂNG!';
    }
    const h3 = document.getElementById('creditKeys');
    if (h3) {
      h3.innerHTML = K('pause') + ': tạm dừng · ' + K('guide') + ': đường ngắm mờ · ' + K('mute') +
        ': tắt tiếng — làm với ❤️ để giải trí sau giờ làm';
    }
  },

  refreshScores() {
    const bw = Save.getNum('ss_bestWave', 0);
    const bs = Save.getNum('ss_bestScore', 0);
    let line = `🏆 Kỷ lục: Wave ${bw} · ${bs} điểm`;
    // thống kê VÀNG kiếm được từ Sinh tồn (yêu cầu người chơi)
    if (window.Gold) line += ` · 💰 đã kiếm tổng ${Gold.earned} vàng`;
    this.el.records.textContent = line;
    this._refreshGhost(); // 👻 cập nhật nhãn bóng ma theo map hiện tại

    // 💾 nút TIẾP TỤC: chỉ hiện khi có checkpoint hợp lệ của trận chơi đơn
    const cont = document.getElementById('btnContinue');
    if (cont && window.RunSave) {
      const has = RunSave.has();
      cont.classList.toggle('hidden', !has);
      if (has) {
        const info = document.getElementById('continueInfo');
        if (info) info.textContent = RunSave.label();
      }
    }
    // 🎛️ nút CHẠY TÙY CHỈNH: hiện tóm tắt mutator đã lưu
    const cInfo = document.getElementById('customInfo');
    if (cInfo && window.CustomRun) {
      const co = CustomRun.load();
      cInfo.textContent = CustomRun.summary(co) + ' · điểm ×' + CustomRun.scoreMul(co).toFixed(2);
    }
    // 📅 nút THỬ THÁCH NGÀY: hiện kỷ lục riêng của hôm nay
    const dailyInfo = document.getElementById('dailyInfo');
    if (dailyInfo && window.Daily) {
      const t = Daily.today();
      const b = Daily.best(t.key);
      dailyInfo.textContent = b.wave > 0
        ? ('Hôm nay: Wave ' + b.wave + ' · ' + b.score + ' điểm')
        : ('Hôm nay: chưa chơi · ' + t.key);
    }
  },

  /* 🎯 PHÒNG TẬP · DPS — đo rồi vẽ bảng xếp hạng theo DPS giảm dần */
  trainingRender() {
    const $ = (id) => document.getElementById(id);
    const note = $('trainNote');
    const box = $('trainTable');
    if (!box) return;
    if (!window.Training) { if (note) note.textContent = '❌ Thiếu module Training'; return; }

    // đo (đồng bộ, rất nhanh — chỉ gọi hàm, không chạy game)
    const all = Training.measureAll();
    const rank = Training.ranked();
    const skipped = all.filter((r) => r.skipped);

    if (note) {
      const upg = (window.GunUp && Object.keys(GunUp.lv).length > 0)
        ? ' · <b>đang tính cả nâng cấp</b> bạn đã mua' : ' · súng GỐC (chưa nâng cấp)';
      note.innerHTML = '✅ Đo xong ' + rank.length + ' khẩu hit-scan' + upg +
        (skipped.length ? ' · bỏ qua ' + skipped.length + ' khẩu đạn bay (rocket/plasma)' : '');
    }

    let html = '<div class="tr-head">' +
      '<span>#</span><span>SÚNG</span><span>DPS</span><span>TTK</span>' +
      '<span>DAME</span><span>BĂNG</span><span>NẠP</span><span>×BĂNG</span></div>';

    rank.forEach((r, i) => {
      const cls = i === 0 ? ' top' : (i === rank.length - 1 ? ' bottom' : '');
      html += '<div class="tr-row' + cls + '">' +
        '<span class="tr-rank">' + (i + 1) + '</span>' +
        '<span class="tr-name" title="' + r.name + '">' + r.short + '</span>' +
        '<span class="tr-dps">' + r.dps + '</span>' +
        '<span>' + (r.ttk === null ? '—' : r.ttk + 's') + '</span>' +
        '<span>' + r.damage + (r.pellets > 1 ? '×' + r.pellets : '') + '</span>' +
        '<span>' + r.mag + '</span>' +
        '<span>' + r.reload + 's</span>' +
        '<span>' + r.magDmg + '</span></div>';
    });

    if (skipped.length) {
      html += '<p class="tr-skip">🚀 Bỏ đo: ' + skipped.map((r) =>
        r.short + ' (' + r.damage + ' dame nổ diện rộng)').join(' · ') +
        ' — đạn bay rồi mới nổ, số DPS phụ thuộc khoảng cách.</p>';
    }
    box.innerHTML = html;
  },

  show(panel) {
    Market.hide(); KeySettings.hide(); // rời chợ / bảng phím nếu đang mở
    // rời màn 🛠️ THIẾT KẾ MAP (sang màn khác) → đóng editor cho khỏi vẽ ngầm
    if (panel !== 'mapeditor' && window.MapEditor && MapEditor.isOpen) MapEditor.close();
    // đóng hộp thoại Cài Đặt nếu đang mở (đổi màn hình = bỏ chỉnh dở)
    if (this.el.setModal) this.el.setModal.classList.add('hidden');
    ['menu', 'pause', 'gameover', 'matchend', 'tips', 'market', 'keys', 'net', 'settings', 'mymaps', 'mapeditor', 'achievements', 'training', 'missions', 'meta', 'custom', 'endless'].forEach((id) => {
      this.el[id].classList.toggle('hidden', id !== panel);
    });
  },
  hideAll() {
    if (this.el.setModal) this.el.setModal.classList.add('hidden');
    ['menu', 'pause', 'gameover', 'matchend', 'tips', 'market', 'keys', 'net', 'settings', 'mymaps', 'mapeditor', 'achievements', 'training', 'missions', 'meta', 'custom', 'endless'].forEach((id) => this.el[id].classList.add('hidden'));
    // 🛠️ rời màn editor (vào trận / về menu) → dừng vòng vẽ + lưu bản nháp
    if (window.MapEditor && MapEditor.isOpen) MapEditor.close();
  },

  /* 🌐 màn hình LAN: cập nhật dòng trạng thái + hiện nút BẮT ĐẦU khi đủ 2 người */
  _netPoll() {
    if (this._netT) clearInterval(this._netT);
    this._netT = setInterval(() => {
      if (this.el.net.classList.contains('hidden') || !window.Net || Net.mode === 'off') {
        clearInterval(this._netT); this._netT = null;
        return;
      }
      let s = Net.status || 'Đang chờ...';
      if (Net.mode === 'host') s = Net.peer
        ? '✅ Bạn 2 ĐÃ VÀO PHÒNG — bấm SINH TỔN hoặc ĐỐI ĐẦU để bắt đầu!'
        : '✅ Phòng ' + (Net.room || '') + ' đã mở — chờ bạn 2 vào (gõ IP + mã phòng rồi bấm VÀO PHÒNG)...';
      const ready = Net.mode === 'host' && Net.peer;
      this.el.netStatus.textContent = s;
      // 🔑 hiện mã phòng khi đã có (host nhận từ server, guest xác nhận đúng phòng)
      const box = document.getElementById('roomBox');
      const codeEl = document.getElementById('netRoomCode');
      if (box) box.classList.toggle('hidden', !Net.room);
      if (codeEl) codeEl.textContent = Net.room || '—';
      this.el.netStart.classList.toggle('hidden', !ready);
      const dmBtn = document.getElementById('btnNetDM');
      if (dmBtn) dmBtn.classList.toggle('hidden', !ready);
      const coreBtn = document.getElementById('btnNetCore');
      if (coreBtn) coreBtn.classList.toggle('hidden', !ready);
    }, 300);
  },

  showGameOver(wave, score, waveRecord, scoreRecord) {
    const isDaily = !!(window.Game && Game._dailyKey);
    const isCustom = !!(window.Game && Game._customRun && window.CustomRun);
    this.el.goTitle.textContent = isCustom ? '🎛️ HẾT LƯỢT CHẠY TÙY CHỈNH'
      : (isDaily ? '📅 HẾT LƯỢT THỬ THÁCH NGÀY' : '💀 BẠN ĐÃ GỤC');
    let dailyLine = '';
    if (isDaily && window.Daily) {
      const b = Daily.best(Game._dailyKey);
      dailyLine = '<br><span class="record">📅 Thử thách ' + Game._dailyKey + ': kỷ lục Wave ' +
        b.wave + ' · ' + b.score + ' điểm</span>' +
        '<br><span class="market-note">Chia sẻ: ' + Daily.shareText(wave, score).replace(/\n/g, ' · ') + '</span>';
    }
    // 👻 C6: kết quả đua với bóng ma kỷ lục (chỉ máy tự mô phỏng)
    let ghostLine = '';
    if (window.Ghost && !(window.Net && Net.mode === 'guest')) {
      const gr = Ghost.lastResult;
      if (gr && gr.saved) {
        ghostLine = '<br><span class="record">👻 KỶ LỤC BÓNG MA MỚI! Wave ' +
          gr.wave + ' · ' + gr.score + ' điểm</span>';
      } else if (gr && gr.bestScore) {
        ghostLine = '<br><span class="market-note">👻 Bóng ma kỷ lục: Wave ' +
          gr.bestWave + ' · ' + gr.bestScore + ' điểm — bấm 👻 ở menu để bật/tắt</span>';
      }
    }
    // 🎛️ CHẠY TÙY CHỈNH: nhắc mutator + hệ số đã nhân vào điểm
    let customLine = '';
    if (isCustom) {
      const o = Game._customRun;
      customLine = '<br><span class="record">🎛️ ' + CustomRun.summary(o) +
        ' · hệ số ×' + CustomRun.scoreMul(o).toFixed(2) + '</span>' +
        (Game._customWaveScore ? '<br><span class="market-note">Điểm gốc ' +
          Game._customWaveScore + ' → sau hệ số ' + score + '</span>' : '');
    }
    this.el.goStats.innerHTML =
      `Sống sót đến <b>Wave ${wave}</b> · <b>${score} điểm</b>` +
      (waveRecord ? '<br><span class="record">🌟 KỶ LỤC WAVE MỚI!</span>' : '') +
      (scoreRecord ? '<br><span class="record">🌟 KỶ LỤC ĐIỂM MỚI!</span>' : '') + dailyLine + ghostLine + customLine;
    // 📊 THỐNG KÊ CHI TIẾT + 🏆 thành tựu vừa mở trong trận
    const detail = document.getElementById('goDetail');
    if (detail) {
      const snap = (window.Stats) ? Stats.finish() : null;
      detail.innerHTML = (snap ? Stats.html(snap) : '') +
        (window.Achievements ? Achievements.takePendingHtml() : '');
    }
    // 🏆 bảng xếp hạng server — chỉ trận custom mới đẩy/lấy top
    const board = document.getElementById('goBoard');
    if (board) {
      if (isCustom) CustomRun.renderBoard(board, Game._customRun);
      else board.innerHTML = '';
    }
    // 🌐 co-op: chỉ máy CHỦ mới "đánh lại" được (máy 2 phải đợi host)
    const retry = document.getElementById('btnRetryWave');
    if (retry) retry.classList.toggle('hidden', window.Net && Net.mode === 'guest');
    this.refreshScores();
    this.show('gameover');
  },

  showMatchEnd(won, a, b, opt) {
    opt = opt || {};
    const meDetail = document.getElementById('meDetail');
    if (opt.variant === 'ffa') {
      /* 🎲 FFA — bảng điểm mọi người */
      this.el.meTitle.textContent = won ? '🏆 BẠN VÔ ĐỊCH FFA!' : '☠️ ' + (opt.winner || 'ĐỐI THỦ') + ' THẮNG FFA';
      this.el.meTitle.className = won ? 'win-title' : 'lose-title';
      let board = '<div class="br-list">';
      const list = (window.Match && Match.board) ? Match.board() : [];
      list.forEach((o, i) => {
        board += '<div class="br-row' + (i === 0 ? ' top' : '') + '">' +
          '<span class="br-rank">' + (i + 1) + '</span>' +
          '<span class="br-name" style="color:' + o.color + '">' + o.name + '</span>' +
          '<span class="br-time">' + o.score + ' kill</span></div>';
      });
      board += '</div>';
      this.el.meStats.innerHTML = (won
        ? 'Bạn: <b>' + a + ' kill</b> · Người nhì: <b>' + b + ' kill</b>'
        : 'Bạn: <b>' + a + ' kill</b> · ' + (opt.winner || 'ĐỐI THỦ') + ': <b>' + b + ' kill</b>') +
        ' (mốc ' + Config.DM.WIN_KILLS + ' kill)';
      if (meDetail) meDetail.innerHTML = board;
    } else if (opt.variant === 'gungame') {
      /* 🔫 GUN GAME — ai hoàn thành khẩu cuối trước */
      const L = (Config.GGUN && Config.GGUN.LADDER.length) || 11;
      this.el.meTitle.textContent = won ? '🏆 BẠN VÔ ĐỊCH GUN GAME!' : '☠️ ' + (opt.winner || 'ĐỐI THỦ') + ' THẮNG GUN GAME';
      this.el.meTitle.className = won ? 'win-title' : 'lose-title';
      const myLv = Math.min(a, L), hisLv = Math.min(b, L);
      this.el.meStats.innerHTML = won
        ? 'Bạn: <b>khẩu ' + myLv + '/' + L + '</b> · Người nhì: <b>khẩu ' + hisLv + '/' + L + '</b>'
        : 'Bạn: <b>khẩu ' + myLv + '/' + L + '</b> · ' +
          (opt.winner || 'ĐỐI THỦ') + ': <b>khẩu ' + hisLv + '/' + L + '</b>';
      if (meDetail) meDetail.innerHTML = '';
    } else {
      this.el.meTitle.textContent = won ? '🏆 ĐỘI BẠN THẮNG!' : '☠️ THUA RỒI!';
      this.el.meTitle.className = won ? 'win-title' : 'lose-title';
      this.el.meStats.innerHTML = `Tỷ số cuối: <b>${a} — ${b}</b> (cần ${Config.DM.WIN_KILLS} kill)`;
    }
    // 📊 thống kê chi tiết trận đối đầu
    const detail = document.getElementById('meDetail');
    if (detail) {
      const snap = (window.Stats) ? Stats.finish() : null;
      detail.innerHTML = (opt.variant === 'ffa' ? detail.innerHTML : '') +
        (snap ? Stats.html(snap) : '') +
        (window.Achievements ? Achievements.takePendingHtml() : '');
    }
    // 🌐 co-op/đối đầu: chỉ máy CHỦ mới "đánh lại" được (máy 2 phải đợi host)
    const rematch = document.getElementById('btnRematch');
    if (rematch) {
      rematch.textContent = '⚔️ Đấu lại';
      rematch.classList.toggle('hidden', window.Net && Net.mode === 'guest');
    }
    this.show('matchend');
  },

  /* 🛡️ GIỮ LÕI (C3) — màn kết thúc: giữ được lõi hay vỡ + thống kê */
  showCoreEnd(won) {
    const cd = window.CoreDefense;
    this.el.meTitle.textContent = won ? '🏆 LÕI AN TOÀN!' : '💥 LÕI ĐÃ VỠ';
    this.el.meTitle.className = won ? 'win-title' : 'lose-title';
    this.el.meStats.innerHTML = won
      ? 'Bạn đã giữ lõi qua <b>' + (cd ? cd.total : Config.CORED.WAVES) + ' đợt</b> quái!'
      : 'Lõi vỡ ở <b>đợt ' + (cd ? Math.max(1, cd.wave) : 1) + ' / ' +
        (cd ? cd.total : Config.CORED.WAVES) + '</b> — thử lại nhé!';
    const detail = document.getElementById('meDetail');
    if (detail) {
      const snap = (window.Stats) ? Stats.finish() : null;
      detail.innerHTML = (snap ? Stats.html(snap) : '') +
        (window.Achievements ? Achievements.takePendingHtml() : '');
    }
    const rematch = document.getElementById('btnRematch');
    if (rematch) {
      rematch.textContent = '🛡️ Giữ lại';
      rematch.classList.toggle('hidden', window.Net && Net.mode === 'guest');
    }
    this.show('matchend');
  },

  /* ⏱️ BOSS RUSH — màn kết thúc riêng: thời gian, kỷ lục, bảng xếp hạng local */
  showBossRushEnd(result) {
    const r = result || { won: false, time: null, list: [] };
    this.el.meTitle.textContent = r.won ? '🏆 HOÀN THÀNH BOSS RUSH!' : '☠️ BẠN ĐÃ GỤC';
    this.el.meTitle.className = r.won ? 'win-title' : 'lose-title';
    this.el.meStats.innerHTML = r.won
      ? 'Thời gian: <b>' + BossRush.fmt(r.time) + '</b>' +
        (r.isRecord ? '<br><span class="record">🌟 KỶ LỤC CÁ NHÂN MỚI!</span>' : '') +
        (r.rank ? ' · Hạng <b>#' + r.rank + '</b> bảng local' : '')
      : 'Hạ được <b>' + BossRush.idx + '/' + BossRush.total + '</b> boss — thử lại nhé!';
    const detail = document.getElementById('meDetail');
    if (detail) {
      const snap = (window.Stats) ? Stats.finish() : null;
      detail.innerHTML = '<div class="br-board-title">🥇 TOP ' + Config.BOSSRUSH.TOP +
        ' THỜI GIAN NHANH NHẤT</div>' + BossRush.boardHtml() +
        (snap ? Stats.html(snap) : '') +
        (window.Achievements ? Achievements.takePendingHtml() : '');
    }
    const rematch = document.getElementById('btnRematch');
    if (rematch) {
      rematch.textContent = '🔁 Chạy lại';
      rematch.classList.remove('hidden');
    }
    this.show('matchend');
  },

  /* 🐲 RAID BOSS — màn kết thúc: thời gian, kỷ lục, bảng TOP 5 local */
  showRaidEnd(result) {
    const r = result || { won: false, time: null, list: [] };
    const boss = (window.Raid) ? Raid.boss : null;
    const hpLeft = (boss && boss.maxHp) ? Math.max(0, Math.round(boss.hp / boss.maxHp * 100)) : 0;
    this.el.meTitle.textContent = r.won ? '🏆 HẠ GỤC RAID BOSS!' : '💀 CẢ ĐỘI ĐÃ GỤC';
    this.el.meTitle.className = r.won ? 'win-title' : 'lose-title';
    this.el.meStats.innerHTML = r.won
      ? 'Thời gian: <b>' + Raid.fmt(r.time) + '</b>' +
        (r.isRecord ? '<br><span class="record">🌟 KỶ LỤC CÁ NHÂN MỚI!</span>' : '') +
        (r.rank ? ' · Hạng <b>#' + r.rank + '</b> bảng local' : '')
      : 'Trùm còn <b>' + hpLeft + '%</b> máu — rủ thêm đồng đội hoặc thử lại nhé!';
    const detail = document.getElementById('meDetail');
    if (detail) {
      const snap = (window.Stats) ? Stats.finish() : null;
      detail.innerHTML = '<div class="br-board-title">🥇 TOP ' + Config.RAID.TOP +
        ' THỜI GIAN RAID NHANH NHẤT</div>' + Raid.boardHtml() +
        (snap ? Stats.html(snap) : '') +
        (window.Achievements ? Achievements.takePendingHtml() : '');
    }
    const rematch = document.getElementById('btnRematch');
    if (rematch) {
      rematch.textContent = '🐲 Raid lại';
      rematch.classList.toggle('hidden', window.Net && Net.mode === 'guest');
    }
    this.show('matchend');
  },

  /* người que chạy tại chỗ preview trong menu — nhìn là thấy đồ ngay */
  _previewLoop() {
    const cv = document.getElementById('preview');
    const c2 = cv.getContext('2d');
    const loop = () => {
      const menuVisible = !this.el.menu.classList.contains('hidden');
      if (menuVisible) {
        this.previewPhase += 0.14;
        c2.clearRect(0, 0, cv.width, cv.height);
        // sàn nhỏ
        c2.strokeStyle = 'rgba(120,140,170,0.5)';
        c2.lineWidth = 2;
        c2.beginPath(); c2.moveTo(20, 190); c2.lineTo(180, 190); c2.stroke();
        drawStickman(c2, {
          cx: 100, feetY: 188, h: 62,
          facing: 1, runPhase: this.previewPhase, moving: true, onGround: true,
          crouch: false, color: Config.PLAYER.COLOR,
          hat: (window.Cosmetics && Cosmetics.worn().hat) || Config.PLAYER.HAT,
          skin: window.Cosmetics ? Cosmetics.worn().skinPal : null,
          aimAngle: null,
          visor: true, glow: window.Gear && Gear.active(), // nhìn thấy ngay đồ ngầu trong menu
        });
      }
      requestAnimationFrame(loop);
    };
    loop();
  },
};
