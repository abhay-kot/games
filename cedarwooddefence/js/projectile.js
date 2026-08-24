/* Cedarwood Defense — projectile.js: homing shots fired by towers (Task 4, Task 7 science)
 * Tracks a live target; if it dies mid-flight, finishes to the last known
 * position. The tower hands over a shot spec {dmg, color, splash, slow, chain}:
 *   slow  — Friction (L2): every enemy hit is slowed (config CD.SCIENCE.friction)
 *   chain — Static Charge (queen L2+): one nearby enemy takes extra % damage
 */
(function () {
  'use strict';

  CD.Projectile = class Projectile {
    constructor(x, y, target, spec) {
      this.x = x;
      this.y = y;
      this.target = target;
      this.tx = target ? target.x : x; // last known position (fallback if target dies)
      this.ty = target ? target.y : y;
      this.dmg = spec.dmg;
      this.splash = spec.splash || 0;
      this.slow = spec.slow || null;
      this.chain = spec.chain || null;
      this.speed = 340; // px/s
      this.color = spec.color;
      this.dead = false;
    }

    update(dt) {
      if (this.target && !this.target.dead) {
        this.tx = this.target.x;
        this.ty = this.target.y;
      }
      const dx = this.tx - this.x;
      const dy = this.ty - this.y;
      const d = Math.hypot(dx, dy);
      const step = this.speed * dt;
      // Impact: reached the destination, or closed to the live target's body.
      if (d <= step || (this.target && !this.target.dead && d <= this.target.def.r + 2)) {
        this.x = this.tx;
        this.y = this.ty;
        this.hit();
        return;
      }
      this.x += (dx / d) * step;
      this.y += (dy / d) * step;
    }

    hit() {
      this.dead = true;
      // Task 8: Extra Gears / Double Power multipliers are read at IMPACT time.
      const mul = CD.Family.damageMul();
      // Static Charge eligibility is captured BEFORE damage: the zap fires even
      // if the primary dies from this hit (it anchors on the impact point).
      const canChain = !!(this.chain && this.target && !this.target.dead);
      const victims = [];
      if (this.splash > 0) {
        // AoE: everyone within the splash radius of the impact point.
        for (const e of CD.state.enemies) {
          if (!e.dead && Math.hypot(e.x - this.x, e.y - this.y) <= this.splash) victims.push(e);
        }
        CD.state.effects.push({ kind: 'splash', x: this.x, y: this.y, r: this.splash, t: 0 });
      } else if (this.target && !this.target.dead) {
        victims.push(this.target);
      }
      for (const e of victims) {
        e.takeDamage(this.dmg * mul);
        // Friction (L2): hits slow the enemy; a killed enemy can't be slowed.
        if (this.slow && !e.dead) e.applySlow(this.slow.slowFactor, this.slow.slowDur);
      }
      if (victims.length) CD.Audio.sfx('hit'); // Task 12: short tick per impact
      // Static Charge (queen L2+): chain to the nearest enemy in range of the
      // impact point at % dmg. Dead enemies are skipped, so a killed primary is
      // excluded automatically.
      if (canChain) {
        let near = null, nd = Infinity;
        for (const e of CD.state.enemies) {
          if (e.dead || e === this.target) continue; // a living primary already took the full hit
          const d = Math.hypot(e.x - this.x, e.y - this.y);
          if (d <= this.chain.range && d < nd) { near = e; nd = d; }
        }
        if (near) {
          CD.state.effects.push({ kind: 'chain', x1: this.x, y1: this.y, x2: near.x, y2: near.y, t: 0 });
          near.takeDamage(this.dmg * this.chain.dmgMult * mul);
        }
      }
    }

    draw(ctx) {
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.arc(this.x, this.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  };
})();
