/* Task 14 smoke test: iPad polish / difficulty pass.
 * 1. CSS touch audit (static): manipulation + no-select + >=56px targets
 * 2. Fast double-tap on the same cell must not double-place; other cells stay snappy
 * 3. Keyboard shortcuts: 1-6, U, S, Space, P, M, ?
 * 4. Help overlay DOM (title, 7 rows, close)
 * 5. External monitor: 1920x1080 @ DPR2 letterbox + crisp backing store
 * 6. Difficulty pass: L1 played fresh 3x with the kid-simple strategy -> win >= 2/3
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const ORDER = ['config','utils','map','enemy','tower','projectile','waves','family','audio','save','ui','game'];
const checkCanvasCall = require('./_canvasarity');

class FakeOsc { constructor() { this.type='sine'; this.frequency={value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}}; } connect(){return this;} start(){} stop(){} }
class FakeGain { constructor() { this.gain={value:1,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(){}}; } connect(){return this;} }
class FakeFilter { constructor(){ this.type='bandpass'; this.frequency={value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}}; this.Q={value:0}; } connect(){return this;} }
class FakeBufSrc { constructor(){} connect(){return this;} start(){} }
class FakeAudioContext {
  constructor(){ this.state='running'; this.currentTime=0; this.sampleRate=44100; this.destination={}; }
  createOscillator(){return new FakeOsc();} createGain(){return new FakeGain();}
  createBiquadFilter(){return new FakeFilter();}
  createBuffer(c,l){ return { getChannelData: () => new Float32Array(l) }; }
  createBufferSource(){ return new FakeBufSrc(); }
  resume(){ this.state='running'; return Promise.resolve(); }
}

function makeCtx() {
  const s = {}, calls = [];
  return new Proxy(s, {
    get(t, p) {
      if (p === '__calls') return calls;
      if (p in t) return t[p];
      if (p === 'createLinearGradient') return function (...a) { checkCanvasCall('createLinearGradient', a); return { addColorStop(o, c) { checkCanvasCall('addColorStop', [o, c]); } }; };
      if (typeof p === 'string') return function (...a) { checkCanvasCall(p, a); calls.push([p].concat(a)); };
    },
    set(t, p, v) { t[p] = v; if (typeof p === 'string') calls.push(['set', p, v]); return true; }
  });
}
function makeCanvas() {
  const L = {};
  const c = { width:960, height:540, style:{width:'960px',height:'540px'}, _L:L,
    getContext(){ return c._x || (c._x = makeCtx()); },
    addEventListener(t,f){ (L[t]=L[t]||[]).push(f); },
    getBoundingClientRect(){ return { left:0, top:0, width:parseFloat(c.style.width), height:parseFloat(c.style.height) }; } };
  return c;
}
function makeEl(tag) {
  const classes = new Set(), L = {};
  const e = { tagName:tag, children:[], style:{}, dataset:{}, _classes:classes, _L:L, textContent:'', innerHTML:'',
    classList:{ add(c){classes.add(c);}, remove(c){classes.delete(c);}, toggle(c,f){const on=f===undefined?!classes.has(c):!!f; if(on)classes.add(c); else classes.delete(c); return on;}, contains(c){return classes.has(c);} },
    addEventListener(t,f){ (L[t]=L[t]||[]).push(f); },
    appendChild(n){ e.children.push(n); return n; },
    removeChild(n){ const i=e.children.indexOf(n); if(i>=0)e.children.splice(i,1); return n; } };
  return e;
}

function bootWorld(opts) {
  opts = opts || {};
  const canvas = makeCanvas();
  let raf = null, ts = 0;
  const docL = {};
  const sb = { console, Math, JSON, Object, Array, Set, Proxy, Float32Array,
    innerWidth: opts.w || 1280, innerHeight: opts.h || 720, devicePixelRatio: opts.dpr || 2,
    addEventListener(){}, requestAnimationFrame(cb){ raf=cb; return 1; },
    AudioContext: FakeAudioContext };
  sb.window = sb; sb.globalThis = sb;
  const els = {};
  sb.document = { createElement:t=>makeEl(t), getElementById(id){ if(id==='game')return canvas; if(!els[id])els[id]=makeEl('div'); return els[id]; },
    _L: docL, addEventListener(t,f){ (docL[t]=docL[t]||[]).push(f); } };
  vm.createContext(sb);
  for (const n of ORDER) vm.runInContext(fs.readFileSync(path.join(ROOT,'js',n+'.js'),'utf8'), sb, {filename:n+'.js'});
  vm.runInContext('CD.boot();', sb);
  const CD = sb.CD;
  return { CD, canvas, document: sb.document,
    frame50(){ ts+=50; const cb=raf; raf=null; cb(ts); },
    tapCanvas(lx,ly){ const cw=parseFloat(canvas.style.width), ch=parseFloat(canvas.style.height);
      const ev={ clientX:lx*cw/960, clientY:ly*ch/540, preventDefault(){}, stopPropagation(){} };
      (canvas._L.pointerdown||[]).forEach(fn=>fn(ev)); },
    key(k){ (this.document._L.keydown||[]).forEach(fn=>fn({ key:k, preventDefault(){} })); },
    fire(el){ (el._L.pointerdown||[]).forEach(fn=>fn({preventDefault(){},stopPropagation(){}})); } };
}

/* ---------- 1. CSS touch audit (static) ---------- */
const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
assert.ok(/body\s*{[^}]*touch-action:\s*manipulation/s.test(css), 'body has touch-action: manipulation');
assert.ok(/button\s*{[^}]*touch-action:\s*manipulation/s.test(css), 'buttons have touch-action: manipulation (Task 14)');
assert.ok(/user-select:\s*none/.test(css) && /-webkit-user-select:\s*none/.test(css), 'no text selection on UI');
for (const cls of ['.tower-btn', '.sell-btn', '.wave-btn', '.hud-btn', '.upgrade-btn']) {
  const m = css.match(new RegExp(cls.replace('.', '\\.') + '\\s*{[^}]*}'));
  assert.ok(m, cls + ' rule exists');
  const hm = m[0].match(/(?:min-)?height:\s*(\d+)px/);
  assert.ok(hm && parseInt(hm[1], 10) >= 56, cls + ' touch target >= 56px (got ' + (hm && hm[1]) + ')');
}
console.log('ok 1 - CSS touch audit: manipulation everywhere, no-select, all targets >= 56px');

