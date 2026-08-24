/* Cedarwood Defense — tower.js: Tower class (Task 4, Task 7 upgrades + new kinds)
 * Towers sit on one buildable cell. Kinds (config `kind`):
 *   projectile — "first" targeting (furthest along path in range), homing shots
 *   aoe        — continuous dps to ALL enemies within radius (bayblade)
 *   beam       — ticks damage onto every enemy sharing the tower's grid row/column (rook)
 * Upgrades: level 1..3, multipliers + L3 Momentum flat bump from CD.UPGRADES/CD.SCIENCE.
 */
CD.Tower = class Tower {
  constructor(defId, col, row) {
    this.def = CD.TOWERS[defId];
    this.id = defId;
    this.col = col;
    this.row = row;
    const cell = CD.GRID.cell;
    this.x = col * cell + cell / 2; // cell center
    this.y = row * cell + cell / 2;
    this.level = 1;
    this.cd = 0;      // projectile: seconds until the next shot
    this.tickT = 0;   // beam: seconds since the last tick
    this.target = null; // enemy currently being tracked (for drawing)
  }

  // Sell refund: 70% of the purchase cost (plan 4.md).
  sellValue() {
    return Math.round(this.def.cost * 0.7);
  }

  // Cost to reach the next level; null at max level (Task 7).
  upgradeCost() {
    if (this.level >= CD.UPGRADES.maxLevel) return null;
    return Math.round(this.def.cost * CD.UPGRADES.costMult[this.level]);
  }

  // Science name of the NEXT level's effect, for the upgrade button.
  nextScienceName() {
    if (!this.def.science || this.level >= CD.UPGRADES.maxLevel) return null;
    return this.def.science['l' + (this.level + 1)];
  }

  // Current stats at this level: multipliers from CD.UPGRADES, L3 adds the flat Momentum bump.
  stats() {
    const d = this.def, M = CD.UPGRADES, i = this.level - 1;
    const bump = this.level === 3 ? (CD.SCIENCE.momentumDmg[d.id] || 0) : 0;
    const st = {};
    if (d.kind === 'aoe') {
      st.dps = d.dps * M.dmg[i] + bump;
      st.radius = d.radius * M.range[i] + (this.level >= 2 ? (d.l2RadiusBonus || 0) : 0);
    } else if (d.kind === 'beam') {
      st.dmg = Math.round(d.tickDmg * M.dmg[i] + bump);
      st.interval = d.tickEvery / M.rate[i]; // Resonance (L2): ticks faster
    } else { // projectile
      st.dmg = Math.round(d.dmg * M.dmg[i] + bump);
      st.range = d.range * M.range[i];
      st.rate = d.rate * M.rate[i];
      st.splash = d.splash || 0;
    }
    return st;
  }

  // What a fired shot carries (Task 7 science effects ride along with the bullet).
  shotSpec() {
    const d = this.def, st = this.stats();
    const skin = CD.skinFor(this); // Task 11: skin applies to new AND existing towers
    return {
      dmg: st.dmg,
      color: skin.palette.projectileColor || d.color,
      splash: st.splash || 0,
      slow: (d.science && d.science.l2 === 'Friction' && this.level >= 2) ? CD.SCIENCE.friction : null,
      chain: (d.science && d.science.l2 === 'Static Charge' && this.level >= 2) ? CD.SCIENCE.staticChain : null
    };
  }

  update(dt, enemies) {
    const kind = this.def.kind || 'projectile';
    if (kind === 'aoe') return this.updateAoe(dt, enemies);
    if (kind === 'beam') return this.updateBeam(dt, enemies);
    this.updateProjectile(dt, enemies);
  }

  // Homing single-target shots with "first" targeting.
  updateProjectile(dt, enemies) {
    const st = this.stats();
    if (this.cd > 0) this.cd -= dt;

    let best = null;
    for (const e of enemies) {
      if (e.dead) continue;
      if (CD.dist(this.x, this.y, e.x, e.y) > st.range) continue;
      if (!best || e.dist > best.dist) best = e;
    }
    this.target = best;

    if (best && this.cd <= 0) {
      const rate = st.rate * CD.Family.rateMul(); // Lubricant (Task 8): +10% fire rate
      this.cd = 1 / rate; // full cooldown, even while reloading at the last enemy
      CD.state.projectiles.push(new CD.Projectile(this.x, this.y, best, this.shotSpec()));
      CD.Audio.sfx('shoot_' + this.id); // Task 12: short blip, pitch per tower type
    }
  }

  // Bayblade: continuous damage to every enemy inside the radius.
  updateAoe(dt, enemies) {
    const st = this.stats();
    const mul = CD.Family.damageMul(); // Extra Gears / Double Power (Task 8)
    for (const e of enemies) {
      if (!e.dead && CD.dist(this.x, this.y, e.x, e.y) <= st.radius) {
        e.takeDamage(st.dps * dt * mul);
      }
    }
  }

  // Rook: every tick, damage all enemies in the tower's grid row AND column.
  // Hit cells are recomputed from enemy positions each tick (plan 7.md pitfall).
  updateBeam(dt, enemies) {
    const st = this.stats();
    const interval = st.interval / CD.Family.rateMul(); // Lubricant (Task 8): ticks faster too
    this.tickT += dt;
    if (this.tickT < interval) return;
    this.tickT -= interval;
    const cell = CD.GRID.cell;
    const mul = CD.Family.damageMul();
    let hitAny = false;
    for (const e of enemies) {
      if (e.dead) continue;
      const c = Math.floor(e.x / cell), r = Math.floor(e.y / cell);
      if (c === this.col || r === this.row) {
        e.takeDamage(st.dmg * mul);
        hitAny = true;
      }
    }
    if (hitAny) CD.state.effects.push({ kind: 'beam', x: this.x, y: this.y, col: this.col, row: this.row, t: 0 });
  }

  draw(ctx, t, selected) {
    const cell = CD.GRID.cell;
    const r = cell / 2 - 6;
    const st = this.stats();
    const kind = this.def.kind || 'projectile';
    // Task 11: active skin resolves at draw time — colors + optional emoji swap.
    const skin = CD.skinFor(this);
    const tcol = skin.palette.towerColor || this.def.color;
    const emoji = skin.emoji || this.def.emoji;

    // Rook: translucent laser cross across the whole row + column (always on).
    if (kind === 'beam') {
      const W = CD.GRID.cols * cell, H = CD.GRID.rows * cell;
      ctx.strokeStyle = tcol;
      ctx.globalAlpha = 0.14;
      ctx.lineWidth = cell * 0.45;
      ctx.beginPath(); ctx.moveTo(0, this.y); ctx.lineTo(W, this.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(this.x, 0); ctx.lineTo(this.x, H); ctx.stroke();
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, this.y); ctx.lineTo(W, this.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(this.x, 0); ctx.lineTo(this.x, H); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Range ring when selected: circle for projectile/aoe, cross highlight for beam.
    if (selected) {
      if (kind === 'beam') {
        const W = CD.GRID.cols * cell, H = CD.GRID.rows * cell;
        ctx.strokeStyle = tcol;
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, this.y); ctx.lineTo(W, this.y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(this.x, 0); ctx.lineTo(this.x, H); ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        ctx.strokeStyle = tcol;
        ctx.globalAlpha = 0.5;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(this.x, this.y, kind === 'aoe' ? st.radius : st.range, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
    }

    // Queen: golden glow at every level (she is the best piece).
    if (this.id === 'queen') {
      ctx.fillStyle = 'rgba(255, 200, 60,' + (0.22 + 0.1 * Math.sin(t * 4)).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(this.x, this.y, r + 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Base: rounded pad + tower emoji.
    const x = this.x - r, y = this.y - r, s = r * 2;
    ctx.fillStyle = selected ? 'rgba(255,233,74,0.28)' : 'rgba(255,233,74,0.14)';
    ctx.strokeStyle = CD.COLORS.accent;
    ctx.lineWidth = 1.5;
    const rr = 10;
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + s - rr, y);
    ctx.arcTo(x + s, y, x + s, y + rr, rr);
    ctx.lineTo(x + s, y + s - rr);
    ctx.arcTo(x + s, y + s, x + s - rr, y + s, rr);
    ctx.lineTo(x + rr, y + s);
    ctx.arcTo(x, y + s, x, y + s - rr, rr);
    ctx.lineTo(x, y + rr);
    ctx.arcTo(x, y, x + rr, y, rr);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bayblade: spinning blade arcs around the emoji.
    if (kind === 'aoe') {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(t * 7);
      ctx.strokeStyle = tcol;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.85;
      for (let i = 0; i < 3; i++) {
        ctx.rotate(Math.PI * 2 / 3);
        ctx.beginPath();
        ctx.arc(0, 0, r - 5, 0.3, Math.PI - 0.3);
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    // Muzzle flash just after firing (projectile towers only).
    if (kind === 'projectile' && this.cd > 1 / st.rate - 0.08 && this.target) {
      ctx.fillStyle = tcol;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(this.x, this.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Level pips (L2/L3) and the L3 Momentum glow ring.
    if (this.level >= 2) {
      ctx.fillStyle = CD.COLORS.accent;
      for (let i = 0; i < this.level - 1; i++) {
        ctx.beginPath();
        ctx.arc(this.x - 6 + i * 12, y + s - 5, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (this.level === 3) {
      ctx.strokeStyle = 'rgba(255, 215, 0,' + (0.55 + 0.3 * Math.sin(t * 5)).toFixed(3) + ')';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(this.x, this.y, r + 7, 0, Math.PI * 2);
      ctx.stroke();
    }

    const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    ctx.font = '26px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, this.x, this.y + 1); // Task 11: penguin skin swaps the glyph
  }
};
