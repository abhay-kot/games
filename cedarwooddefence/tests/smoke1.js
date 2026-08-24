/* Headless smoke test for Cedarwood Defense Task 1 (fake DOM, no browser). */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const ORDER = ['config','utils','map','enemy','tower','projectile','waves','family','audio','save','ui','game'];
const checkCanvasCall = require('./_canvasarity');

// ---- fake canvas 2d context: absorbs all calls, stores property sets ----
function makeCtx() {
  const store = {};
  return new Proxy(store, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === 'createLinearGradient') return function (...a) { checkCanvasCall('createLinearGradient', a); return { addColorStop(o, c) { checkCanvasCall('addColorStop', [o, c]); } }; };
      if (typeof p === 'string') return function (...a) { checkCanvasCall(p, a); };
      return undefined;
    },
    set(t, p, v) { t[p] = v; return true; }
  });
}

// ---- fake canvas element ----
function makeCanvas() {
  const listeners = {};
  const canvas = {
    width: 960, height: 540,
    style: { width: '960px', height: '540px' },
    _listeners: listeners,
    getContext() { return canvas._ctx || (canvas._ctx = makeCtx()); },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    getBoundingClientRect() {
      const w = parseFloat(canvas.style.width);
      const h = parseFloat(canvas.style.height);
      return { left: 0, top: 0, width: w, height: h };
    }
  };
  return canvas;
}

// ---- fake DOM element (rotate overlay, HUD containers, UI widgets) ----
function makeEl(tag) {
  const classes = new Set();
  const e = {
    tagName: tag, children: [], style: {}, dataset: {}, _classes: classes,
    textContent: '', innerHTML: '',
    classList: {
      add(c) { classes.add(c); },
      remove(c) { classes.delete(c); },
      toggle(c, force) { const on = force === undefined ? !classes.has(c) : !!force; if (on) classes.add(c); else classes.delete(c); return on; },
      contains(c) { return classes.has(c); }
    },
    addEventListener() {},
    appendChild(n) { e.children.push(n); return n; },
    removeChild(n) { const i = e.children.indexOf(n); if (i >= 0) e.children.splice(i, 1); return n; }
  };
  return e;
}

// ---- sandbox ----
const canvas = makeCanvas();
const rotateOverlay = makeEl('div');
let rafCb = null;
const winListeners = {};

