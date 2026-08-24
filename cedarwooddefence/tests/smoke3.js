/* Headless smoke test for Cedarwood Defense Task 3 (enemies, movement, damage, feedback). */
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
const canvas = makeCanvas();
let raf = null;
const sb = {
  console, Math, JSON, Object, Array, Set, Proxy,
  innerWidth: 1280, innerHeight: 720, devicePixelRatio: 2,
  addEventListener() {}, requestAnimationFrame(cb) { raf = cb; return 1; }
};
sb.window = sb; sb.globalThis = sb;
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
const els = {};
sb.document = { createElement: t => makeEl(t), getElementById(id) { if (id === 'game') return canvas; if (!els[id]) els[id] = makeEl('div'); return els[id]; } };
vm.createContext(sb);
for (const n of ORDER) vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', n + '.js'), 'utf8'), sb, { filename: n + '.js' });
vm.runInContext('CD.boot();', sb);
const CD = sb.CD, L0 = CD.LEVELS[0];
// 1. enemy roster matches plan spec (Task 10 added the doorkeeper boss)
assert.strictEqual(Object.keys(CD.ENEMIES).length, 4);
const E = CD.ENEMIES;
assert.strictEqual(E.wanderer.hp, 30); assert.strictEqual(E.wanderer.speed, 60); assert.strictEqual(E.wanderer.reward, 8);
assert.strictEqual(E.hound.hp, 48);    assert.strictEqual(E.hound.speed, 95);    assert.strictEqual(E.hound.reward, 12); // Task 14: 55 -> 48 (L1 difficulty pass)
assert.strictEqual(E.faceless.hp, 140);assert.strictEqual(E.faceless.speed, 42); assert.strictEqual(E.faceless.reward, 25);

// 2. movement = distance along path (constant speed through corners)
CD.map.setLevel(L0);
const e = new CD.Enemy('wanderer');
assert.strictEqual(e.hp, 30); assert.strictEqual(e.maxHp, 30);
e.update(1); // 60 px/s for 1s
assert.strictEqual(e.dist, 60);
let p = CD.map.pointAlongPath(60);
assert(Math.abs(e.x - p.x) < 0.001 && Math.abs(e.y - p.y) < 0.001);
assert.strictEqual(e.angle, 0);
e.update(2); // dist 180, still on first segment
assert.strictEqual(e.dist, 180);
e.update(2); // dist 300 -> past corner (240) and 60px up col 3
assert.strictEqual(e.dist, 300);
p = CD.map.pointAlongPath(300);
assert(Math.abs(e.x - p.x) < 0.001 && Math.abs(e.y - p.y) < 0.001);
assert(Math.abs(e.angle - (-Math.PI / 2)) < 0.001);

// slow factor (Task 4 hook): half speed for 1s, then full speed
const s = new CD.Enemy('hound');
s.applySlow(0.5, 1);
s.update(1); // full slow window: 95 * 1 * 0.5
assert.strictEqual(s.dist, 47.5);
s.update(1); // slow expired -> full speed
assert.strictEqual(s.dist, 47.5 + 95);

// 3. damage / death -> blades + score + pop effect
// (relative deltas so this suite keeps passing once Task 4 starts the run with 100 ⚙️)
const d = new CD.Enemy('wanderer');
d.update(1);
const bladesBefore = CD.state.blades, scoreBefore = CD.state.score;
d.takeDamage(20);
assert.strictEqual(d.hp, 10); assert(!d.dead);
d.takeDamage(20); // lethal overkill
assert(d.dead);
assert.strictEqual(CD.state.blades, bladesBefore + 8);
assert.strictEqual(CD.state.score, scoreBefore + 8);
const pop = CD.state.effects.find(f => f.kind === 'pop');
assert(pop && pop.text === '+8' && Math.abs(pop.x - d.x) < 0.001);
d.takeDamage(99); // dead enemies ignore further damage
assert.strictEqual(CD.state.blades, bladesBefore + 8);

// 4. reaching the end costs a life + escape feedback near school
const esc = new CD.Enemy('wanderer');
esc.dist = CD.map.pathLength() - 1;
const livesBefore = CD.state.lives;
esc.update(1);
assert(esc.dead && esc.escaped);
assert.strictEqual(CD.state.lives, livesBefore - 1);
const ef = CD.state.effects.find(f => f.kind === 'escape');
assert(ef && Math.abs(ef.x - 930) < 1 && Math.abs(ef.y - (180 - 4)) < 1, 'escape feedback above school');

