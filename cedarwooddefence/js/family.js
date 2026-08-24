/* Cedarwood Defense — family.js: the family crew (Task 8)
 * Dad's Workshop (Nagaraju): one-time global upgrades, bought with ⚙️.
 * Mom's Care (Sarala Sree): once per level, +2 lives (capped at max).
 * Aihika's Surprise: once per level, pick ONE of three big cards.
 *
 * Per-level flags live in CD.state (familyOwned / momUsed / sisterUsed) so the
 * Task 13 save can serialize them; Family.reset() clears them on startLevel.
 * Global multipliers live in CD.state.buffs and are read at damage/fire time —
 * tower configs are NEVER mutated (plan 8.md pitfall).
 */
(function () {
  'use strict';

  const F = (CD.Family = {});

  // Fresh level: nothing owned, both one-shots available, all multipliers at 1.
  F.reset = function () {
    CD.state.familyOwned = {};
    CD.state.momUsed = false;
    CD.state.sisterUsed = false;
    const b = CD.state.buffs;
    b.dmgMul = 1;
    b.rateMul = 1;
    b.powerT = 0;
  };

  // The current level's workshop tile {col,row} (config: level.workshop), or null.
  F.workshopCell = function () {
    const lv = CD.map.level || CD.LEVELS[0];
    return lv.workshop ? { col: lv.workshop[0], row: lv.workshop[1] } : null;
  };

  F.owns = function (id) { return !!CD.state.familyOwned[id]; };

  // Effective all-damage multiplier right now: permanent Extra Gears × timed Double Power.
  F.damageMul = function () {
    const b = CD.state.buffs;
    let m = b.dmgMul;
    if (b.powerT > 0) {
      for (const c of CD.FAMILY.sister.cards) if (c.id === 'power') m *= c.mult;
    }
    return m;
  };

  // Effective fire-rate multiplier right now (Lubricant). AoE has no rate.
  F.rateMul = function () { return CD.state.buffs.rateMul; };

  // Called every frame from game.js while playing: timed buffs count down.
  F.update = function (dt) {
    const b = CD.state.buffs;
    if (b.powerT > 0) b.powerT = Math.max(0, b.powerT - dt);
  };

  // In-board screens are the only ones where family features may be used.
  function onBoard() {
    return CD.state.screen === 'playing' || CD.state.screen === 'wave_break';
  }

  // Dad's Workshop: buy a one-time upgrade. Returns true when bought.
  F.buyUpgrade = function (id) {
    if (!onBoard()) return false;
    const up = CD.FAMILY.dad.upgrades.find(u => u.id === id);
    if (!up || F.owns(id)) return false;
    if (CD.state.blades < up.cost) {
      if (CD.UI.toast) CD.UI.toast('Not enough blades!');
      return false;
    }
    CD.state.blades -= up.cost;
    CD.state.familyOwned[id] = true;
    const b = CD.state.buffs;
    if (id === 'gears') b.dmgMul *= 1.15;      // +15% all tower damage, immediate
    else if (id === 'lube') b.rateMul *= 1.10; // +10% fire rate, immediate
    // 'bell' needs no state: waves.js checks owns('bell') when wave 1 starts.
    return true;
  };

  // Mom Sarala Sree: once per level, +2 lives capped at max, warm toast with her name.
  F.momHeal = function () {
    if (CD.state.momUsed || !onBoard()) return false;
    CD.state.momUsed = true;
    const m = CD.FAMILY.mom;
    CD.state.lives = Math.min(CD.state.lives + m.heal, m.maxLives);
    if (CD.UI.toast) CD.UI.toast(m.line);
    return true;
  };

  // Aihika's Surprise: apply the picked card, once per level. Returns true on use.
  F.sisterCard = function (id) {
    if (CD.state.sisterUsed || !onBoard()) return false;
    const card = CD.FAMILY.sister.cards.find(c => c.id === id);
    if (!card) return false;
    CD.state.sisterUsed = true;
    CD.Audio.sfx('cardPlay'); // Task 12: whoosh
    if (id === 'freeze') {
      // Freeze every live enemy for dur seconds (enemy.js skips movement while frozen).
      for (const e of CD.state.enemies) if (!e.dead) e.frozenUntil = CD.state.time + card.dur;
      if (CD.UI.toast) CD.UI.toast('\u2744\uFE0F Frozen!');
    } else if (id === 'power') {
      CD.state.buffs.powerT = card.dur; // damageMul() reads this at hit time
      if (CD.UI.toast) CD.UI.toast('\u26A1 Double Power!');
    } else if (id === 'gift') {
      CD.addBlades(card.amount); // Task 11: Blade Gift counts toward lifetime ⚙️
      if (CD.UI.toast) CD.UI.toast('+' + card.amount + ' \u2699\uFE0F');
    }
    return true;
  };

  F.cardById = function (id) {
    for (const c of CD.FAMILY.sister.cards) if (c.id === id) return c;
    return null;
  };
})();
