/* Headless smoke test for Cedarwood Defense Task 6 (HUD & UX polish). */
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
const UI = CD.UI;

// 1. top bar structure: stat chips + [Pause] [1x/2x]; HUD hidden on the menu screen
assert.ok(UI.bladesEl && UI.livesEl && UI.waveEl && UI.scoreEl, 'stat chips built');
assert.strictEqual(UI.speedBtn.textContent, '\u23E9 1x', 'speed button label');
// hud-right: [score, Mom's Care, Aihika (Task 8), pause, speed] — look up by class
const rightKids = UI.hudTopEl.children[1].children;
const pauseBtn = rightKids.find(n => n.classList.contains('pause-btn'));
assert.ok(pauseBtn, 'pause button in top bar');
frame50(); // one rendered frame on the menu screen
assert.ok(UI.hudTopEl.classList.contains('hud-hidden'), 'HUD hidden on menu');
assert.ok(UI.hudBottomEl.classList.contains('hud-hidden'), 'bottom HUD hidden on menu');

// 2. start the level: chips show blades / lives / wave / score; HUD becomes visible
tapCanvas(480, 410); // TAP TO START -> level select (Task 9)
tapCanvas(170, 225); // card 1 -> Level 1
frame50();
assert.strictEqual(CD.state.screen, 'playing');
assert.ok(!UI.hudTopEl.classList.contains('hud-hidden'), 'HUD visible while playing');
assert.strictEqual(UI.bladesEl.textContent, '\u2699\uFE0F 120', 'blades chip (Task 14: start at 120): ' + UI.bladesEl.textContent);
assert.strictEqual(UI.livesEl.textContent, '\u2764\uFE0F 10', 'lives chip');
assert.strictEqual(UI.waveEl.textContent, '\uD83C\uDF0A Wave 1/5', 'wave chip');
assert.strictEqual(UI.scoreEl.textContent, '\u2B50 0', 'score chip');

// 3. build panel: bottom-left, always visible, one button per tower (Task 7: six)
const BP = UI.buildPanel;
assert.strictEqual(BP.children.length, 6, 'six build-panel buttons');
const expectBtn = Object.values(CD.TOWERS).map(d => [d.emoji, d.name, d.cost + ' \u2699\uFE0F']);
BP.children.forEach((b, i) => {
  assert.ok(b.classList.contains('tower-btn'), 'button ' + i + ' styled');
  assert.strictEqual(b.children[0].textContent, expectBtn[i][0], 'emoji ' + i);
  assert.strictEqual(b.children[1].textContent, expectBtn[i][1], 'name ' + i);
  assert.strictEqual(b.children[2].textContent, expectBtn[i][2], 'cost ' + i);
});

// 4. panel flow: select a type -> tap a cell -> placed; unaffordable keeps the selection + toasts
fire(UI.panelButtons.shuttlecock); // select \u{1F3F8}
assert.strictEqual(CD.state.selType, 'shuttlecock');
assert.ok(UI.panelButtons.shuttlecock.classList.contains('selected'), 'selection highlight on');
tapCanvas(90, 210); // cell (1,3)
assert.strictEqual(CD.state.blades, 80, 'panel-placed shuttlecock costs 40');
assert.strictEqual(CD.state.towers.length, 1);
assert.strictEqual(CD.state.selType, null, 'selection cleared after placing');
assert.ok(!UI.panelButtons.shuttlecock.classList.contains('selected'), 'highlight off after placing');
fire(UI.panelButtons.tennis); // select the unaffordable one (90 > 80)
tapCanvas(150, 210); // cell (2,3)
assert.strictEqual(CD.state.blades, 80, 'nothing spent when unaffordable');
assert.strictEqual(CD.state.selType, 'tennis', 'selection kept so the kid sees why it failed');
assert.strictEqual(CD.UI.toastEl.textContent, 'Not enough blades!');
frame50(); // UI.tick refreshes affordability dimming at 80 blades
assert.ok(UI.panelButtons.tennis.classList.contains('dimmed'), 'tennis dimmed in build panel');
assert.ok(!UI.panelButtons.cricket.classList.contains('dimmed'), 'cricket affordable at 80, not dimmed');
fire(UI.panelButtons.tennis); // tap the selected button again -> deselect
assert.strictEqual(CD.state.selType, null, 'toggling the button deselects');

// 5. completing wave 1 shows the "Wave 2 incoming!" toast during the countdown
const blades0 = CD.state.blades;
fire(UI.waveBtn); // early press: +5 hurry bonus
assert.strictEqual(CD.state.blades, blades0 + 5, 'hurry bonus');
let guard = 0;
while (CD.state.enemies.length < 6 && guard++ < 400) frame50();
CD.state.enemies.forEach(e => e.takeDamage(999));
frame50(); // filters the dead
frame50(); // wave-complete check -> between, waveIndex 1
assert.strictEqual(CD.Waves.status.state, 'between');
assert.strictEqual(CD.UI.toastEl.textContent, 'Wave 2 incoming!', 'incoming toast: ' + CD.UI.toastEl.textContent);
assert.ok(CD.UI.toastEl.classList.contains('show'), 'toast visible');

