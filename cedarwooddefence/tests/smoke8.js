/* Headless smoke test for Cedarwood Defense Task 8 (family crew: Dad/Mom/Aihika). */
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
// Tons of hp so tests never kill the enemy (test allowance).
function spawn(type, dist) {
  const e = new CD.Enemy(type);
  e.dist = dist; e.update(0);
  e.hp = e.maxHp = 10000;
  CD.state.enemies.push(e);
  return e;
}
function lastToast() { return UI.toastEl.textContent; } // single toast element, textContent holds the latest message
// pause -> Menu -> TAP TO START -> card 1 (real UI path; also exercises toMenu cleanup)
function freshLevel() {
  const right = UI.hudTopEl.children[1].children;
  fire(right.find(n => n.classList.contains('pause-btn')));
  fire(UI.pauseEl.children[2]); // [title, Resume, Menu]
  tapCanvas(480, 410); // TAP TO START -> level select (Task 9)
  tapCanvas(170, 225); // card 1 -> Level 1
  CD.Waves.status.countdown = 1e9; // freeze auto-start for determinism
}

// 1. config: the family crew with real names + workshop cell
assert.strictEqual(CD.FAMILY.dad.name, 'Nagaraju');
assert.strictEqual(CD.FAMILY.mom.name, 'Sarala Sree');
assert.strictEqual(CD.FAMILY.sister.name, 'Aihika');
const upCost = { gears: 60, lube: 60, bell: 40 };
for (const u of CD.FAMILY.dad.upgrades) assert.strictEqual(u.cost, upCost[u.id], u.id + ' cost');
assert.strictEqual(CD.FAMILY.mom.heal, 2);
assert.strictEqual(CD.FAMILY.mom.maxLives, 10);
assert.strictEqual(CD.FAMILY.sister.cards.length, 3);
const cards = {}; for (const c of CD.FAMILY.sister.cards) cards[c.id] = c;
assert.strictEqual(cards.freeze.dur, 5);
assert.strictEqual(cards.power.dur, 10);
assert.strictEqual(cards.power.mult, 2);
assert.strictEqual(cards.gift.amount, 40);
const wsCell = CD.LEVELS[0].workshop;
assert.strictEqual(wsCell[0], 14); assert.strictEqual(wsCell[1], 4);
assert.ok(!CD.map.canBuild(CD.LEVELS[0], wsCell[0], wsCell[1]), 'workshop cell not buildable');

// 2. start the level; map render shows the workshop tile + name
frame50(); // prime: first rAF has dt=0
tapCanvas(480, 410); // TAP TO START -> level select (Task 9)
assert.strictEqual(CD.state.screen, 'level_select');
tapCanvas(170, 225); // card 1 -> Level 1
assert.strictEqual(CD.state.screen, 'playing');
CD.Waves.status.countdown = 1e9; // freeze auto-start for determinism
clearCalls(); frame50();
const texts = ctx.__calls.filter(c => c[0] === 'fillText').map(c => c[1]);
assert.ok(texts.includes('\u{1F6E0}\uFE0F'), 'wrench emoji drawn on the map');
assert.ok(texts.includes("Dad's Workshop"), 'workshop name drawn on the map');

// 3. tap the tile -> panel with Dad's name + line; tapping elsewhere closes it
tapCanvas(870, 270); // workshop tile center (col 14, row 4)
assert.ok(UI.workshopEl.classList.contains('show'), 'workshop panel open');
assert.strictEqual(UI.workshopTitle.textContent, '\u{1F6E0}\uFE0F Dad\'s Workshop \u00B7 Nagaraju', 'panel names Dad');
assert.strictEqual(UI.workshopLine.textContent, 'Dad says: add more gears!', 'panel shows the line');
const costs = Object.keys(UI.workshopItems).map(id => UI.workshopItems[id].costEl.textContent);
assert.deepStrictEqual(costs.slice().sort(), ['40 \u2699\uFE0F', '60 \u2699\uFE0F', '60 \u2699\uFE0F'], 'three upgrades with costs');
tapCanvas(150, 210); // buildable cell (2,3): picker opens, workshop closes
assert.ok(!UI.workshopEl.classList.contains('show'), 'panel closed by tapping elsewhere');
assert.strictEqual(CD.state.selCell.col, 2); assert.strictEqual(CD.state.selCell.row, 3);

// 4. Extra Gears: buy for 60, shows \u2713, projectile impact damage x1.15
CD.state.blades = 1000;
tapCanvas(870, 270); // reopen the panel
fire(UI.workshopItems.gears.btn);
assert.ok(CD.Family.owns('gears'), 'gears owned');
assert.strictEqual(CD.state.blades, 940, 'cost deducted');
assert.strictEqual(UI.workshopItems.gears.costEl.textContent, '\u2713', 'owned shows a check');
assert.ok(UI.workshopItems.gears.btn.classList.contains('owned'));
assert.strictEqual(CD.Family.damageMul(), 1.15);
const e4 = spawn('wanderer', 100); // hp 10000
const p4 = new CD.Projectile(e4.x, e4.y, e4, { dmg: 8, color: '#fff' });
p4.hit();
assert.ok(Math.abs(e4.hp - (10000 - 8 * 1.15)) < 1e-6, 'impact damage x1.15: ' + e4.hp);
CD.state.towers.length = 0; CD.state.enemies.length = 0; CD.state.projectiles.length = 0;

