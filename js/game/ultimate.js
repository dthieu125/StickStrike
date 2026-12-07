/* =========================================================
 * ⚡ ULTIMATE — thần kỹ nạp bằng sát thương, phím Y
 * • 3 chiêu chọn ở ⚙️ Cài đặt (lưu 'ss_ult').
 * • Nạp riêng từng người chơi 0 → 100 (Config.ULT.CHARGE_DMG).
 * • Solo/host mô phỏng; guest bấm Y → gửi {t:'ultact'} để host làm hộ.
 * • Hiệu ứng: NGỪNG THỜI GIAN · OANH KÍCH · CUỒNG NỘ.
 * ========================================================= */
window.Ultimate = {
  stopT: 0,      // ⏳ thời gian còn lại của NGỪNG THỜI GIAN (toàn trận)
  flashT: 0,     // chớp màn hình khi vừa kích hoạt

  cfg() {
    return (window.Config && Config.ULT) || { MAX: 100, CHARGE_DMG: 0.9, DEFAULT: 'timestop', SKILLS: [] };
  },

  def(id) {
    const C = this.cfg();
    return (C.SKILLS || []).find((s) => s.id === id) || (C.SKILLS || [])[0]
      || { id: 'timestop', icon: '⏳', name: 'NGỪNG THỜI GIAN', color: '#7df3ff', dur: 3, slow: 0.15 };
  },

  /* chiêu đang chọn — đọc localStorage mỗi lần để đổi ở Cài đặt là ăn ngay */
  selected() {
    let id = this.cfg().DEFAULT || 'timestop';
    try { id = Save.get('ss_ult', id); } catch (e) { /* bỏ qua */ }
    return this.def(id).id;
  },

  setSkill(id) {
    const d = this.def(id);
    try { Save.set('ss_ult', d.id); } catch (e) { /* bỏ qua */ }
    return d.id;
  },

  cycle() {
    const arr = this.cfg().SKILLS || [];
    if (!arr.length) return this.selected();
    const i = arr.findIndex((s) => s.id === this.selected());
    return this.setSkill(arr[(i + 1) % arr.length].id);
  },

  /* ── nạp ── */
  ready(p) { return !!p && p.hp > 0 && (p.ultCharge || 0) >= this.cfg().MAX; },

  charge(p, amount) {
    if (!p || amount <= 0 || p.ultCharge === undefined) return;
    p.ultCharge = Math.min(this.cfg().MAX || 100, (p.ultCharge || 0) + amount);
  },

  /* Bullet gọi sau mỗi lần gây sát thương thật */
  onDamage(owner, amount) {
    if (!owner || !(amount > 0)) return;
    const metaMul = (window.Meta ? Meta.ultMul(owner) : 1); // 🌳 META NẠP THẦN KỸ
    this.charge(owner, amount * (this.cfg().CHARGE_DMG || 0.9) * metaMul);
  },

  /* hệ số sát thương / tốc bắn của CUỒNG NỘ */
  dmgMul(p) {
    return p && p.ultFrenzyT > 0 ? 1 + (this.def('frenzy').dmg || 0) : 1;
  },
  rateMul(p) {
    return p && p.ultFrenzyT > 0 ? (this.def('frenzy').rate || 0.7) : 1;
  },

  /* quái/bot chậm 85% khi NGỪNG THỜI GIAN */
  enemyScale() { return this.stopT > 0 ? (this.def('timestop').slow || 0.15) : 1; },

  /* ── mỗi frame (host/solo) ── */
  update(dt, players) {
    this.stopT = Math.max(0, this.stopT - dt);
    this.flashT = Math.max(0, this.flashT - dt);
    const list = players || (window.Player && Player.list) || [];
    for (const p of list) {
      if (p.ultFrenzyT > 0) p.ultFrenzyT = Math.max(0, p.ultFrenzyT - dt);
    }
  },

  /* ── kích hoạt (host/solo; guest gửi mạng) ── */
  activate(p, mouseWorld) {
    if (!p || p.hp <= 0) return false;

    /* máy GUEST không mô phỏng — nhờ host dùng hộ */
    if (window.Net && Net.mode === 'guest') {
      const x = (mouseWorld && Number.isFinite(mouseWorld.x)) ? mouseWorld.x : p.x + p.w / 2;
      const y = (mouseWorld && Number.isFinite(mouseWorld.y)) ? mouseWorld.y : p.y + p.h / 2;
      Net.send({ t: 'ultact', id: p.ultSkill || this.selected(), x, y });
      return false;
    }

    if (!this.ready(p)) {
      if (window.AudioFX) AudioFX.empty();
      return false;
    }

    const skill = this.def(p.ultSkill || this.selected());
    const mx = (mouseWorld && Number.isFinite(mouseWorld.x)) ? mouseWorld.x : p.x + p.w / 2;
    const my = (mouseWorld && Number.isFinite(mouseWorld.y)) ? mouseWorld.y : p.y + p.h / 2;
    p.ultCharge = 0;
    p.ultSkill = skill.id;
    this.flashT = 0.35;

    if (skill.id === 'timestop') this._timeStop(p, skill);
    else if (skill.id === 'strike') this._strike(p, skill, mx, my);
    else if (skill.id === 'frenzy') this._frenzy(p, skill);

    this._announce(p, skill, mx, my);
    return true;
  },

  _timeStop(p, skill) {
    this.stopT = Math.max(this.stopT, skill.dur || 3);
    if (window.Particles && Particles.ring) {
      Particles.ring(p.x + p.w / 2, p.y + p.h / 2, 80, skill.color || '#7df3ff');
    }
    if (window.showToast) showToast('⏳ NGỪNG THỜI GIAN — quái chậm 85% trong ' + (skill.dur || 3) + 's!');
    if (window.AudioFX && AudioFX._tone) AudioFX._tone(900, 180, 0.5, 'sine', 0.18);
  },

  _strike(p, skill, mx, my) {
    const n = skill.count || 3;
    const R = skill.offset || 110;
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n - Math.PI / 2;
      const x = mx + Math.cos(a) * R;
      const y = my + Math.sin(a) * R;
      if (window.Bullets) {
        Bullets.explode(x, y, {
          damage: skill.damage || 120,
          explodeRadius: skill.radius || 130,
          shakeOnBoom: 8,
        }, p.team, p);
      }
    }
    if (window.showToast) showToast('💥 OANH KÍCH! 3 vụ nổ quanh con trỏ');
    if (window.AudioFX && AudioFX._tone) AudioFX._tone(140, 50, 0.4, 'sawtooth', 0.22);
  },

  _frenzy(p, skill) {
    p.ultFrenzyT = Math.max(p.ultFrenzyT || 0, skill.dur || 5);
    const heal = Math.round((p.maxHp || 100) * (skill.heal || 0.15));
    p.hp = Math.min(p.maxHp || 100, p.hp + heal);
    if (window.Particles) {
      if (Particles.ring) Particles.ring(p.x + p.w / 2, p.y + p.h / 2, 60, skill.color || '#ff6b6b');
      if (Particles.text) Particles.text(p.x + p.w / 2, p.y - 18, '+' + heal + '❤️', '#7ef27a', 12);
    }
    if (window.showToast) showToast('🔥 CUỒNG NỘ — +60% dame · +30% tốc bắn · +' + heal + ' máu');
    if (window.AudioFX && AudioFX._tone) AudioFX._tone(240, 720, 0.3, 'triangle', 0.2);
  },

  /* host báo hiệu ứng sang guest */
  _announce(p, skill, x, y) {
    if (window.Net && Net.mode === 'host' && Net.peer) {
      Net.fx({ k: 'ult', id: skill.id, x, y, who: p.idx || 0 });
    }
  },

  /* guest nhận fx từ host */
  onRemoteFx(ev) {
    const d = this.def(ev.id);
    if (window.Particles && Particles.ring) Particles.ring(ev.x, ev.y, 70, d.color || '#7df3ff');
    if (window.showToast) {
      showToast((ev.who ? '🤝 BẠN 2' : '⚡ ĐỒNG ĐỘI') + ' dùng ' + d.icon + ' ' + d.name);
    }
  },

  /* ── vẽ ── */
  drawAura(ctx, p, time) {
    if (!p || !(p.ultFrenzyT > 0)) return;
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    const a = 0.18 + 0.06 * Math.sin((time || 0) * 12);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath();
    ctx.arc(cx, cy, 34 + 4 * Math.sin((time || 0) * 9), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = a + 0.3;
    ctx.strokeStyle = '#ffb347';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  },

  drawOverlay(ctx, viewW, viewH, time) {
    if (this.stopT > 0) {
      ctx.save();
      ctx.globalAlpha = 0.08 + 0.03 * Math.sin((time || 0) * 6);
      ctx.fillStyle = '#7df3ff';
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.globalAlpha = 0.95;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#dff6ff';
      ctx.fillText('⏳ NGỪNG THỜI GIAN ' + Math.ceil(this.stopT) + 's', viewW / 2, 74);
      ctx.restore();
    }
    if (this.flashT > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.35, this.flashT * 1.2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  },

  /* thanh nạp dưới thanh máu */
  drawHud(ctx, p, viewW, viewH, time) {
    if (!p) return;
    const d = this.def(p.ultSkill || this.selected());
    const max = this.cfg().MAX || 100;
    const pct = Math.max(0, Math.min(1, (p.ultCharge || 0) / max));
    const x = 24, y = viewH - 51, w = 190, h = 7;
    ctx.save();
    ctx.fillStyle = 'rgba(6,10,20,0.7)';
    ctx.fillRect(x - 4, y - 3, w + 8, h + 6);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x, y, w, h);
    const full = pct >= 1;
    ctx.fillStyle = full ? (Math.floor((time || 0) * 6) % 2 ? '#ffffff' : d.color) : d.color;
    ctx.fillRect(x, y, w * pct, h);
    ctx.font = '700 10px Consolas, monospace';
    ctx.fillStyle = full ? '#ffe066' : 'rgba(220,235,255,0.8)';
    ctx.fillText(d.icon + ' ' + (full ? 'SẴN SÀNG · Y' : Math.floor(pct * 100) + '%'), x + w + 8, y - 2);
    ctx.restore();
  },
};
