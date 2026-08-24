/* Cedarwood Defense — enemy.js: Enemy class (Task 3)
 * Position is tracked as a distance along the path and converted with
 * CD.map.pointAlongPath, so speed stays constant through corners (no lerp).
 * Towers slow enemies via applySlow() (Task 4+).
 */
CD.Enemy = class Enemy {
  constructor(type) {
    const def = CD.ENEMIES[type];
    this.type = type;
    this.def = def;
    // Task 9: enemy HP scales with the active level's hpMult, applied at spawn time.
    const mult = (CD.map.level && CD.map.level.hpMult) || 1;
    this.maxHp = def.hp * mult;
    this.hp = def.hp * mult;
    this.dist = 0;                 // px along the path
    this.slowMult = 1;             // speed multiplier while slowed
    this.slowT = 0;                // seconds of slow remaining
    this.frozenUntil = 0;          // CD.state.time until which the enemy is frozen (Task 8)
    this.dead = false;
    if (def.boss) {                // Task 10: The Doorkeeper phase state (only advances, never regresses)
      this.phase = 1;
      this.speedMul = 1;           // phase 2: +40% speed
      this.minionT = 0;            // phase 3: seconds since the last minion spawn
    }
    this.escaped = false;          // reached the school (cost a life)
    this.wobble = Math.random() * Math.PI * 2; // per-enemy bob phase
    const p = CD.map.pointAlongPath(0);
    this.x = p.x; this.y = p.y; this.angle = p.angle;
  }

  // Called by towers: mult < 1 slows movement for dur seconds.
  applySlow(mult, dur) {
    if (this.dead) return;
    this.slowMult = Math.min(this.slowMult, mult);
    this.slowT = Math.max(this.slowT, dur);
  }

  takeDamage(n) {
    if (this.dead) return;
    this.hp -= n;
    if (this.hp > 0) return;
    this.dead = true;
    CD.addBlades(this.def.reward); // Task 11: kill rewards count toward lifetime ⚙️
    CD.Audio.sfx('enemyDie'); // Task 12: pop
    CD.state.score += this.def.reward;
    // Small "pop" effect at the death spot (drawn by game.js).
    CD.state.effects.push({ kind: 'pop', x: this.x, y: this.y, t: 0, text: '+' + this.def.reward });
  }

  update(dt) {
    if (this.dead) return;
    if (CD.state.time < this.frozenUntil) return; // frozen (Task 8): no movement, ice tint in draw()
    this.dist += this.def.speed * dt * this.slowMult * (this.speedMul || 1);
    if (this.slowT > 0) {
      this.slowT -= dt;
      if (this.slowT <= 0) { this.slowT = 0; this.slowMult = 1; } // expire after the frame it ends
    }
    const total = CD.map.pathLength();
    if (this.dist >= total) {
      // Reached the school: Abhay loses a life.
      this.dead = true;
      this.escaped = true;
      CD.state.lives--;
      CD.Audio.sfx('lifeLost'); // Task 12: low buzz
      const s = CD.map.level.school;
      const cell = CD.GRID.cell;
      CD.state.effects.push({ kind: 'escape', x: s[0] * cell + cell / 2, y: s[1] * cell - 4, t: 0 });
      return;
    }
    const p = CD.map.pointAlongPath(this.dist);
    this.x = p.x; this.y = p.y; this.angle = p.angle;
    if (this.def.boss) this.updateBoss(dt); // Task 10: phases + minion spawning
  }

  // Task 10: The Doorkeeper's phases. Called from update() while the boss is alive.
  // Phase 2 (<=66% HP): +40% speed. Phase 3 (<=33% HP): 2 hounds every 8s, cap 4 live.
  updateBoss(dt) {
    if (this.phase === 1 && this.hp <= this.maxHp * 0.66) {
      this.phase = 2;
      this.speedMul = 1.4;
    }
    if (this.phase === 2 && this.hp <= this.maxHp * 0.33) this.phase = 3;
    if (this.phase >= 3) {
      this.minionT += dt;
      if (this.minionT >= 8) {
        this.minionT = 0;
        if (this.dead) return; // pitfall: boss died the same frame — no minions
        const minions = CD.state.enemies.filter(e => e.bossMinion && !e.dead).length;
        for (let i = 0; i < 2 && minions + i < 4; i++) {
          const h = new CD.Enemy('hound');
          h.bossMinion = true;
          h.dist = i * 20; // stagger the pair so they don't overlap
          CD.state.enemies.push(h);
        }
      }
    }
  }

  draw(ctx, t) {
    if (this.dead) return;
    const r = this.def.r;
    let y = this.y;
    if (this.type !== 'faceless' && this.type !== 'doorkeeper') y += Math.sin(t * 6 + this.wobble) * 2; // idle bob

    if (this.type === 'wanderer') {
      // Pale yellow blob with one eye that looks toward travel direction.
      ctx.fillStyle = '#ece4a4';
      ctx.strokeStyle = '#b8ad6e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(this.x, y, r, r * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const ex = this.x + Math.cos(this.angle) * 3;
      const ey = y - 2 + Math.sin(this.angle) * 2;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex, ey, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1a1a1a';
      ctx.beginPath();
      ctx.arc(ex + Math.cos(this.angle) * 2, ey + Math.sin(this.angle) * 2, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.type === 'hound') {
      // Darker, faster, low to the ground; head + ears point along travel.
      ctx.save();
      ctx.translate(this.x, y);
      ctx.rotate(this.angle);
      ctx.fillStyle = '#54402e';
      ctx.strokeStyle = '#33261a';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(-2, 0, r + 3, r * 0.55, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(r + 4, -1, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); // ear
      ctx.moveTo(r + 1, -5); ctx.lineTo(r + 4, -13); ctx.lineTo(r + 7, -5);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff6b4a'; // small angry eye
      ctx.beginPath(); ctx.arc(r + 6, -2, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (this.type === 'doorkeeper') {
      // Task 10: The Doorkeeper — a huge walking door with panels and a brass knob.
      const w = r * 1.5, h = r * 2.1;
      const ty = y - h + w / 2; // arch center
      ctx.fillStyle = '#6e4426';
      ctx.strokeStyle = '#3c2413';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(this.x - w / 2, y);
      ctx.lineTo(this.x - w / 2, ty);
      ctx.arc(this.x, ty, w / 2, Math.PI, 0);
      ctx.lineTo(this.x + w / 2, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#4a2c18'; // two recessed panels
      ctx.lineWidth = 2;
      ctx.strokeRect(this.x - w * 0.3, ty + w * 0.25, w * 0.6, h * 0.26);
      ctx.strokeRect(this.x - w * 0.3, y - h * 0.42, w * 0.6, h * 0.30);
      ctx.fillStyle = '#ffd700'; // brass knob
      ctx.beginPath();
      ctx.arc(this.x + w * 0.3, y - h * 0.5, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Faceless: tall dark figure with a domed head and NO face at all.
      const w = r * 1.3, h = r * 2.2;
      ctx.fillStyle = '#241d33';
      ctx.strokeStyle = '#151021';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(this.x - w / 2, y);
      ctx.lineTo(this.x - w / 2, y - h + r * 0.5);
      ctx.arc(this.x, y - h + r * 0.5, r * 0.5, Math.PI, 0);
      ctx.lineTo(this.x + w / 2, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Blueish tint while slowed (Task 7 Friction feedback).
    if (this.slowT > 0) {
      ctx.fillStyle = 'rgba(55, 230, 255, 0.38)';
      ctx.beginPath();
      ctx.arc(this.x, y - r * 0.3, r + 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Icy white-blue tint while frozen (Task 8 Aihika's Freeze card).
    if (CD.state.time < this.frozenUntil) {
      ctx.fillStyle = 'rgba(178, 226, 255, 0.6)';
      ctx.beginPath();
      ctx.arc(this.x, y - r * 0.3, r + 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // HP bar above the enemy — only after the first damage (red track / green fill).
    if (this.hp < this.maxHp) {
      const bw = 30, bh = 4, bx = this.x - bw / 2, by = y - r - 14;
      ctx.fillStyle = '#7a1f1f';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#57e389';
      ctx.fillRect(bx, by, bw * CD.clamp(this.hp / this.maxHp, 0, 1), bh);
    }
  }
};