// 5. Lubricant: fire rate x1.1 -> shuttlecock cd = 1/(2.5*1.1)
fire(UI.workshopItems.lube.btn);
assert.ok(CD.Family.owns('lube'));
assert.strictEqual(CD.state.blades, 880);
assert.strictEqual(CD.Family.rateMul(), 1.1);
const t5 = new CD.Tower('shuttlecock', 2, 3); // center (150,210)
CD.state.towers.push(t5);
spawn('wanderer', 180); // (150,270): 60px away, inside range 110
frames(1);
assert.strictEqual(t5.cd, 1 / (2.5 * 1.1), 'cooldown uses Lubricant rate: ' + t5.cd);
CD.state.towers.length = 0; CD.state.enemies.length = 0; CD.state.projectiles.length = 0;

// 6. School Bell Alarm: wave 1 of the level spawns 1s slower
fire(UI.workshopItems.bell.btn);
assert.ok(CD.Family.owns('bell'));
assert.strictEqual(CD.state.blades, 840);
CD.Waves.startWave(); // countdown was frozen > 0, so the hurry bonus also fires (harmless here)
frames(19); // t = 0.95s
assert.strictEqual(CD.state.enemies.length, 0, 'no spawn before 1s with the bell');
frames(6); // t = 1.25s
assert.strictEqual(CD.state.enemies.length, 1, 'first spawn at ~1s (bell +1s)');

// 7. Mom's Care: +2 lives capped at max, name in the toast, "Used \u2713" once per level
freshLevel();
CD.state.lives = 5;
fire(UI.momBtn);
assert.strictEqual(CD.state.lives, 7, 'heal +2');
assert.strictEqual(lastToast(), CD.FAMILY.mom.line, 'toast names Sarala Sree: ' + lastToast());
assert.ok(UI.momBtn.classList.contains('disabled'), 'button disabled after use');
assert.ok(UI.momBtn.textContent.indexOf('Used \u2713') >= 0, 'shows Used \u2713');
fire(UI.momBtn); // second tap: no-op
assert.strictEqual(CD.state.lives, 7, 'once per level');
freshLevel();
CD.state.lives = 9;
fire(UI.momBtn);
assert.strictEqual(CD.state.lives, 10, 'capped at maxLives');

// 8. Aihika's Surprise: three big cards, once per level
freshLevel();
assert.strictEqual(UI.sisterBtn.textContent, '\u{1F4A5} Aihika', 'sister button names Aihika');
fire(UI.sisterBtn);
assert.ok(UI.cardsEl.classList.contains('show'), 'card overlay open');
assert.strictEqual(UI.cardsEl.children[0].textContent, '\u{1F4A5} Aihika\'s Surprise', 'overlay title names Aihika');
assert.deepStrictEqual(Object.keys(UI.cardButtons).slice().sort(), ['freeze', 'gift', 'power'], 'three cards');
const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
const cardCss = css.slice(css.indexOf('.card-pick {'), css.indexOf('.card-pick {') + 600);
assert.ok(/min-height:\s*80px/.test(cardCss), 'cards are big (>=80px)');

// 8a. Freeze: every enemy stops for 5s with an ice tint, then resumes
const eA = spawn('wanderer', 100);
const eB = spawn('hound', 300);
fire(UI.cardButtons.freeze);
assert.ok(!UI.cardsEl.classList.contains('show'), 'overlay closes on pick');
assert.strictEqual(eA.frozenUntil, CD.state.time + cards.freeze.dur);
assert.strictEqual(eB.frozenUntil, CD.state.time + cards.freeze.dur);
const dA = eA.dist, dB = eB.dist;
frames(10); // 0.5s in — still frozen
assert.strictEqual(eA.dist, dA); assert.strictEqual(eB.dist, dB);
clearCalls(); frame50();
const fills = ctx.__calls.filter(c => c[0] === 'set' && c[1] === 'fillStyle').map(c => c[2]);
assert.ok(fills.includes('rgba(178, 226, 255, 0.6)'), 'ice tint drawn while frozen');
frames(95); // 5.25s total > 5s — thawed
assert.ok(eA.dist > dA && eB.dist > dB, 'enemies resume after the freeze');
assert.ok(UI.sisterBtn.classList.contains('disabled'), 'sister button used');
assert.ok(UI.sisterBtn.textContent.indexOf('Used \u2713') >= 0);

// 8b. Double Power: x2 damage for 10s, then back to normal
freshLevel();
fire(UI.sisterBtn);
fire(UI.cardButtons.power);
assert.strictEqual(CD.state.buffs.powerT, cards.power.dur);
assert.strictEqual(CD.Family.damageMul(), 2);
const eP = spawn('wanderer', 100);
const pP = new CD.Projectile(eP.x, eP.y, eP, { dmg: 8, color: '#fff' });
pP.hit();
assert.ok(Math.abs(eP.hp - (10000 - 16)) < 1e-6, 'x2 damage while powered');
frames(210); // 10.5s — buff expired
assert.strictEqual(CD.state.buffs.powerT, 0);
assert.strictEqual(CD.Family.damageMul(), 1);

// 8c. Blade Gift: +40 blades instantly
freshLevel();
CD.state.blades = 50;
fire(UI.sisterBtn);
fire(UI.cardButtons.gift);
assert.strictEqual(CD.state.blades, 90, 'gift adds 40');

// 9. names on screen: labels restore to the named ones on a fresh level
freshLevel();
assert.strictEqual(UI.momBtn.textContent, '\u2764\uFE0F Mom\'s Care', 'mom button label');
assert.strictEqual(UI.sisterBtn.textContent, '\u{1F4A5} Aihika', 'sister button label');

console.log('smoke8 OK: family crew (Dad/Mom/Aihika)');
