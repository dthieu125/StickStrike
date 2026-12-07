/* =========================================================
 * MATCH — bộ máy DEATHMATCH (3 biến thể)
 *  • team    : Đội A (bạn + bot xanh) vs Đội B (bot đỏ) — mặc định
 *  • ffa     : MỌI NGƯỜI là kẻ địch (mỗi người 1 màu/đội riêng)
 *  • gungame : FFA + mỗi mạng hạ gục tự đôn lên khẩu kế tiếp (11 khẩu)
 * Chết hồi sinh sau 3 giây. Đạt đủ điểm/kill trước là thắng.
 * ========================================================= */
window.Match = {
  scoreA: 0, scoreB: 0, state: 'idle', // idle | playing | ended
  mapDef: null,
  variant: 'team',       // 'team' | 'ffa' | 'gungame'
  scores: null,          // FFA/GunGame: team → số kill
  ggLevels: null,        // GunGame: team → cấp súng (0..ladder.length)
  ggLadder: null,        // cache danh sách vũ khí theo cấp
  playerTeam: 'A',
  winner: null,          // team vô địch (FFA/GunGame) — để hiện bảng kết quả

  /* mapDef + perTeam + solo:
   *   • chơi đơn ĐẤU ĐỘI: perTeam bỏ trống → đội A có N-1 bot (bạn chiếm 1 slot), đội B đủ N
   *   • 1 vs NHIỀU: solo = true → đội A KHÔNG bot (một mình bạn), đội B đủ số bot Config.SOLO
   *   • guest dựng view: perTeam = 0 (bot thật do snapshot máy host dựng lại) — solo bỏ trống
   *   • variant = 'ffa' | 'gungame': mỗi bot 1 đội riêng, tất cả bắn nhau */
  start(mapDef, perTeam, solo, variant) {
    this.mapDef = mapDef;
    this.scoreA = 0; this.scoreB = 0;
    this.state = 'playing';
    this.variant = variant || 'team';
    this.winner = null;
    this.scores = null; this.ggLevels = null;
    this.ggLadder = null;

    // dọn bots cũ, dựng trận
    Bots.clear();
    const colors = Config.TEAM_COLORS;
    const N = Config.DM.TEAM_SIZE;

    if (this.variant === 'ffa' || this.variant === 'gungame') {
      /* 🎲 MỌI NGƯỜI LÀ KẺ ĐỊCH: bạn 1 đội, mỗi bot 1 đội/màu riêng */
      this.playerTeam = 'P';
      this.scores = { P: 0 };
      if (this.variant === 'gungame') {
        this.ggLevels = { P: 0 };
        this.ggLadder = Config.GGUN.LADDER
          .map((id) => Weapons.list.find((w) => w.id === id))
          .filter(Boolean);
      }
      const palette = Config.FFA.COLORS;
      const botCount = Math.max(1, N - 1);
      for (let i = 0; i < botCount; i++) {
        const team = 'F' + (i + 1);
        const sp = this.spawnPoint(team);
        const b = Bots.spawn(team, sp.x, sp.y, 'pistol', palette[i % palette.length]);
        b.name = 'Bot ' + (i + 1);
        this.scores[team] = 0;
        if (this.variant === 'gungame') {
          this.ggLevels[team] = 0;
          b.owned = null; // bot không có Set owned — nhận súng qua _giveGG
        }
      }
      return;
    }

    // CẢ 2 ĐỘI đều chỉ có súng lục lúc đầu — công bằng như người chơi,
    // súng tốt nằm rải trên map, bot tự đi lục (qua Pickups)
    // 🌐 mạng: truyền perTeam (số bot MỖI ĐỘI) — mỗi đội 1 slot là NGƯỜI THẬT
    let nA = (perTeam != null) ? perTeam : N - 1;
    const nB = solo ? (Config.SOLO.ENEMIES) : (perTeam != null ? perTeam : N);
    if (solo) nA = 0; // 1 vs NHIỀU: đội A chỉ có MỘT mình bạn
    for (let i = 0; i < nA; i++) {
      const sp = this.spawnPoint('A');
      Bots.spawn('A', sp.x, sp.y, 'pistol', colors[4]); // xanh lá
    }
    for (let i = 0; i < nB; i++) {
      const sp = this.spawnPoint('B');
      Bots.spawn('B', sp.x, sp.y, 'pistol', '#f43f5e');
    }
  },

  reset() {
    this.state = 'idle'; this.variant = 'team';
    this.scores = null; this.ggLevels = null; this.winner = null;
    Bots.clear();
  },

  spawnPoint(team) {
    let arr = this.mapDef.spawns[team];
    // FFA: đội riêng của từng bot không có điểm spawn → dùng chung A + B
    if (!arr) {
      const s = this.mapDef.spawns;
      arr = [...(s.A || []), ...(s.B || [])];
    }
    if (!arr || !arr.length) arr = [[100, 100]];
    const s = arr[Math.floor(Math.random() * arr.length)];
    // 🪟 map được nới 2 bên → dời điểm spawn theo
    return { x: s[0] + (Level.offsetX || 0), y: s[1] };
  },

  /* ── tiện ích FFA/GunGame ── */
  nameOf(team) {
    if (team === this.playerTeam) return 'BẠN';
    const b = Bots.list.find((x) => x.team === team);
    return b && b.name ? b.name : team;
  },

  colorOf(team) {
    let base = '#f43f5e';
    if (team === this.playerTeam) base = (Player.obj && Player.obj.color) || '#22d3ee';
    else {
      const b = Bots.list.find((x) => x.team === team);
      base = b && b.color ? b.color : '#f43f5e';
    }
    return (window.A11y) ? A11y.teamColor(team, base) : base;
  },

  /* BXH FFA: [ { team, name, color, score } ] giảm dần */
  board() {
    const arr = [];
    if (this.scores) {
      for (const t in this.scores) {
        arr.push({ team: t, name: this.nameOf(t), color: this.colorOf(t), score: this.scores[t] });
      }
    }
    arr.sort((a, b) => b.score - a.score);
    return arr;
  },

  myScore() { return (this.scores && this.scores[this.playerTeam]) || 0; },

  /* điểm/kill cần đạt để thắng */
  target() {
    return this.variant === 'gungame'
      ? (this.ggLadder ? this.ggLadder.length : 1)
      : Config.DM.WIN_KILLS;
  },

  /* đủ điểm thắng chưa? → kết thúc + hiện bảng kết quả (gọi từ onKill lẫn khi người gục) */
  _checkEnd() {
    if (this.state !== 'playing') return true;
    if (this.variant === 'team') {
      if (this.scoreA >= Config.DM.WIN_KILLS || this.scoreB >= Config.DM.WIN_KILLS) {
        this.state = 'ended';
        this.winner = this.scoreA >= this.scoreB ? 'A' : 'B';
        Menu.showMatchEnd(this.winner === 'A', this.scoreA, this.scoreB);
        return true;
      }
      return false;
    }
    // FFA/GunGame: ai chạm mốc trước
    const target = this.target();
    for (const t in this.scores) {
      if (this.scores[t] >= target) { this._endFFA(t); return true; }
    }
    for (const t in (this.ggLevels || {})) {
      if (this.ggLevels[t] >= target) { this._endFFA(t); return true; }
    }
    return false;
  },

  _endFFA(team) {
    this.state = 'ended';
    this.winner = team;
    const won = team === this.playerTeam;
    // điểm/cấp cao nhất của NGƯỜI KHÁC — để màn kết thúc hiện "người nhì" khi mình thắng
    let rival = 0;
    const table = this.variant === 'gungame' ? this.ggLevels : this.scores;
    if (table) {
      for (const t in table) if (t !== team && table[t] > rival) rival = table[t];
    }
    if (this.variant === 'gungame') {
      const myLv = this.ggLevels[this.playerTeam] || 0;
      const other = won ? rival : (this.ggLevels[team] || 0);
      Menu.showMatchEnd(won, myLv, other, { variant: 'gungame', winner: this.nameOf(team) });
    } else {
      const other = won ? rival : (this.scores[team] || 0);
      Menu.showMatchEnd(won, this.myScore(), other, { variant: 'ffa', winner: this.nameOf(team) });
    }
  },

  onKill(shooterTeam) {
    if (this.state !== 'playing') return;
    if (this.variant === 'team') {
      if (shooterTeam === 'A') this.scoreA++;
      else if (shooterTeam === 'B') this.scoreB++;
    } else if (this.scores && this.scores[shooterTeam] != null) {
      this.scores[shooterTeam]++;
      if (this.variant === 'gungame') this._ggAdvance(shooterTeam);
    }
    Time.hitstop(0.05);
    this._checkEnd();
  },

  /* ⚔️ rơi hố / tự chết: đội (team) thì đối phương +1, FFA thì không ai được điểm */
  onEnvDeath(victimTeam) {
    if (this.state !== 'playing') return;
    if (this.variant === 'team') {
      this.onKill(victimTeam === 'A' ? 'B' : 'A');
    }
  },

  /* ── 🔫 GUN GAME: hạ gục → đôn khẩu kế tiếp ── */
  _ggAdvance(team) {
    if (!this.ggLadder || !this.ggLadder.length) return;
    const ent = this._ggEntity(team);
    if (!ent) return;
    const next = (this.ggLevels[team] || 0) + 1;
    if (next >= this.ggLadder.length) {
      // hạ gục bằng khẩu CUỐI → vô địch
      this.ggLevels[team] = this.ggLadder.length;
      if (team === this.playerTeam) {
        showToast('🏆 KHẨU CUỐI — BẠN VÔ ĐỊCH GUN GAME!');
      }
      return;
    }
    this.ggLevels[team] = next;
    this._giveGG(ent, next);
    if (team === this.playerTeam) {
      showToast('🔫 LÊN CẤP: ' + this.ggLadder[next].name + ' (' + (next + 1) + '/' + this.ggLadder.length + ')');
      AudioFX.reloadEnd();
    }
  },

  _ggEntity(team) {
    if (team === this.playerTeam) return Player.obj;
    return Bots.list.find((b) => b.team === team) || null;
  },

  _giveGG(ent, lvl) {
    const w = this.ggLadder[lvl];
    if (!w) return;
    const magSize = window.GunUp ? GunUp.mag(w) : w.mag;
    if (ent.owned) { // NGƯỜI CHƠI
      ent.owned = new Set([w.id]);
      const i = Weapons.list.indexOf(w);
      ent.wi = i;
      ent.mags[i] = magSize;
      ent.spare[i] = Infinity;
      ent.reloading = 0;
      ent.cooldown = 0;
    } else { // BOT
      ent.weapon = w;
      ent.mag = magSize;
      ent.spare = Infinity;
      ent.reloadT = 0;
      ent.target = null;
    }
  },

  // người gục → đợi hồi sinh (nếu trận chưa kết thúc)
  // 🤝 co-op/versus mạng: quét TẤT CẢ người — ai gục thì ĐỘI ĐỊCH +1 điểm,
  // hồi sinh tại spawn ĐỘI MÌNH (chơi đơn: chỉ có người đội A — đúng behavior cũ)
  update(dt) {
    if (this.state !== 'playing') return;
    for (const p of Player.list) {
      if (p.hp > 0) continue;
      if (!p.deadTimer) {
        p.deadTimer = Config.DM.RESPAWN;
        Particles.poof(p.x + p.w / 2, p.y + p.h / 2);
        Level.splatter(p.x + p.w / 2, p.y + p.h / 2, 0, true);
        if (this.variant === 'team') {
          // đội đối phương ăn điểm khi "hạ" được người này
          const enemy = p.team === 'A' ? 'B' : 'A';
          if (enemy === 'A') this.scoreA++; else this.scoreB++;
          if (this._checkEnd()) return;
        } else {
          // FFA/GunGame: ai bắn phát cuối thì được điểm (lastHitBy nhớ trong Player.hit)
          const killer = p.lastHitBy;
          if (killer && killer.team && killer.team !== p.team && this.scores) {
            this.scores[killer.team] = (this.scores[killer.team] || 0) + 1;
            if (this.variant === 'gungame') this._ggAdvance(killer.team);
          }
          if (this._checkEnd()) return;
        }
      }
      p.deadTimer -= dt;
      if (p.deadTimer <= 0) {
        p.deadTimer = 0;
        const sp = this.spawnPoint(this.variant === 'team' ? p.team : 'P');
        p.x = sp.x; p.y = sp.y - 52;
        p.vx = 0; p.vy = 0;
        p.hp = p.maxHp;
        p.dead = false; // sống lại — đạn địch có thể trúng tiếp
        p.lastHitBy = null;
        p.airJumps = 0;
        // nạp đầy đạn các SÚNG ĐANG CÓ (chưa lụm thì chưa có đạn) — 🔧 theo băng nâng cấp
        Weapons.list.forEach((w, i) => { if (p.owned.has(w.id)) p.mags[i] = (window.GunUp ? GunUp.mag(w) : w.mag); });
        Particles.smoke(sp.x, sp.y - 20, 4);
      }
    }
  },
};
