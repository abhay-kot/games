/* Cedarwood Defense — config.js
 * ALL balance data lives in this file (towers, enemies, waves, levels, costs).
 * Never scatter balance numbers into logic files (plan.md section 10).
 */
window.CD = window.CD || {};

// Fixed logical canvas size: 16 x 9 grid of 60px cells = 960 x 540.
CD.GRID = { cols: 16, rows: 9, cell: 60 };

// Theme colors (canvas side; css/style.css has the DOM side).
CD.COLORS = { bg: '#0a0a0f', accent: '#ffe94a', cyan: '#37e6ff' };

// Filled by later tasks — do not put gameplay numbers elsewhere:
// Tower roster (Task 4). rate = shots/s; splash = AoE radius in px (cricket only).
// color = projectile / range-ring tint.
// kind: projectile (homing shots) | aoe (continuous radius damage) | beam (row+column ticks).
// science: the STEM-hook names shown on the upgrade button (Task 7).
CD.TOWERS = {
  shuttlecock: { id: 'shuttlecock', name: 'Shuttlecock Blaster', emoji: '\u{1F3F8}', cost: 40,  dmg: 8,  range: 110, rate: 2.5, color: '#37e6ff', kind: 'projectile', science: { l2: 'Friction', l3: 'Momentum' } },
  cricket:     { id: 'cricket',     name: 'Cricket Bowler',      emoji: '\u{1F3CF}', cost: 70,  dmg: 14, range: 130, rate: 1.0, splash: 40, color: '#ff9f43', kind: 'projectile', science: { l2: 'Friction', l3: 'Momentum' } },
  tennis:      { id: 'tennis',      name: 'Tennis Lobber',       emoji: '\u{1F3BE}', cost: 90,  dmg: 18, range: 190, rate: 0.8, color: '#b8f542', kind: 'projectile', science: { l2: 'Friction', l3: 'Momentum' } },
  bayblade:    { id: 'bayblade',    name: 'Bayblade Spinner',    emoji: '\u{1F300}', cost: 120, dps: 6, radius: 70, color: '#c86bfa', kind: 'aoe', l2RadiusBonus: 15, science: { l2: 'Centrifugal', l3: 'Momentum' } },
  rook:        { id: 'rook',        name: 'Rook Cannon',         emoji: '\u265C', cost: 150, tickDmg: 10, tickEvery: 0.5, color: '#ff6b4a', kind: 'beam', science: { l2: 'Resonance', l3: 'Momentum' } },
  queen:       { id: 'queen',       name: 'Queen Ultimate',      emoji: '\u265B', cost: 300, dmg: 26, range: 170, rate: 1.4, splash: 30, color: '#ffd700', kind: 'projectile', science: { l2: 'Static Charge', l3: 'Momentum' } }
};

// Task 7: per-level stat multipliers (index = level-1) and upgrade costs.
CD.UPGRADES = {
  maxLevel: 3,
  costMult: [0, 0.8, 1.2], // L2 = round(base*0.8), L3 = round(base*1.2)
  dmg:   [1, 1.5, 2.2],
  range: [1, 1.15, 1.3],
  rate:  [1, 1.1, 1.25]
};

// Task 7: science-named special effects and their tuning.
CD.SCIENCE = {
  friction:    { slowFactor: 0.7, slowDur: 1 },   // L2 Friction: hits slow 30% for 1s
  staticChain: { dmgMult: 0.5, range: 80 },       // queen L2 Static Charge: chains to 1 nearby at 50%
  momentumDmg: { shuttlecock: 6, cricket: 8, tennis: 10, queen: 12, bayblade: 5, rook: 5 } // L3 flat bump (dps for aoe/beam)
};
// Enemy roster (Task 3). r = body radius in px for HP bar placement.
CD.ENEMIES = {
  wanderer: { hp: 30,  speed: 60, reward: 8,  r: 14 }, // pale yellow blob, one eye
  hound:    { hp: 48,  speed: 95, reward: 12, r: 13 }, // dark, fast, low to ground
  faceless: { hp: 140, speed: 42, reward: 25, r: 16 }, // tall dark figure, NO face
  doorkeeper: { hp: 1200, speed: 30, reward: 150, r: 26, boss: true } // Task 10: final boss (L3 finale); HP scales with level hpMult at spawn
};
// Starting resources for a fresh level (Task 5).
// Task 14 difficulty pass: 120 lets a kid field two shuttlecocks (80) before
// wave 1 and buy the cricket right after — the L1 target strategy.
CD.START = { blades: 120, lives: 10 };