/* ---------- world for the interaction tests ---------- */
const w = bootWorld();
const CD = w.CD;
w.tapCanvas(480, 410); // TAP TO START
assert.strictEqual(CD.state.screen, 'level_select');
w.tapCanvas(170, 225); // Level 1
assert.strictEqual(CD.state.screen, 'playing');

/* ---------- 2. double-tap guard ---------- */
w.key('1'); // select shuttlecock via keyboard (also proves the hook works pre-placement)
assert.strictEqual(CD.state.selType, 'shuttlecock', 'key 1 selects shuttlecock');
w.tapCanvas(150, 210); // cell (2,3): places
assert.strictEqual(CD.state.towers.length, 1, 'first tap placed');
w.tapCanvas(150, 210); // immediate second tap on the SAME cell: swallowed
assert.strictEqual(CD.state.towers.length, 1, 'fast double-tap did not double-place');
w.key('2'); // select cricket
assert.strictEqual(CD.state.selType, 'cricket', 'key 2 selects cricket');
w.tapCanvas(510, 150); // DIFFERENT cell, immediately: still snappy
assert.strictEqual(CD.state.towers.length, 2, 'tap on a different cell right after still places');
console.log('ok 2 - double-tap guard: same-cell double-tap swallowed, other cells snappy');

/* ---------- 3. keyboard shortcuts ---------- */
w.tapCanvas(510, 150); // tap the cricket -> info panel + selTower
assert.ok(CD.state.selTower && CD.state.selTower.id === 'cricket', 'tower selected for U/S keys');
assert.strictEqual(CD.state.blades, 120 - 40 - 70, 'blades before upgrade: 10');
w.key('u'); // upgrade (L2 cost = round(70*0.8) = 56 > 10 -> not affordable, no crash)
assert.strictEqual(CD.state.towers[1].level, 1, 'upgrade refused when unaffordable');
CD.state.blades = 100; // test allowance
w.key('u');
assert.strictEqual(CD.state.towers[1].level, 2, 'key U upgraded the selected tower');
assert.strictEqual(CD.state.blades, 44, 'upgrade cost 56 deducted');
w.key('s'); // sell (70% of base 70 = 49)
assert.strictEqual(CD.state.towers.length, 1, 'key S sold the selected tower');
assert.strictEqual(CD.state.blades, 44 + 49, 'sell refund added');
assert.strictEqual(CD.UI.toastEl.textContent, '+49 \u2699\uFE0F', 'sell toast after keyboard sell');

w.key('p'); // pause
assert.strictEqual(CD.state.paused, true, 'key P pauses');
const tFrozen = CD.state.time;
w.frame50(); w.frame50();
assert.strictEqual(CD.state.time, tFrozen, 'game frozen while paused');
w.key(' '); // Space resumes
assert.strictEqual(CD.state.paused, false, 'Space resumes from pause');

w.key('m');
assert.strictEqual(CD.Audio.muted, true, 'key M mutes');
assert.strictEqual(CD.UI.muteBtn.textContent, '\u{1F507}', 'mute icon off');
w.key('m');
assert.strictEqual(CD.Audio.muted, false, 'key M unmutes');
assert.strictEqual(CD.UI.muteBtn.textContent, '\u{1F50A}', 'mute icon on');

