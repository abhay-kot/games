/* Headless smoke test for Cedarwood Defense Task 7 (chess + spinner towers, science upgrades). */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const ORDER = ['config','utils','map','enemy','tower','projectile','waves','family','audio','save','ui','game'];
const checkCanvasCall = require('./_canvasarity');
function makeCtx() {
  const s = {}, calls = [];
  return new Proxy(s, {
    get(t, p) {
      if (p === '__calls') return calls;
      if (p in t) return t[p];
      if (p === 'createLinearGradient') return function (...a) { checkCanvasCall('createLinearGradient', a); calls.push(['createLinearGradient'].concat(a)); return { addColorStop(o, c) { checkCanvasCall('addColorStop', [o, c]); } }; };
      if (typeof p === 'string') return function (...a) { checkCanvasCall(p, a); calls.push([p].concat(a)); };
    },
    set(t, p, v) { t[p] = v; if (typeof p === 'string') calls.push(['set', p, v]); return true; }
  });
}
function makeCanvas() {
  const L = {};
  const c = {
    width: 960, height: 540, style: { width: '960px', height: '540px' }, _L: L,
    getContext() { return c._x || (c._x = makeCtx()); },
    addEventListener(t, f) { (L[t] = L[t] || []).push(f); },
    getBoundingClientRect() { return { left: 0, top: 0, width: parseFloat(c.style.width), height: parseFloat(c.style.height) }; }
  };
  return c;
}
function makeEl(tag) {
  const classes = new Set(), L = {};
  const e = {
    tagName: tag, children: [], style: {}, dataset: {}, _classes: classes, _L: L,
    textContent: '', innerHTML: '',
    classList: {
      add(c) { classes.add(c); }, remove(c) { classes.delete(c); },
      toggle(c, f) { const on = f === undefined ? !classes.has(c) : !!f; if (on) classes.add(c); else classes.delete(c); return on; },
      contains(c) { return classes.has(c); }
    },
    addEventListener(t, f) { (L[t] = L[t] || []).push(f); },
    appendChild(n) { e.children.push(n); return n; },
    removeChild(n) { const i = e.children.indexOf(n); if (i >= 0) e.children.splice(i, 1); return n; }
  };
  return e;
}
const canvas = makeCanvas();
let raf = null, ts = 0;
const sb = {
  console, Math, JSON, Object, Array, Set, Proxy,
  innerWidth: 1280, innerHeight: 720, devicePixelRatio: 2,
  addEventListener() {}, requestAnimationFrame(cb) { raf = cb; return 1; }
};
sb.window = sb; sb.globalThis = sb;
const els = {};
sb.document = { createElement: t => makeEl(t), getElementById(id) { if (id === 'game') return canvas; if (!els[id]) els[id] = makeEl('div'); return els[id]; } };
vm.createContext(sb);
for (const n of ORDER) vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', n + '.js'), 'utf8'), sb, { filename: n + '.js' });
vm.runInContext('CD.boot();', sb);
const CD = sb.CD;

// ---- helpers ----
function frame50() { ts += 50; const cb = raf; raf = null; cb(ts); } // dt capped at 0.05 in game.js
function frames(n) { for (let i = 0; i < n; i++) frame50(); }
const cssW = parseFloat(canvas.style.width), cssH = parseFloat(canvas.style.height);
function tapCanvas(lx, ly) {
  const ev = { clientX: lx * cssW / 960, clientY: ly * cssH / 540, preventDefault() {}, stopPropagation() {} };
  (canvas._L.pointerdown || []).forEach(fn => fn(ev));
}
function fire(el) { (el._L.pointerdown || []).forEach(fn => fn({ preventDefault() {}, stopPropagation() {} })); }
const UI = CD.UI;
const ctx = canvas.getContext('2d');
function clearCalls() { ctx.__calls.length = 0; }
function calls() { return ctx.__calls; }
// Tons of hp so tick/dps tests never kill the enemy (test allowance).
function spawn(type, dist) {
  const e = new CD.Enemy(type);
  e.dist = dist; e.update(0);
  e.hp = e.maxHp = 10000;
  CD.state.enemies.push(e);
  return e;
}
function resetBoard() {
  CD.state.towers.length = 0;
  CD.state.enemies.length = 0;
  CD.state.projectiles.length = 0;
  CD.state.effects.length = 0;
  CD.state.blades = 1000;
  CD.state.selCell = null; CD.state.selTower = null; CD.state.selType = null;
  UI.hidePicker(); UI.hideSell(); UI.setSelected(null);
}

