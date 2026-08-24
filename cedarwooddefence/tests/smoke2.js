/* Headless smoke test for Cedarwood Defense Task 2 (map, path geometry, level rendering). */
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
    set(t, p, v) { t[p] = v; return true; }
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
  const classes = new Set();
  const e = {
    tagName: tag, children: [], style: {}, dataset: {}, _classes: classes,
    textContent: '', innerHTML: '',
    classList: {
      add(c) { classes.add(c); }, remove(c) { classes.delete(c); },
      toggle(c, f) { const on = f === undefined ? !classes.has(c) : !!f; if (on) classes.add(c); else classes.delete(c); return on; },
      contains(c) { return classes.has(c); }
    },
    addEventListener() {},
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
// 1. level definition matches plan spec (Task 9 added levels 2-3; L0 geometry unchanged)
assert.strictEqual(CD.LEVELS.length, 3);
assert.strictEqual(L0.id, 1);
assert.strictEqual(L0.name, 'Level 0: The Yellow Hallway');
assert.strictEqual(L0.palette.bg, '#141410');
assert.strictEqual(L0.palette.path, '#c9b437');
assert.strictEqual(L0.palette.pathEdge, '#8a7a20');
assert.strictEqual(L0.palette.spot, 'rgba(255,233,74,0.06)');
assert.strictEqual(L0.school[0], 15);
assert.strictEqual(L0.school[1], 3);
assert.strictEqual(L0.hpMult, 1.0);

// 2. geometry API
CD.map.setLevel(L0);
const wps = CD.map.pathWaypoints(L0);
assert.strictEqual(wps.length, 8);
assert.ok(Math.abs(wps[0].x + 30) < 1e-9 && Math.abs(wps[0].y - 270) < 1e-9, 'first wp off-canvas left');
assert.ok(Math.abs(wps[7].x - 870) < 1e-9 && Math.abs(wps[7].y - 210) < 1e-9, 'last wp adjacent to school');
assert.strictEqual(CD.map.pathLength(), 1680);
function near(p, x, y, a) {
  assert.ok(Math.abs(p.x - x) < 1e-6, 'x ' + p.x + ' != ' + x);
  assert.ok(Math.abs(p.y - y) < 1e-6, 'y ' + p.y + ' != ' + y);
  if (a !== undefined) assert.ok(Math.abs(p.angle - a) < 1e-6, 'angle ' + p.angle);
}
near(CD.map.pointAlongPath(0), -30, 270, 0);
near(CD.map.pointAlongPath(120), 90, 270, 0);
near(CD.map.pointAlongPath(240), 210, 270);
near(CD.map.pointAlongPath(330), 210, 180, -Math.PI / 2);
near(CD.map.pointAlongPath(1680), 870, 210, 0);
near(CD.map.pointAlongPath(-50), -30, 270);
near(CD.map.pointAlongPath(99999), 870, 210);

// 3. cell queries
const PC = '0,4|1,4|2,4|3,4|3,3|3,2|3,1|4,1|5,1|6,1|7,1|7,2|7,3|7,4|7,5|7,6|7,7|8,7|9,7|10,7|11,7|11,6|11,5|11,4|11,3|12,3|13,3|14,3'.split('|');
for (const q of PC) { const [c, r] = q.split(',').map(Number); assert.strictEqual(CD.map.isPathCell(c, r), true, 'path cell ' + q); }
for (const q of ['0,0','8,4','15,3','15,4','2,2']) { const [c, r] = q.split(',').map(Number); assert.strictEqual(CD.map.isPathCell(c, r), false, 'non-path ' + q); }
assert.strictEqual(CD.map.isPathCell(-1, 4), false, 'off-grid');
let pc = 0, bc = 0;
for (let c = 0; c < 16; c++) for (let r = 0; r < 9; r++) { if (CD.map.isPathCell(c, r)) pc++; if (CD.map.canBuild(L0, c, r)) bc++; }
assert.strictEqual(pc, 28, 'in-grid path cells');
assert.strictEqual(bc, 114, 'buildable cells (16x9 - 28 path - school - workshop)');
assert.strictEqual(CD.map.canBuild(L0, 15, 3), false, 'school not buildable');
assert.strictEqual(CD.map.canBuild(L0, 14, 4), false, 'workshop not buildable (Task 8)');
assert.strictEqual(CD.map.canBuild(L0, 0, 4), false, 'path not buildable');
assert.strictEqual(CD.map.canBuild(L0, 0, 0), true, 'free cell buildable');
assert.strictEqual(CD.map.canBuild(L0, 16, 0), false, 'off-grid right');

// 4. render: menu frames -> tap start -> playing frame draws the map
let ts = 0;
for (let i = 0; i < 3; i++) { ts += 16.7; const cb = raf; raf = null; cb(ts); }
assert.strictEqual(CD.state.screen, 'menu');
const cw = parseFloat(canvas.style.width), ch = parseFloat(canvas.style.height);
canvas._L.pointerdown[0]({ clientX: 480 * cw / 960, clientY: 410 * ch / 540, preventDefault() {} });
assert.strictEqual(CD.state.screen, 'level_select', 'tap start -> level select (Task 9)');
canvas._L.pointerdown[0]({ clientX: 170 * cw / 960, clientY: 225 * ch / 540, preventDefault() {} }); // card 1
assert.strictEqual(CD.state.screen, 'playing', 'tap card 1 -> playing');
ts += 16.7; const cb2 = raf; raf = null; cb2(ts);
const calls = canvas._x.__calls;
const texts = calls.filter(c => c[0] === 'fillText').map(c => c[1]);
assert.ok(texts.indexOf('\u{1F3EB}') >= 0, 'school emoji drawn');
assert.ok(texts.indexOf('CedarWood Elementary') >= 0, 'school label drawn');
assert.ok(calls.some(c => c[0] === 'setLineDash'), 'dashed build spots');
const fr = calls.filter(c => c[0] === 'fillRect').length;
assert.ok(fr >= 178, 'enough fillRects, got ' + fr);
CD.state.screen = 'wave_break';
ts += 16.7; const cb3 = raf; raf = null; cb3(ts);
console.log('ALL TASK 2 SMOKE TESTS PASSED');
