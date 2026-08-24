/* Headless smoke test for Cedarwood Defense Task 11 (penguin skins & art unlocks). */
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
function frame50() { ts += 50; const cb = raf; raf = null; cb(ts); }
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

// Gallery card centers (2x2 grid) + shared menu/back button center.
const CARD_C = [[250, 195], [710, 195], [250, 365], [710, 365]];
const BTN = [480, 494];

// 1. config: four skins with the spec'd costs; penguin is the signature (emoji + black/white)
assert.strictEqual(CD.SKINS.length, 4, 'four skins');
assert.strictEqual(CD.SKINS[0].id, 'classic');
assert.strictEqual(CD.SKINS[0].cost, 0, 'Classic is free');
assert.strictEqual(CD.SKINS[1].id, 'neon');
assert.strictEqual(CD.SKINS[1].cost, 200);
assert.strictEqual(CD.SKINS[2].id, 'gold');
assert.strictEqual(CD.SKINS[2].cost, 400);
const penguin = CD.SKINS[3];
assert.strictEqual(penguin.id, 'penguin');
assert.strictEqual(penguin.cost, 500);
assert.strictEqual(penguin.emoji, '\u{1F427}', 'penguin skin swaps in the \u{1F427} emoji');
assert.ok(penguin.palette.towerColor && penguin.palette.projectileColor, 'penguin has a black/white palette');

// 2. CD.addBlades credits BOTH the run balance and the lifetime counter
CD.state.blades = 100; CD.state.lifetimeBlades = 0;
CD.addBlades(30);
assert.strictEqual(CD.state.blades, 130, 'run balance credited');
assert.strictEqual(CD.state.lifetimeBlades, 30, 'lifetime counter credited');

// 3. menu shows the Art Gallery button; gallery screen renders all four cards
frame50(); // prime: first rAF has dt=0
clearCalls();
frame50();
assert.ok(texts().includes('\u{1F3A8} Art Gallery'), 'menu draws the Art Gallery button');
tapCanvas(BTN[0], BTN[1]);
assert.strictEqual(CD.state.screen, 'art_gallery', 'menu button opens the gallery');
clearCalls();
frame50();
let t = texts();
assert.ok(t.includes('\u{1F3A8} Art Gallery'), 'gallery title drawn');
for (const sk of CD.SKINS) assert.ok(t.includes(sk.name), 'card for ' + sk.id + ' drawn');
// step 2's addBlades(30) is visible in the counters (blades were 100 before it)
assert.ok(t.includes('\u2699\uFE0F This run: 130   \u00B7   Lifetime earned: 30'), 'both counters shown with correct values');
assert.ok(t.includes('\u{1F512} \u2699\uFE0F 500 lifetime'), 'locked penguin card shows cost + lock');

// 4. locked + unaffordable: tapping neon (200) with only 30 lifetime does nothing
tapCanvas(...CARD_C[1]);
assert.strictEqual(CD.state.activeSkin, 'classic', 'unaffordable skin is not unlocked');
assert.strictEqual(CD.state.unlockedSkins.length, 1);
assert.strictEqual(CD.state.lifetimeBlades, 30, 'no deduction for an unaffordable skin');

// 5. affordable: unlock deducts lifetime ⚙️ and equips immediately
CD.state.lifetimeBlades = 200;
tapCanvas(...CARD_C[1]); // neon
assert.ok(CD.state.unlockedSkins.indexOf('neon') >= 0, 'neon unlocked');
assert.strictEqual(CD.state.activeSkin, 'neon', 'unlocking equips the skin');
assert.strictEqual(CD.state.lifetimeBlades, 0, '200 lifetime deducted');

// gold (400) is now unaffordable -> no-op; then fund it and unlock gold + penguin
tapCanvas(...CARD_C[2]);
assert.strictEqual(CD.state.activeSkin, 'neon', 'unaffordable gold is a no-op');
CD.state.lifetimeBlades = 900;
tapCanvas(...CARD_C[2]); // gold
assert.strictEqual(CD.state.activeSkin, 'gold');
assert.strictEqual(CD.state.lifetimeBlades, 500);
tapCanvas(...CARD_C[3]); // penguin (500)
assert.strictEqual(CD.state.activeSkin, 'penguin', 'penguin unlocked at 500 lifetime');
assert.strictEqual(CD.state.lifetimeBlades, 0);
assert.strictEqual(CD.state.unlockedSkins.length, 4, 'all four skins unlocked');

// 6. pitfall: equipping a skin never mutates CD.TOWERS
assert.strictEqual(CD.TOWERS.shuttlecock.emoji, '\u{1F3F8}', 'tower config emoji untouched');
assert.strictEqual(CD.TOWERS.shuttlecock.color, '#37e6ff', 'tower config color untouched');

// 7. back to the menu and into L1 with the penguin skin equipped
tapCanvas(BTN[0], BTN[1]); // gallery -> menu
assert.strictEqual(CD.state.screen, 'menu');
tapCanvas(480, 410); // TAP TO START
assert.strictEqual(CD.state.screen, 'level_select');
tapCanvas(170, 225); // card 1 -> L1
assert.strictEqual(CD.state.screen, 'playing');

// 8. kill rewards count toward lifetime ⚙️ (integration through takeDamage)
const before = CD.state.lifetimeBlades;
const victim = new CD.Enemy('wanderer');
CD.state.enemies.push(victim);
victim.takeDamage(99999);
assert.strictEqual(CD.state.lifetimeBlades, before + 8, 'kill reward added to lifetime counter');

// 9. skin applies to EXISTING towers at render time: place a shuttlecock, draw with penguin active
fire(UI.panelButtons.shuttlecock);
tapCanvas(90, 210); // cell (1,3), buildable on L1
assert.strictEqual(CD.state.towers.length, 1, 'shuttlecock placed');
const tower = CD.state.towers[0];
clearCalls();
frame50();
assert.ok(texts().includes('\u{1F427}'), 'existing tower draws the penguin emoji under the penguin skin');
assert.strictEqual(tower.shotSpec().color, '#ffffff', 'projectile color follows the penguin palette');

// 10. a real fired projectile carries the skin's projectile color
const e = new CD.Enemy('wanderer');
e.hp = e.maxHp = 10000; // survive long enough to be shot
e.frozenUntil = CD.state.time + 100; // hold it in place (frozen enemies keep their x/y)
e.x = tower.x + 60; e.y = tower.y; // inside the 110px range
CD.state.enemies.push(e);
let guard = 0;
while (!CD.state.projectiles.length && guard++ < 30) frame50();
assert.ok(CD.state.projectiles.length > 0, 'tower fired at the frozen enemy');
assert.strictEqual(CD.state.projectiles[0].color, '#ffffff', 'live projectile is white (penguin skin)');

// 11. switching back to Classic re-skins existing towers instantly (same assignment galleryTap makes)
CD.state.activeSkin = 'classic';
clearCalls();
frame50();
assert.ok(texts().includes('\u{1F3F8}'), 'tower draws its own emoji again under Classic');
assert.ok(!texts().includes('\u{1F427}'), 'penguin emoji gone from the tower draw');
assert.strictEqual(tower.shotSpec().color, '#37e6ff', 'projectile color back to the tower default');

console.log('PASS smoke11.js');
