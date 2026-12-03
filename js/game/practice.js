/* =========================================================
 * 🎯 PRACTICE — MAP TẬP BẮN THỬ
 *
 * Phòng tập trước đây chỉ đo DPS. Module này dựng MAP RIÊNG để
 * bắn thử mọi loại súng bằng cảm giác thật:
 *   • Bia bắn cung nhiều VÒNG TRÒN ĐỒNG TÂM (điểm theo vòng)
 *   • Bù nhìn gỗ: bắn hết máu rồi TỰ DỰNG LẠI sau vài giây
 *   • Boss giả lập: hết máu TỰ HỒI ĐẦY, bắn bao lâu cũng được
 *   • Cây cối (js/game/trees.js) bắn đổ rồi TỰ MỌC LẠI
 *   • Mọi súng mở khoá + đạn dự trữ ∞ (main.js.startPractice)
 *
 * Mục tiêu đăng ký vào Combatants với team 'T' — đạn của người
 * chơi (team 'P') trúng bình thường, nhưng KHÔNG bắn trúng nhau.
 * ========================================================= */
window.Practice = {
  list: [],
  stats: { dmg: 0, hits: 0, best: 0, heals: 0, downs: 0, rings: 0 },

  clear() {
    for (const t of this.list) Combatants.unregister(t);
    this.list.length = 0;
  },

  /* Dựng toàn bộ bia theo mapDef.practiceTargets.
   * Toạ độ ghi theo map GỐC (px) → cộng offset khi map nới 2 bên. */
  spawnForMap(mapDef) {
    this.clear();
    this.stats = { dmg: 0, hits: 0, best: 0, heals: 0, downs: 0, rings: 0 };
    const ox = Level.offsetX || 0;
    const specs = (mapDef && mapDef.practiceTargets) || [];
    for (const s of specs) {
      const t = this._make(s, ox);
      if (!t) continue;
      this.list.push(t);
      Combatants.register(t);
    }
    return this.list.length;
  },

  _make(spec, ox) {
    if (spec.kind === 'ring') return this._makeRing(spec, ox);
    if (spec.kind === 'scare') return this._makeScare(spec, ox);
    if (spec.kind === 'boss') return this._makeBoss(spec, ox);
    return null;
  },

  /* ── BIA VÒNG TRÒN ĐỒNG TÂM ── */
  _makeRing(spec, ox) {
    const r = spec.r || 50;
    const lift = spec.lift || 0;
    const cx = spec.x + ox;
    const bottom = spec.bottom;
    const cy = bottom - lift - r;
    return {
      kind: 'ring', team: 'T',
      x: cx - r, y: cy - r, w: r * 2, h: r * 2,
      cx, cy, r, standY: bottom,
      dead: false, hp: 1e9, maxHp: 1e9, headRatio: 0.24,
      bloodColor: '#7df3ff', untargetable: false,
      flash: 0, hits: 0, taken: 0, score: 0,
      hit(dmg, isHead, hx, hy) {
        this.flash = 0.12;
        this.hits++;
        this.taken += dmg;
        const d = Math.hypot((hx == null ? this.cx : hx) - this.cx,
          (hy == null ? this.cy : hy) - this.cy) / this.r;
        this.score += d < 0.25 ? 100 : d < 0.45 ? 50 : d < 0.7 ? 25 : 10;
        const S = window.Practice.stats;
        S.dmg += dmg; S.hits++; S.rings++;
        if (dmg > S.best) S.best = dmg;
        return dmg;
      },
    };
  },

  /* ── BÙ NHÌN GỖ (tự dựng lại sau khi gục) ── */
  _makeScare(spec, ox) {
    const w = spec.w || 52, h = spec.h || 104;
    const bottom = spec.bottom;
    return {
      kind: 'scare', team: 'T',
      x: spec.x + ox - w / 2, y: bottom - h, w, h,
      dead: false, hp: spec.hp || 360, maxHp: spec.hp || 360,
      headRatio: 0.22, bloodColor: '#d9a441', untargetable: false,
      flash: 0, respawnT: 0, respawnDelay: spec.respawn || 3,
      hit(dmg) {
        if (this.dead) return 0;
        this.flash = 0.12;
        this.hp = Math.max(0, this.hp - dmg);
        const S = window.Practice.stats;
        S.dmg += dmg; S.hits++;
        if (dmg > S.best) S.best = dmg;
        if (this.hp <= 0) {
          this.dead = true;
          this.respawnT = this.respawnDelay;
          S.downs++;
          Particles.text(this.x + this.w / 2, this.y + 12, '💀 GỤC', '#ffb347', 14, true);
        }
        return dmg;
      },
    };
  },

  /* ── BOSS GIẢ LẬP (hết máu tự hồi đầy) ── */
  _makeBoss(spec, ox) {
    const w = spec.w || 110, h = spec.h || 150;
    const bottom = spec.bottom;
    const maxHp = spec.hp || 2000;
    return {
      kind: 'boss', team: 'T',
      x: spec.x + ox - w / 2, y: bottom - h, w, h,
      dead: false, hp: maxHp, maxHp,
      headRatio: 0.2, bloodColor: '#ff6b6b', untargetable: false,
      flash: 0, heals: 0,
      hit(dmg, isHead, hx, hy) {
        this.flash = 0.12;
        this.hp -= dmg;
        const S = window.Practice.stats;
        S.dmg += dmg; S.hits++;
        if (dmg > S.best) S.best = dmg;
        if (this.hp <= 0) {
          this.hp = this.maxHp; // hồi máu NGAY — không bao giờ chết
          this.heals++;
          S.heals++;
          this.flash = 0.45;
          Particles.text(this.x + this.w / 2, this.y - 12, '💚 HỒI MÁU!', '#7ef27a', 18, true);
          Particles.add({
            type: 'ring', x: this.x + this.w / 2, y: this.y + this.h / 2,
            vx: 0, vy: 0, life: 0.5, size: 52, color: '#7ef27a',
          });
        }
        return dmg;
      },
    };
  },

  update(dt) {
    for (const t of this.list) {
      if (t.flash > 0) t.flash = Math.max(0, t.flash - dt);
      if (t.kind === 'scare' && t.dead) {
        t.respawnT -= dt;
        if (t.respawnT <= 0) {
          t.dead = false;
          t.hp = t.maxHp;
          t.flash = 0.25;
          Particles.poof(t.x + t.w / 2, t.y + t.h / 2);
          Particles.text(t.x + t.w / 2, t.y - 8, '🌾 DỰNG LẠI', '#7ef27a', 14, true);
        }
      }
    }

    /* Lỡ tự nổ lựu đạn / rơi khỏi map → hồi sinh ngay tại bệ bắn */
    const p = Player.obj;
    if (p && p.hp <= 0) {
      Player.respawnAt(p, Level.spawn.x, Level.spawn.y);
      if (window.showToast) showToast('🎯 Hồi sinh tại bệ bắn — thử tiếp!');
    }
  },

  draw(ctx) {
    for (const t of this.list) {
      if (t.kind === 'ring') this._drawRing(ctx, t);
      else if (t.kind === 'scare') this._drawScare(ctx, t);
      else if (t.kind === 'boss') this._drawBoss(ctx, t);
    }
  },

  _drawRing(ctx, t) {
    const { cx, cy, r } = t;
    // cột đỡ bia
    ctx.fillStyle = '#5a6478';
    ctx.fillRect(cx - 4, cy + r - 2, 8, Math.max(0, t.standY - (cy + r)));
    ctx.fillStyle = '#7c88a3';
    ctx.fillRect(cx - 7, t.standY - 8, 14, 8);

    // nền bia
    ctx.save();
    ctx.translate(cx, cy);
    const rings = [
      { k: 1.00, c: '#e9edf5' },
      { k: 0.82, c: '#c93a3a' },
      { k: 0.64, c: '#f4f4f4' },
      { k: 0.46, c: '#c93a3a' },
      { k: 0.28, c: '#ffd166' },
    ];
    for (const ring of rings) {
      ctx.fillStyle = ring.c;
      ctx.beginPath();
      ctx.arc(0, 0, r * ring.k, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(10,14,24,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff6cf';
    ctx.beginPath(); ctx.arc(0, 0, Math.max(2, r * 0.08), 0, Math.PI * 2); ctx.fill();
    // loé sáng khi trúng đạn
    if (t.flash > 0) {
      ctx.globalAlpha = Math.min(1, t.flash / 0.12);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  },

  _drawScare(ctx, t) {
    const cx = t.x + t.w / 2;
    const bottom = t.y + t.h;
    // gốc cột
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(cx - 5, bottom - 12, 10, 12);
    if (t.dead) {
      // còn trụ gãy + đồng hồ dựng lại
      ctx.fillStyle = '#8a6a43';
      ctx.fillRect(cx - 5, bottom - 34, 10, 22);
      ctx.fillStyle = 'rgba(255,179,71,0.9)';
      ctx.font = '700 12px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('🌾 ' + Math.max(0, Math.ceil(t.respawnT)) + 's', cx, bottom - 46);
      ctx.textAlign = 'left';
      return;
    }
    // cột dọc + thanh ngang
    ctx.fillStyle = '#8a6a43';
    ctx.fillRect(cx - 5, t.y + 18, 10, t.h - 18);
    ctx.fillRect(cx - 28, t.y + 34, 56, 8);
    // áo rơm
    ctx.fillStyle = '#b98a4a';
    ctx.fillRect(cx - 18, t.y + 38, 36, 34);
    // đầu rơm + mũ
    ctx.fillStyle = '#e3c27a';
    ctx.beginPath(); ctx.arc(cx, t.y + 20, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a5a2b';
    ctx.beginPath();
    ctx.moveTo(cx - 24, t.y + 10); ctx.lineTo(cx + 24, t.y + 10);
    ctx.lineTo(cx + 14, t.y - 2); ctx.lineTo(cx - 14, t.y - 2);
    ctx.closePath(); ctx.fill();
    // bia đỏ trên ngực
    ctx.fillStyle = '#c93a3a';
    ctx.beginPath(); ctx.arc(cx, t.y + 56, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f4f4f4';
    ctx.beginPath(); ctx.arc(cx, t.y + 56, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c93a3a';
    ctx.beginPath(); ctx.arc(cx, t.y + 56, 3, 0, Math.PI * 2); ctx.fill();
    if (t.flash > 0) {
      ctx.globalAlpha = Math.min(1, t.flash / 0.12) * 0.6;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(t.x, t.y, t.w, t.h);
      ctx.globalAlpha = 1;
    }
    // thanh máu nhỏ
    this._hpBar(ctx, t, '#ffb347');
  },

  _drawBoss(ctx, t) {
    const cx = t.x + t.w / 2;
    const bottom = t.y + t.h;
    // chân trụ
    ctx.fillStyle = '#3c4658';
    ctx.fillRect(cx - 26, bottom - 20, 16, 20);
    ctx.fillRect(cx + 10, bottom - 20, 16, 20);
    // thân giáp
    ctx.fillStyle = '#39445a';
    ctx.fillRect(cx - 30, t.y + 48, 60, 70);
    ctx.fillStyle = '#4a5873';
    ctx.fillRect(cx - 24, t.y + 56, 48, 16);
    // vai
    ctx.fillStyle = '#2f394c';
    ctx.fillRect(cx - 48, t.y + 46, 20, 26);
    ctx.fillRect(cx + 28, t.y + 46, 20, 26);
    // đầu giả + mắt đỏ
    ctx.fillStyle = '#55617a';
    ctx.beginPath(); ctx.arc(cx, t.y + 26, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff3b3b';
    ctx.beginPath(); ctx.arc(cx - 8, t.y + 24, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 8, t.y + 24, 3.4, 0, Math.PI * 2); ctx.fill();
    // vương miện vàng (boss giả)
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(cx - 18, t.y + 8);
    ctx.lineTo(cx - 12, t.y - 10);
    ctx.lineTo(cx - 4, t.y + 2);
    ctx.lineTo(cx, t.y - 14);
    ctx.lineTo(cx + 6, t.y + 2);
    ctx.lineTo(cx + 14, t.y - 10);
    ctx.lineTo(cx + 18, t.y + 8);
    ctx.closePath(); ctx.fill();
    // lõi năng lượng
    const pulse = 0.7 + 0.3 * Math.sin(Date.now() / 180);
    ctx.fillStyle = 'rgba(255,90,90,' + pulse.toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(cx, t.y + 82, 12, 0, Math.PI * 2); ctx.fill();
    if (t.flash > 0) {
      ctx.globalAlpha = Math.min(1, t.flash / 0.45) * 0.55;
      ctx.fillStyle = t.hp < t.maxHp * 0.25 ? '#7ef27a' : '#ffffff';
      ctx.fillRect(t.x, t.y, t.w, t.h);
      ctx.globalAlpha = 1;
    }
    this._hpBar(ctx, t, '#ff6b6b', true);
  },

  _hpBar(ctx, t, color, big) {
    const w = big ? t.w : 40;
    const x = t.x + (t.w - w) / 2;
    const y = t.y - (big ? 14 : 10);
    const pct = Math.max(0, Math.min(1, t.hp / t.maxHp));
    ctx.fillStyle = 'rgba(4,8,16,0.8)';
    ctx.fillRect(x, y, w, big ? 7 : 5);
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 1, (w - 2) * pct, big ? 5 : 3);
    if (big) {
      ctx.fillStyle = 'rgba(235,245,255,0.9)';
      ctx.font = '700 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('BOSS GIẢ LẬP · ' + Math.ceil(t.hp) + ' / ' + t.maxHp, t.x + t.w / 2, y - 12);
      ctx.textAlign = 'left';
    }
  },
};