// Task 11: unlockable tower skins (the Art subject hook). cost is in LIFETIME ⚙️
// (CD.state.lifetimeBlades), not the per-run balance. null palette entries keep
// the tower's own color; `emoji` swaps the drawn tower glyph (penguin = signature).
CD.SKINS = [
  { id: 'classic',  name: 'Classic',           palette: { towerColor: null, projectileColor: null }, cost: 0 },
  { id: 'neon',     name: 'Neon Glow',         palette: { towerColor: '#39ff14', projectileColor: '#39ff14' }, cost: 200 },
  { id: 'gold',     name: 'Gold Champion',     palette: { towerColor: '#ffd700', projectileColor: '#ffe94a' }, cost: 400 },
  { id: 'penguin',  name: 'Black Penguin \u{1F427}', emoji: '\u{1F427}', palette: { towerColor: '#111318', projectileColor: '#ffffff' }, cost: 500 }
];

// Wave system tuning (Task 5): seconds until the next wave auto-starts, and the
// ⚙️ bonus for pressing Start Wave before the countdown runs out.
CD.WAVE_UI = { countdown: 12, hurryBonus: 5 };

// Spawn schedules per level (Task 5; Task 9: one list per level).
// WAVES[levelIndex] = list of waves; each wave is a list of groups
// {type, count, gap (s between spawns), delay (s after wave start)}.
// L3 is faceless-heavy: every wave includes them.
CD.WAVES = [
  [ // Level 1 — 5 waves
    [{ type: 'wanderer', count: 6,  gap: 1.2, delay: 0 }],
    [{ type: 'wanderer', count: 8,  gap: 1.0, delay: 0 }],
    [{ type: 'wanderer', count: 6,  gap: 1.2, delay: 0 }, { type: 'hound', count: 4, gap: 1.2, delay: 3 }],
    [{ type: 'hound',    count: 10, gap: 0.8, delay: 0 }, { type: 'wanderer', count: 4, gap: 1.2, delay: 0 }],
    // Task 14: wider gaps so three basic towers can focus-fire instead of facing a wall.
    [{ type: 'hound',    count: 8,  gap: 1.4, delay: 0 }, { type: 'faceless', count: 6, gap: 2.6, delay: 3 }]
  ],
  [ // Level 2 — The Dark Hallway, 6 waves
    [{ type: 'wanderer', count: 8,  gap: 1.0, delay: 0 }],
    [{ type: 'wanderer', count: 10, gap: 0.9, delay: 0 }, { type: 'hound', count: 4, gap: 1.2, delay: 3 }],
    [{ type: 'hound',    count: 8,  gap: 0.9, delay: 0 }, { type: 'wanderer', count: 6, gap: 1.0, delay: 2 }],
    [{ type: 'wanderer', count: 8,  gap: 0.8, delay: 0 }, { type: 'hound', count: 8, gap: 0.9, delay: 2 }],
    [{ type: 'hound',    count: 12, gap: 0.7, delay: 0 }, { type: 'faceless', count: 4, gap: 2.0, delay: 3 }],
    [{ type: 'wanderer', count: 10, gap: 0.8, delay: 0 }, { type: 'hound', count: 8, gap: 0.8, delay: 2 }, { type: 'faceless', count: 6, gap: 1.8, delay: 4 }]
  ],
  [ // Level 3 — The Chessboard Arena, 6 waves (faceless-heavy)
    [{ type: 'faceless', count: 4,  gap: 2.0, delay: 0 }, { type: 'wanderer', count: 6, gap: 1.0, delay: 2 }],
    [{ type: 'hound',    count: 10, gap: 0.8, delay: 0 }, { type: 'faceless', count: 5, gap: 1.8, delay: 2 }],
    [{ type: 'faceless', count: 8,  gap: 1.6, delay: 0 }, { type: 'hound', count: 6, gap: 1.0, delay: 3 }],
    [{ type: 'wanderer', count: 12, gap: 0.7, delay: 0 }, { type: 'faceless', count: 6, gap: 1.5, delay: 2 }],
    [{ type: 'faceless', count: 10, gap: 1.4, delay: 0 }, { type: 'hound', count: 10, gap: 0.8, delay: 2 }],
    [{ type: 'faceless', count: 14, gap: 1.3, delay: 0 }, { type: 'hound', count: 8, gap: 0.9, delay: 3 }, { type: 'wanderer', count: 8, gap: 0.8, delay: 5 },
     { type: 'doorkeeper', count: 1, gap: 1, delay: 22, boss: true }] // Task 10: the boss is the LAST enemy of L3's final wave
  ]
];

