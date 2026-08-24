/* Headless smoke test for Cedarwood Defense Task 9 (levels 2-3 + level select + lore). */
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
ctx.measureText = s => ({ width: String(s).length * 8 }); // deterministic wrapping (8px/char)
function clearCalls() { ctx.__calls.length = 0; }
function texts() { return ctx.__calls.filter(c => c[0] === 'fillText').map(c => c[1]); }
function fills() { return ctx.__calls.filter(c => c[0] === 'set' && c[1] === 'fillStyle').map(c => c[2]); }
function fonts() { return ctx.__calls.filter(c => c[0] === 'set' && c[1] === 'font').map(c => String(c[2])); }
// Kill every spawn as it appears until the screen leaves 'playing' (smoke5 pattern).
function playToTheEnd(maxFrames) {
  let guard = 0;
  while (CD.state.screen === 'playing' && guard++ < maxFrames) {
    frame50();
    if (CD.Waves.status.state === 'between') fire(UI.waveBtn); // skip countdowns
    CD.state.enemies.forEach(e => e.takeDamage(999));
  }
}

// 1. config: three levels, distinct looks, per-level waves, lore for every level
assert.strictEqual(CD.LEVELS.length, 3, 'three levels');
[1, 2, 3].forEach((id, i) => assert.strictEqual(CD.LEVELS[i].id, id, 'level id ' + id));
assert.ok(CD.LEVELS.every(l => l.name && l.school && l.workshop), 'every level has name/school/workshop');
assert.strictEqual(CD.LEVELS[0].hpMult, 1.0);
assert.strictEqual(CD.LEVELS[1].hpMult, 1.35);
assert.strictEqual(CD.LEVELS[2].hpMult, 1.7);
assert.notStrictEqual(CD.LEVELS[1].palette.bg, CD.LEVELS[0].palette.bg, 'L2 has its own background');
assert.strictEqual(CD.LEVELS[1].palette.path, '#8a5a2b', 'L2 path is dim orange');
assert.ok(CD.LEVELS[2].checker && CD.LEVELS[2].checker.a && CD.LEVELS[2].checker.b, 'L3 has a checkerboard palette');
[5, 6, 6].forEach((n, i) => assert.strictEqual(CD.WAVES[i].length, n, 'level ' + (i + 1) + ' has ' + n + ' waves'));
const l3Faceless = CD.WAVES[2].map(w => w.some(g => g.type === 'faceless'));
assert.ok(l3Faceless.every(Boolean), 'L3 is faceless-heavy: every wave includes them');
CD.LEVELS.forEach(l => assert.ok(typeof l.loreAfter === 'string' && l.loreAfter.length > 40, 'level ' + l.id + ' has lore'));

// 2. menu -> TAP TO START -> level select; locked cards show a padlock and do nothing
frame50(); // prime: first rAF has dt=0
tapCanvas(480, 410); // TAP TO START
assert.strictEqual(CD.state.screen, 'level_select', 'start goes to the level select screen');
clearCalls(); frame50();
let t = texts();
assert.ok(t.includes('Choose a level'), 'level select title drawn');
assert.ok(t.some(x => x.indexOf('Yellow Hallway') >= 0), 'card 1 shows the L1 name');
assert.strictEqual(t.filter(x => x === 'Locked').length, 2, 'cards 2 and 3 are locked');
assert.strictEqual(t.filter(x => x === '\u{1F512}').length, 2, 'two padlocks drawn');
const ls = CD._levelSelect;
assert.strictEqual(ls.cards.length, 3);
ls.cards.forEach(b => assert.ok(b.h >= 56 && b.w >= 56, 'cards are big touch targets'));
assert.ok(ls.back.h >= 56, 'back button is a big touch target');
tapCanvas(480, 225); // locked card 2: nothing happens
assert.strictEqual(CD.state.screen, 'level_select', 'locked card does not start a level');
tapCanvas(480, 462); // back button
assert.strictEqual(CD.state.screen, 'menu', 'back returns to the menu');

// 3. start Level 1 from its card; L1 enemy HP is unscaled
tapCanvas(480, 410);
tapCanvas(170, 225); // card 1
assert.strictEqual(CD.state.screen, 'playing');
assert.strictEqual(CD.map.level.id, 1);
const l1Hp = new CD.Enemy('wanderer').maxHp;
assert.strictEqual(l1Hp, 30, 'L1 wanderer HP unscaled');