w.key('?');
assert.ok(CD.UI.helpEl.classList.contains('show'), 'key ? opens help');
w.key('?');
assert.ok(!CD.UI.helpEl.classList.contains('show'), 'key ? closes help');

assert.strictEqual(CD.Waves.status.state, 'between', 'wave 1 not started yet');
w.key(' '); // Space starts the wave
assert.notStrictEqual(CD.Waves.status.state, 'between', 'Space started wave 1');
console.log('ok 3 - keyboard: 1/2 select, U upgrade, S sell, P pause, Space resume+start, M mute, ? help');

/* ---------- 4. help overlay DOM ---------- */
assert.ok(CD.UI.helpBtn && CD.UI.helpBtn.textContent === '?', 'help button "?" in the HUD');
w.fire(CD.UI.helpBtn);
assert.ok(CD.UI.helpEl.classList.contains('show'), 'tapping ? shows the overlay');
const title = CD.UI.helpEl.children[0];
assert.strictEqual(title.textContent, '\u2328\uFE0F Keyboard shortcuts', 'help title');
const rows = CD.UI.helpEl.children.filter(c => String(c.tagName).toLowerCase() === 'div' && c.children.length === 2);
assert.strictEqual(rows.length, 7, 'seven shortcut rows listed');
w.fire(CD.UI.helpEl.children[CD.UI.helpEl.children.length - 1]); // Close button
assert.ok(!CD.UI.helpEl.classList.contains('show'), 'Close button hides the overlay');
console.log('ok 4 - help overlay: title + 7 rows + close button');

/* ---------- 5. external monitor 1920x1080 (DPR1) + high-DPI window ---------- */
const m = bootWorld({ w: 1920, h: 1080, dpr: 1 }); // a typical external monitor
assert.strictEqual(m.canvas.style.width, '1920px', 'letterboxed to full 1920 width');
assert.strictEqual(m.canvas.style.height, '1080px', 'letterboxed to full 1080 height');
assert.strictEqual(m.canvas.width, 1920, 'backing store matches css size at DPR1 -> crisp');
assert.strictEqual(m.canvas.height, 1080, 'backing store height matches css size');
m.tapCanvas(480, 410); m.tapCanvas(170, 225); // into L1
for (let i = 0; i < 30; i++) m.frame50(); // render a few frames on the big canvas: no errors
assert.strictEqual(m.CD.state.screen, 'playing', 'plays fine at monitor size');
const hd = bootWorld({ w: 1280, h: 720, dpr: 3 }); // iPad Pro class: scale 1.333 x dpr 3
assert.strictEqual(hd.canvas.width, Math.round(960 * (1280 / 960) * 3), 'high-DPI backing store stays crisp');
console.log('ok 5 - external monitor: 1920x1080 letterboxed + crisp backing store; renders clean');

/* ---------- 6. difficulty pass: L1 x3 with the kid-simple strategy ---------- */
const PLAN = [ ['shuttlecock', 2, 3], ['cricket', 8, 2], ['shuttlecock', 12, 4] ];
function playL1() {
  const g = bootWorld();
  const G = g.CD;
  g.tapCanvas(480, 410); g.tapCanvas(170, 225);
  if (G.state.screen !== 'playing') return { result: 'setup-fail' };
  const placed = {};
  let frames = 0;
  while (frames++ < 12000) {
    g.frame50();
    const s = G.state;
    if (s.screen === 'victory') return { result: 'win', lives: s.lives };
    if (s.screen === 'game_over') return { result: 'lose' };
    if ((s.screen === 'playing' || s.screen === 'wave_break') && G.Waves.status.state === 'between') g.fire(G.UI.waveBtn);
    for (const [id, col, row] of PLAN) {
      const key = id + '@' + col + ',' + row;
      if (placed[key]) continue;
      if (s.blades < G.TOWERS[id].cost) break; // plan is priority-ordered
      if (s.selType !== id) g.fire(G.UI.panelButtons[id]);
      if (s.selType === id) {
        const before = s.towers.length;
        g.tapCanvas(col * 60 + 30, row * 60 + 30);
        if (s.towers.length === before + 1) placed[key] = true; // else the double-tap guard swallowed it; retry next frame
      }
      break;
    }
  }
  return { result: 'timeout' };
}
let wins = 0;
const results = [];
for (let i = 0; i < 3; i++) { const r = playL1(); results.push(r.result); if (r.result === 'win') wins++; }
assert.ok(wins >= 2, 'L1 difficulty pass: win >= 2 of 3 fresh runs with the simple strategy (got ' + wins + '/3: ' + results.join(',') + ')');
console.log('ok 6 - difficulty pass: L1 won ' + wins + '/3 with "2 shuttlecocks + 1 cricket early" (' + results.join(', ') + ')');

console.log('ALL TASK 14 SMOKE TESTS PASSED');
