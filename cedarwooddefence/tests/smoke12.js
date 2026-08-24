/* Headless smoke test for Cedarwood Defense Task 12 (sound effects & music). */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const ORDER = ['config','utils','map','enemy','tower','projectile','waves','family','audio','save','ui','game'];
const checkCanvasCall = require('./_canvasarity');

// ---- Fake WebAudio: records every started oscillator + peak gains (no real sound) ----
class FakeOsc {
  constructor() { this.type = 'sine'; this.frequency = { value: 0, setValueAtTime(v) { this.value = v; }, exponentialRampToValueAtTime() {} }; }
  connect() { return this; }
  start() { FakeAudioContext.started.push({ freq: this.frequency.value, type: this.type }); this._started = true; }
  stop() { if (this._started) this._stopped = true; }
}
class FakeGain {
  constructor() { this.gain = { value: 1, peak: 0, setValueAtTime(v) { this.value = v; }, linearRampToValueAtTime(v) { this.peak = Math.max(this.peak, v); }, exponentialRampToValueAtTime() {}, setTargetAtTime() {} }; }
  connect() { return this; }
}
class FakeFilter {
  constructor() { this.type = 'bandpass'; this.frequency = { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }; this.Q = { value: 0 }; }
  connect() { return this; }
}
class FakeBufSrc { constructor() { this.buffer = null; } connect() { return this; } start() { FakeAudioContext.noises.push(1); } }
class FakeAudioContext {
  constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 44100; this.destination = {}; this._gains = []; FakeAudioContext.instances.push(this); }
  createOscillator() { return new FakeOsc(); }
  createGain() { const g = new FakeGain(); this._gains.push(g.gain); return g; }
  createBiquadFilter() { return new FakeFilter(); }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
  createBufferSource() { return new FakeBufSrc(); }
  resume() { this.state = 'running'; return Promise.resolve(); }
}
FakeAudioContext.instances = [];
FakeAudioContext.started = []; // oscillators
FakeAudioContext.noises = [];   // noise-burst buffer sources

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
  console, Math, JSON, Object, Array, Set, Proxy, Float32Array,
  innerWidth: 1280, innerHeight: 720, devicePixelRatio: 2,
  addEventListener() {}, requestAnimationFrame(cb) { raf = cb; return 1; },
  AudioContext: FakeAudioContext // "iPad" provides the API; creation must still wait for a gesture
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
const A = CD.Audio;

// 1. autoplay rule: NO context exists before the first gesture, and every SFX is a silent no-op
assert.strictEqual(A.ctx, null, 'no AudioContext before the first tap');
for (const n of ['place','hit','enemyDie','waveStart','lifeLost','upgrade','cardPlay','victory','gameover','shoot_shuttlecock','shoot_rook','shoot_bayblade']) {
  A.sfx(n); // must not throw, must not create a context
}
A.startHum(1);
assert.strictEqual(A.ctx, null, 'SFX calls never create the AudioContext (gesture rule)');

// 2. init() on a gesture creates exactly ONE context, reused forever (pitfall: not one per sound)
CD.Audio.init();
CD.Audio.init();
A.sfx('place'); A.sfx('victory');
assert.strictEqual(FakeAudioContext.instances.length, 1, 'single AudioContext for the whole session');
assert.ok(A.ctx, 'context exists after init');

// 3. every SFX schedules sound; all peak gains stay <= 0.16 (no clipping at kid volume)
FakeAudioContext.started.length = 0; FakeAudioContext.noises.length = 0; A.ctx._gains.length = 0;
for (const n of ['place','hit','enemyDie','waveStart','lifeLost','upgrade','cardPlay','victory','gameover']) {
  FakeAudioContext.started.length = 0; FakeAudioContext.noises.length = 0;
  A.sfx(n);
  assert.ok(FakeAudioContext.started.length + FakeAudioContext.noises.length > 0, 'sfx ' + n + ' schedules sound');
}
const peaks = A.ctx._gains.map(g => g.peak);
assert.ok(peaks.length > 0 && Math.max(...peaks) <= 0.16, 'all gains are low (max ' + Math.max(...peaks) + ')');

// 4. shoot blips have a different pitch per tower type
A.sfx('shoot_bayblade');
assert.strictEqual(FakeAudioContext.started[FakeAudioContext.started.length - 1].freq, 980, 'bayblade blip pitch');
A.sfx('shoot_rook');
assert.strictEqual(FakeAudioContext.started[FakeAudioContext.started.length - 1].freq, 240, 'rook blip pitch');
A.sfx('shoot_shuttlecock');
assert.strictEqual(FakeAudioContext.started[FakeAudioContext.started.length - 1].freq, 820, 'shuttlecock blip pitch');