// 1. config: six towers, upgrade tables, science tuning
assert.strictEqual(Object.keys(CD.TOWERS).length, 6);
['bayblade', 'rook', 'queen'].forEach(id => {
  const d = CD.TOWERS[id];
  assert.ok(d && d.kind && d.science.l2 && d.science.l3, id + ' def with kind + science names');
});
assert.strictEqual(CD.UPGRADES.maxLevel, 3);
assert.deepStrictEqual([...CD.UPGRADES.costMult], [0, 0.8, 1.2]);
assert.deepStrictEqual([...CD.UPGRADES.dmg], [1, 1.5, 2.2]);
assert.deepStrictEqual([...CD.UPGRADES.range], [1, 1.15, 1.3]);
assert.deepStrictEqual([...CD.UPGRADES.rate], [1, 1.1, 1.25]);
assert.strictEqual(CD.SCIENCE.friction.slowFactor, 0.7);
assert.strictEqual(CD.SCIENCE.friction.slowDur, 1);
assert.strictEqual(CD.SCIENCE.staticChain.dmgMult, 0.5);
assert.strictEqual(CD.SCIENCE.staticChain.range, 80);

// 2. start the level and freeze the wave countdown so no real waves interfere
tapCanvas(480, 410); // TAP TO START -> level select (Task 9)
assert.strictEqual(CD.state.screen, 'level_select');
tapCanvas(170, 225); // card 1 -> Level 1
assert.strictEqual(CD.state.screen, 'playing');
CD.Waves.status.countdown = 1e9; // test allowance: never auto-start a wave
frame50(); // prime the rAF loop: its first callback has dt=0, so every later frame is exactly 0.05s

// 3. all three new towers are placeable through the build panel (select -> tap cell)
CD.state.blades = 1000; // test allowance: fund the board
fire(UI.panelButtons.bayblade);
tapCanvas(330, 210); // cell (5,3)
assert.strictEqual(CD.state.towers.length, 1);
assert.strictEqual(CD.state.towers[0].id, 'bayblade');
assert.strictEqual(CD.state.blades, 880, 'bayblade costs 120');
fire(UI.panelButtons.rook);
tapCanvas(270, 210); // cell (4,3)
assert.strictEqual(CD.state.towers[1].id, 'rook');
assert.strictEqual(CD.state.blades, 730, 'rook costs 150');
fire(UI.panelButtons.queen);
tapCanvas(510, 210); // cell (8,3)
assert.strictEqual(CD.state.towers[2].id, 'queen');
assert.strictEqual(CD.state.blades, 430, 'queen costs 300');
resetBoard();

// 4. bayblade: continuous AoE dps inside the radius, nothing outside; L2 grows the radius
const bay = new CD.Tower('bayblade', 1, 3); // center (90,210)
CD.state.towers.push(bay);
const bIn = spawn('wanderer', 90);   // (60,270): 67px away, inside r=70 for the whole second
const bOut = spawn('wanderer', 200); // (170,270): 100px away, stays outside
frames(20); // 1.0s
assert.ok(Math.abs(bIn.hp - (10000 - 6)) < 0.01, 'bayblade L1: ~6 dps inside (got ' + bIn.hp + ')');
assert.strictEqual(bOut.hp, 10000, 'nothing outside the radius');
assert.strictEqual(CD.state.projectiles.length, 0, 'aoe tower fires no projectiles');
clearCalls(); frame50();
// spin is drawn in a translated/rotated frame, so the arcs sit at (0,0) with r = cell/2-6-5 = 19
assert.ok(calls().some(c => c[0] === 'arc' && c[1] === 0 && c[2] === 0 && c[3] === 19), 'spinning blade arcs (r=19)');
const bEdge = spawn('wanderer', 170); // (140,270): 78px away — outside 70, inside L2's radius
frames(3); // 0.15s at L1: still never inside
assert.strictEqual(bEdge.hp, 10000, 'edge enemy untouched at L1');
bay.level = 2;
const baySt2 = bay.stats();
assert.ok(Math.abs(baySt2.radius - 95.5) < 0.01, 'L2 radius = 70*1.15 + 15 = 95.5 (got ' + baySt2.radius + ')');
frames(3); // now inside the grown radius
assert.ok(bEdge.hp < 10000, 'edge enemy damaged once the L2 radius grows');
resetBoard();

