/* Headless smoke test for Cedarwood Defense Task 13 (save & progress persistence).
 * Simulates "closing the iPad and reopening" by booting fresh vm contexts that
 * share one in-memory localStorage.
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const ORDER = ['config','utils','map','enemy','tower','projectile','waves','family','audio','save','ui','game'];
const checkCanvasCall = require('./_canvasarity');

// ---- shared fake WebAudio (same recording approach as smoke12) ----
class FakeOsc { constructor() { this.type = 'sine'; this.frequency = { value: 0, setValueAtTime(v) { this.value = v; }, exponentialRampToValueAtTime() {} }; } connect() { return this; } start() {} stop() {} }
class FakeGain { constructor() { this.gain = { value: 1, setValueAtTime(v) { this.value = v; }, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} }; } connect() { return this; } }
class FakeFilter { constructor() { this.type = 'bandpass'; this.frequency = { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }; this.Q = { value: 0 }; } connect() { return this; } }
class FakeBufSrc { constructor() { this.buffer = null; } connect() { return this; } start() {} }
class FakeAudioContext {
  constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 44100; this.destination = {}; }
  createOscillator() { return new FakeOsc(); }
  createGain() { return new FakeGain(); }
  createBiquadFilter() { return new FakeFilter(); }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
  createBufferSource() { return new FakeBufSrc(); }
  resume() { this.state = 'running'; return Promise.resolve(); }
}

// ---- the "iPad's" storage: one object shared by every booted context ----
const storage = {};
const fakeLocalStorage = {
  getItem(k) { return Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null; },
  setItem(k, v) { storage[k] = String(v); },
  removeItem(k) { delete storage[k]; }
};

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

// Boot a fresh game world ("reopening the iPad") against the shared storage.
function bootWorld() {
  const canvas = makeCanvas();
  let raf = null, ts = 0;
  const sb = {
    console, Math, JSON, Object, Array, Set, Proxy, Float32Array,
    innerWidth: 1280, innerHeight: 720, devicePixelRatio: 2,
    addEventListener() {}, requestAnimationFrame(cb) { raf = cb; return 1; },
    AudioContext: FakeAudioContext,
    localStorage: fakeLocalStorage
  };
  sb.window = sb; sb.globalThis = sb;
  const els = {};
  sb.document = { createElement: t => makeEl(t), getElementById(id) { if (id === 'game') return canvas; if (!els[id]) els[id] = makeEl('div'); return els[id]; } };
  vm.createContext(sb);
  for (const n of ORDER) vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', n + '.js'), 'utf8'), sb, { filename: n + '.js' });
  vm.runInContext('CD.boot();', sb);
  const CD = sb.CD;
  return {
    CD, canvas, els,
    frame50() { ts += 50; const cb = raf; raf = null; cb(ts); },
    tapCanvas(lx, ly) {
      const cssW = parseFloat(canvas.style.width), cssH = parseFloat(canvas.style.height);
      const ev = { clientX: lx * cssW / 960, clientY: ly * cssH / 540, preventDefault() {}, stopPropagation() {} };
      (canvas._L.pointerdown || []).forEach(fn => fn(ev));
    },
    fire(el) { (el._L.pointerdown || []).forEach(fn => fn({ preventDefault() {}, stopPropagation() {} })); },
    drawnText() { return canvas._x.__calls.filter(c => c[0] === 'fillText').map(c => String(c[1])); }
  };
}

function playToTheEnd(w) {
  const CD = w.CD, UI = CD.UI;
  let g = 0;
  while (CD.state.screen === 'playing' && g++ < 6000) {
    w.frame50();
    if (CD.Waves.status.state === 'between') w.fire(UI.waveBtn);
    CD.state.enemies.forEach(e => e.takeDamage(999));
  }
}

// ---- 1. first boot: no save, menu says TAP TO START ----
{
  const w = bootWorld();
  assert.strictEqual(w.CD.Save.hasSave, false, 'no save on first boot');
  w.frame50();
  assert.ok(w.drawnText().some(t => t === 'TAP TO START'), 'menu shows TAP TO START');
}

// ---- 2. beat L1 -> a save file with the spec'd shape appears ----
{
  const w = bootWorld();
  const CD = w.CD;
  w.tapCanvas(480, 410); // TAP TO START
  assert.strictEqual(CD.state.screen, 'level_select');
  w.tapCanvas(170, 225); // card 1 -> L1
  assert.strictEqual(CD.state.screen, 'playing');
  playToTheEnd(w);
  assert.strictEqual(CD.state.screen, 'victory', 'beat level 1');

  assert.ok(Object.prototype.hasOwnProperty.call(storage, CD.Save.KEY), 'save file written on victory');
  const d = JSON.parse(storage[CD.Save.KEY]);
  assert.strictEqual(d.unlockedLevel, 2, 'L2 unlocked in the save');
  assert.ok(d.bestScores['1'] > 0, 'best score for level 1 recorded (keyed by level id)');
  assert.ok(d.lifetimeBlades > 0, 'lifetime blades earned this run persisted');
  assert.deepStrictEqual(d.skinsOwned, ['classic']);
  assert.strictEqual(d.activeSkin, 'classic');
  assert.strictEqual(d.muted, false);

  // ---- 3. "reopen the iPad": fresh context, same storage ----
  const w2 = bootWorld();
  const CD2 = w2.CD;
  assert.strictEqual(CD2.Save.hasSave, true, 'save detected at boot');
  assert.strictEqual(CD2.state.unlocked, 2, 'L2 still unlocked after reload');
  assert.strictEqual(CD2.state.bestScores[0], d.bestScores['1'], 'best score restored');
  assert.strictEqual(CD2.state.lifetimeBlades, d.lifetimeBlades, 'lifetime blades restored');
  w2.frame50();
  assert.ok(w2.drawnText().some(t => t === 'Continue \u2014 Level 2'), 'menu says "Continue — Level 2"');

  // Continue goes to level select and L2 is playable
  w2.tapCanvas(480, 410);
  assert.strictEqual(CD2.state.screen, 'level_select');
  w2.tapCanvas(480, 225); // card 2 — was locked before the save existed
  assert.strictEqual(CD2.state.screen, 'playing', 'L2 playable after reload');
  assert.strictEqual(CD2.map.level.id, 2);

  // ---- 4. skins + lifetime blades persist across reloads ----
  CD2.state.lifetimeBlades = 500; // white-box: fund the signature skin (persists: startLevel never resets it)
  w2.CD.UI.onPause(); // pause overlay -> Menu button
  w2.fire(CD2.UI.pauseEl.children[2]);
  assert.strictEqual(CD2.state.screen, 'menu');
  w2.tapCanvas(615, 494); // Art Gallery (saved-layout position, right of New Game)
  assert.strictEqual(CD2.state.screen, 'art_gallery', 'gallery reachable from the saved menu');
  w2.tapCanvas(710, 365); // Black Penguin card: cost 500 lifetime ⚙️
  assert.ok(CD2.state.unlockedSkins.indexOf('penguin') >= 0, 'penguin unlocked');
  assert.strictEqual(CD2.state.activeSkin, 'penguin', 'penguin equipped immediately');
  assert.strictEqual(CD2.state.lifetimeBlades, 0, 'skin cost deducted from lifetime ⚙️');
  const d2 = JSON.parse(storage[CD.Save.KEY]);
  assert.deepStrictEqual(d2.skinsOwned.sort(), ['classic', 'penguin']);
  assert.strictEqual(d2.activeSkin, 'penguin');
  assert.strictEqual(d2.lifetimeBlades, 0);

  // Reopen: skin + remaining lifetime blades survive
  const w3 = bootWorld();
  assert.strictEqual(w3.CD.state.activeSkin, 'penguin', 'active skin restored after reload');
  assert.deepStrictEqual(w3.CD.state.unlockedSkins.slice().sort(), ['classic', 'penguin']);
  assert.strictEqual(w3.CD.state.lifetimeBlades, 0);

  // ---- 5. mute setting persists ----
  w3.fire(w3.CD.UI.muteBtn);
  assert.strictEqual(w3.CD.Audio.muted, true, 'muted in this session');
  assert.strictEqual(w3.CD.UI.muteBtn.textContent, '\u{1F507}', 'icon shows 🔇');
  assert.strictEqual(JSON.parse(storage[CD.Save.KEY]).muted, true, 'mute persisted to the save');

  const w4 = bootWorld(); // reopen with muted=true saved
  assert.strictEqual(w4.CD.Audio.muted, true, 'mute restored at boot');
  assert.strictEqual(w4.CD.UI.muteBtn.textContent, '\u{1F507}', 'booted icon shows 🔇');

  // ---- 6. New Game: confirm dialog, Cancel keeps progress, Erase wipes it ----
  const CD4 = w4.CD;
  w4.frame50();
  assert.ok(w4.drawnText().some(t => t === 'New Game'), 'menu offers New Game when a save exists');
  w4.tapCanvas(345, 494); // New Game
  assert.strictEqual(CD4.state.confirmNewGame, true, 'confirm dialog opens');
  w4.frame50();
  assert.ok(w4.drawnText().some(t => t === 'Erase all progress?'), 'dialog asks "Erase all progress?"');
  w4.tapCanvas(605, 312); // Cancel
  assert.strictEqual(CD4.state.confirmNewGame, false, 'cancel closes the dialog');
  assert.strictEqual(CD4.Save.hasSave, true, 'cancel keeps the save');
  assert.strictEqual(CD4.state.unlocked, 2, 'cancel keeps progress');

  w4.tapCanvas(345, 494); // New Game again
  w4.tapCanvas(355, 312); // Erase
  assert.ok(!Object.prototype.hasOwnProperty.call(storage, CD.Save.KEY), 'erase removes the save file');
  assert.strictEqual(CD4.Save.hasSave, false);
  assert.strictEqual(CD4.state.unlocked, 1, 'unlocked reset to L1');
  assert.deepStrictEqual([...CD4.state.bestScores], [0, 0, 0]);
  assert.strictEqual(CD4.state.lifetimeBlades, 0);
  assert.deepStrictEqual([...CD4.state.unlockedSkins], ['classic']);
  assert.strictEqual(CD4.state.activeSkin, 'classic');
  assert.strictEqual(CD4.Audio.muted, false, 'mute reset too');
  assert.strictEqual(CD4.UI.muteBtn.textContent, '\u{1F50A}', 'icon back to 🔊');
  w4.frame50();
  assert.ok(w4.drawnText().some(t => t === 'TAP TO START'), 'menu is back to the fresh-start layout');
}

// ---- 7. corrupt save: graceful fresh start, no crash ----
{
  storage['cedarwood_save_v1'] = '{not json!!';
  const w5 = bootWorld();
  assert.strictEqual(w5.CD.Save.hasSave, false, 'corrupt save treated as absent');
  w5.frame50();
  assert.ok(w5.drawnText().some(t => t === 'TAP TO START'), 'menu renders fine with a corrupt save');

  storage['cedarwood_save_v1'] = JSON.stringify({ unlockedLevel: 99, bestScores: { 1: -5 }, lifetimeBlades: 'lots', skinsOwned: ['bogus'], activeSkin: 'bogus' });
  const w6 = bootWorld(); // nonsense values must be ignored field-by-field
  assert.strictEqual(w6.CD.Save.hasSave, true, 'object-shaped save still counts as a save');
  assert.strictEqual(w6.CD.state.unlocked, 3, 'unlockedLevel clamped to the last level (3)');
  assert.deepStrictEqual([...w6.CD.state.bestScores], [0, 0, 0], 'invalid best scores ignored');
  assert.strictEqual(w6.CD.state.lifetimeBlades, 0, 'non-number lifetime blades ignored');
  assert.deepStrictEqual([...w6.CD.state.unlockedSkins], ['classic'], 'unknown skins dropped, classic kept');
  assert.strictEqual(w6.CD.state.activeSkin, 'classic', 'bogus active skin falls back to classic');
}

console.log('PASS smoke13.js');