// 5. HP bar only after first damage (red track #7a1f1f, green fill #57e389)
const hb = new CD.Enemy('faceless');
hb.update(1);
canvas._x.__calls.length = 0;
hb.draw(canvas._x, 0.1);
let styles = canvas._x.__calls.filter(c => c[0] === 'set' && c[1] === 'fillStyle').map(c => c[2]);
assert(!styles.includes('#7a1f1f'), 'no bar when undamaged');
hb.takeDamage(10);
canvas._x.__calls.length = 0;
hb.draw(canvas._x, 0.2);
styles = canvas._x.__calls.filter(c => c[0] === 'set' && c[1] === 'fillStyle').map(c => c[2]);
assert(styles.includes('#7a1f1f') && styles.includes('#57e389'), 'bar after damage');

// 6. integration: tap start -> wave system (Task 5): press Start Wave early (+5 ⚙️) -> wanderers spawn
let ts = 0;
for (let i = 0; i < 3; i++) { ts += 16.7; const cb = raf; raf = null; cb(ts); }
assert.strictEqual(CD.state.screen, 'menu');
const cw = parseFloat(canvas.style.width), ch = parseFloat(canvas.style.height);
canvas._L.pointerdown[0]({ clientX: 480 * cw / 960, clientY: 410 * ch / 540, preventDefault() {} });
assert.strictEqual(CD.state.screen, 'level_select', 'tap start -> level select (Task 9)');
canvas._L.pointerdown[0]({ clientX: 170 * cw / 960, clientY: 225 * ch / 540, preventDefault() {} }); // card 1
assert.strictEqual(CD.state.screen, 'playing', 'tap card 1 -> playing');
assert.strictEqual(CD.Waves.status.state, 'between', 'waiting on the wave-1 countdown');
const bladesBeforeWave = CD.state.blades;
CD.UI.waveBtn._L.pointerdown[0]({ preventDefault() {}, stopPropagation() {} }); // early press
assert.strictEqual(CD.state.blades, bladesBeforeWave + 5, 'hurry bonus +5 ⚙️');
assert.strictEqual(CD.Waves.status.state, 'running', 'wave 1 started');
for (let i = 0; i < 160; i++) { ts += 50; const cb = raf; raf = null; cb(ts); } // ~8s: all six wave-1 wanderers spawn
assert.ok(CD.state.enemies.length >= 2, 'spawned enemies, got ' + CD.state.enemies.length);
assert(CD.state.enemies.every(en => en.type === 'wanderer'));

// wave done = queue empty AND no enemies alive -> back to the countdown for wave 2
CD.state.enemies.forEach(e => e.takeDamage(999));
ts += 50; { const cb = raf; raf = null; cb(ts); } // frame filters the dead
ts += 50; { const cb = raf; raf = null; cb(ts); } // wave-complete check sees an empty board
assert.strictEqual(CD.Waves.status.state, 'between', 'wave complete');
assert.strictEqual(CD.Waves.status.waveIndex, 1);

// HUD: DOM top bar (Task 6) — blades / lives / wave / score chips
assert.ok(CD.UI.bladesEl.textContent.indexOf('\u2699') >= 0, 'blades chip: ' + CD.UI.bladesEl.textContent);
assert.ok(CD.UI.livesEl.textContent.indexOf('\u2764') >= 0, 'lives chip: ' + CD.UI.livesEl.textContent);
assert.ok(CD.UI.waveEl.textContent.indexOf('Wave 2/5') >= 0, 'wave chip: ' + CD.UI.waveEl.textContent);
assert.ok(CD.UI.scoreEl.textContent.length > 0, 'score chip');

// 7. lives hit 0 -> placeholder game_over screen
CD.state.lives = 1;
const doom = new CD.Enemy('wanderer');
doom.dist = CD.map.pathLength() - 1;
CD.state.enemies.push(doom);
ts += 50; const cbGo = raf; raf = null; cbGo(ts);
assert.strictEqual(CD.state.lives, 0);
assert.strictEqual(CD.state.screen, 'game_over');

console.log('ALL TASK 3 SMOKE TESTS PASSED');