const sandbox = {
  console,
  Math, JSON, Object, Array, Set, Proxy,
  innerWidth: 1280, innerHeight: 720,
  devicePixelRatio: 2,
  addEventListener(type, fn) { (winListeners[type] = winListeners[type] || []).push(fn); },
  requestAnimationFrame(cb) { rafCb = cb; return 1; }
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
const els = {};
sandbox.document = {
  createElement: t => makeEl(t),
  getElementById(id) {
    if (id === 'game') return canvas;
    if (id === 'rotate-overlay') return rotateOverlay;
    if (!els[id]) els[id] = makeEl('div');
    return els[id];
  }
};
vm.createContext(sandbox);

// ---- load scripts in fixed order ----
for (const name of ORDER) {
  const file = path.join(ROOT, 'js', name + '.js');
  const src = fs.readFileSync(file, 'utf8');
  vm.runInContext(src, sandbox, { filename: name + '.js' });
}

// inline bootstrap from index.html
vm.runInContext('CD.boot();', sandbox);
const CD = sandbox.CD;

// ---- checks ----
// 1. boot ran without throwing; canvas sized at DPR
// Task 14: backing store = logical size x css scale x dpr (crisp at any window size)
assert.strictEqual(canvas.width, Math.round(960 * (1280 / 960) * 2), 'canvas backing width = W*scale*dpr');
assert.strictEqual(canvas.height, Math.round(540 * (720 / 540) * 2), 'canvas backing height = H*scale*dpr');
// letterbox fit for 1280x720 window: scale = min(1280/960, 720/540) = min(1.333, 1.333) = 1.333
assert.ok(Math.abs(parseFloat(canvas.style.width) - 960 * (1280 / 960)) < 1e-6, 'css width fits window');
assert.ok(Math.abs(parseFloat(canvas.style.height) - 540 * (720 / 540)) < 1e-6, 'css height fits window');

// 2. initial state
assert.strictEqual(CD.state.screen, 'menu', 'starts in menu');

// 3. run a few frames
let ts = 0;
for (let i = 0; i < 5; i++) { ts += 16.7; const cb = rafCb; rafCb = null; cb(ts); }
assert.ok(CD.state.time > 0, 'time accumulates');

// 4. tap the TAP TO START button (center in logical coords: 480, 410)
const cssW = parseFloat(canvas.style.width), cssH = parseFloat(canvas.style.height);
const toClientX = lx => lx * cssW / 960;
const toClientY = ly => ly * cssH / 540;
canvas._listeners.pointerdown[0]({ clientX: toClientX(480), clientY: toClientY(410), preventDefault() {} });
assert.strictEqual(CD.state.screen, 'level_select', 'tap start -> level select (Task 9)');
canvas._listeners.pointerdown[0]({ clientX: toClientX(170), clientY: toClientY(225), preventDefault() {} }); // card 1
assert.strictEqual(CD.state.screen, 'playing', 'tap card 1 -> playing');

// frame in playing state renders placeholder without throwing
ts += 16.7; const cb2 = rafCb; rafCb = null; cb2(ts);

// 5. tap outside the button while in menu does nothing (re-test via fresh boot not possible; check hit test bounds instead)
//    simulate a tap near top-left corner -> should NOT change state back (we're in playing, so just ensure no throw)
canvas._listeners.pointerdown[0]({ clientX: toClientX(10), clientY: toClientY(10), preventDefault() {} });

// 6. resize keeps aspect ratio + centered letterbox (undistorted = uniform scale)
sandbox.innerWidth = 800; sandbox.innerHeight = 500; // scale = min(800/960, 500/540) = 0.8333
(winListeners.resize || []).forEach(fn => fn());
const sw = parseFloat(canvas.style.width), sh = parseFloat(canvas.style.height);
assert.ok(Math.abs(sw / sh - 960 / 540) < 1e-9, 'aspect ratio preserved on resize');
assert.strictEqual(canvas.width, Math.round(960 * (800 / 960) * 2), 'backing store rescales with the window (Task 14 crispness)');

// 7. portrait orientation shows rotate overlay
sandbox.innerWidth = 540; sandbox.innerHeight = 960;
(winListeners.orientationchange || []).forEach(fn => fn());
assert.ok(rotateOverlay._classes.has('show'), 'portrait -> rotate overlay shown');
// back to landscape hides it
sandbox.innerWidth = 960; sandbox.innerHeight = 540;
(winListeners.resize || []).forEach(fn => fn());
assert.ok(!rotateOverlay._classes.has('show'), 'landscape -> rotate overlay hidden');

// 8. utils sanity
assert.strictEqual(CD.clamp(5, 0, 3), 3);
assert.strictEqual(CD.clamp(-1, 0, 3), 0);
assert.strictEqual(CD.lerp(0, 10, 0.5), 5);
assert.ok(Math.abs(CD.dist(0, 0, 3, 4) - 5) < 1e-9);
assert.ok(CD.rand(1, 2) >= 1 && CD.rand(1, 2) < 2);

// 9. config sanity
// (compare field-by-field: cross-realm objects fail deepStrictEqual on prototype)
assert.strictEqual(CD.GRID.cols, 16);
assert.strictEqual(CD.GRID.rows, 9);
assert.strictEqual(CD.GRID.cell, 60);
assert.strictEqual(Object.keys(CD.TOWERS).length, 6); // Task 7 completed the tower roster
['shuttlecock', 'cricket', 'tennis', 'bayblade', 'rook', 'queen'].forEach(id => assert.ok(CD.TOWERS[id], 'tower def: ' + id));
assert.strictEqual(Object.keys(CD.ENEMIES).length, 4); // Task 3 added wanderer/hound/faceless; Task 10 added the doorkeeper boss
assert.strictEqual(CD.WAVES.length, 3); // Task 9: one wave list per level
assert.strictEqual(CD.WAVES[0].length, 5);
assert.strictEqual(CD.LEVELS.length, 3); // Task 9 added levels 2-3

console.log('ALL TASK 1 SMOKE TESTS PASSED');
