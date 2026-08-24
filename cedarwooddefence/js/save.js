/* Cedarwood Defense — save.js: Task 13 — progress persistence (localStorage).
 * Key is versioned (cedarwood_save_v1) so future format changes can migrate.
 * Every localStorage access is wrapped in try/catch: iPad Safari private-browsing
 * mode can throw on any of getItem/setItem/removeItem.
 */
CD.Save = {
  KEY: 'cedarwood_save_v1',
  data: null,      // last parsed save (or null)
  hasSave: false,  // true once a valid save is known to exist

  // Read + parse the save. Returns the object or null (absent/corrupt).
  load() {
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(CD.Save.KEY);
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (!d || typeof d !== 'object' || Array.isArray(d)) return null; // corrupt: fresh start
      CD.Save.data = d;
      CD.Save.hasSave = true;
      return d;
    } catch (e) {
      CD.Save.data = null;
      CD.Save.hasSave = false;
      return null;
    }
  },

  // Snapshot the progress fields of CD.state into the save file.
  save() {
    const s = CD.state;
    if (!s) return;
    const best = {};
    for (let i = 0; i < s.bestScores.length; i++) {
      if (s.bestScores[i]) best[String(i + 1)] = s.bestScores[i]; // keyed by level id, per spec
    }
    CD.Save.data = {
      unlockedLevel: s.unlocked,
      bestScores: best,
      lifetimeBlades: s.lifetimeBlades,
      skinsOwned: s.unlockedSkins.slice(),
      activeSkin: s.activeSkin,
      muted: CD.Audio.muted
    };
    CD.Save.hasSave = true;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(CD.Save.KEY, JSON.stringify(CD.Save.data));
    } catch (e) { /* private browsing / full storage: play on without saving */ }
  },

  // Wipe the save (New Game).
  erase() {
    CD.Save.data = null;
    CD.Save.hasSave = false;
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(CD.Save.KEY);
    } catch (e) {}
  },

  // Boot-time: load the save and apply it to a fresh CD.state.
  // Called from game.js boot() BEFORE the first render; validates every field
  // so a hand-edited or half-written file can never crash the game.
  applyToState() {
    const d = CD.Save.load();
    if (!d) return;
    const s = CD.state;
    if (typeof d.unlockedLevel === 'number' && isFinite(d.unlockedLevel) && d.unlockedLevel >= 1) {
      s.unlocked = Math.min(Math.floor(d.unlockedLevel), CD.LEVELS.length);
    }
    if (d.bestScores && typeof d.bestScores === 'object') {
      for (let i = 0; i < s.bestScores.length; i++) {
        const v = d.bestScores[String(i + 1)];
        if (typeof v === 'number' && isFinite(v) && v > 0) s.bestScores[i] = Math.floor(v);
      }
    }
    if (typeof d.lifetimeBlades === 'number' && isFinite(d.lifetimeBlades) && d.lifetimeBlades >= 0) {
      s.lifetimeBlades = Math.floor(d.lifetimeBlades);
    }
    if (Array.isArray(d.skinsOwned)) {
      const valid = d.skinsOwned.filter(id => CD.SKINS.some(sk => sk.id === id));
      if (valid.indexOf('classic') < 0) valid.unshift('classic'); // classic is always owned
      s.unlockedSkins = valid;
    }
    if (typeof d.activeSkin === 'string' && s.unlockedSkins.indexOf(d.activeSkin) >= 0) {
      s.activeSkin = d.activeSkin;
    }
    if (typeof d.muted === 'boolean') CD.Audio.setMuted(d.muted);
  }
};
