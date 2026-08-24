/* Headless smoke test for Cedarwood Defense Task 10 (final boss + grand victory). */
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
const cssW = parseFloat(canvas.style.width), cssH = parseFloat(canvas.style.height);
function tapCanvas(lx, ly) {
  const ev = { clientX: lx * cssW / 960, clientY: ly * cssH / 540, preventDefault() {}, stopPropagation() {} };
  (canvas._L.pointerdown || []).forEach(fn => fn(ev));
}
function fire(el) { (el._L.pointerdown || []).forEach(fn => fn({ preventDefault() {}, stopPropagation() {} })); }
const UI = CD.UI;
const ctx = canvas.getContext('2d');
ctx.measureText = s => ({ width: String(s).length * 8 }); // deterministic text metrics
function clearCalls() { ctx.__calls.length = 0; }
function texts() { return ctx.__calls.filter(c => c[0] === 'fillText').map(c => c[1]); }
function callsNamed(n) { return ctx.__calls.filter(c => c[0] === n); }
const minionsAlive = () => CD.state.enemies.filter(e => e.bossMinion && !e.dead).length;

// 1. config: the boss exists and is ONLY in L3's final wave, as its last group
const dk = CD.ENEMIES.doorkeeper;
assert.ok(dk, 'doorkeeper enemy defined');
assert.strictEqual(dk.hp, 1200, 'boss base HP is 1200 (scaled by level hpMult at spawn)');
assert.strictEqual(dk.speed, 30, 'boss speed is 30');
assert.strictEqual(dk.r, 26, 'boss radius is 26');
assert.strictEqual(dk.boss, true, 'boss flag set');
assert.ok(dk.reward > 0, 'boss has a kill reward');
let bossGroups = 0;
CD.WAVES.forEach((waves, li) => waves.forEach(w => w.forEach(g => { if (g.boss) bossGroups++; })));
assert.strictEqual(bossGroups, 1, 'exactly one boss group in the whole config');
const lastL3Wave = CD.WAVES[2][CD.WAVES[2].length - 1];
assert.ok(lastL3Wave[lastL3Wave.length - 1].boss, 'boss is the LAST group of L3\'s final wave');
assert.strictEqual(lastL3Wave[lastL3Wave.length - 1].type, 'doorkeeper');

// 2. boot -> level select -> Level 3 (test shortcut: unlock all levels)
frame50(); // prime: first rAF has dt=0
tapCanvas(480, 410); // TAP TO START
assert.strictEqual(CD.state.screen, 'level_select');
CD.state.unlocked = 3; // test-only shortcut so the L3 card is tappable
frame50();
tapCanvas(790, 225); // card 3
assert.strictEqual(CD.state.screen, 'playing', 'L3 card starts level 3');
assert.strictEqual(CD.map.level.id, 3);
assert.strictEqual(CD.state.grandVictory, true, 'L3 is a grand-victory level');

// 3. fast-forward: start each wave and kill every non-boss spawn until the final wave runs
function skipToWave(n) { // n = 1-based target wave number
  let guard = 0;
  while (CD.Waves.status.waveIndex < n - 1 && guard++ < 3000) {
    frame50();
    if (CD.Waves.status.state === 'between') fire(UI.waveBtn);
    CD.state.enemies.forEach(e => { if (!e.def.boss) e.takeDamage(99999); });
  }
}
skipToWave(6);
assert.strictEqual(CD.Waves.status.waveIndex, 5, 'reached the final wave');
assert.strictEqual(CD.Waves.status.state, 'running');

// 4. let the boss spawn (delay 22s), killing everything else so it is alone on the field
let guard = 0;
while (!CD.state.enemies.some(e => e.def.boss) && guard++ < 700) {
  frame50();
  CD.state.enemies.forEach(e => { if (!e.def.boss) e.takeDamage(99999); });
}
const boss = CD.state.enemies.find(e => e.def.boss);
assert.ok(boss, 'the Doorkeeper spawned as the last enemy of L3\'s final wave');
assert.strictEqual(CD.state.enemies.length, 1, 'only the boss is on the field');
assert.strictEqual(boss.maxHp, 2040, 'boss HP = 1200 x 1.7 (L3 hpMult)');
assert.strictEqual(boss.phase, 1, 'boss starts in phase 1');

// 5. boss HP bar: full-width gradient bar labeled THE DOORKEEPER
clearCalls();
frame50();
assert.ok(texts().includes('THE DOORKEEPER'), 'boss bar is labeled THE DOORKEEPER');
assert.ok(callsNamed('createLinearGradient').length >= 1, 'boss bar uses a red->yellow gradient');

