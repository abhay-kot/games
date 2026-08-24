/* Cedarwood Defense — utils.js: math helpers */

// Clamp v into [lo, hi].
CD.clamp = function (v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
};

// Euclidean distance between two points.
CD.dist = function (x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return Math.sqrt(dx * dx + dy * dy);
};

// Linear interpolation: t=0 -> a, t=1 -> b.
CD.lerp = function (a, b, t) {
  return a + (b - a) * t;
};

// Random float in [lo, hi).
CD.rand = function (lo, hi) {
  return lo + Math.random() * (hi - lo);
};

// Task 11: credit blades that are genuinely EARNED (kill rewards, hurry bonus,
// Aihika's Blade Gift). Sell refunds return the player's own blades and do NOT
// count toward lifetimeBlades, so place/sell cycles can't farm skins.
CD.addBlades = function (n) {
  CD.state.blades += n;
  CD.state.lifetimeBlades += n;
};

// Task 11: resolve the active skin at render/fire time. Skins never mutate
// CD.TOWERS — this just reads CD.state.activeSkin (pitfall from plan 11.md).
CD.skinFor = function () {
  const id = (CD.state && CD.state.activeSkin) || 'classic';
  for (const s of CD.SKINS) if (s.id === id) return s;
  return CD.SKINS[0]; // classic
};