// 6. pause freezes the world; Resume (overlay button) unfreezes it
fire(UI.waveBtn); // start wave 2 early
frame50(); // first spawn is immediate (delay 0)
assert.ok(CD.state.enemies.length >= 1, 'wave 2 spawned');
const e0 = CD.state.enemies[0];
const d0 = e0.dist, t0 = CD.state.time;
fire(pauseBtn);
assert.strictEqual(CD.state.paused, true, 'paused');
assert.ok(UI.pauseEl.classList.contains('show'), 'pause overlay shown');
frame50(); frame50(); frame50();
assert.strictEqual(e0.dist, d0, 'enemy frozen while paused');
assert.strictEqual(CD.state.time, t0, 'game clock frozen while paused');
fire(UI.pauseEl.children[1]); // [title, Resume, Menu] -> Resume
assert.strictEqual(CD.state.paused, false, 'resumed');
assert.ok(!UI.pauseEl.classList.contains('show'), 'overlay hidden after resume');
frame50(); frame50();
assert.ok(e0.dist > d0, 'enemy moves again after resume');

// 7. 2x speed: same frames cover exactly twice the distance (dt multiplied only)
CD.state.enemies.length = 0; // clear wave-2 stragglers for a clean measurement
const eS = new CD.Enemy('wanderer');
eS.dist = 100; eS.update(0);
CD.state.enemies.push(eS);
assert.strictEqual(CD.state.speed, 1);
for (let i = 0; i < 10; i++) frame50();
const d1 = eS.dist - 100;
assert.ok(d1 > 0, 'moved at 1x');
fire(UI.speedBtn);
assert.strictEqual(CD.state.speed, 2, 'speed toggled to 2');
assert.strictEqual(UI.speedBtn.textContent, '\u23E9 2x', 'label shows 2x');
eS.dist = 100;
for (let i = 0; i < 10; i++) frame50();
const d2 = eS.dist - 100;
assert.ok(Math.abs(d2 - 2 * d1) < 1e-6, '2x covers twice the distance (d1=' + d1 + ', d2=' + d2 + ')');
fire(UI.speedBtn);
assert.strictEqual(CD.state.speed, 1, 'toggled back to 1x');
assert.strictEqual(UI.speedBtn.textContent, '\u23E9 1x', 'label shows 1x');

// 8. tower info panel: name+level, stats row, SELL refunds 70% with a toast
tapCanvas(150, 210); // cell (2,3) is empty -> picker opens
assert.strictEqual(CD.state.selCell.col, 2);
fire(UI.buttons.cricket); // place via the classic picker flow (still works)
assert.strictEqual(CD.state.towers.length, 2);
tapCanvas(150, 210); // tap the placed cricket -> info panel
assert.ok(UI.sellEl.classList.contains('show'), 'info panel shown');
assert.strictEqual(CD.UI.sellLabel.textContent, '\u{1F3CF} Cricket Bowler \u00B7 Lv 1', 'name + level');
const stats = CD.UI.sellStats.textContent;
assert.ok(stats.indexOf('dmg 14') >= 0 && stats.indexOf('range 130') >= 0, 'stats row: ' + stats);
assert.strictEqual(CD.UI.sellCost.textContent, 'SELL +49 \u2699\uFE0F', '70% of 70');
const bladesBeforeSell = CD.state.blades;
fire(UI.sellEl.children[2].children[1]); // actions row: [Upgrade placeholder, SELL]
assert.strictEqual(CD.state.blades, bladesBeforeSell + 49, 'refund added');
assert.strictEqual(CD.state.towers.length, 1, 'cricket removed');
assert.ok(!UI.sellEl.classList.contains('show'), 'panel closed after sell');
assert.strictEqual(CD.UI.toastEl.textContent, '+49 \u2699\uFE0F', 'sell toast');

// 9. pause overlay -> Menu returns to the menu and hides the HUD
fire(pauseBtn);
assert.ok(UI.pauseEl.classList.contains('show'), 'paused again');
fire(UI.pauseEl.children[2]); // [title, Resume, Menu] -> Menu
assert.strictEqual(CD.state.screen, 'menu', 'back at the menu');
assert.strictEqual(CD.state.paused, false, 'pause cleared by menu');
frame50();
assert.ok(UI.hudTopEl.classList.contains('hud-hidden'), 'HUD hidden on menu again');
assert.ok(!UI.waveBtn.classList.contains('show'), 'wave button hidden on menu');

console.log('ALL TASK 6 SMOKE TESTS PASSED');
