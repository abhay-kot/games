/* Headless smoke test for Cedarwood Defense Task 5 (waves, win/lose & end screens). */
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
function tapCanvas(lx, ly) { // logical canvas coords -> client coords
  const ev = { clientX: lx * cssW / 960, clientY: ly * cssH / 540, preventDefault() {}, stopPropagation() {} };
  (canvas._L.pointerdown || []).forEach(fn => fn(ev));
}
function fire(el) { (el._L.pointerdown || []).forEach(fn => fn({ preventDefault() {}, stopPropagation() {} })); }
function pressWave() { fire(CD.UI.waveBtn); }
const ctx = canvas.getContext('2d');
const texts = () => ctx.__calls.filter(c => c[0] === 'fillText').map(c => c[1]);

// 1. wave schedule config: three levels (Task 9); level 1 has 5 waves with the planned composition
assert.strictEqual(CD.WAVES.length, 3, 'one wave list per level (Task 9)');
const WAVES = CD.WAVES[0];
assert.strictEqual(WAVES.length, 5, 'five waves');
function groups(wave) { return [...wave.map(g => g.type + 'x' + g.count)]; } // spread: outer-realm array
assert.deepStrictEqual(groups(WAVES[0]), ['wandererx6']);
assert.deepStrictEqual(groups(WAVES[1]), ['wandererx8']);
assert.deepStrictEqual(groups(WAVES[2]), ['wandererx6', 'houndx4']);
assert.deepStrictEqual(groups(WAVES[3]), ['houndx10', 'wandererx4']);
assert.deepStrictEqual(groups(WAVES[4]), ['houndx8', 'facelessx6']);
WAVES.forEach(w => w.forEach(g => assert.ok(g.count > 0 && g.gap > 0 && g.delay >= 0, 'valid group')));

// 2. boot -> menu; tap start -> countdown for wave 1 with the Start Wave button visible
assert.strictEqual(CD.state.screen, 'menu');
tapCanvas(480, 410); // TAP TO START -> level select (Task 9)
assert.strictEqual(CD.state.screen, 'level_select');
tapCanvas(170, 225); // card 1 -> Level 1
assert.strictEqual(CD.state.screen, 'playing');
const W = CD.Waves.status;
assert.strictEqual(W.state, 'between', 'waiting on the wave-1 countdown');
assert.strictEqual(W.waveIndex, 0);
assert.strictEqual(W.countdown, CD.WAVE_UI.countdown);
assert.ok(CD.UI.waveBtn.classList.contains('show'), 'wave button visible during countdown');
assert.strictEqual(CD.UI.waveLabel.textContent, 'START WAVE 1');
assert.strictEqual(CD.UI.waveSub.textContent, 'auto in ' + CD.WAVE_UI.countdown + 's');

// 3. early press: hurry bonus, wave starts, button hides, toast shows
const blades0 = CD.state.blades;
pressWave();
assert.strictEqual(CD.state.blades, blades0 + CD.WAVE_UI.hurryBonus, 'hurry bonus granted');
assert.strictEqual(W.state, 'running', 'wave 1 running after early press');
assert.ok(!CD.UI.waveBtn.classList.contains('show'), 'wave button hidden while running');
assert.ok(CD.UI.toastEl.classList.contains('show'), 'toast shown');
assert.ok(CD.UI.toastEl.textContent.indexOf('+5') >= 0, 'toast mentions the bonus: ' + CD.UI.toastEl.textContent);

// 4. wave 1 spawns exactly six wanderers; killing them all completes the wave -> countdown for wave 2
let guard = 0;
while (CD.state.enemies.length < 6 && guard++ < 400) frame50();
assert.strictEqual(CD.state.enemies.length, 6, 'all six wave-1 wanderers spawned');
assert(CD.state.enemies.every(e => e.type === 'wanderer'), 'wave 1 is all wanderers');
CD.state.enemies.forEach(e => e.takeDamage(999));
frame50(); // filters the dead
frame50(); // wave-complete check sees an empty board
assert.strictEqual(W.state, 'between', 'wave complete -> countdown');
assert.strictEqual(W.waveIndex, 1);
assert.strictEqual(CD.UI.waveLabel.textContent, 'START WAVE 2');

