/* =========================================================
 * 💾 RUN — lưu tiến trình chế độ SINH TỒN để "TIẾP TỤC" sau
 *
 * Checkpoint ghi SAU MỖI WAVE (lúc chọn đường đi) — không ghi mỗi frame:
 *   seed · wave · điểm · kill · vàng trong trận · máu · súng đang có ·
 *   map · loại trận kế · modifier/event đang chờ · chuỗi nghỉ (lastRest).
 *
 * Chỉ 1 checkpoint (ss_run). Chết → xoá. Sang trận mới → ghi đè.
 * Không đụng tới vàng tích luỹ (ss_gold) hay nâng cấp — đó là save vĩnh viễn.
 * ========================================================= */
window.RunSave = {
  KEY: 'ss_run',

  /* gói lại toàn bộ trạng thái cần để chơi tiếp */
  _payload() {
    const p = Player.obj;
    if (!p) return null;
    const wave = Wave;
    return {
      v: 1,
      at: Date.now(),
      map: Game._waveMap || 'deck',
      seed: wave.seed,
      num: wave.num,
      score: wave.score,
      kills: wave.kills,
      nodeType: wave.nodeType,
      lastRest: !!wave.lastRest,
      bossCleared: !!wave.bossCleared,
      mods: Object.assign({}, wave.mods),
      perk: (window.RunPerk ? RunPerk.picked : null), // 🎯 perk đầu run đang dùng
      // súng: id + băng hiện tại + đạn dự trữ của từng khẩu đang có
      weapons: Weapons.list.map((w, i) => ({
        id: w.id,
        owned: p.owned.has(w.id),
        mag: p.mags[i],
        spare: p.spare && p.spare[i] === Infinity ? -1 : ((p.spare && p.spare[i]) || 0),
      })).filter((x) => x.owned),
      wi: p.wi,
      hp: p.hp,
      maxHp: p.maxHp,
      money: p.money || 0,
      // 🌐 co-op: người 2 (nếu đang chơi mạng) — máu + vàng riêng
      p2: Player.list[1] ? { hp: Player.list[1].hp, money: Player.list[1].money || 0 } : null,
    };
  },

  /* gọi ở mỗi lần dọn wave (wave.js) — ghi checkpoint */
  save() {
    try {
      // 🧱 vô tận có checkpoint riêng (`ss_endless`), không ghi đè run thường
      if (window.Game && Game._endlessMode) return false;
      const d = this._payload();
      if (!d) return false;
      // không lưu khi đã gục / đã kết thúc
      if (Wave.over || !Player.obj || Player.obj.hp <= 0) return false;
      Save.setJSON(this.KEY, d);
      return true;
    } catch (e) { return false; }
  },

  /* checkpoint đang có (null nếu không có / dữ liệu hỏng) */
  load() {
    const d = Save.getJSON(this.KEY, null);
    if (!d || typeof d !== 'object') return null;
    // 🐞 kiểm tra KIỂU chứ không kiểm tra truthy: num = 0 là số hợp lệ
    if (typeof d.seed !== 'number' || typeof d.num !== 'number') return null;
    return d;
  },

  has() { return !!this.load(); },

  clear() {
    Save.remove(this.KEY);
  },

  /* mô tả ngắn để hiện trên nút TIẾP TỤC */
  label() {
    const d = this.load();
    if (!d) return '';
    const mapName = (window.Maps && Maps[d.map]) ? Maps[d.map].name : d.map;
    return 'Wave ' + d.num + ' · ' + d.score + ' điểm · ' + mapName;
  },

  /* 🌐 co-op: máy khác dùng checkpoint không hợp lệ (máu/tiến trình khác máy)
   * → trận mạng luôn bắt đầu mới, không "tiếp tục" nửa chừng. */
  restore(data) {
    const d = data || this.load();
    if (!d) return null;
    // trả dữ liệu đã chuẩn hoá để main.js áp vào trận mới
    return {
      map: (window.Maps && Maps[d.map]) ? d.map : 'deck',
      seed: d.seed,
      num: d.num,
      score: d.score,
      kills: d.kills,
      nodeType: d.nodeType || null,
      lastRest: !!d.lastRest,
      bossCleared: !!d.bossCleared,
      mods: d.mods || {},
      perk: d.perk || null,
      weapons: Array.isArray(d.weapons) ? d.weapons : [],
      wi: d.wi || 0,
      hp: d.hp,
      maxHp: d.maxHp,
      money: d.money || 0,
      p2: d.p2 || null,
    };
  },
};