// 5. rook: ticks damage onto enemies sharing its grid row or column; off-cross is safe
// 5a. column: rook at (3,0) center (210,30); enemy climbs col-3 vertical (x=210) the whole time
const rookC = new CD.Tower('rook', 3, 0);
CD.state.towers.push(rookC);
const rcIn = spawn('wanderer', 300); // (210,210): same column
frames(38); // 1.9s -> ticks at 0.5/1.0/1.5 = 3 x 10
assert.strictEqual(rcIn.hp, 10000 - 30, 'rook L1: 3 ticks of 10 in its column (got ' + rcIn.hp + ')');
resetBoard();
// 5b. row: rook at (6,3) center (390,210); enemy runs the final row-3 stretch
const rookR = new CD.Tower('rook', 6, 3);
CD.state.towers.push(rookR);
const rrIn = spawn('wanderer', 1510); // (700,210): same row
const rrOut = spawn('wanderer', 430);  // (220,90) on row 1: never in row 3 or col 6
frames(38);
assert.strictEqual(rrIn.hp, 10000 - 30, 'rook L1: 3 ticks of 10 in its row (got ' + rrIn.hp + ')');
assert.strictEqual(rrOut.hp, 10000, 'off-cross enemy untouched');
clearCalls(); frame50();
assert.ok(calls().some(c => c[0] === 'lineTo' && c[1] === 960 && c[2] === 210), 'laser cross: full-width row line');
assert.ok(calls().some(c => c[0] === 'lineTo' && c[1] === 390 && c[2] === 540), 'laser cross: full-height column line');
// 5c. L2 Resonance: faster ticks -> 4 hits of 15 in the same 1.9s
rookR.level = 2;
rookR.tickT = 0;
const rookSt2 = rookR.stats();
assert.strictEqual(rookSt2.dmg, 15, 'L2 tick damage');
assert.ok(rookSt2.interval < 0.5, 'L2 ticks faster than 0.5s');
const rrIn2 = spawn('wanderer', 1510);
frames(38);
assert.strictEqual(rrIn2.hp, 10000 - 60, 'rook L2: 4 ticks of 15 in 1.9s (got ' + rrIn2.hp + ')');
resetBoard();

// 6. queen: splash at L1; Static Charge chain at L2
const queen = new CD.Tower('queen', 8, 3); // center (510,210)
CD.state.towers.push(queen);
clearCalls(); frame50();
assert.ok(calls().some(c => c[0] === 'set' && c[1] === 'fillStyle' && String(c[2]).indexOf('rgba(255, 200, 60') === 0), 'queen golden glow');
const qA = spawn('wanderer', 660); // (450,90) corner
const qB = spawn('wanderer', 680); // (450,110): "first" target, 20px from qA -> splash victim
queen.cd = 0;
frame50();
assert.strictEqual(CD.state.projectiles.length, 1, 'queen fired');
let guard = 0;
while (CD.state.projectiles.length && guard++ < 60) frame50();
assert.strictEqual(qB.hp, 10000 - 26, 'queen L1 hits the primary for 26');
assert.strictEqual(qA.hp, 10000 - 26, 'splash takes the second enemy too');
// L2: Static Charge chains to one nearby enemy at 50% of (L2) damage
queen.level = 2;
CD.state.enemies.length = 0;
const qT = spawn('wanderer', 700); // (450,150): primary
const qC = spawn('wanderer', 660); // (450,90): 60px away -> chain target (>30 splash)
qT.hp = qT.maxHp = 30; // test allowance: make the L2 hit lethal
queen.cd = 0;
frame50();
guard = 0;
while (CD.state.projectiles.length && guard++ < 60) frame50();
assert.ok(qT.dead, 'L2 queen kills the primary (39 dmg)');
assert.ok(Math.abs(qC.hp - (10000 - 19.5)) < 0.01, 'Static Charge chains 50% = 19.5 even though the primary died (got ' + qC.hp + ')');
resetBoard();

