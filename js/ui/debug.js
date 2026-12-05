/* =========================================================
 * DEBUG — overlay ?debug (bật/tắt bằng F3)
 * Hiện FPS, số entity và hitbox. CHỈ để soi lỗi, không đụng gameplay.
 *   ?debug          → bật sẵn khi mở trang
 *   F3              → bật/tắt bất cứ lúc nào
 * ========================================================= */
(function () {
  const q = (window.location && window.location.search) || '';
  let enabled = /(?:^|[?&])debug(?:[=&]|$)/.test(q);

  /* ── gom entity đang sống từ các module global (thiếu module nào cũng chạy) ── */
  function _arr(owner, key) {
    const o = window[owner];
    if (!o) return [];
    const a = key ? o[key] : o;
    return Array.isArray(a) ? a : [];
  }

  function counts() {
    return {
      player: _arr('Player', 'list').length,
      bot: _arr('Bots', 'list').length,
      monster: _arr('Monsters', 'list').length,
      bullet: _arr('Bullets', 'projectiles').length,
      tracer: _arr('Bullets', 'tracers').length,
      particle: _arr('Particles', 'list').length,
      pickup: _arr('Pickups', 'list').length + _arr('Pickups', 'health').length,
      gadget: _arr('Gadgets', 'list').length,
      prop: _arr('Props', 'list').length,
      tree: _arr('Trees', 'list').length,
      hazard: _arr('Hazards', 'list').length,
    };
  }

  /* ── danh sách hitbox AABB để vẽ (kèm màu theo loại) ── */
  const COLORS = {
    player: '#4dff88', bot: '#ffd166', monster: '#ff5d5d',
    bullet: '#7fdbff', pickup: '#ffe066', gadget: '#c77dff',
    prop: '#ff9f43', tree: '#5bd68a', hazard: '#ff6b6b',
  };

  function hitboxes() {
    const out = [];
    const push = (kind, list, pad) => {
      for (const e of list) {
        if (!e || e.dead || e.removed) continue;
        if (typeof e.x !== 'number' || typeof e.y !== 'number') continue;
        const w = typeof e.w === 'number' ? e.w : pad;
        const h = typeof e.h === 'number' ? e.h : pad;
        out.push({ kind, x: e.x, y: e.y, w, h, color: COLORS[kind] || '#fff' });
      }
    };
    push('player', _arr('Player', 'list'), 20);
    push('bot', _arr('Bots', 'list'), 20);
    push('monster', _arr('Monsters', 'list'), 20);
    push('pickup', _arr('Pickups', 'list'), 16);
    push('pickup', _arr('Pickups', 'health'), 16);
    push('gadget', _arr('Gadgets', 'list'), 16);
    push('prop', _arr('Props', 'list'), 16);
    push('tree', _arr('Trees', 'list'), 16);
    push('hazard', _arr('Hazards', 'list'), 16);
    // đạn: hitbox nhỏ quanh tâm
    for (const b of _arr('Bullets', 'projectiles')) {
      if (!b || typeof b.x !== 'number' || typeof b.y !== 'number') continue;
      out.push({ kind: 'bullet', x: b.x - 3, y: b.y - 3, w: 6, h: 6, color: COLORS.bullet });
    }
    return out;
  }

  /* ── vẽ hitbox trong hệ toạ độ THẾ GIỚI (gọi bên trong Camera.apply) ── */
  function drawWorld(ctx) {
    if (!enabled) return;
    ctx.save();
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    for (const b of hitboxes()) {
      ctx.strokeStyle = b.color;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  /* ── vẽ bảng số liệu ở góc trên trái (hệ toạ độ MÀN HÌNH) ── */
  function drawHud(ctx, viewW, viewH, fps) {
    if (!enabled) return;
    const c = counts();
    const lines = [
      'FPS ' + (fps | 0),
      'player ' + c.player + '  bot ' + c.bot + '  monster ' + c.monster,
      'bullet ' + c.bullet + '/' + c.tracer + '  particle ' + c.particle,
      'pickup ' + c.pickup + '  gadget ' + c.gadget + '  prop ' + c.prop,
      'tree ' + c.tree + '  hazard ' + c.hazard,
    ];
    ctx.save();
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const w = 250, lh = 17, h = lines.length * lh + 10;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(8, 8, w, h);
    ctx.fillStyle = '#9dffb0';
    for (let i = 0; i < lines.length; i++) ctx.fillText(lines[i], 16, 13 + i * lh);
    ctx.fillStyle = 'rgba(160,255,180,0.55)';
    ctx.fillText('F3: tắt debug', 16, 13 + lines.length * lh);
    ctx.restore();
  }

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'F3') return;
    e.preventDefault();
    enabled = !enabled;
  });

  window.DebugOverlay = {
    get enabled() { return enabled; },
    setEnabled(v) { enabled = !!v; },
    toggle() { enabled = !enabled; return enabled; },
    counts,
    hitboxes,
    drawWorld,
    drawHud,
  };
})();