// 6. phase 2 at <=66% HP: +40% speed
boss.takeDamage(700); // hp 2040 -> 1340 (<= 66% of 2040 = 1346.4)
assert.strictEqual(boss.phase, 1, 'phase does not change until the next update');
frame50(); // this frame the boss still moves at base speed; it enters phase 2 at frame end
assert.strictEqual(boss.phase, 2, 'phase 2 at <=66% HP');
assert.strictEqual(boss.speedMul, 1.4, 'phase 2 grants +40% speed');
const d1 = boss.dist;
frame50(); // next frame it moves at 30 * 1.4
assert.ok(boss.dist - d1 > 1.6, 'boss is faster than base speed 30 after phase 2 (per-frame move > 1.5px)');

// 7. phase 3 at <=33% HP
boss.takeDamage(668); // hp 1340 -> 672 (<= 33% of 2040 = 673.2)
frame50();
assert.strictEqual(boss.phase, 3, 'phase 3 at <=33% HP');

// 8. phase 3 spawns 2 hounds every 8s
assert.strictEqual(minionsAlive(), 0, 'no minions yet');
for (let i = 0; i < 170; i++) frame50(); // 8.5s > the 8s cycle
assert.strictEqual(minionsAlive(), 2, 'two hound minions after one 8s cycle');
assert.ok(CD.state.enemies.every(e => !e.bossMinion || e.type === 'hound'), 'minions are hounds');

// 9. minion cap: with 4 live minions, the next cycle spawns nothing
const extra1 = new CD.Enemy('hound'); extra1.bossMinion = true;
const extra2 = new CD.Enemy('hound'); extra2.bossMinion = true;
CD.state.enemies.push(extra1, extra2); // test construction: top up to the cap of 4
assert.strictEqual(minionsAlive(), 4, 'cap reached (4 live minions)');
for (let i = 0; i < 170; i++) frame50(); // another full 8s cycle
assert.strictEqual(minionsAlive(), 4, 'minion cap of 4 is enforced');

// 10. pitfall: a boss that dies does not spawn minions from its own update
const nBefore = CD.state.enemies.length;
const b2 = new CD.Enemy('doorkeeper');
b2.takeDamage(99999);
assert.ok(b2.dead, 'test boss is dead');
b2.update(0.05); // must early-return before any minion logic
assert.strictEqual(CD.state.enemies.length, nBefore, 'dead boss spawns no minions');

// 11. boss death -> grand victory (minions must also be gone)
boss.takeDamage(99999);
guard = 0;
while (CD.state.screen === 'playing' && guard++ < 200) {
  frame50();
  CD.state.enemies.forEach(e => e.takeDamage(99999));
}
assert.strictEqual(CD.state.screen, 'victory', 'killing the boss wins the level');
assert.strictEqual(CD.state.grandVictory, true);
assert.ok(CD.state.bestScores[2] > 0, 'best score for L3 recorded');
assert.strictEqual(CD.state.unlocked, 3, 'nothing beyond L3 to unlock');

// 12. grand victory screen: confetti + headline + Play Again / Menu
for (let i = 0; i < 5; i++) frame50();
assert.ok(CD.state.confetti.length > 50, 'confetti particles are alive on the grand victory screen');
clearCalls();
frame50();
const grandTexts = texts();
assert.ok(grandTexts.includes('Abhay saved CedarWood Elementary! \u{1F3EB}\u{1F427}'), 'grand headline drawn');
assert.ok(grandTexts.includes('The Doorkeeper is defeated!'), 'boss-defeated subline drawn');
assert.ok(grandTexts.some(x => x.indexOf('SCORE ') === 0), 'total score shown');
assert.ok(grandTexts.includes('Play Again'), '[Play Again] button drawn');
assert.ok(grandTexts.includes('Menu'), '[Menu] button drawn');

// 13. Play Again restarts L3 with a clean state
tapCanvas(355, 418); // END_BTN_L center
assert.strictEqual(CD.state.screen, 'playing', 'Play Again goes back into the level');
assert.strictEqual(CD.map.level.id, 3, 'Play Again replays L3');
assert.strictEqual(CD.state.enemies.length, 0, 'enemies cleared on replay');
assert.strictEqual(CD.state.confetti.length, 0, 'confetti cleared on replay');
assert.strictEqual(CD.state.grandVictory, true, 'L3 is still a grand-victory level');
assert.strictEqual(CD.Waves.status.waveIndex, 0, 'waves reset on replay');

// 14. Menu button routes to the menu (whitebox: put the screen back to victory)
CD.state.screen = 'victory';
frame50();
tapCanvas(605, 418); // END_BTN_R center
assert.strictEqual(CD.state.screen, 'menu', 'Menu returns to the main menu');

// 15. non-boss levels are NOT grand victories; no boss bar without a boss
tapCanvas(480, 410);
tapCanvas(170, 225); // card 1 -> L1
assert.strictEqual(CD.state.screen, 'playing');
assert.strictEqual(CD.state.grandVictory, false, 'L1 is not a grand-victory level');
clearCalls();
frame50();
assert.ok(!texts().includes('THE DOORKEEPER'), 'no boss bar on L1');
assert.strictEqual(callsNamed('createLinearGradient').length, 0, 'no gradient drawn without a boss');

console.log('PASS smoke10.js');