// 5. ambient hum: two quiet sines at ~50/100Hz on L1; detuned on L2; stopHum silences it
FakeAudioContext.started.length = 0;
A.startHum(1);
assert.ok(A.humOn, 'hum running');
const l1freqs = FakeAudioContext.started.map(o => o.freq).sort((a, b) => a - b);
assert.deepStrictEqual(l1freqs, [50, 100], 'L1 hum = 50Hz + 100Hz');
const humGain = A.ctx._gains[A.ctx._gains.length - 1];
assert.ok(humGain.value <= 0.02, 'hum gain is very quiet (' + humGain.value + ')');
A.stopHum();
assert.ok(!A.humOn, 'hum stopped');
FakeAudioContext.started.length = 0;
A.startHum(2);
const l2freqs = FakeAudioContext.started.map(o => o.freq).sort((a, b) => a - b);
assert.deepStrictEqual(l2freqs, [47, 96], 'L2 hum is detuned/darker');
A.stopHum();

// 6. mute kills all sound instantly; the 🔊/🔇 button toggles it and shows state
fire(UI.muteBtn); // first tap: also the unlock gesture (already unlocked here)
assert.strictEqual(A.muted, true, 'mute button mutes');
assert.strictEqual(UI.muteBtn.textContent, '\u{1F507}', 'icon switches to 🔇');
FakeAudioContext.started.length = 0; FakeAudioContext.noises.length = 0;
A.sfx('victory'); A.startHum(1);
assert.strictEqual(FakeAudioContext.started.length + FakeAudioContext.noises.length, 0, 'muted: no sound scheduled, hum stays off');
fire(UI.muteBtn);
assert.strictEqual(A.muted, false, 'mute button unmutes');
assert.strictEqual(UI.muteBtn.textContent, '\u{1F50A}', 'icon switches back to 🔊');

// 7. in-game wiring: record every sfx name the game code requests
const sfxCalls = [];
const origSfx = A.sfx;
A.sfx = function (n) { sfxCalls.push(n); return origSfx.call(A, n); };
function saw(name) { const i = sfxCalls.indexOf(name); if (i >= 0) sfxCalls.splice(i, 1); return i >= 0; }

tapCanvas(480, 410); // TAP TO START
assert.strictEqual(CD.state.screen, 'level_select');
tapCanvas(170, 225); // card 1 -> L1
assert.strictEqual(CD.state.screen, 'playing');
frame50(); frame50();
assert.ok(A.humOn, 'hum auto-starts during play (frame sync)');

// place thunk + shoot/hit blips + enemyDie pop
fire(UI.panelButtons.shuttlecock);
tapCanvas(90, 210); // cell (1,3)
assert.ok(saw('place'), 'placing a tower plays "place"');
const e = new CD.Enemy('wanderer');
e.hp = e.maxHp = 10000;
e.frozenUntil = CD.state.time + 100;
e.x = CD.state.towers[0].x + 60; e.y = CD.state.towers[0].y;
CD.state.enemies.push(e);
let guard = 0;
while (!CD.state.projectiles.length && guard++ < 30) frame50();
assert.ok(saw('shoot_shuttlecock'), 'firing plays the per-tower shoot blip');
guard = 0;
while (sfxCalls.indexOf('hit') < 0 && guard++ < 20) frame50(); // let the homing shot travel 60px (340 px/s)
assert.ok(saw('hit'), 'impact plays "hit"');
e.takeDamage(99999);
assert.ok(saw('enemyDie'), 'kill plays "enemyDie"');

// lifeLost buzz when an enemy reaches the school
const escaper = new CD.Enemy('wanderer');
escaper.dist = CD.map.pathLength() + 1;
CD.state.enemies.push(escaper);
frame50();
assert.ok(saw('lifeLost'), 'escaped enemy plays "lifeLost"');

// cardPlay whoosh via Aihika's Surprise
CD.Family.sisterCard('freeze');
assert.ok(saw('cardPlay'), 'playing a sister card plays "cardPlay"');

// upgrade chime (white-box through the UI callback)
CD.state.selTower = CD.state.towers[0];
CD.state.blades = 200;
CD.UI.onUpgrade();
assert.ok(saw('upgrade'), 'upgrading plays "upgrade"');

// waveStart arpeggio via the Start Wave button
if (CD.Waves.status.state === 'between') fire(UI.waveBtn);
assert.ok(saw('waveStart'), 'starting a wave plays "waveStart"');

// pause stops the hum; resume restarts it
UI.onPause();
frame50();
assert.ok(!A.humOn, 'hum stops while paused');
fire(UI.pauseEl.children[1]); // Resume
frame50();
assert.ok(A.humOn, 'hum resumes with the run');

// 8. full playthrough: victory jingle fires on the final wave
function playToTheEnd(maxFrames) {
  let g = 0;
  while (CD.state.screen === 'playing' && g++ < maxFrames) {
    frame50();
    if (CD.Waves.status.state === 'between') fire(UI.waveBtn);
    CD.state.enemies.forEach(x => x.takeDamage(999));
  }
}
playToTheEnd(6000);
assert.strictEqual(CD.state.screen, 'victory', 'reached victory');
assert.ok(saw('victory'), 'victory jingle plays');

// back to the menu: hum must be off on non-play screens
tapCanvas(355, 418); // Continue -> level select
assert.strictEqual(CD.state.screen, 'level_select');
frame50();
assert.ok(!A.humOn, 'hum off on the level-select screen');

console.log('PASS smoke12.js');