// Level definitions (Task 9: three levels).
// path = [col,row] waypoints (axis-aligned segments); first/last may be off-canvas.
// school = end of the hallway; workshop = Dad's Workshop tile (Task 8), non-buildable.
// hpMult = enemy HP multiplier applied at spawn time (Task 9).
// palette: bg / path / pathEdge / spot + stripe [r,g,b] for the fluorescent glow.
// checker (L3): {a,b} — the center of the grid is drawn as an 8x8 checkerboard.
// loreAfter = kid-friendly paragraph shown on the victory screen (Task 9).
CD.LEVELS = [
  { id:1, name:"Level 0: The Yellow Hallway",
    palette:{ bg:'#141410', path:'#c9b437', pathEdge:'#8a7a20', spot:'rgba(255,233,74,0.06)', stripe:[255,250,214] },
    path:[[-1,4],[3,4],[3,1],[7,1],[7,7],[11,7],[11,3],[14,3]],  // [col,row] waypoints; adjust if it looks ugly
    school:[15,3],
    workshop:[14,4],
    hpMult:1.0,
    loreAfter:'The yellow hallway is quiet now. But Aihika found an old map tucked in her locker \u2014 it points to the dark hallway, where the lights never turn on.' },
  { id:2, name:"The Dark Hallway",
    palette:{ bg:'#0d0d14', path:'#8a5a2b', pathEdge:'#5c3a1a', spot:'rgba(255,159,67,0.06)', stripe:[255,170,90] },
    path:[[-1,7],[2,7],[2,3],[5,3],[5,1],[9,1],[9,5],[12,5],[12,2],[14,2]],  // serpentine through the dark
    school:[15,2],
    workshop:[14,3],
    hpMult:1.35,
    loreAfter:'The dark hallway ends at a door covered in chess pieces. Beyond it the floor is black and white \u2014 the Chessboard Arena, where the faceless ones play their endless game.' },
  { id:3, name:"The Chessboard Arena",
    palette:{ bg:'#141418', path:'#b9b9c4', pathEdge:'#6e6e7a', spot:'rgba(255,255,255,0.05)', stripe:[255,255,255] },
    checker:{ a:'#111111', b:'#2a2a2a' },  // 8x8 checkerboard in the center of the grid
    path:[[-1,4],[4,4],[4,6],[7,6],[7,2],[10,2],[10,6],[13,6],[13,3],[14,3]],  // winding through the arena
    school:[15,3],
    workshop:[14,2],
    hpMult:1.7,
    loreAfter:'The last faceless one falls! A big door opens onto the principal\u2019s office... but something huge is waiting inside. Stay sharp, Abhay!'}
];

// Task 8: the family crew — all with their real names on screen (plan 8.md).
CD.FAMILY = {
  dad: { // Dad's Workshop: one-time global upgrades bought with ⚙️, per level.
    name: 'Nagaraju',
    title: "Dad's Workshop",
    line: 'Dad says: add more gears!',
    upgrades: [
      { id: 'gears', name: 'Extra Gears',       desc: '+15% all tower damage', cost: 60 },
      { id: 'lube',  name: 'Lubricant',         desc: '+10% fire rate',        cost: 60 },
      { id: 'bell',  name: 'School Bell Alarm', desc: 'First wave spawns 1s slower', cost: 40 }
    ]
  },
  mom: { // Mom's Care: once per level, restores lives (capped).
    name: 'Sarala Sree',
    label: "Mom's Care",
    heal: 2,
    maxLives: 10,
    line: 'Sarala Sree says: stay safe, Abhay!'
  },
  sister: { // Aihika's Surprise: once per level, pick one of three cards.
    name: 'Aihika',
    title: "Aihika's Surprise",
    cards: [
      { id: 'freeze', emoji: '\u2744\uFE0F', name: 'Freeze',       desc: 'All enemies frozen 5s',    dur: 5 },
      { id: 'power',  emoji: '\u26A1',       name: 'Double Power', desc: 'All damage \u00D72 for 10s', dur: 10, mult: 2 },
      { id: 'gift',   emoji: '\uD83C\uDF81', name: 'Blade Gift',   desc: '+40 \u2699\uFE0F instantly', amount: 40 }
    ]
  }
};
