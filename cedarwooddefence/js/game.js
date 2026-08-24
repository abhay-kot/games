/* Cedarwood Defense — game.js: state machine + main loop + boot (Task 1)
 * States: menu / level_select / playing / wave_break / victory / game_over
 * All live game state lives in CD.state so Task 13 (save/load) can serialize it.
 */
(function () {
  'use strict';

  const W = CD.GRID.cols * CD.GRID.cell; // 960 logical px
  const H = CD.GRID.rows * CD.GRID.cell; // 540 logical px
  const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

  // Big touch targets (>= 56px) for the start + gallery buttons.
  const MENU_BUTTON = { x: W / 2 - 150, y: 372, w: 300, h: 76 };
  const MENU_GALLERY = { x: W / 2 - 110, y: 466, w: 220, h: 56 }; // Task 11: menu -> Art Gallery (no-save layout)
  // Task 13: when a save exists the bottom row becomes [New Game] + [Art Gallery].
  const MENU_NEWGAME = { x: W / 2 - 250, y: 466, w: 230, h: 56 };
  const MENU_GALLERY_SAVED = { x: W / 2 + 20, y: 466, w: 230, h: 56 };
  // Task 13: canvas-drawn confirm dialog for New Game (no window.confirm).
  const CONFIRM_ERASE = { x: W / 2 - 230, y: 280, w: 210, h: 64 };
  const CONFIRM_CANCEL = { x: W / 2 + 20, y: 280, w: 210, h: 64 };

  let canvas, ctx, rotateOverlay;
  let lastTs = 0;

  // Single source of truth for game state (plan.md section 10).
  CD.state = {
    screen: 'menu', time: 0,
    lives: CD.START.lives,   // reset per level in startLevel (Tasks 3+5)
    blades: CD.START.blades, // ⚙️ starting bank; reset per level in startLevel (Tasks 4+5)
    score: 0,
    enemies: [],          // live CD.Enemy instances
    towers: [],           // placed CD.Tower instances (Task 4)
    projectiles: [],      // live CD.Projectile instances (Task 4)
    effects: [],          // transient pop / escape / splash feedback {kind,x,y,t}
    selCell: null,        // {col,row} with the build picker open (Task 4)
    selTower: null,       // CD.Tower with the info/sell panel open (Tasks 4+6)
    selType: null,        // tower id selected in the build panel (Task 6)
    paused: false,        // Task 6: world frozen while true
    speed: 1,             // Task 6: 1 or 2 — multiplies dt only
    buffs: { dmgMul: 1, rateMul: 1, powerT: 0 }, // Task 8: global multipliers (workshop + Double Power)
    familyOwned: {},      // Task 8: Dad's Workshop upgrade ids bought this level
    momUsed: false,       // Task 8: Mom's Care used this level
    sisterUsed: false,    // Task 8: Aihika's Surprise used this level
    unlocked: 1,          // Task 9: highest level id playable (winning unlocks the next)
    bestScores: [0, 0, 0], // Task 9: best score per level index
    grandVictory: false,  // Task 10: true when the cleared level had a boss (L3 finale)
    confetti: [],         // Task 10: transient celebration particles on the grand victory screen
    lifetimeBlades: 0,        // Task 11: total ⚙️ EARNED across all runs (skin currency; persists in task 13)
    unlockedSkins: ['classic'], // Task 11: ids of unlocked skins
    activeSkin: 'classic',      // Task 11: currently equipped skin id
    confirmNewGame: false   // Task 13: "Erase all progress?" dialog open on the menu
  };
  // Wave progress lives in CD.Waves.status (waves.js, Task 5), not here.
  // View info used to map pointer coords into logical canvas space.
  CD.view = { w: W, h: H, scale: 1 };

  /* ---------------- update ---------------- */

  function update(dt) {
    CD.state.time += dt;
    if (CD.UI && CD.UI.pickerEl) {
      CD.UI.tick(dt); // toast lifetime + affordability dimming (Task 4)
    }
    switch (CD.state.screen) {
      case 'menu':
      case 'level_select':
      case 'art_gallery':
        break; // nothing to simulate yet
      case 'playing':
        updatePlaying(dt);
        break;
      case 'wave_break':
        updateEffects(dt); // let lingering feedback finish
        break;
      case 'victory':
        if (CD.state.grandVictory) updateConfetti(dt); // Task 10: confetti keeps falling
        break;
      case 'game_over':
        break;
    }
    if (CD.UI && CD.UI.pickerEl) {
      CD.UI.refreshHud(); // after this frame's sim, so chips show current values (Task 6)
    }
  }

  function updatePlaying(dt) {
    CD.Family.update(dt); // Task 8: timed buffs (Double Power) count down
    CD.Waves.update(dt); // countdown, spawn queue, victory (Task 5)
    for (const e of CD.state.enemies) e.update(dt);
    for (const t of CD.state.towers) t.update(dt, CD.state.enemies); // may push projectiles
    for (const p of CD.state.projectiles) p.update(dt);               // may kill enemies
    CD.state.projectiles = CD.state.projectiles.filter(p => !p.dead);
    CD.state.enemies = CD.state.enemies.filter(e => !e.dead);
    updateEffects(dt);
    if (CD.state.lives <= 0) {
      CD.state.lives = 0;
      CD.state.screen = 'game_over';
      CD.Audio.sfx('gameover'); // Task 12: descending
      cancelSelections();
    }
  }

  function updateEffects(dt) {
    for (const f of CD.state.effects) f.t += dt;
    CD.state.effects = CD.state.effects.filter(f => f.t < 0.8);
  }

  /* ---------------- Task 10: confetti (grand victory) ---------------- */

  const CONFETTI_COLORS = ['#ffe94a', '#ff6b4a', '#37e6ff', '#b8f542', '#c86bfa', '#ffd700'];

  function spawnConfettiPiece(burst) {
    CD.state.confetti.push({
      x: Math.random() * W,
      y: burst ? H * 0.35 : -12, // burst: fountain from mid-screen; trickle: from the top edge
      vx: (Math.random() - 0.5) * (burst ? 460 : 120),
      vy: burst ? -(140 + Math.random() * 280) : 60 + Math.random() * 90,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 10,
      w: 6 + Math.random() * 6,   // simple colored rects with gravity
      h: 4 + Math.random() * 5,
      color: CONFETTI_COLORS[(Math.random() * CONFETTI_COLORS.length) | 0]
    });
  }

  function updateConfetti(dt) {
    const c = CD.state.confetti;
    if (!CD.state.confettiBurst && c.length === 0) { // first frame on the screen: big burst
      CD.state.confettiBurst = true;
      for (let i = 0; i < 120; i++) spawnConfettiPiece(true);
    }
    if (c.length < 260) for (let i = 0; i < 3; i++) spawnConfettiPiece(false); // gentle trickle
    const g = 420; // gravity, px/s^2
    for (const p of c) {
      p.vy += g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    CD.state.confetti = c.filter(p => p.y < H + 30);
  }

  function drawConfetti() {
    for (const p of CD.state.confetti) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
  }

  /* ---------------- render ---------------- */

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  /* ---------------- Task 9: level select & lore ---------------- */

  // Level select (Task 9): three big cards + a back button, all >= 56px touch targets.
  const LS_CARD_W = 280, LS_CARD_H = 230, LS_CARD_Y = 110;
  const LS_CARDS = [0, 1, 2].map(i => ({ x: 30 + i * 310, y: LS_CARD_Y, w: LS_CARD_W, h: LS_CARD_H }));
  const LS_BACK = { x: W / 2 - 110, y: 430, w: 220, h: 64 };
  CD._levelSelect = { cards: LS_CARDS, back: LS_BACK }; // exposed for tests
  CD._menu = { start: MENU_BUTTON, newGame: MENU_NEWGAME, gallerySaved: MENU_GALLERY_SAVED,
               confirmErase: CONFIRM_ERASE, confirmCancel: CONFIRM_CANCEL }; // Task 13: exposed for tests

  function currentLevelIndex() { return CD.map.level ? CD.map.level.id - 1 : 0; }

  // Word-wrap a string to maxW at the given font ('20px' or 'bold 20px').
  function textWidth(str) {
    const m = ctx.measureText ? ctx.measureText(str) : null;
    return m && typeof m.width === 'number' ? m.width : String(str).length * 8; // headless fallback
  }
  function wrapText(text, maxW, font) {
    ctx.font = font + ' ' + FONT;
    const words = String(text).split(' ');
    const lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (line && textWidth(test) > maxW) { lines.push(line); line = w; }
      else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawLevelSelect() {
    ctx.fillStyle = CD.COLORS.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = CD.COLORS.accent;
    ctx.font = 'bold 40px ' + FONT;
    ctx.fillText('Choose a level', W / 2, 64);

    for (let i = 0; i < CD.LEVELS.length; i++) {
      const lv = CD.LEVELS[i];
      const b = LS_CARDS[i];
      const unlocked = lv.id <= CD.state.unlocked;
      const cx = b.x + b.w / 2;

      // Card: accent-bordered when playable, dimmed with a lock when locked.
      ctx.fillStyle = unlocked ? 'rgba(255, 233, 74, 0.10)' : 'rgba(90, 90, 100, 0.18)';
      roundRect(b.x, b.y, b.w, b.h, 16);
      ctx.fill();
      ctx.strokeStyle = unlocked ? CD.COLORS.accent : '#4a4a55';
      ctx.lineWidth = 2;
      roundRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2, 16);
      ctx.stroke();

      if (!unlocked) {
        ctx.font = '40px ' + FONT;
        ctx.fillText('\u{1F512}', cx, b.y + 95); // locked: big padlock
        ctx.fillStyle = '#8a8a96';
        ctx.font = 'bold 22px ' + FONT;
        ctx.fillText('Locked', cx, b.y + 150);
        continue;
      }

      // Unlocked card: name (wrapped), wave count, best score.
      ctx.fillStyle = '#ffffff';
      const lines = wrapText(lv.name, b.w - 40, 'bold 20px');
      lines.forEach((ln, k) => ctx.fillText(ln, cx, b.y + 38 + k * 26));
      ctx.fillStyle = '#cfcfd8';
      ctx.font = '16px ' + FONT;
      ctx.fillText(CD.WAVES[i].length + ' waves', cx, b.y + 140);
      const best = CD.state.bestScores[i] || 0;
      ctx.fillStyle = CD.COLORS.accent;
      ctx.font = 'bold 20px ' + FONT;
      ctx.fillText(best > 0 ? '\u2B50 ' + best : 'No score yet', cx, b.y + b.h - 40);
    }

    drawEndButton(LS_BACK, '\u2190 Menu'); // big back button (>= 56px)
  }

  function toLevelSelect() {
    const s = CD.state;
    s.selCell = null;
    s.selTower = null;
    s.selType = null;
    s.paused = false;
    if (CD.UI.pickerEl) { CD.UI.hidePicker(); CD.UI.hideSell(); CD.UI.hideWave(); CD.UI.hideWorkshop(); CD.UI.hideCards(); CD.UI.setSelected(null); CD.UI.hidePause(); }
    s.screen = 'level_select';
  }

  function drawMenu() {
    // Background
    ctx.fillStyle = CD.COLORS.bg;
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Tower emoji row: the full six-tower roster (Task 7)
    ctx.font = '34px ' + FONT;
    ctx.fillText(Object.values(CD.TOWERS).map(d => d.emoji).join(' '), W / 2, 96);

    // Title
    ctx.fillStyle = CD.COLORS.accent;
    ctx.font = 'bold 64px ' + FONT;
    ctx.fillText('Cedarwood Defense', W / 2, 180);

    // Subtitle
    ctx.fillStyle = '#cfcfd8';
    ctx.font = '20px ' + FONT;
    ctx.fillText("A Backrooms Invasion \u2014 Abhay's Tower Defense", W / 2, 232);

    // Full name appears exactly twice in the game: here and in the credits (plan.md section 2).
    ctx.fillStyle = '#8a8a96';
    ctx.font = '15px ' + FONT;
    ctx.fillText('Made for Abhay Nandan Kotcharlakota', W / 2, 264);

    // TAP TO START button (gentle pulse)
    const cx = MENU_BUTTON.x + MENU_BUTTON.w / 2;
    const cy = MENU_BUTTON.y + MENU_BUTTON.h / 2;
    const pulse = 1 + 0.03 * Math.sin(CD.state.time * 3);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = CD.COLORS.accent;
    roundRect(-MENU_BUTTON.w / 2, -MENU_BUTTON.h / 2, MENU_BUTTON.w, MENU_BUTTON.h, 18);
    ctx.fill();
    ctx.fillStyle = CD.COLORS.bg;
    const hasSave = CD.Save.hasSave; // Task 13: Continue vs fresh start
    ctx.font = hasSave ? 'bold 24px ' + FONT : 'bold 30px ' + FONT;
    ctx.fillText(hasSave ? 'Continue \u2014 Level ' + CD.state.unlocked : 'TAP TO START', 0, 2);
    ctx.restore();

    if (hasSave) {
      // Task 13: a save exists — New Game (with confirm) + Art Gallery on the right.
      drawEndButton(MENU_NEWGAME, 'New Game');
      drawEndButton(MENU_GALLERY_SAVED, '\u{1F3A8} Art Gallery');
    } else {
      // Task 11: Art Gallery button under the start button.
      drawEndButton(MENU_GALLERY, '\u{1F3A8} Art Gallery');
    }

    // Task 13: New Game confirm dialog — big touch targets, canvas-drawn.
    if (CD.state.confirmNewGame) {
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(0, 0, W, H);
      roundRect(W / 2 - 330, 170, 660, 200, 16);
      ctx.fillStyle = '#14141c';
      ctx.fill();
      ctx.strokeStyle = CD.COLORS.accent;
      ctx.lineWidth = 2;
      roundRect(W / 2 - 330, 170, 660, 200, 16);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 30px ' + FONT;
      ctx.fillText('Erase all progress?', W / 2, 245);
      drawEndButton(CONFIRM_ERASE, 'Erase');
      drawEndButton(CONFIRM_CANCEL, 'Cancel');
    }
  }

  /* ---------------- Task 11: art gallery (skin unlocks) ---------------- */

  // 2x2 grid of skin cards + a back button; all targets >= 56px.
  const GAL_CARD_W = 420, GAL_CARD_H = 150;
  const GAL_CARDS = [
    { x: 40,  y: 120, w: GAL_CARD_W, h: GAL_CARD_H },
    { x: 500, y: 120, w: GAL_CARD_W, h: GAL_CARD_H },
    { x: 40,  y: 290, w: GAL_CARD_W, h: GAL_CARD_H },
    { x: 500, y: 290, w: GAL_CARD_W, h: GAL_CARD_H }
  ];
  const GAL_BACK = { x: W / 2 - 110, y: 466, w: 220, h: 56 };
  CD._gallery = { cards: GAL_CARDS, back: GAL_BACK }; // exposed for tests

  function drawGallery() {
    ctx.fillStyle = CD.COLORS.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = CD.COLORS.accent;
    ctx.font = 'bold 36px ' + FONT;
    ctx.fillText('\u{1F3A8} Art Gallery', W / 2, 56);

    // Both counters, clearly labeled (plan 11.md): this run vs lifetime earned.
    ctx.fillStyle = '#cfcfd8';
    ctx.font = '18px ' + FONT;
    ctx.fillText('\u2699\uFE0F This run: ' + CD.state.blades + '   \u00B7   Lifetime earned: ' + CD.state.lifetimeBlades, W / 2, 94);

    for (let i = 0; i < CD.SKINS.length; i++) {
      const sk = CD.SKINS[i];
      const b = GAL_CARDS[i];
      const unlocked = CD.state.unlockedSkins.indexOf(sk.id) >= 0;
      const active = CD.state.activeSkin === sk.id;

      ctx.fillStyle = active ? 'rgba(255, 233, 74, 0.16)' : (unlocked ? 'rgba(255, 233, 74, 0.07)' : 'rgba(90, 90, 100, 0.18)');
      roundRect(b.x, b.y, b.w, b.h, 16);
      ctx.fill();
      ctx.strokeStyle = active ? CD.COLORS.accent : (unlocked ? '#8a8a55' : '#4a4a55');
      ctx.lineWidth = active ? 3 : 2;
      roundRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2, 16);
      ctx.stroke();

      // Preview glyph: the skin's emoji (the penguin) or a classic tower glyph.
      ctx.font = '44px ' + FONT;
      ctx.fillText(sk.emoji || '\u{1F3F8}', b.x + 75, b.y + b.h / 2);

      const tx = b.x + 260;
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 20px ' + FONT;
      ctx.fillText(sk.name, tx, b.y + 48);
      if (!unlocked) {
        ctx.fillStyle = '#8a8a96';
        ctx.font = '17px ' + FONT;
        ctx.fillText('\u{1F512} \u2699\uFE0F ' + sk.cost + ' lifetime', tx, b.y + 92);
      } else if (active) {
        ctx.fillStyle = CD.COLORS.accent;
        ctx.font = 'bold 18px ' + FONT;
        ctx.fillText('\u2713 Active', tx, b.y + 92);
      } else {
        ctx.fillStyle = '#cfcfd8';
        ctx.font = '17px ' + FONT;
        ctx.fillText('Tap to equip', tx, b.y + 92);
      }
    }

    drawEndButton(GAL_BACK, '\u2190 Menu');
  }

  // Tap a skin card: unlock (deducting lifetime ⚙️) if affordable, then equip.
  function galleryTap(i) {
    const sk = CD.SKINS[i];
    const s = CD.state;
    if (s.unlockedSkins.indexOf(sk.id) < 0) {
      if (s.lifetimeBlades < sk.cost) return; // locked + unaffordable: card does nothing
      s.lifetimeBlades -= sk.cost;
      s.unlockedSkins.push(sk.id);
    }
    s.activeSkin = sk.id;
    CD.Save.save(); // Task 13: persist skin unlock/equip + remaining lifetime ⚙️
  }

  // End-screen buttons (Task 5): left = play again, right = menu. >=56px tall.
  const END_BTN_L = { x: W / 2 - 230, y: 380, w: 210, h: 76 };
  const END_BTN_R = { x: W / 2 + 20, y: 380, w: 210, h: 76 };

  function inRect(x, y, b) {
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  }

  function drawEndButton(b, label) {
    ctx.fillStyle = CD.COLORS.accent;
    roundRect(b.x, b.y, b.w, b.h, 16);
    ctx.fill();
    ctx.fillStyle = CD.COLORS.bg;
    ctx.font = 'bold 26px ' + FONT;
    ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 2);
  }

  // Task 10: The Doorkeeper's HP bar — full width, just under the DOM HUD strip,
  // red→yellow gradient, labeled. Only drawn while a boss enemy is alive.
  const BOSS_BAR = { y: 78, h: 16 };
  CD._bossBar = BOSS_BAR; // exposed for tests

  function drawBossBar() {
    const boss = CD.state.enemies.find(e => e.def && e.def.boss && !e.dead);
    if (!boss) return;
    const y = BOSS_BAR.y, h = BOSS_BAR.h;
    ctx.fillStyle = 'rgba(10, 8, 12, 0.85)';
    ctx.fillRect(0, y, W, h);
    const frac = CD.clamp(boss.hp / boss.maxHp, 0, 1);
    if (frac > 0) {
      const g = ctx.createLinearGradient(0, y, W, y); // red → yellow across the full width
      g.addColorStop(0, '#ff3b30');
      g.addColorStop(1, '#ffd60a');
      ctx.fillStyle = g;
      ctx.fillRect(0, y, W * frac, h);
    }
    ctx.strokeStyle = 'rgba(255, 233, 74, 0.9)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, y + 1, W - 2, h - 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('THE DOORKEEPER', W / 2, y + h / 2 + 1);
  }

  function drawEndScreen(screen) {
    ctx.fillStyle = CD.COLORS.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (screen === 'victory') {
      const lv = CD.map.level || CD.LEVELS[0];
      if (CD.state.grandVictory) {
        // Task 10: grand finale — confetti + headline + Play Again / Menu.
        drawConfetti();
        ctx.fillStyle = CD.COLORS.accent;
        ctx.font = 'bold 40px ' + FONT;
        ctx.fillText('Abhay saved CedarWood Elementary! \u{1F3EB}\u{1F427}', W / 2, 108);
        ctx.fillStyle = '#cfcfd8';
        ctx.font = '20px ' + FONT;
        ctx.fillText('The Doorkeeper is defeated!', W / 2, 156);
        ctx.fillStyle = CD.COLORS.accent;
        ctx.font = 'bold 28px ' + FONT;
        ctx.fillText('SCORE ' + CD.state.score, W / 2, 200);
        drawEndButton(END_BTN_L, 'Play Again'); // -> L3 again
        drawEndButton(END_BTN_R, 'Menu');
        return;
      }
      ctx.fillStyle = CD.COLORS.accent;
      ctx.font = 'bold 48px ' + FONT;
      ctx.fillText('Level ' + lv.id + ' cleared!', W / 2, 76);
      ctx.fillStyle = '#cfcfd8';
      ctx.font = '22px ' + FONT;
      ctx.fillText('Abhay saved CedarWood Elementary \u{1F3EB}', W / 2, 124);
      ctx.font = 'bold 26px ' + FONT;
      ctx.fillText('SCORE ' + CD.state.score, W / 2, 164);
      // Task 9: kid-friendly lore paragraph (20px >= the 18px minimum) + Continue.
      if (lv.loreAfter) {
        ctx.fillStyle = '#e8e8f0';
        const lines = wrapText(lv.loreAfter, 780, '20px');
        lines.forEach((ln, k) => ctx.fillText(ln, W / 2, 210 + k * 30));
      }
      drawEndButton(END_BTN_L, 'Continue'); // -> level select (next level now unlocked)
      drawEndButton(END_BTN_R, 'Replay');   // -> same level again
    } else {
      ctx.fillStyle = '#ff5252';
      ctx.font = 'bold 56px ' + FONT;
      ctx.fillText('The Backrooms got in\u2026', W / 2, 170);
      ctx.fillStyle = '#cfcfd8';
      ctx.font = '24px ' + FONT;
      ctx.fillText('Try again!', W / 2, 235);
      ctx.font = 'bold 26px ' + FONT;
      ctx.fillText('SCORE ' + CD.state.score, W / 2, 295);
      drawEndButton(END_BTN_L, 'Retry'); // -> same level again
      drawEndButton(END_BTN_R, 'Menu');
    }
  }

  function drawEffects() {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of CD.state.effects) {
      const k = f.t / 0.8; // 0 -> 1 over the effect's life
      ctx.globalAlpha = 1 - k;
      if (f.kind === 'pop') {
        // Expanding ring + rising "+N ⚙️" at the death spot.
        ctx.strokeStyle = CD.COLORS.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 6 + k * 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = CD.COLORS.accent;
        ctx.font = 'bold 15px ' + FONT;
        ctx.fillText(f.text + ' \u2699\uFE0F', f.x, f.y - 14 - k * 18);
      } else if (f.kind === 'escape') {
        // Red "escaped!" floating up near the school.
        ctx.fillStyle = '#ff5252';
        ctx.font = 'bold 18px ' + FONT;
        ctx.fillText('escaped!', f.x, f.y - k * 16);
      } else if (f.kind === 'splash') {
        // Expanding orange ring at the cricket impact point (Task 4).
        ctx.strokeStyle = '#ff9f43';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, Math.max(1, k * f.r), 0, Math.PI * 2);
        ctx.stroke();
      } else if (f.kind === 'beam') {
        // Rook tick flash: bright cross along the row + column (Task 7).
        const cell = CD.GRID.cell;
        const W = CD.GRID.cols * cell, H = CD.GRID.rows * cell;
        ctx.strokeStyle = '#ff6b4a';
        ctx.lineWidth = 4 * (1 - k) + 1;
        ctx.beginPath(); ctx.moveTo(0, f.y); ctx.lineTo(W, f.y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(f.x, 0); ctx.lineTo(f.x, H); ctx.stroke();
      } else if (f.kind === 'chain') {
        // Static Charge: fading gold spark line between the two enemies (Task 7).
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(f.x1, f.y1);
        ctx.lineTo(f.x1 + (f.x2 - f.x1) * k, f.y1 + (f.y2 - f.y1) * k);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  // Build preview on the selected cell: highlight + all three range rings + emoji row (Task 4).
  function drawGhost(cell) {
    const c = CD.GRID.cell;
    const x = cell.col * c, y = cell.row * c;
    ctx.fillStyle = 'rgba(255,233,74,0.18)';
    ctx.fillRect(x, y, c, c);
    ctx.strokeStyle = CD.COLORS.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, c - 2, c - 2);

    const cx = x + c / 2, cy = y + c / 2;
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.5;
    for (const def of Object.values(CD.TOWERS)) {
      const rr = def.range || def.radius; // rook beams row+column: no circular range
      if (!rr) continue;
      ctx.strokeStyle = def.color;
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Emoji row of every tower (Task 7: all six).
    ctx.font = '18px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(Object.values(CD.TOWERS).map(d => d.emoji).join(''), cx, cy);
  }

  function render() {
    if (CD.UI.setHudVisible) {
      // DOM HUD only on the board screens; menu/end screens are canvas-drawn.
      CD.UI.setHudVisible(CD.state.screen === 'playing' || CD.state.screen === 'wave_break');
    }
    switch (CD.state.screen) {
      case 'menu':
        drawMenu();
        break;
      case 'level_select':
        drawLevelSelect(); // Task 9: three level cards + back button
        break;
      case 'art_gallery':
        drawGallery(); // Task 11: skin cards + both ⚙️ counters
        break;
      case 'playing':
      case 'wave_break':
        // Map + path + build spots + school + workshop (Tasks 2+8), per-level look (Task 9).
        CD.map.render(ctx, CD.map.level || CD.LEVELS[0], CD.state.time);
        for (const t of CD.state.towers) t.draw(ctx, CD.state.time, t === CD.state.selTower); // Task 4
        if (CD.state.selCell) drawGhost(CD.state.selCell);                                    // Task 4
        for (const e of CD.state.enemies) e.draw(ctx, CD.state.time);
        for (const p of CD.state.projectiles) p.draw(ctx);                                    // Task 4
        drawEffects();
        drawBossBar(); // Task 10: full-width boss HP bar while The Doorkeeper is alive
        break; // HUD is DOM (Task 6), shown only on these screens
      default: { // victory / game_over (Task 5)
        if (CD.UI.pickerEl) {
          CD.UI.hidePicker(); CD.UI.hideSell();
          CD.UI.hideWorkshop(); CD.UI.hideCards(); // never leave panels floating
        }
        drawEndScreen(CD.state.screen);
      }
    }
  }

  /* ---------------- input ---------------- */

  function onPointerDown(e) {
    e.preventDefault(); // stop scroll/zoom on iPad (plan.md section 10)
    CD.Audio.init(); // Task 12: first tap is the iOS unlock gesture
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const x = (e.clientX - rect.left) * (W / rect.width);
    const y = (e.clientY - rect.top) * (H / rect.height);

    if (CD.state.screen === 'menu') {
      if (CD.state.confirmNewGame) { // Task 13: the dialog eats every tap
        if (inRect(x, y, CONFIRM_ERASE)) { newGame(); CD.state.confirmNewGame = false; }
        else if (inRect(x, y, CONFIRM_CANCEL)) CD.state.confirmNewGame = false;
        return;
      }
      if (inRect(x, y, MENU_BUTTON)) toLevelSelect(); // Task 9/13: Continue or fresh start
      else if (CD.Save.hasSave) {
        if (inRect(x, y, MENU_NEWGAME)) CD.state.confirmNewGame = true; // Task 13
        else if (inRect(x, y, MENU_GALLERY_SAVED)) CD.state.screen = 'art_gallery';
      } else if (inRect(x, y, MENU_GALLERY)) CD.state.screen = 'art_gallery'; // Task 11
      return;
    }

    if (CD.state.screen === 'art_gallery') {
      for (let i = 0; i < GAL_CARDS.length; i++) {
        if (inRect(x, y, GAL_CARDS[i])) { galleryTap(i); return; }
      }
      if (inRect(x, y, GAL_BACK)) toMenu();
      return;
    }

    if (CD.state.screen === 'level_select') {
      for (let i = 0; i < LS_CARDS.length; i++) {
        if (inRect(x, y, LS_CARDS[i])) {
          const lv = CD.LEVELS[i];
          if (lv.id <= CD.state.unlocked) startLevel(i); // locked cards do nothing
          return;
        }
      }
      if (inRect(x, y, LS_BACK)) toMenu();
      return;
    }

    if (CD.state.screen === 'victory' || CD.state.screen === 'game_over') {
      const li = currentLevelIndex(); // Task 9: Replay/Retry re-run the SAME level
      if (CD.state.screen === 'victory') {
        if (CD.state.grandVictory) {
          // Task 10: grand victory buttons — Play Again / Menu.
          if (inRect(x, y, END_BTN_L)) startLevel(li);
          else if (inRect(x, y, END_BTN_R)) toMenu();
          return;
        }
        if (inRect(x, y, END_BTN_L)) toLevelSelect(); // Continue: next level is unlocked now
        else if (inRect(x, y, END_BTN_R)) startLevel(li);
      } else {
        if (inRect(x, y, END_BTN_L)) startLevel(li);
        else if (inRect(x, y, END_BTN_R)) toMenu();
      }
      return;
    }

    if (CD.state.screen !== 'playing') return;
    handleBoardTap(x, y);
  }

  /* ---------------- Task 6: pause & speed ---------------- */

  function setPaused(p) {
    CD.state.paused = p;
    if (CD.UI.pauseEl) { if (p) CD.UI.showPause(); else CD.UI.hidePause(); }
  }

  /* ---------------- Task 5: level lifecycle ---------------- */

  // Central reset for a fresh run of a level (plan 5.md): Replay/Retry/menu all go through here.
  function startLevel(levelId) {
    const s = CD.state;
    CD.map.setLevel(CD.LEVELS[levelId]);
    s.lives = CD.START.lives;
    s.blades = CD.START.blades;
    s.score = 0;
    s.enemies.length = 0;
    s.towers.length = 0;
    s.projectiles.length = 0;
    s.effects.length = 0;
    s.selCell = null;
    s.selTower = null;
    s.selType = null;
    s.paused = false;
    s.speed = 1;
    // Task 10: grand victory only on levels whose wave list contains a boss group.
    s.grandVictory = (CD.WAVES[levelId] || []).some(w => w.some(g => g.boss));
    s.confetti.length = 0;
    s.confettiBurst = false;
    CD.Family.reset(); // Task 8: workshop purchases + one-shots are per-level
    if (CD.UI.pickerEl) {
      CD.UI.hidePicker(); CD.UI.hideSell();
      CD.UI.hideWorkshop(); CD.UI.hideCards();
      CD.UI.setSelected(null);
      CD.UI.setSpeedLabel(1);
      CD.UI.hidePause();
      CD.UI.setMomUsed(false); CD.UI.setSisterUsed(false);
    }
    CD.Waves.begin();
    s.screen = 'playing';
  }

  function toMenu() {
    const s = CD.state;
    s.selCell = null;
    s.selTower = null;
    s.selType = null;
    s.paused = false;
    s.confirmNewGame = false; // Task 13: never return to a stuck dialog
    if (CD.UI.pickerEl) { CD.UI.hidePicker(); CD.UI.hideSell(); CD.UI.hideWave(); CD.UI.hideWorkshop(); CD.UI.hideCards(); CD.UI.setSelected(null); CD.UI.hidePause(); }
    s.screen = 'menu';
  }

  // Task 13: New Game — wipe the save and every persisted progress field.
  function newGame() {
    const s = CD.state;
    CD.Save.erase();
    s.unlocked = 1;
    s.bestScores = [0, 0, 0];
    s.lifetimeBlades = 0;
    s.unlockedSkins = ['classic'];
    s.activeSkin = 'classic';
    CD.Audio.setMuted(false);
    if (CD.UI.muteBtn) CD.UI.muteBtn.textContent = '\u{1F50A}';
  }

  /* ---------------- Task 4: tower placement & selling ---------------- */

  function cellAt(x, y) {
    const col = Math.floor(x / CD.GRID.cell);
    const row = Math.floor(y / CD.GRID.cell);
    if (col < 0 || col >= CD.GRID.cols || row < 0 || row >= CD.GRID.rows) return null;
    return { col, row };
  }

  function towerAt(col, row) {
    return CD.state.towers.find(t => t.col === col && t.row === row) || null;
  }

  function canBuildAt(col, row) {
    return CD.map.canBuild(CD.map.level, col, row) && !towerAt(col, row);
  }

  function cancelSelections() {
    CD.state.selCell = null;
    CD.state.selTower = null;
    CD.state.selType = null;
    if (CD.UI.pickerEl) { CD.UI.hidePicker(); CD.UI.hideSell(); CD.UI.setSelected(null); CD.UI.hideWorkshop(); CD.UI.hideCards(); }
  }

  let lastPlaceCell = null, lastPlaceTime = -10; // Task 14: no double placement from a fast double-tap

  function handleBoardTap(x, y) {
    const cell = cellAt(x, y);
    if (!cell) return cancelSelections(); // tapped outside the board

    // Dad's Workshop tile (Task 8): tap toggles the upgrade panel.
    const ws = CD.map.workshopCell();
    if (ws && cell.col === ws.col && cell.row === ws.row) {
      CD.state.selCell = null;
      CD.state.selTower = null;
      CD.state.selType = null;
      if (CD.UI.pickerEl) { CD.UI.hidePicker(); CD.UI.hideSell(); CD.UI.setSelected(null); }
      const showing = CD.UI.workshopEl.classList.contains('show');
      if (showing) CD.UI.hideWorkshop();
      else { CD.UI.refreshWorkshop(); CD.UI.showWorkshop(); }
      return;
    }

    const tower = towerAt(cell.col, cell.row);
    if (tower) {
      // Tap an existing tower: toggle its info/sell panel.
      CD.state.selCell = null;
      CD.state.selType = null;
      if (CD.UI.pickerEl) { CD.UI.hidePicker(); CD.UI.setSelected(null); CD.UI.hideWorkshop(); }
      if (CD.state.selTower === tower) {
        CD.state.selTower = null;
        CD.UI.hideSell();
      } else {
        CD.state.selTower = tower;
        CD.UI.showSell(tower);
      }
      return;
    }

    if (canBuildAt(cell.col, cell.row)) {
      // Buildable empty cell.
      CD.state.selTower = null;
      if (CD.UI.pickerEl) { CD.UI.hideSell(); CD.UI.hideWorkshop(); }
      if (CD.state.selType) {
        // Task 14: a fast second tap on the SAME cell within 250ms of game time
        // is an accidental double-tap — swallow it. Different cells stay snappy.
        if (lastPlaceCell && cell.col === lastPlaceCell.col && cell.row === lastPlaceCell.row &&
            CD.state.time - lastPlaceTime < 0.25) return;
        const before = CD.state.towers.length;
        placeFromPanel(cell);
        if (CD.state.towers.length === before + 1) { lastPlaceCell = cell; lastPlaceTime = CD.state.time; }
        return;
      } // Task 6 flow: type already picked
      // Task 4 flow: open (or move) the picker; tap again to cancel.
      if (CD.state.selCell && CD.state.selCell.col === cell.col && CD.state.selCell.row === cell.row) {
        CD.state.selCell = null;
        CD.UI.hidePicker();
      } else {
        CD.state.selCell = cell;
        CD.UI.showPicker();
      }
      return;
    }

    cancelSelections(); // path / school / blocked cell: close everything
  }

  function placeTower(id) {
    const def = CD.TOWERS[id];
    const cell = CD.state.selCell;
    if (!cell || !def) return;
    if (CD.state.blades < def.cost) {
      CD.UI.toast('Not enough blades!');
      return;
    }
    CD.state.blades -= def.cost;
    CD.state.towers.push(new CD.Tower(id, cell.col, cell.row));
    CD.Audio.sfx('place'); // Task 12: thunk
    CD.state.selCell = null; // the cell is occupied now
    if (CD.UI.pickerEl) CD.UI.hidePicker();
  }

  // Task 6 flow: a type is selected in the build panel; this cell gets it.
  function placeFromPanel(cell) {
    const id = CD.state.selType;
    const def = CD.TOWERS[id];
    if (!def) return;
    if (CD.state.blades < def.cost) { CD.UI.toast('Not enough blades!'); return; } // keep selection
    CD.state.blades -= def.cost;
    CD.state.towers.push(new CD.Tower(id, cell.col, cell.row));
    CD.Audio.sfx('place'); // Task 12: thunk
    CD.state.selType = null;
    if (CD.UI.pickerEl) CD.UI.setSelected(null);
  }

  function sellTower() {
    const tower = CD.state.selTower;
    if (!tower) return;
    const refund = tower.sellValue();
    CD.state.blades += refund;
    CD.state.towers = CD.state.towers.filter(t => t !== tower);
    CD.state.selTower = null;
    if (CD.UI.pickerEl) {
      CD.UI.hideSell();
      CD.UI.toast('+' + refund + ' \u2699\uFE0F'); // sell feedback (Task 6 toasts)
    }
  }

  /* ---------------- sizing / orientation ---------------- */

  function fitCanvas() {
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    // Task 14: backing store sized for the ACTUAL css size * display DPR, so the
    // board stays crisp on an external monitor (1920x1080) as well as on iPad.
    canvas.width = Math.round(W * scale * dpr);
    canvas.height = Math.round(H * scale * dpr);
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0); // resets + applies in one step

    CD.view.scale = scale;
    canvas.style.width = (W * scale) + 'px';
    canvas.style.height = (H * scale) + 'px';
  }

  function updateOrientation() {
    const portrait = window.innerHeight > window.innerWidth;
    rotateOverlay.classList.toggle('show', portrait);
  }

  /* ---------------- main loop ---------------- */

  function frame(ts) {
    // Delta time in seconds, clamped so a backgrounded tab can't cause a physics jump.
    const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0;
    lastTs = ts;
    if (!CD.state.paused) update(dt * CD.state.speed); // Task 6: pause freezes, 2x multiplies dt only
    render();
    // Task 12: ambient hum only during an active run (playing/wave_break), never paused.
    const wantHum = !CD.state.paused && (CD.state.screen === 'playing' || CD.state.screen === 'wave_break');
    if (wantHum) { if (!CD.Audio.humOn) CD.Audio.startHum((CD.map.level && CD.map.level.id) || 1); }
    else if (CD.Audio.humOn) CD.Audio.stopHum();
    window.requestAnimationFrame(frame);
  }

  /* ---------------- boot ---------------- */

  CD.boot = function () {
    if (CD._booted) return; // guard against a double bootstrap
    CD._booted = true;

    canvas = document.getElementById('game');
    ctx = canvas.getContext('2d');
    rotateOverlay = document.getElementById('rotate-overlay');

    fitCanvas();
    updateOrientation();

    window.addEventListener('resize', function () {
      fitCanvas();
      updateOrientation();
    });
    window.addEventListener('orientationchange', function () {
      fitCanvas();
      updateOrientation();
    });
    canvas.addEventListener('pointerdown', onPointerDown);

    CD.UI.init(); // HUD / build panel / picker / tower info / wave button / pause (Tasks 4-6)
    // Task 13: load the save BEFORE the first render — the menu reads hasSave,
    // and unlocked/bestScores/lifetimeBlades/skins/mute must already be applied.
    CD.Save.applyToState();
    if (CD.UI.muteBtn) CD.UI.muteBtn.textContent = CD.Audio.muted ? '\u{1F507}' : '\u{1F50A}';
    CD.UI.onPick = placeTower;
    CD.UI.onPanelPick = function (id) {
      const s = CD.state;
      if (s.screen !== 'playing') return;
      s.selCell = null; // switch from the cell-picker flow to the panel flow
      s.selTower = null;
      if (CD.UI.pickerEl) { CD.UI.hidePicker(); CD.UI.hideSell(); }
      s.selType = (s.selType === id) ? null : id;
      CD.UI.setSelected(s.selType);
    };
    CD.UI.onSell = sellTower;
    CD.UI.onUpgrade = function () { // Task 7: upgrade the tower in the info panel
      const tower = CD.state.selTower;
      if (!tower || CD.state.screen !== 'playing') return;
      const cost = tower.upgradeCost();
      if (cost == null) return; // already MAX
      if (CD.state.blades < cost) { CD.UI.toast('Not enough blades!'); return; }
      CD.state.blades -= cost;
      tower.level++;
      CD.Audio.sfx('upgrade'); // Task 12: chime
      CD.UI.showSell(tower); // refresh name+Lv, live stats and the button
    };
    CD.UI.onWaveStart = function () { CD.Waves.startWave(); };
    // Task 8: the family crew.
    CD.UI.onWorkshopBuy = function (id) {
      if (CD.Family.buyUpgrade(id)) CD.UI.refreshWorkshop();
    };
    CD.UI.onMom = function () {
      if (CD.Family.momHeal()) CD.UI.setMomUsed(true);
    };
    CD.UI.onSister = function () {
      if (CD.state.sisterUsed) return; // "Used ✓" — no re-open
      if (CD.state.screen !== 'playing' && CD.state.screen !== 'wave_break') return;
      CD.UI.showCards();
    };
    CD.UI.onCard = function (id) {
      if (CD.Family.sisterCard(id)) { CD.UI.hideCards(); CD.UI.setSisterUsed(true); }
    };
    CD.UI.onPause = function () {
      if (CD.state.screen !== 'playing' && CD.state.screen !== 'wave_break') return;
      setPaused(!CD.state.paused);
    };
    CD.UI.onResume = function () { setPaused(false); };
    CD.UI.onMenu = function () { setPaused(false); toMenu(); };
    CD.UI.onSpeed = function () {
      if (CD.state.screen !== 'playing' && CD.state.screen !== 'wave_break') return;
      CD.state.speed = CD.state.speed === 1 ? 2 : 1;
      CD.UI.setSpeedLabel(CD.state.speed);
    };

    lastTs = 0;
    window.requestAnimationFrame(frame);
  };
})();
