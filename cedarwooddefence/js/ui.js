/* Cedarwood Defense — ui.js: HUD, build panel, tower info, pause/speed (Tasks 4-6)
 * DOM-based so it works with the real page and the headless fake DOM alike.
 * Loads before game.js: no CD.state access at load time — state is only read
 * inside functions called after boot. Timers are driven by CD.UI.tick(dt) from
 * the game loop (no setTimeout: sandbox-friendly).
 */
(function () {
  'use strict';

  const UI = (CD.UI = {});
  UI.buttons = {};      // tower id -> picker button element (tap-a-cell flow, Task 4)
  UI.panelButtons = {}; // tower id -> build panel button element (always visible, Task 6)
  UI.onPick = null;       // game.js: (towerId) => void — place on the selected cell
  UI.onPanelPick = null;  // game.js: (towerId) => void — select/deselect a tower type
  UI.onSell = null;       // game.js: () => void (sells CD.state.selTower)
  UI.onUpgrade = null;    // game.js: () => void (upgrades CD.state.selTower, Task 7)
  UI.onWaveStart = null;  // game.js: () => void (starts the waiting wave early)
  UI.onWorkshopBuy = null; // game.js: (upgradeId) => void — Dad's Workshop (Task 8)
  UI.onMom = null;        // game.js: () => void — Mom's Care heal (Task 8)
  UI.onSister = null;     // game.js: () => void — open Aihika's card choice (Task 8)
  UI.onCard = null;       // game.js: (cardId) => void — apply the picked card (Task 8)
  UI.onPause = null;      // game.js: () => void (toggle pause)
  UI.onResume = null;     // game.js: () => void (unpause from the overlay)
  UI.onMenu = null;       // game.js: () => void (menu from the pause overlay)
  UI.onSpeed = null;      // game.js: () => void (toggle 1x/2x)

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) String(cls).split(/\s+/).forEach(c => c && n.classList.add(c));
    if (text != null) n.textContent = text;
    return n;
  }

  UI.init = function () {
    const hudTop = document.getElementById('hud-top');
    const hudBottom = document.getElementById('hud-bottom');
    const stage = document.getElementById('stage');
    UI.hudTopEl = hudTop;
    UI.hudBottomEl = hudBottom;

    // --- top bar (Task 6): left stats · right score + [Pause] [1x/2x] ---
    const stats = el('div', 'hud-stats');
    UI.bladesEl = el('span', 'hud-chip hud-blades', '\u2699\uFE0F 0');
    UI.livesEl = el('span', 'hud-chip hud-lives', '\u2764\uFE0F 0');
    UI.waveEl = el('span', 'hud-chip hud-wave', '\uD83C\uDF0A Wave -/-');
    stats.appendChild(UI.bladesEl);
    stats.appendChild(UI.livesEl);
    stats.appendChild(UI.waveEl);
    const right = el('div', 'hud-right');
    UI.scoreEl = el('span', 'hud-chip hud-score', '\u2B50 0');
    // Mom's Care (Task 8): once per level, +2 lives. Name appears in the toast.
    UI.momBtn = el('button', 'hud-btn mom-btn', '\u2764\uFE0F ' + CD.FAMILY.mom.label);
    UI.momBtn.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      if (UI.onMom) UI.onMom();
    });
    // Aihika's Surprise (Task 8): once per level, opens the 3-card choice.
    UI.sisterBtn = el('button', 'hud-btn sister-btn', '\u{1F4A5} ' + CD.FAMILY.sister.name);
    UI.sisterBtn.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      if (UI.onSister) UI.onSister();
    });
    right.appendChild(UI.momBtn);
    right.appendChild(UI.sisterBtn);
    const pauseBtn = el('button', 'hud-btn pause-btn', '\u23F8 Pause');
    pauseBtn.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      if (UI.onPause) UI.onPause();
    });
    const speedBtn = el('button', 'hud-btn speed-btn', '\u23E9 1x');
    speedBtn.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      if (UI.onSpeed) UI.onSpeed();
    });
    // Mute (Task 12): top-right HUD, 🔊/🔇. Session-only state until Task 13.
    const muteBtn = el('button', 'hud-btn mute-btn', '\u{1F50A}');
    muteBtn.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      CD.Audio.init(); // this tap may be the iOS unlock gesture
      CD.Audio.setMuted(!CD.Audio.muted);
      muteBtn.textContent = CD.Audio.muted ? '\u{1F507}' : '\u{1F50A}';
      CD.Save.save(); // Task 13: persist the mute setting
    });
    // Task 14: "?" help button — toggles the keyboard-shortcut overlay.
    const helpBtn = el('button', 'hud-btn help-btn', '?');
    const helpEl = el('div', 'help-overlay');
    helpEl.appendChild(el('div', 'help-title', '\u2328\uFE0F Keyboard shortcuts'));
    const HELP_ROWS = [
      ['1\u20136', 'Select tower type'],
      ['U', 'Upgrade selected tower'],
      ['S', 'Sell selected tower'],
      ['Space', 'Start wave / Resume'],
      ['P', 'Pause'],
      ['M', 'Mute'],
      ['?', 'Toggle this panel']
    ];
    for (const row of HELP_ROWS) {
      const r = el('div', 'help-row');
      r.appendChild(el('span', 'help-key', row[0]));
      r.appendChild(el('span', 'help-desc', row[1]));
      helpEl.appendChild(r);
    }
    const helpClose = el('button', 'hud-btn help-close', '\u2715 Close');
    stage.appendChild(helpEl);
    function toggleHelp() { helpEl.classList.toggle('show'); }
    helpBtn.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      toggleHelp();
    });
    helpClose.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      toggleHelp();
    });
    helpEl.appendChild(helpClose);
    right.appendChild(UI.scoreEl);
    right.appendChild(pauseBtn);
    right.appendChild(speedBtn);
    right.appendChild(muteBtn);
    right.appendChild(helpBtn);
    hudTop.appendChild(stats);
    hudTop.appendChild(right);
    UI.speedBtn = speedBtn;
    UI.muteBtn = muteBtn;
    UI.helpBtn = helpBtn;
    UI.helpEl = helpEl;
    UI.toggleHelp = toggleHelp;

    // Task 12: unlock the AudioContext on the first tap anywhere (iOS autoplay
    // rule). Guarded so headless sandboxes without document.addEventListener skip it.
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('pointerdown', function () { CD.Audio.init(); });

      // Task 14: keyboard shortcuts for his iPad keyboard. Every action reuses the
      // exact same guarded handlers as the touch buttons, so no second code path.
      document.addEventListener('keydown', function (ev) {
        const k = ev.key;
        if (k >= '1' && k <= '6') {
          const id = Object.keys(CD.TOWERS)[parseInt(k, 10) - 1];
          if (id && UI.onPanelPick) UI.onPanelPick(id);
        } else if (k === 'u' || k === 'U') {
          if (CD.state.selTower && UI.onUpgrade) UI.onUpgrade();
        } else if (k === 's' || k === 'S') {
          if (CD.state.selTower && UI.onSell) UI.onSell();
        } else if (k === ' ') {
          ev.preventDefault(); // stop the page scrolling
          if (CD.state.paused) { if (UI.onResume) UI.onResume(); }
          else if (CD.Waves.status.state === 'between' && UI.onWaveStart) UI.onWaveStart();
        } else if (k === 'p' || k === 'P') {
          if (UI.onPause) UI.onPause();
        } else if (k === 'm' || k === 'M') {
          CD.Audio.init();
          CD.Audio.setMuted(!CD.Audio.muted);
          muteBtn.textContent = CD.Audio.muted ? '\u{1F507}' : '\u{1F50A}';
          CD.Save.save(); // Task 13: persist the mute setting
        } else if (k === '?') {
          toggleHelp();
        }
      });
    }

    // --- build panel (Task 6): bottom-left, always visible while playing ---
    const panel = el('div', 'build-panel');
    for (const id of Object.keys(CD.TOWERS)) {
      const def = CD.TOWERS[id];
      const btn = el('button', 'tower-btn');
      btn.appendChild(el('span', 'tb-emoji', def.emoji));
      btn.appendChild(el('span', 'tb-name', def.name));
      btn.appendChild(el('span', 'tb-cost', def.cost + ' \u2699\uFE0F'));
      btn.addEventListener('pointerdown', function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        if (UI.onPanelPick) UI.onPanelPick(id);
      });
      panel.appendChild(btn);
      UI.panelButtons[id] = btn;
    }
    hudBottom.appendChild(panel);
    UI.buildPanel = panel;

    // --- build picker (Task 4): bottom-center, opens when tapping a cell ---
    const picker = el('div', 'build-picker');
    for (const id of Object.keys(CD.TOWERS)) {
      const def = CD.TOWERS[id];
      const btn = el('button', 'tower-btn');
      btn.appendChild(el('span', 'tb-emoji', def.emoji));
      btn.appendChild(el('span', 'tb-name', def.name));
      btn.appendChild(el('span', 'tb-cost', def.cost + ' \u2699\uFE0F'));
      btn.addEventListener('pointerdown', function (ev) {
        ev.preventDefault(); ev.stopPropagation(); // don't let the canvas tap handler cancel it
        if (UI.onPick) UI.onPick(id);
      });
      picker.appendChild(btn);
      UI.buttons[id] = btn;
    }
    hudBottom.appendChild(picker);
    UI.pickerEl = picker;

    // --- tower info panel (Task 6, replaces the Task 4 sell panel):
    //     name + level, live stats, [Upgrade placeholder — Task 7] [SELL] ---
    const sell = el('div', 'sell-panel');
    UI.sellLabel = el('div', 'tower-info-name');
    UI.sellStats = el('div', 'tower-info-stats');
    const actions = el('div', 'tower-info-actions');
    const upBtn = el('button', 'upgrade-btn', '\u2B06 Upgrade'); // Task 7: cost + science name, or MAX
    upBtn.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      if (UI.onUpgrade) UI.onUpgrade();
    });
    UI.upgradeBtn = upBtn;
    const sellBtn = el('button', 'sell-btn');
    UI.sellCost = el('span', 'sell-cost');
    sellBtn.appendChild(UI.sellCost);
    sellBtn.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      if (UI.onSell) UI.onSell();
    });
    actions.appendChild(upBtn);
    actions.appendChild(sellBtn);
    sell.appendChild(UI.sellLabel);
    sell.appendChild(UI.sellStats);
    sell.appendChild(actions);
    hudBottom.appendChild(sell);
    UI.sellEl = sell;

    // --- Start Wave button (Task 5): big, bottom-right, countdown inside ---
    const waveBtn = el('button', 'wave-btn');
    UI.waveLabel = el('div', 'wave-label', 'START WAVE 1');
    UI.waveSub = el('div', 'wave-sub', '');
    waveBtn.appendChild(UI.waveLabel);
    waveBtn.appendChild(UI.waveSub);
    waveBtn.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); ev.stopPropagation(); // don't let the canvas tap handler cancel it
      if (UI.onWaveStart) UI.onWaveStart();
    });
    hudBottom.appendChild(waveBtn);
    UI.waveBtn = waveBtn;

    // --- Dad's Workshop panel (Task 8): opens from the map tile, bottom-center ---
    const ws = el('div', 'workshop-panel');
    UI.workshopTitle = el('div', 'workshop-title', '\u{1F6E0}\uFE0F ' + CD.FAMILY.dad.title + ' \u00B7 ' + CD.FAMILY.dad.name);
    UI.workshopLine = el('div', 'workshop-line', CD.FAMILY.dad.line);
    ws.appendChild(UI.workshopTitle);
    ws.appendChild(UI.workshopLine);
    UI.workshopItems = {}; // upgrade id -> {btn, costEl}
    for (const up of CD.FAMILY.dad.upgrades) {
      const b = el('button', 'workshop-item');
      b.appendChild(el('span', 'wi-name', up.name));
      b.appendChild(el('span', 'wi-desc', up.desc));
      const cost = el('span', 'wi-cost', up.cost + ' \u2699\uFE0F');
      b.appendChild(cost);
      b.addEventListener('pointerdown', function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        if (UI.onWorkshopBuy) UI.onWorkshopBuy(up.id);
      });
      ws.appendChild(b);
      UI.workshopItems[up.id] = { btn: b, costEl: cost };
    }
    hudBottom.appendChild(ws);
    UI.workshopEl = ws;

    // --- Aihika's Surprise card choice (Task 8): overlay with three big cards ---
    const cards = el('div', 'card-overlay');
    cards.appendChild(el('div', 'card-title', '\u{1F4A5} ' + CD.FAMILY.sister.title));
    cards.appendChild(el('div', 'card-sub', 'Pick one, Abhay!'));
    const picks = el('div', 'card-picks');
    UI.cardButtons = {}; // card id -> button
    for (const c of CD.FAMILY.sister.cards) {
      const b = el('button', 'card-pick');
      b.appendChild(el('span', 'cp-emoji', c.emoji));
      b.appendChild(el('span', 'cp-name', c.name));
      b.appendChild(el('span', 'cp-desc', c.desc));
      b.addEventListener('pointerdown', function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        if (UI.onCard) UI.onCard(c.id);
      });
      picks.appendChild(b);
      UI.cardButtons[c.id] = b;
    }
    cards.appendChild(picks);
    stage.appendChild(cards);
    UI.cardsEl = cards;

    // --- toast (pointer-events: none in CSS, never blocks the board) ---
    const toast = el('div', 'toast');
    stage.appendChild(toast);
    UI.toastEl = toast;
    UI.toastT = 0;

    // --- pause overlay (Task 6): covers the stage, Resume / Menu ---
    const pauseOv = el('div', 'pause-overlay');
    pauseOv.appendChild(el('div', 'pause-title', 'PAUSED'));
    const resumeBtn = el('button', 'pause-btn-resume', '\u25B6 Resume');
    resumeBtn.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      if (UI.onResume) UI.onResume();
    });
    const menuBtn = el('button', 'pause-btn-menu', 'Menu');
    menuBtn.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      if (UI.onMenu) UI.onMenu();
    });
    pauseOv.appendChild(resumeBtn);
    pauseOv.appendChild(menuBtn);
    stage.appendChild(pauseOv);
    UI.pauseEl = pauseOv;

    UI._hudCache = {}; // last-written HUD strings: only touch the DOM on change
  };

  /* ---------------- visibility ---------------- */

  UI.showPicker = function () { UI.pickerEl.classList.add('show'); };
  UI.hidePicker = function () { UI.pickerEl.classList.remove('show'); };

  // Live stats row for the info panel, formatted per tower kind (Task 7).
  function fmt(n) { return String(Math.round(n * 100) / 100); }
  function towerStatsText(tower) {
    const st = tower.stats();
    if (tower.def.kind === 'aoe') return fmt(st.dps) + ' dps \u00B7 radius ' + fmt(st.radius);
    if (tower.def.kind === 'beam') return st.dmg + ' dmg every ' + fmt(st.interval) + 's \u00B7 row+col';
    return 'dmg ' + st.dmg + ' \u00B7 range ' + fmt(st.range) + ' \u00B7 rate ' + fmt(st.rate) + '/s';
  }

  UI.showSell = function (tower) {
    const def = tower.def;
    UI.sellLabel.textContent = def.emoji + ' ' + def.name + ' \u00B7 Lv ' + tower.level;
    UI.sellStats.textContent = towerStatsText(tower);
    refreshUpgradeBtn(tower);
    UI.sellCost.textContent = 'SELL +' + tower.sellValue() + ' \u2699\uFE0F';
    UI.sellEl.classList.add('show');
  };
  function refreshUpgradeBtn(tower) {
    const cost = tower.upgradeCost();
    if (cost == null) {
      UI.upgradeBtn.textContent = 'MAX';
      UI.upgradeBtn.classList.add('disabled');
    } else {
      UI.upgradeBtn.textContent = '\u2B06 ' + tower.nextScienceName() + ' \u2014 ' + cost + ' \u2699\uFE0F';
      UI.upgradeBtn.classList.remove('disabled');
    }
  }
  UI.hideSell = function () { UI.sellEl.classList.remove('show'); };

  // Start Wave button visibility (Task 5); waves.js drives the labels.
  UI.showWave = function () { UI.waveBtn.classList.add('show'); };
  UI.hideWave = function () { UI.waveBtn.classList.remove('show'); };

  UI.showPause = function () { UI.pauseEl.classList.add('show'); };
  UI.hidePause = function () { UI.pauseEl.classList.remove('show'); };

  // Task 8: Dad's Workshop panel + Aihika's card overlay + used-state buttons.
  UI.showWorkshop = function () { UI.workshopEl.classList.add('show'); };
  UI.hideWorkshop = function () { UI.workshopEl.classList.remove('show'); };
  // Re-render owned (✓) vs buyable state after a purchase.
  UI.refreshWorkshop = function () {
    for (const id of Object.keys(UI.workshopItems)) {
      const up = CD.FAMILY.dad.upgrades.find(u => u.id === id);
      const it = UI.workshopItems[id];
      if (CD.Family.owns(id)) {
        it.costEl.textContent = '\u2713';
        it.btn.classList.add('owned');
      } else {
        it.costEl.textContent = up.cost + ' \u2699\uFE0F';
        it.btn.classList.remove('owned');
      }
    }
  };
  UI.showCards = function () { UI.cardsEl.classList.add('show'); };
  UI.hideCards = function () { UI.cardsEl.classList.remove('show'); };
  UI.setMomUsed = function (used) {
    UI.momBtn.textContent = used ? '\u2764\uFE0F Used \u2713' : '\u2764\uFE0F ' + CD.FAMILY.mom.label;
    UI.momBtn.classList.toggle('disabled', used);
  };
  UI.setSisterUsed = function (used) {
    UI.sisterBtn.textContent = used ? '\u{1F4A5} Used \u2713' : '\u{1F4A5} ' + CD.FAMILY.sister.name;
    UI.sisterBtn.classList.toggle('disabled', used);
  };

  // Whole HUD (top bar + bottom panels) only makes sense on the board screens.
  UI.setHudVisible = function (on) {
    UI.hudTopEl.classList.toggle('hud-hidden', !on);
    UI.hudBottomEl.classList.toggle('hud-hidden', !on);
  };

  // Build-panel selection highlight (Task 6 flow: pick a type, then tap a cell).
  UI.setSelected = function (id) {
    for (const k of Object.keys(UI.panelButtons)) {
      UI.panelButtons[k].classList.toggle('selected', k === id);
    }
  };

  UI.setSpeedLabel = function (x) { UI.speedBtn.textContent = '\u23E9 ' + x + 'x'; };

  /* ---------------- feedback ---------------- */

  UI.toast = function (msg) {
    UI.toastEl.textContent = msg;
    UI.toastEl.classList.add('show');
    UI.toastT = 1.4; // seconds; tick(dt) counts it down
  };

  // Top-bar values, written only when they change (plan 6.md: keep updates cheap).
  UI.refreshHud = function () {
    const s = CD.state;
    set(UI.bladesEl, 'b', '\u2699\uFE0F ' + s.blades);
    set(UI.livesEl, 'l', '\u2764\uFE0F ' + s.lives);
    // Task 9: the wave total depends on the active level (5 on L1, 6 on L2/L3).
    const li = (CD.map.level ? CD.map.level.id : 1) - 1;
    const total = (CD.WAVES[li] || []).length;
    const cur = Math.min(CD.Waves.status.waveIndex + 1, total);
    set(UI.waveEl, 'w', '\uD83C\uDF0A Wave ' + cur + '/' + total);
    set(UI.scoreEl, 's', '\u2B50 ' + s.score);
  };
  function set(node, key, text) {
    if (UI._hudCache[key] !== text) { UI._hudCache[key] = text; node.textContent = text; }
  }

  // Called every frame from the game loop: toast lifetime + affordability dimming.
  UI.tick = function (dt) {
    if (UI.toastT > 0) {
      UI.toastT -= dt;
      if (UI.toastT <= 0) UI.toastEl.classList.remove('show');
    }
    const blades = CD.state.blades;
    for (const id of Object.keys(CD.TOWERS)) {
      const dim = CD.TOWERS[id].cost > blades;
      UI.buttons[id].classList.toggle('dimmed', dim);
      UI.panelButtons[id].classList.toggle('dimmed', dim);
    }
    // Upgrade button dims when the open tower can't afford its next level (Task 7).
    if (UI.sellEl.classList.contains('show') && CD.state.selTower) {
      const cost = CD.state.selTower.upgradeCost();
      UI.upgradeBtn.classList.toggle('dimmed', cost != null && cost > blades);
    }
    // Workshop items dim when unaffordable (Task 8); owned items never dim.
    if (UI.workshopEl && UI.workshopEl.classList.contains('show')) {
      for (const id of Object.keys(UI.workshopItems)) {
        const up = CD.FAMILY.dad.upgrades.find(u => u.id === id);
        const dim = !CD.Family.owns(id) && up.cost > blades;
        UI.workshopItems[id].btn.classList.toggle('dimmed', dim);
      }
    }
  };
})();