// 5. letting the countdown expire auto-starts wave 2 with NO hurry bonus
const bladesBeforeAuto = CD.state.blades;
guard = 0;
while (W.state !== 'running' && guard++ < 400) frame50();
assert.strictEqual(W.state, 'running', 'auto-started at zero');
assert.strictEqual(CD.state.blades, bladesBeforeAuto, 'no bonus for auto-start');
assert.strictEqual(W.waveIndex, 1);

// 6. full playthrough: clear waves 2-5 by killing every spawn -> victory with score = rewards + 10*lives
guard = 0;
while (CD.state.screen === 'playing' && guard++ < 4000) {
  frame50();
  if (W.state === 'between') pressWave(); // skip the remaining countdowns
  CD.state.enemies.forEach(e => e.takeDamage(999));
}
assert.strictEqual(CD.state.screen, 'victory', 'victory after all five waves');
assert.strictEqual(CD.state.lives, 10, 'no escapes when every spawn is killed instantly');
// kill rewards: W1 6x8 + W2 8x8 + W3 (6x8+4x12) + W4 (10x12+4x8) + W5 (8x12+6x25) = 606; + 10 per life
assert.strictEqual(CD.state.score, 606 + 10 * 10, 'score = kill rewards + 10 x lives left');
const vt = texts();
assert.ok(vt.indexOf('Level 1 cleared!') >= 0, 'victory headline drawn');
assert.ok(vt.indexOf('Abhay saved CedarWood Elementary \u{1F3EB}') >= 0, 'victory subline drawn');
assert.ok(vt.indexOf('SCORE 706') >= 0, 'score drawn on victory screen');
// Task 9: victory shows the lore paragraph + Continue (level select) / Replay (same level).
assert.ok(vt.indexOf('Continue') >= 0 && vt.indexOf('Replay') >= 0, 'Continue + Replay buttons drawn');

// 7. Replay (right end-screen button, Task 9) starts a fresh run of the same level
tapCanvas(605, 418); // END_BTN_R center
assert.strictEqual(CD.state.screen, 'playing');
assert.strictEqual(CD.state.blades, CD.START.blades);
assert.strictEqual(CD.state.score, 0);
assert.strictEqual(CD.state.towers.length, 0);
assert.strictEqual(W.state, 'between');
assert.strictEqual(W.waveIndex, 0);
assert.strictEqual(CD.UI.waveLabel.textContent, 'START WAVE 1');

// 8. game over: let every spawn escape (teleport to the school) until lives hit zero
guard = 0;
while (CD.state.screen === 'playing' && guard++ < 3000) {
  frame50();
  if (W.state === 'between') pressWave(); // skip countdowns
  const total = CD.map.pathLength();
  CD.state.enemies.forEach(e => { e.dist = Math.max(e.dist, total - 3); });
}
assert.strictEqual(CD.state.screen, 'game_over', 'game over at zero lives');
assert.strictEqual(CD.state.lives, 0);
const gt = texts();
assert.ok(gt.indexOf('The Backrooms got in\u2026') >= 0, 'game-over headline drawn');
assert.ok(gt.indexOf('Try again!') >= 0, 'game-over subline drawn');
assert.ok(gt.indexOf('Retry') >= 0 && gt.indexOf('Menu') >= 0, 'Retry + Menu buttons drawn');

// 9. Menu (right end-screen button) returns to the menu; start works again
tapCanvas(605, 418); // END_BTN_R center
assert.strictEqual(CD.state.screen, 'menu');
assert.ok(!CD.UI.waveBtn.classList.contains('show'), 'wave button hidden on menu');
tapCanvas(480, 410);
assert.strictEqual(CD.state.screen, 'level_select', 'Task 9: start goes to level select');
tapCanvas(170, 225); // card 1
assert.strictEqual(CD.state.screen, 'playing');
assert.strictEqual(W.state, 'between');
assert.strictEqual(W.waveIndex, 0);

console.log('ALL TASK 5 SMOKE TESTS PASSED');
