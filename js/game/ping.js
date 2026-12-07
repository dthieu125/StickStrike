/* =========================================================
 * PING — 📢 báo nhau trong co-op bằng marker thế giới
 * • Giữ phím `ping` → hiện bánh 4 lựa chọn quanh nhân vật.
 *   Thả phím (hoặc giữ quá MAX_HOLD) = gửi mục đang trỏ tới.
 * • Solo: marker chỉ hiện trên máy mình (vẫn hữu ích để đánh dấu chỗ).
 * • Co-op: host gửi qua Net.fx; guest gửi {t:'ping'} để host vẽ hộ.
 * • Marker ngoài màn hình có mũi tên ở mép chỉ hướng + khoảng cách.
 * ========================================================= */
window.Ping = {
  list: [],
  open: false,     // đang mở bánh chọn
  sel: 0,          // mục đang trỏ (index trong Config.PING.TYPES)
  cd: 0,           // hồi chiêu gửi
  _held: false,
  _holdT: 0,
  _closeT: 0,      // đóng bánh SAU frame chọn phím số (để Player không đổi súng cùng frame)

  reset() {
    this.list.length = 0;
    this.open = false;
    this.sel = 0;
    this.cd = 0;
    this._held = false;
    this._holdT = 0;
    this._closeT = 0;
  },

  cfg() { return (window.Config && Config.PING) || { CD: 2, LIFE: 4, MAX: 6, MAX_HOLD: 2.5, TYPES: [] }; },

  types() { return this.cfg().TYPES || []; },

  isOpen() { return this.open; },

  typeById(id) {
    return this.types().find((t) => t.id === id) || this.types()[0] || null;
  },

  /* Thêm 1 marker vào danh sách (cũ nhất bị đẩy khi vượt MAX) */
  add(kindId, x, y, name) {
    const t = this.typeById(kindId);
    if (!t) return null;
    const P = this.cfg();
    this.list.push({ id: t.id, icon: t.icon, label: t.label, color: t.color,
      x, y, name: name || '', t: 0, life: P.LIFE || 4 });
    while (this.list.length > (P.MAX || 6)) this.list.shift();
    return this.list[this.list.length - 1];
  },

  /* Gửi ping tại (x, y) — kiểm tra hồi chiêu + đồng bộ mạng */
  sendAt(kindId, x, y) {
    if (this.cd > 0) { if (window.AudioFX) AudioFX.empty(); return false; }
    return this._emit(kindId, x, y, true);
  },

  /* ── internal: phát marker SAU khi đã qua kiểm tra hồi chiêu ── */
  _emit(kindId, x, y, isLocal) {
    const t = this.typeById(kindId);
    if (!t) return false;
    this.add(t.id, x, y, isLocal ? 'BẠN' : '');
    this.cd = this.cfg().CD || 2;
    if (window.AudioFX && AudioFX._tone) {
      AudioFX._tone(isLocal ? 720 : 820, isLocal ? 980 : 1080, 0.12, 'triangle', 0.12);
    }
    if (isLocal && window.Net) {
      if (Net.mode === 'host' && Net.peer) Net.fx({ k: 'ping', id: t.id, x, y, who: 0 });
      else if (Net.mode === 'guest') Net.send({ t: 'ping', id: t.id, x, y });
    }
    return true;
  },

  /* Gửi nhanh 1 loại (dùng cho nút mobile 📢) — marker ngay trên đầu mình */
  quick(kindId) {
    const p = window.Player && Player.obj;
    if (!p || p.hp <= 0) return false;
    if (this.cd > 0) { if (window.AudioFX) AudioFX.empty(); return false; }
    return this._emit(kindId, p.x + p.w / 2, p.y - 6, true);
  },

  /* Marker do máy kia gửi — `x,y` là toạ độ THẾ GIỚI, name tuỳ chọn */
  remoteAt(kindId, x, y, name) {
    const before = this.list.length;
    this.add(kindId, x, y, name || 'BẠN 2');
    if (window.AudioFX && AudioFX._tone && this.list.length >= before) {
      AudioFX._tone(620, 880, 0.12, 'sine', 0.1);
    }
  },

  /* Host nhận ping của bạn 2: lấy vị trí NGƯỜI 2 (host là nguồn chân lý) */
  remoteFromPlayer(kindId, p2) {
    if (!p2) return;
    this.remoteAt(kindId, p2.x + p2.w / 2, p2.y - 8, 'BẠN 2');
  },

  /* chọn mục theo góc chuột so với nhân vật */
  _pickByAngle(angle) {
    const arr = this.types();
    let best = 0, bestD = 1e9;
    for (let i = 0; i < arr.length; i++) {
      // khoảng cách góc trên vòng tròn
      let d = Math.abs(((angle - arr[i].ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  },

  /* Cập nhật mỗi frame — gọi TRƯỚC Player.update để chặn bắn khi mở bánh */
  update(dt, p, inp, mouseWorld) {
    this.cd = Math.max(0, this.cd - dt);
    if (this._closeT > 0) {
      this._closeT -= dt;
      if (this._closeT <= 0) this.open = false;
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i];
      m.t += dt;
      if (m.t >= m.life) this.list.splice(i, 1);
    }
    if (!inp || !p || p.hp <= 0) { this.open = false; this._held = false; return; }

    const pressed = inp.wasPressed ? inp.wasPressed('ping') : false;
    const held = inp.isDown ? inp.isDown('ping') : false;

    if (!this._held && pressed) {
      this._held = true;
      this._holdT = 0;
      this._closeT = 0;
      this.open = false; // chỉ mở bánh khi đã có hồi chiêu sẵn sàng
      if (this.cd <= 0) {
        this.open = true;
        const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
        const ang = Math.atan2((mouseWorld ? mouseWorld.y : cy) - cy,
          (mouseWorld ? mouseWorld.x : cx) - cx);
        this.sel = this._pickByAngle(ang);
      } else if (window.AudioFX) AudioFX.empty();
    }

    if (this._held) {
      this._holdT += dt;
      if (this.open) {
        // phím số 1-4 chọn nhanh rồi gửi luôn
        for (let i = 0; i < Math.min(4, this.types().length); i++) {
          if (inp.wasPressed('slot' + i)) {
            this.sel = i;
            this._sendSelected(p, mouseWorld);
            this._held = false;
            this._holdT = 0;
            this._closeT = 0.001; // frame này vẫn coi là mở → Player không đổi súng
            return;
          }
        }
        const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
        const ang = Math.atan2((mouseWorld ? mouseWorld.y : cy) - cy,
          (mouseWorld ? mouseWorld.x : cx) - cx);
        this.sel = this._pickByAngle(ang);
      }
      const timeout = this.cfg().MAX_HOLD || 2.5;
      if (!held || this._holdT >= timeout) {
        if (this.open) {
          // nhấn nhả thật nhanh (<0.15s) = ping NGUY HIỂM tại chỗ đang ngắm
          if (this._holdT < 0.15) {
            const x = mouseWorld ? mouseWorld.x : p.x + p.w / 2;
            const y = mouseWorld ? mouseWorld.y : p.y + p.h / 2;
            this._emit('danger', x, y, true);
          } else {
            this._sendSelected(p, mouseWorld);
          }
        }
        this.open = false;
        this._held = false;
        this._holdT = 0;
      }
    }
  },

  _sendSelected(p, mouseWorld) {
    const t = this.types()[this.sel];
    if (!t || !p) return false;
    const x = mouseWorld ? mouseWorld.x : p.x + p.w / 2;
    const y = mouseWorld ? mouseWorld.y : p.y + p.h / 2;
    return this._emit(t.id, x, y, true);
  },

  /* ═══ VẼ TRONG THẾ GIỚI (đã ở hệ toạ độ camera) ═══ */
  draw(ctx, time) {
    for (const m of this.list) {
      const left = m.life - m.t;
      const a = left < 0.7 ? Math.max(0, left / 0.7) : 1;
      const pulse = 1 + 0.12 * Math.sin((time || 0) * 7 + m.x * 0.01);
      ctx.save();
      ctx.globalAlpha = a;
      // vòng lan
      ctx.beginPath();
      ctx.arc(m.x, m.y, (this.cfg().RADIUS || 28) * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = m.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      // nền + icon
      ctx.beginPath();
      ctx.arc(m.x, m.y, 15, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(6,10,20,0.82)';
      ctx.fill();
      ctx.strokeStyle = m.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(m.icon, m.x, m.y + 1);
      // nhãn
      ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
      const txt = m.label + (m.name ? ' · ' + m.name : '');
      const tw = (ctx.measureText ? ctx.measureText(txt).width : 80) + 10;
      ctx.fillStyle = 'rgba(6,10,20,0.78)';
      ctx.fillRect(m.x - tw / 2, m.y - 42, tw, 16);
      ctx.fillStyle = m.color;
      ctx.fillText(txt, m.x, m.y - 34);
      ctx.restore();
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  },

  /* ═══ VẼ TRÊN MÀN HÌNH: mũi tên ngoài khung + bánh chọn ═══ */
  drawOverlay(ctx, viewW, viewH, p, time) {
    const P = this.cfg();
    const cxs = viewW / 2, cys = viewH / 2;
    const edge = P.EDGE || 46;
    // marker ngoài màn hình → mũi tên mép
    for (const m of this.list) {
      const dx = (window.Level && Level.wrapDx) ? Level.wrapDx(m.x - (Camera.x + viewW / 2))
        : m.x - (Camera.x + viewW / 2);
      const dy = m.y - (Camera.y + viewH / 2);
      const sx = cxs + dx, sy = cys + dy;
      if (sx > edge + 20 && sx < viewW - edge - 20 && sy > edge + 40 && sy < viewH - edge - 20) continue;
      const len = Math.hypot(dx, dy) || 1;
      const nx = dx / len, ny = dy / len;
      // kẹp vào hình chữ nhật trong màn hình
      const kx = nx !== 0 ? (cxs - edge - 16) / Math.abs(nx) : 1e9;
      const ky = ny !== 0 ? (cys - edge - 30) / Math.abs(ny) : 1e9;
      const k = Math.min(kx, ky);
      const ax = cxs + nx * k, ay = cys + ny * k;
      const left = m.life - m.t;
      const a = left < 0.7 ? Math.max(0, left / 0.7) : 1;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(ax, ay);
      ctx.rotate(Math.atan2(ny, nx));
      ctx.beginPath();
      ctx.moveTo(14, 0); ctx.lineTo(-6, -9); ctx.lineTo(-6, 9); ctx.closePath();
      ctx.fillStyle = m.color;
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = m.color;
      ctx.fillText(m.icon, ax, ay - 18);
      const dist = Math.round(Math.hypot(dx, dy) / 32);
      ctx.font = '600 9px Consolas, monospace';
      ctx.fillStyle = 'rgba(230,240,255,0.8)';
      ctx.fillText(dist + 'm', ax, ay + 8);
      ctx.restore();
    }

    // bánh chọn 4 hướng
    if (this.open && p) {
      const cx = p.x + p.w / 2 - Camera.x;
      const cy = p.y + p.h / 2 - Camera.y;
      const arr = this.types();
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(cx, cy, 92, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(4,8,16,0.55)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,220,255,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      for (let i = 0; i < arr.length; i++) {
        const t = arr[i];
        const bx = cx + Math.cos(t.ang) * 74;
        const by = cy + Math.sin(t.ang) * 74;
        const on = i === this.sel;
        const pulse = on ? 1.08 + 0.06 * Math.sin((time || 0) * 8) : 1;
        ctx.beginPath();
        ctx.arc(bx, by, 26 * pulse, 0, Math.PI * 2);
        ctx.fillStyle = on ? t.color : 'rgba(10,16,28,0.9)';
        ctx.fill();
        ctx.strokeStyle = t.color;
        ctx.lineWidth = on ? 3 : 1.5;
        ctx.stroke();
        ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = on ? '#071019' : '#fff';
        ctx.fillText(t.icon, bx, by + 1);
        ctx.font = '700 9px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = on ? '#071019' : t.color;
        ctx.fillText(t.label, bx, by + 34);
      }
      ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#dff6ff';
      ctx.fillText('THẢ PHÍM ĐỂ GỬI', cx, cy - 6);
      ctx.font = '600 9px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(190,220,245,0.75)';
      ctx.fillText('hoặc bấm 1-4', cx, cy + 12);
      ctx.restore();
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  },
};
