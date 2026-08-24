/* Cedarwood Defense — audio.js: Task 12 — synthesized WebAudio SFX + ambient hum.
 * No external audio files (file:// rule): every sound is a short oscillator/noise
 * burst. ONE AudioContext, created/resumed only on the first user gesture (iPad
 * autoplay policy); until then every call is a silent no-op. Gains stay in the
 * ~0.05–0.16 range — quiet enough to ignore (plan 12.md).
 */
CD.Audio = {
  muted: false,      // session-only for now; Task 13 persists it
  ctx: null,         // lazily-created AudioContext (never one per sound)
  humOn: false,
  _humNodes: null,

  // Call from any user-gesture handler (ui.js + game.js do this on every tap).
  init() {
    if (!CD.Audio.ctx) {
      const AC = typeof AudioContext !== 'undefined' ? AudioContext
        : (typeof webkitAudioContext !== 'undefined' ? webkitAudioContext : null);
      if (!AC) return; // headless test sandbox: audio stays off, no errors
      try { CD.Audio.ctx = new AC(); } catch (e) { return; }
    }
    if (CD.Audio.ctx.state === 'suspended') {
      const r = CD.Audio.ctx.resume();
      if (r && r.catch) r.catch(function () {}); // ignore: sounds simply stay silent
    }
  },

  setMuted(b) {
    CD.Audio.muted = !!b;
    if (CD.Audio.muted) CD.Audio.stopHum(); // mute kills ALL sound instantly
  },

  sfx(name) {
    const A = CD.Audio;
    if (!A.ctx || A.muted || A.ctx.state !== 'running') return;
    switch (name) {
      case 'place': // thunk
        _tone({ freq: 95, freqEnd: 55, type: 'sine', vol: 0.16, dur: 0.14 });
        _noise({ dur: 0.05, vol: 0.06, f0: 300 });
        break;
      case 'hit': // short tick
        _noise({ dur: 0.04, vol: 0.05, f0: 1400 });
        break;
      case 'enemyDie': // pop
        _tone({ freq: 320, freqEnd: 70, type: 'sine', vol: 0.12, dur: 0.18 });
        _noise({ dur: 0.09, vol: 0.07, f0: 900, f1: 300 });
        break;
      case 'waveStart': // rising arpeggio
        [392, 494, 587, 784].forEach(function (f, i) { _tone({ freq: f, type: 'triangle', vol: 0.09, dur: 0.16, delay: i * 0.09 }); });
        break;
      case 'lifeLost': // low buzz
        _tone({ freq: 120, freqEnd: 70, type: 'sawtooth', vol: 0.13, dur: 0.4 });
        break;
      case 'upgrade': // chime
        _tone({ freq: 660, type: 'sine', vol: 0.1, dur: 0.18 });
        _tone({ freq: 990, type: 'sine', vol: 0.1, dur: 0.28, delay: 0.12 });
        break;
      case 'cardPlay': // whoosh
        _noise({ dur: 0.28, vol: 0.09, f0: 400, f1: 1600 });
        break;
      case 'victory': // ~2s jingle: rising arpeggio into a held chord
        [523, 659, 784, 1047].forEach(function (f, i) { _tone({ freq: f, type: 'triangle', vol: 0.11, dur: 0.22, delay: i * 0.16 }); });
        [1047, 1319, 1568].forEach(function (f) { _tone({ freq: f, type: 'sine', vol: 0.08, dur: 0.9, delay: 0.68 }); });
        break;
      case 'gameover': // descending
        [392, 311, 247, 185].forEach(function (f, i) { _tone({ freq: f, type: 'sine', vol: 0.11, dur: 0.3, delay: i * 0.18 }); });
        break;
      default: // shoot_<towerId>: short blip, different pitch per tower type
        const base = { bayblade: 980, rook: 240, queen: 660, knight: 470, bishop: 560, shuttlecock: 820 }[String(name).slice(6)] || 700;
        _tone({ freq: base, freqEnd: base * 1.35, type: 'square', vol: 0.05, dur: 0.07 });
    }
  },

  // Very quiet fluorescent hum (backrooms ambience): two sines at ~50/100Hz.
  // L2/L3 run slightly detuned/darker. Only ever ON during an active run —
  // game.js frame() syncs this to the screen every frame.
  startHum(levelId) {
    const ctx = CD.Audio.ctx;
    if (!ctx || ctx.state !== 'running' || CD.Audio.muted || CD.Audio.humOn) return;
    const freqs = ({ 1: [50, 100], 2: [47, 96], 3: [52, 98] })[levelId] || [50, 100];
    const nodes = { gain: ctx.createGain(), oscs: [] };
    nodes.gain.gain.setValueAtTime(0.016, ctx.currentTime); // ~-36dB per osc
    nodes.gain.connect(ctx.destination);
    for (const f of freqs) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, ctx.currentTime);
      o.connect(nodes.gain);
      o.start();
      nodes.oscs.push(o);
    }
    CD.Audio._humNodes = nodes;
    CD.Audio.humOn = true;
  },

  stopHum() {
    const n = CD.Audio._humNodes;
    if (!n) return;
    try {
      const t = CD.Audio.ctx.currentTime;
      n.gain.gain.setTargetAtTime(0.0001, t, 0.05); // ~150ms fade-out, no click
      for (const o of n.oscs) o.stop(t + 0.3);
    } catch (e) { /* already stopped */ }
    CD.Audio._humNodes = null;
    CD.Audio.humOn = false;
  }
};

// plan 12.md spells the API as lowercase `CD.audio` — alias it.
CD.audio = CD.Audio;

/* ---------------- internal synth helpers (module-private) ---------------- */

function _env(g, t0, vol, dur) {
  // Near-instant attack + exponential decay: no clicks, no clipping.
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
}

function _tone(opts) {
  const ctx = CD.Audio.ctx;
  if (!ctx || CD.Audio.muted || ctx.state !== 'running') return;
  const t0 = ctx.currentTime + (opts.delay || 0);
  const dur = opts.dur || 0.1;
  const osc = ctx.createOscillator();
  osc.type = opts.type || 'sine';
  osc.frequency.setValueAtTime(opts.freq, t0);
  if (opts.freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.freqEnd), t0 + dur);
  const g = ctx.createGain();
  _env(g, t0, opts.vol == null ? 0.1 : opts.vol, dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function _noise(opts) {
  const ctx = CD.Audio.ctx;
  if (!ctx || CD.Audio.muted || ctx.state !== 'running') return;
  const t0 = ctx.currentTime + (opts.delay || 0);
  const dur = opts.dur || 0.1;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.setValueAtTime(opts.f0 || 800, t0);
  if (opts.f1) f.frequency.exponentialRampToValueAtTime(opts.f1, t0 + dur);
  const g = ctx.createGain();
  _env(g, t0, opts.vol == null ? 0.08 : opts.vol, dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t0);
}
