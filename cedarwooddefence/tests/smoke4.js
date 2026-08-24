/* Headless smoke test for Cedarwood Defense Task 4 (towers, placement & blade economy). */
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
function frame() { ts += 16.7; const cb = raf; raf = null; cb(ts); }
const cssW = parseFloat(canvas.style.width), cssH = parseFloat(canvas.style.height);
function tapCanvas(lx, ly) { // logical canvas coords -> client coords
  const ev = { clientX: lx * cssW / 960, clientY: ly * cssH / 540, preventDefault() {}, stopPropagation() {} };
  (canvas._L.pointerdown || []).forEach(fn => fn(ev));
}
function fire(el) { (el._L.pointerdown || []).forEach(fn => fn({ preventDefault() {}, stopPropagation() {} })); }
const ctx = canvas.getContext('2d');
const calls = () => ctx.__calls;
const clearCalls = () => { calls().length = 0; };

// 1. initial economy state
assert.strictEqual(CD.state.screen, 'menu');
assert.strictEqual(CD.state.blades, CD.START.blades, 'start with the configured blades');
assert.strictEqual(CD.state.blades, 120, 'Task 14 difficulty pass: start with 120 blades');
assert.strictEqual(CD.state.towers.length, 0);
assert.strictEqual(CD.state.projectiles.length, 0);

// 2. UI structure: picker with one button per tower (emoji + name + cost)
const P = CD.UI.pickerEl;
assert.ok(P, 'picker built at boot');
assert.strictEqual(P.children.length, 6, 'six tower buttons (Task 7)');
const ids = Object.keys(CD.TOWERS);
P.children.forEach((btn, i) => {
  assert.ok(btn.classList.contains('tower-btn'), 'button class');
  assert.strictEqual(btn.children[0].textContent, CD.TOWERS[ids[i]].emoji, 'emoji: ' + ids[i]);
  assert.strictEqual(btn.children[1].textContent, CD.TOWERS[ids[i]].name, 'name: ' + ids[i]);
  assert.strictEqual(btn.children[2].textContent, CD.TOWERS[ids[i]].cost + ' \u2699\uFE0F', 'cost: ' + ids[i]);
});
assert.ok(!P.classList.contains('show'), 'picker hidden at boot');
assert.ok(!CD.UI.sellEl.classList.contains('show'), 'sell panel hidden at boot');
assert.ok(!CD.UI.toastEl.classList.contains('show'), 'toast hidden at boot');

// 3. start the game (Task 9: menu -> level select -> card 1)
tapCanvas(480, 410);
assert.strictEqual(CD.state.screen, 'level_select');
tapCanvas(170, 225); // level 1 card
assert.strictEqual(CD.state.screen, 'playing');
frame(); // first frame: dt=0, but UI.tick runs -> affordability at 120 blades (Task 14)
['shuttlecock', 'cricket', 'tennis', 'bayblade'].forEach(id => assert.ok(!CD.UI.buttons[id].classList.contains('dimmed'), id + ' affordable at 120'));
['rook', 'queen'].forEach(id => assert.ok(CD.UI.buttons[id].classList.contains('dimmed'), id + ' dimmed at 120 (Task 7)'));

// 4. tap a buildable cell (1,3) center (90,210) -> picker opens + ghost preview
tapCanvas(90, 210);
assert.strictEqual(CD.state.selCell.col, 1);
assert.strictEqual(CD.state.selCell.row, 3);
assert.ok(P.classList.contains('show'), 'picker shown');
clearCalls(); frame();
[70, 110, 130, 190].forEach(r => assert.ok(calls().some(c => c[0] === 'arc' && c[1] === 90 && c[2] === 210 && c[3] === r), 'ghost range ring r=' + r));
assert.ok(calls().some(c => c[0] === 'fillText' && c[1] === '\u{1F3F8}\u{1F3CF}\u{1F3BE}\u{1F300}\u265C\u265B' && c[2] === 90 && c[3] === 210), 'ghost emoji row (all six, Task 7)');

// 5. tapping another buildable cell moves the picker; tapping it again cancels
tapCanvas(150, 210); // cell (2,3)
assert.strictEqual(CD.state.selCell.col, 2);
assert.strictEqual(CD.state.selCell.row, 3);
tapCanvas(150, 210); // same cell -> cancel
assert.strictEqual(CD.state.selCell, null);
assert.ok(!P.classList.contains('show'), 'picker cancelled');

// 6. place a shuttlecock on (1,3): costs 40 blades
tapCanvas(90, 210);
fire(CD.UI.buttons.shuttlecock);
assert.strictEqual(CD.state.blades, 80, 'shuttlecock costs 40');
assert.strictEqual(CD.state.towers.length, 1);
const T = CD.state.towers[0];
assert.strictEqual(T.id, 'shuttlecock');
assert.strictEqual(T.col, 1);
assert.strictEqual(T.row, 3);
assert.strictEqual(CD.state.selCell, null, 'cell occupied -> picker closed');
frame(); // refresh affordability: at 80 blades cricket(70) is affordable, tennis(90) is not
assert.ok(!CD.UI.buttons.shuttlecock.classList.contains('dimmed'));
assert.ok(!CD.UI.buttons.cricket.classList.contains('dimmed'), 'cricket affordable at 80');
assert.ok(CD.UI.buttons.tennis.classList.contains('dimmed'), 'tennis dimmed at 80');