// 4. full L1 playthrough -> victory unlocks Level 2 and records the best score
playToTheEnd(5000);
assert.strictEqual(CD.state.screen, 'victory', 'victory after all five waves');
assert.strictEqual(CD.state.unlocked, 2, 'winning L1 unlocks level 2');
assert.ok(CD.state.bestScores[0] > 0, 'best score recorded for level 1');
assert.strictEqual(CD.state.bestScores[0], CD.state.score);
clearCalls(); frame50();
t = texts();
assert.ok(t.includes('Level 1 cleared!'), 'victory headline names the level');
assert.ok(t.some(x => x.indexOf('Aihika') >= 0), 'L1 lore paragraph drawn (mentions Aihika)');
assert.ok(t.includes('Continue') && t.includes('Replay'), 'Continue + Replay buttons drawn');
assert.ok(fonts().some(f => f.indexOf('20px') >= 0), 'lore uses a 20px font (>= the 18px minimum)');
tapCanvas(355, 418); // Continue -> level select
assert.strictEqual(CD.state.screen, 'level_select');
clearCalls(); frame50();
t = texts();
assert.ok(t.some(x => x.indexOf('Dark Hallway') >= 0), 'card 2 is now unlocked and named');
assert.ok(t.some(x => x.indexOf('\u2B50 ' + CD.state.bestScores[0]) >= 0), 'card 1 shows the best score');
assert.strictEqual(t.filter(x => x === 'Locked').length, 1, 'only card 3 is still locked');

// 5. play Level 2 to victory -> unlocks Level 3; L2 look + HP scaling while there
tapCanvas(480, 225); // card 2
assert.strictEqual(CD.state.screen, 'playing');
assert.strictEqual(CD.map.level.id, 2);
frame50();
assert.strictEqual(UI.waveEl.textContent, '\uD83C\uDF0A Wave 1/6', 'L2 wave chip shows 6 waves: ' + UI.waveEl.textContent);
clearCalls(); frame50();
let f = fills();
assert.ok(f.includes('#0d0d14'), 'L2 dark background drawn');
assert.ok(f.includes('#8a5a2b'), 'L2 dim-orange path drawn');
const l2Hp = new CD.Enemy('wanderer').maxHp;
assert.ok(Math.abs(l2Hp - 30 * 1.35) < 1e-9, 'L2 wanderer HP scaled by 1.35: ' + l2Hp);
const ws2 = CD.map.workshopCell();
assert.strictEqual(ws2.col, 14); assert.strictEqual(ws2.row, 3, 'L2 workshop cell');
playToTheEnd(6000);
assert.strictEqual(CD.state.screen, 'victory', 'victory after all six L2 waves');
assert.strictEqual(CD.state.unlocked, 3, 'winning L2 unlocks level 3');
assert.ok(CD.state.bestScores[1] > 0, 'best score recorded for level 2');
clearCalls(); frame50();
t = texts();
assert.ok(t.includes('Level 2 cleared!'), 'L2 victory headline');
assert.ok(t.some(x => x.indexOf('endless') >= 0), 'L2 lore drawn (the endless game)');

// 6. Level 3: checkerboard arena, winding path, highest HP scaling
tapCanvas(355, 418); // Continue -> level select
assert.strictEqual(CD.state.screen, 'level_select');
clearCalls(); frame50();
t = texts();
assert.ok(!t.includes('Locked'), 'no locked cards remain after clearing L2');
tapCanvas(790, 225); // card 3
assert.strictEqual(CD.state.screen, 'playing');
assert.strictEqual(CD.map.level.id, 3);
frame50();
assert.strictEqual(UI.waveEl.textContent, '\uD83C\uDF0A Wave 1/6', 'L3 wave chip shows 6 waves');
clearCalls(); frame50();
f = fills();
assert.ok(f.includes('#111111'), 'checkerboard black squares drawn');
assert.ok(f.includes('#2a2a2a'), 'checkerboard dark-gray squares drawn');
const l3Hp = new CD.Enemy('wanderer').maxHp;
assert.ok(Math.abs(l3Hp - 30 * 1.7) < 1e-9, 'L3 wanderer HP scaled by 1.7: ' + l3Hp);
const ws3 = CD.map.workshopCell();
assert.strictEqual(ws3.col, 14); assert.strictEqual(ws3.row, 2, 'L3 workshop cell');

// 7. Replay/Retry re-run the SAME level (not always level 1)
fire(UI.hudTopEl.children[1].children.find(n => n.classList.contains('pause-btn'))); // pause
fire(UI.pauseEl.children[2]); // Menu
assert.strictEqual(CD.state.screen, 'menu');
tapCanvas(480, 410);
tapCanvas(790, 225); // card 3 again
assert.strictEqual(CD.state.screen, 'playing');
assert.strictEqual(CD.map.level.id, 3);
fire(UI.hudTopEl.children[1].children.find(n => n.classList.contains('pause-btn')));
fire(UI.pauseEl.children[1]); // [title, Resume, Menu]

console.log('ALL TASK 9 SMOKE TESTS PASSED');