// 7. upgrade flow: costs, science names, MAX at L3, Friction slow + tint, Momentum stats
fire(UI.panelButtons.shuttlecock);
tapCanvas(90, 210); // place on cell (1,3)
assert.strictEqual(CD.state.blades, 960, 'shuttlecock costs 40');
const sh = CD.state.towers[0];
tapCanvas(90, 210); // tap the placed tower -> info panel
assert.ok(UI.sellEl.classList.contains('show'), 'tower info panel open');
assert.strictEqual(UI.upgradeBtn.textContent, '\u2B06 Friction \u2014 32 \u2699\uFE0F', 'L2 button: ' + UI.upgradeBtn.textContent);
fire(UI.upgradeBtn);
assert.strictEqual(sh.level, 2, 'upgraded to L2');
assert.strictEqual(CD.state.blades, 928, 'L2 cost = round(40*0.8) = 32');
assert.strictEqual(UI.sellLabel.textContent, '\u{1F3F8} Shuttlecock Blaster \u00B7 Lv 2', 'name + level: ' + UI.sellLabel.textContent);
assert.strictEqual(UI.sellStats.textContent, 'dmg 12 \u00B7 range 126.5 \u00B7 rate 2.75/s', 'live L2 stats: ' + UI.sellStats.textContent);
assert.strictEqual(UI.upgradeBtn.textContent, '\u2B06 Momentum \u2014 48 \u2699\uFE0F', 'L3 button');
// unaffordable upgrade dims the button
CD.state.blades = 10;
frame50();
assert.ok(UI.upgradeBtn.classList.contains('dimmed'), 'upgrade dimmed when unaffordable');
CD.state.blades = 928;
// Friction (L2): a hit slows the enemy 30% for 1s, drawn with a blue tint
CD.state.enemies.length = 0; CD.state.projectiles.length = 0;
const fE = spawn('wanderer', 150); // (120,270): 67px away, inside L2 range 126.5
sh.cd = 0;
frame50();
guard = 0;
while (CD.state.projectiles.length && guard++ < 60) frame50();
assert.strictEqual(fE.slowMult, 0.7, 'Friction: enemy slowed to 70%');
assert.ok(fE.slowT > 0, 'Friction: slow still active');
clearCalls(); frame50();
assert.ok(calls().some(c => c[0] === 'set' && c[1] === 'fillStyle' && c[2] === 'rgba(55, 230, 255, 0.38)'), 'slowed enemy tinted blue');
// L3 Momentum: flat damage bump + MAX button + glow ring
fire(UI.upgradeBtn);
assert.strictEqual(sh.level, 3, 'upgraded to L3');
assert.strictEqual(CD.state.blades, 880, 'L3 cost = round(40*1.2) = 48');
assert.strictEqual(UI.upgradeBtn.textContent, 'MAX', 'MAX at L3');
assert.ok(UI.upgradeBtn.classList.contains('disabled'), 'upgrade disabled at L3');
fire(UI.upgradeBtn); // can't go past L3
assert.strictEqual(sh.level, 3, 'still L3 after tapping MAX');
assert.strictEqual(CD.state.blades, 880, 'no spend on MAX upgrade');
assert.strictEqual(sh.stats().dmg, 24, 'L3 dmg = round(8*2.2) + 6 momentum');
clearCalls(); frame50();
assert.ok(calls().some(c => c[0] === 'arc' && c[1] === 90 && c[2] === 210 && c[3] === 31), 'L3 Momentum glow ring (r=31)');

console.log('ALL TASK 7 SMOKE TESTS PASSED');