// 7. unaffordable purchase -> toast, nothing placed
tapCanvas(150, 210); // picker on (2,3)
fire(CD.UI.buttons.tennis);
assert.strictEqual(CD.UI.toastEl.textContent, 'Not enough blades!');
assert.ok(CD.UI.toastEl.classList.contains('show'), 'toast shown');
assert.strictEqual(CD.state.towers.length, 1, 'no tower placed');
assert.strictEqual(CD.state.blades, 80, 'no spend on failed purchase');
for (let i = 0; i < 85; i++) frame(); // 85 x 16.7ms > 1.4s -> toast expires
assert.ok(!CD.UI.toastEl.classList.contains('show'), 'toast expired');
// clear the board so later damage tests stay deterministic (spawning is wave-driven now)
CD.state.enemies.length = 0;
tapCanvas(150, 210); // close the picker (toggle off) so later taps start clean
assert.strictEqual(CD.state.selCell, null);

// 8. shuttlecock fires at a wanderer in range and deals single-target damage
const eA = new CD.Enemy('wanderer');
eA.dist = 120; eA.update(0); // (90,270): 60px from tower (90,210), inside range 110
assert.ok(Math.hypot(eA.x - 90, eA.y - 210) <= 110, 'enemy in range');
CD.state.enemies.push(eA);
frame(); // tower cd=0 -> fires this frame
assert.strictEqual(CD.state.projectiles.length, 1, 'projectile spawned');
clearCalls(); frame(); // projectile now in flight
assert.ok(calls().some(c => c[0] === 'arc' && c[3] === 4), 'projectile dot (r=4) drawn');
const pA = CD.state.projectiles[0];
let guard = 0;
while (!pA.dead && guard++ < 60) frame();
assert.ok(pA.dead, 'projectile impacted');
assert.strictEqual(eA.hp, 30 - 8, 'shuttlecock deals 8 damage');

// 9. cricket splash: two enemies 10px apart both take 14 from one shot
CD.state.blades = 200; // test allowance so the cricket is affordable
tapCanvas(150, 210); // picker on (2,3)
fire(CD.UI.buttons.cricket);
assert.strictEqual(CD.state.blades, 130, 'cricket costs 70');
assert.strictEqual(CD.state.towers.length, 2);
CD.state.towers.shift(); // drop the shuttlecock so only the cricket can hit
CD.state.projectiles.length = 0;
const eB = new CD.Enemy('wanderer'); eB.dist = 120; eB.update(0); // (90,270)
const eC = new CD.Enemy('wanderer'); eC.dist = 130; eC.update(0); // (100,270), the "first" target
CD.state.enemies.push(eB, eC);
frame(); // cricket cd=0 -> fires at eC (furthest along path)
const pC = CD.state.projectiles[CD.state.projectiles.length - 1];
guard = 0;
while (!pC.dead && guard++ < 60) frame();
assert.ok(pC.dead, 'cricket shot impacted');
assert.strictEqual(eC.hp, 30 - 14, 'primary target splashed');
assert.strictEqual(eB.hp, 30 - 14, 'enemy within 40px splash also hit');
const sp = CD.state.effects.find(f => f.kind === 'splash');
assert.ok(sp, 'splash effect pushed');
assert.strictEqual(sp.r, 40);

// 10. tower info panel (Task 6): tap tower -> name+level, stats, SELL +49
tapCanvas(150, 210); // cricket sits on (2,3)
assert.ok(CD.UI.sellEl.classList.contains('show'), 'info panel shown');
assert.strictEqual(CD.state.selTower.id, 'cricket');
assert.strictEqual(CD.UI.sellLabel.textContent, '\u{1F3CF} Cricket Bowler \u00B7 Lv 1', 'name + level');
assert.ok(CD.UI.sellStats.textContent.indexOf('dmg 14') >= 0, 'stats dmg: ' + CD.UI.sellStats.textContent);
assert.ok(CD.UI.sellStats.textContent.indexOf('range 130') >= 0, 'stats range: ' + CD.UI.sellStats.textContent);
assert.strictEqual(CD.UI.sellCost.textContent, 'SELL +49 \u2699\uFE0F', '70% of 70 = 49');
tapCanvas(150, 210); // tap same tower again -> panel toggles off
assert.ok(!CD.UI.sellEl.classList.contains('show'), 'sell panel toggled off');
assert.strictEqual(CD.state.selTower, null);
tapCanvas(150, 210); // reopen
const sellBtn = CD.UI.sellEl.children[2].children[1]; // actions row: [Upgrade placeholder, SELL]
fire(sellBtn);
assert.strictEqual(CD.state.blades, 179, 'refund of 49 added');
assert.strictEqual(CD.state.towers.length, 0, 'tower removed');
assert.ok(!CD.UI.sellEl.classList.contains('show'), 'sell panel closed after sell');
assert.strictEqual(CD.UI.toastEl.textContent, '+49 \u2699\uFE0F', 'sell toast (Task 6)');

// 11. the sold cell is buildable again
tapCanvas(150, 210);
assert.strictEqual(CD.state.selCell.col, 2, 'cell freed by sell');
assert.strictEqual(CD.state.selCell.row, 3);
fire(CD.UI.buttons.tennis); // 179 >= 90
assert.strictEqual(CD.state.blades, 89, 'tennis costs 90');
assert.strictEqual(CD.state.towers.length, 1);
assert.ok(CD.state.blades >= 0, 'blades never negative');

console.log('ALL TASK 4 SMOKE TESTS PASSED');
