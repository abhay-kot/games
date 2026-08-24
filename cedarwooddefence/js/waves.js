/* Cedarwood Defense — waves.js: WaveManager (Task 5)
 * States: idle (not started / level done) | between (countdown to next wave)
 *         | running (spawning from the schedule).
 * Spawns come from CD.WAVES[levelIndex]. Win/lose transitions land here so the
 * rules live in one place. No timers of its own — game.js calls Waves.update(dt)
 * every frame while the screen is 'playing'.
 */
(function () {
  'use strict';

  const S = { state: 'idle', waveIndex: 0, countdown: 0 };
  let groups = null; // active spawn groups with per-group progress
  let waveT = 0;     // seconds since the current wave started

  function levelIndex() { return (CD.map.level ? CD.map.level.id : 1) - 1; }
  function waves() { return CD.WAVES[levelIndex()] || []; }

  function refreshButton() {
    if (!CD.UI || !CD.UI.waveBtn) return;
    if (S.state !== 'between') { CD.UI.hideWave(); return; }
    const label = 'START WAVE ' + (S.waveIndex + 1);
    const sub = 'auto in ' + Math.max(0, Math.ceil(S.countdown)) + 's';
    if (CD.UI.waveLabel.textContent !== label) CD.UI.waveLabel.textContent = label;
    if (CD.UI.waveSub.textContent !== sub) CD.UI.waveSub.textContent = sub;
    CD.UI.showWave();
  }

  const Waves = (CD.Waves = {});

  // Called from game.js startLevel: ready, waiting on the wave-1 countdown.
  Waves.begin = function () {
    S.state = 'between';
    S.waveIndex = 0;
    S.countdown = CD.WAVE_UI.countdown;
    groups = null;
    waveT = 0;
    refreshButton();
  };

  // Player pressed Start Wave early (countdown > 0) or the countdown expired.
  Waves.startWave = function () {
    if (S.state !== 'between') return;
    const wave = waves()[S.waveIndex];
    if (!wave) { S.state = 'idle'; refreshButton(); return; } // misconfig guard
    if (S.countdown > 0) {
      CD.addBlades(CD.WAVE_UI.hurryBonus); // Task 11: hurry bonus counts toward lifetime ⚙️
      if (CD.UI && CD.UI.toast) CD.UI.toast('+' + CD.WAVE_UI.hurryBonus + ' \u2699\uFE0F hurry bonus!');
    }
    // School Bell Alarm (Task 8): wave 1 of the level spawns 1s slower if owned.
    const bell = (S.waveIndex === 0 && CD.Family && CD.Family.owns('bell')) ? 1 : 0;
    groups = wave.map(g => ({ type: g.type, count: g.count, gap: g.gap + bell, nextAt: g.delay + bell, spawned: 0 }));
    waveT = 0;
    S.state = 'running';
    CD.Audio.sfx('waveStart'); // Task 12: rising arpeggio
    refreshButton();
  };

  // Called every frame from game.js while the screen is 'playing'.
  Waves.update = function (dt) {
    if (S.state === 'between') {
      S.countdown -= dt;
      refreshButton();
      if (S.countdown <= 0) Waves.startWave();
      return;
    }
    if (S.state !== 'running') return;

    waveT += dt;
    let allSpawned = true;
    for (const g of groups) {
      while (g.spawned < g.count && waveT >= g.nextAt) {
        CD.state.enemies.push(new CD.Enemy(g.type));
        g.spawned++;
        g.nextAt += g.gap;
      }
      if (g.spawned < g.count) allSpawned = false;
    }

    // Wave done = spawn queue empty AND no enemies alive. Check both (plan 5.md).
    if (allSpawned && CD.state.enemies.length === 0) {
      if (S.waveIndex + 1 >= waves().length) {
        S.state = 'idle';
        CD.state.score += 10 * CD.state.lives; // victory bonus: 10 per life left
        // Task 9: record the best score and unlock the next level. Progress lives
        // in CD.state so Task 13 (save/load) can serialize it.
        const li = levelIndex();
        if (CD.state.score > (CD.state.bestScores[li] || 0)) CD.state.bestScores[li] = CD.state.score;
        const nextId = CD.LEVELS[li].id + 1;
        if (nextId <= CD.LEVELS.length && CD.state.unlocked < nextId) CD.state.unlocked = nextId;
        CD.Audio.sfx('victory'); // Task 12: ~2s jingle
        CD.Save.save(); // Task 13: persist best score + level unlock
        CD.state.screen = 'victory';
      } else {
        S.waveIndex++;
        S.countdown = CD.WAVE_UI.countdown;
        S.state = 'between';
        if (S.waveIndex + 1 >= 2 && CD.UI && CD.UI.toast) { // "Wave 2 incoming!" etc. (Task 6)
          CD.UI.toast('Wave ' + (S.waveIndex + 1) + ' incoming!');
        }
      }
      refreshButton();
    }
  };

  Waves.status = S; // live read-only view for UI + tests

  CD.WaveManager = Waves; // spec name (plan/5.md); CD.Waves is the historical namespace
})();
