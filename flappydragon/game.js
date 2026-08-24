(() => {
  'use strict';

  // ---------- DOM ----------
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const scoreDisplay = document.getElementById('score-display');
  const startScreen = document.getElementById('start-screen');
  const gameoverScreen = document.getElementById('gameover-screen');
  const finalScoreEl = document.getElementById('final-score');
  const bestScoreEl = document.getElementById('best-score');
  const newBestBadge = document.getElementById('new-best-badge');
  const startBtn = document.getElementById('start-btn');
  const restartBtn = document.getElementById('restart-btn');
  const startBestEl = document.getElementById('start-best');

  // ---------- Constants ----------
  const W = canvas.width;          // 400
  const H = canvas.height;         // 600
  const GROUND_H = 90;
  const SKY_H = H - GROUND_H;      // 510

  const GRAVITY = 0.45;
  const FLAP_VY = -7.8;
  const MAX_FALL = 11;
  const BIRD_X = 100;
  const BIRD_R = 13;

  const SPIKE_W = 68;
  const SPIKE_GAP = 155;
  const SPIKE_SPEED = 2.6;
  const SPIKE_SPACING = 210;
  const GAP_TOP_MIN = 70;
  const GAP_BOTTOM_MARGIN = 90;

  // ---------- State ----------
  let state = 'ready';             // ready | playing | dying | gameover
  let bird, spikes, score, groundOffset, cloudOffset, wingTime, flash, deathTimer, gameoverAt;
  let best = Number(localStorage.getItem('flappingbird-best') || 0);

  function reset() {
    bird = { y: SKY_H * 0.45, vy: 0, rot: 0, wingPhase: 0 };
    spikes = [];
    score = 0;
    groundOffset = 0;
    cloudOffset = 0;
    wingTime = 0;
    flash = 0;
    deathTimer = 0;
    gameoverAt = 0;
    scoreDisplay.textContent = '0';
    newBestBadge.classList.add('hidden');
  }

  // ---------- Audio (tiny WebAudio beeps, no assets) ----------
  let audioCtx = null;
  function beep(freq, dur, type = 'square', vol = 0.04, slideTo = null) {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const t0 = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + dur);
    } catch (_) { /* audio unavailable — ignore */ }
  }
  const sfx = {
    flap: () => beep(480, 0.09, 'square', 0.03, 720),
    score: () => { beep(880, 0.09, 'triangle', 0.05); setTimeout(() => beep(1318, 0.12, 'triangle', 0.05), 90); },
    hit: () => beep(170, 0.28, 'sawtooth', 0.06, 55),
  };

  // ---------- Pipes ----------
  function randomGapY() {
    const min = GAP_TOP_MIN;
    const max = SKY_H - SPIKE_GAP - GAP_BOTTOM_MARGIN;
    return min + Math.random() * (max - min);
  }

  function ensureSpikes() {
    if (spikes.length === 0) {
      spikes.push({ x: W + 60, gapY: randomGapY(), scored: false });
      return;
    }
    const last = spikes[spikes.length - 1];
    if (last.x <= W - SPIKE_SPACING) {
      spikes.push({ x: last.x + SPIKE_SPACING, gapY: randomGapY(), scored: false });
    }
  }

  // ---------- Game flow ----------
  function startGame() {
    reset();
    state = 'playing';
    startScreen.classList.add('hidden');
    gameoverScreen.classList.add('hidden');
    scoreDisplay.classList.remove('hidden');
  }

  function flap() {
    bird.vy = FLAP_VY;
    wingTime = 0;
    sfx.flap();
  }

  function die() {
    if (state !== 'playing') return;
    state = 'dying';
    flash = 1;
    deathTimer = 0;
    sfx.hit();
  }

  function showGameOver() {
    state = 'gameover';
    gameoverAt = performance.now();
    if (score > best) {
      best = score;
      localStorage.setItem('flappingbird-best', String(best));
      newBestBadge.classList.remove('hidden');
    }
    finalScoreEl.textContent = String(score);
    bestScoreEl.textContent = String(best);
    startBestEl.textContent = String(best);
    scoreDisplay.classList.add('hidden');
    gameoverScreen.classList.remove('hidden');
  }

  // ---------- Update ----------
  function update(dt) {
    cloudOffset += 0.3 * dt;
    wingTime += dt;
    const wingSpeed = state === 'ready' ? 0.25 : Math.max(0.18, 0.6 - wingTime * 0.012);
    bird.wingPhase += wingSpeed * dt;

    if (state === 'ready') {
      groundOffset = (groundOffset + SPIKE_SPEED * dt) % 48;
      bird.y = SKY_H * 0.45 + Math.sin(wingTime * 0.06) * 7;
      return;
    }

    // playing & dying: gravity + tilt
    bird.vy = Math.min(bird.vy + GRAVITY * dt, MAX_FALL);
    bird.y += bird.vy * dt;
    const target = bird.vy < 0 ? -0.35 : Math.min(1.45, (bird.vy / MAX_FALL) * 1.6);
    bird.rot += (target - bird.rot) * Math.min(1, 0.25 * dt);

    if (bird.y < BIRD_R) { bird.y = BIRD_R; bird.vy = Math.max(bird.vy, 0); }

    if (state === 'playing') {
      groundOffset = (groundOffset + SPIKE_SPEED * dt) % 48;
      for (const p of spikes) p.x -= SPIKE_SPEED * dt;
      while (spikes.length && spikes[0].x + SPIKE_W < -10) spikes.shift();
      ensureSpikes();

      for (const p of spikes) {
        if (!p.scored && p.x + SPIKE_W < BIRD_X - BIRD_R) {
          p.scored = true;
          score += 1;
          scoreDisplay.textContent = String(score);
          sfx.score();
        }
      }

      if (bird.y + BIRD_R >= SKY_H) {
        bird.y = SKY_H - BIRD_R;
        die();
      } else if (collidesWithSpikes()) {
        die();
      }
    } else if (state === 'dying') {
      if (bird.y + BIRD_R >= SKY_H) {
        bird.y = SKY_H - BIRD_R;
        bird.vy = 0;
        deathTimer += dt;
        if (deathTimer > 28) showGameOver();
      }
    }

    if (flash > 0) flash = Math.max(0, flash - 0.05 * dt);
  }

  function collidesWithSpikes() {
    for (const p of spikes) {
      if (circleRect(BIRD_X, bird.y, BIRD_R, p.x, 0, SPIKE_W, p.gapY)) return true;
      const bottomY = p.gapY + SPIKE_GAP;
      if (circleRect(BIRD_X, bird.y, BIRD_R, p.x, bottomY, SPIKE_W, SKY_H - bottomY)) return true;
    }
    return false;
  }

  function circleRect(cx, cy, r, rx, ry, rw, rh) {
    const nx = Math.max(rx, Math.min(cx, rx + rw));
    const ny = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy <= r * r;
  }

  // ---------- Responsive canvas ----------
  const container = document.getElementById('game-container');

  // Match the backing store to the displayed size (x devicePixelRatio) so the
  // game stays crisp at any window size; the game world itself is always W x H.
  function fitCanvas() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const pw = Math.round(rect.width * dpr);
    const ph = Math.round(rect.height * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    // keep HUD / menu fonts proportional to the game frame
    container.style.setProperty('--game-scale', (rect.width / W).toFixed(3));
  }

  new ResizeObserver(fitCanvas).observe(canvas);
  window.addEventListener('resize', fitCanvas);
  fitCanvas();

  // ---------- Drawing ----------
  function draw() {
    // map the fixed W x H world onto the full (retina-sharp) backing store
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    drawSky();
    drawSpikeField();
    drawGround();
    drawDragon();
    if (flash > 0) {
      ctx.fillStyle = 'rgba(255, 214, 170,' + flash.toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawSky() {
    // smoky volcanic sky
    const g = ctx.createLinearGradient(0, 0, 0, SKY_H);
    g.addColorStop(0, '#1b0a12');
    g.addColorStop(0.55, '#47181a');
    g.addColorStop(1, '#8a3416');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, SKY_H);

    // distant ember sun with glow halo
    ctx.fillStyle = 'rgba(255, 120, 40, 0.18)';
    ctx.beginPath();
    ctx.arc(W - 78, 96, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 150, 60, 0.85)';
    ctx.beginPath();
    ctx.arc(W - 78, 96, 34, 0, Math.PI * 2);
    ctx.fill();

    // volcano silhouettes on the horizon
    drawVolcano(60, 150, '#200d12');
    drawVolcano(250, 190, '#180a0e');
    drawVolcano(390, 120, '#240f13');

    // drifting smoke puffs (parallax)
    drawSmoke(cloudX(1.0, 50), 90, 1.0);
    drawSmoke(cloudX(0.7, 300), 180, 0.7);
    drawSmoke(cloudX(0.5, 620), 260, 0.85);

    // rising embers
    drawEmbers();
  }

  function drawVolcano(x, h, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - h * 0.9, SKY_H);
    ctx.lineTo(x - h * 0.18, SKY_H - h);
    ctx.lineTo(x + h * 0.18, SKY_H - h);
    ctx.lineTo(x + h * 0.9, SKY_H);
    ctx.closePath();
    ctx.fill();
    // glowing crater rim
    ctx.fillStyle = 'rgba(255, 110, 30, 0.5)';
    ctx.fillRect(x - h * 0.18, SKY_H - h, h * 0.36, 3);
  }

  function drawEmbers() {
    for (let i = 0; i < 14; i++) {
      const speedX = 0.5 + (i % 3) * 0.25;
      const speedY = 0.7 + (i % 4) * 0.3;
      const x = (((i * 97.3 - wingTime * speedX) % W) + W) % W;
      const y = (((i * 61.7 - wingTime * speedY) % SKY_H) + SKY_H) % SKY_H;
      const tw = 0.45 + 0.45 * Math.sin(wingTime * 0.08 + i * 2.1);
      ctx.fillStyle = 'rgba(255, ' + (130 + (i % 3) * 30) + ', 40, ' + tw.toFixed(2) + ')';
      ctx.fillRect(x, y, 2, 2);
    }
  }

  function cloudX(speed, phase) {
    const span = W + 240;
    return (((phase - cloudOffset * speed) % span) + span) % span - 120;
  }

  function drawSmoke(x, y, s) {
    ctx.fillStyle = 'rgba(70, 48, 52, 0.45)';
    ctx.beginPath();
    ctx.arc(x, y, 18 * s, 0, Math.PI * 2);
    ctx.arc(x + 20 * s, y - 10 * s, 22 * s, 0, Math.PI * 2);
    ctx.arc(x + 44 * s, y, 18 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSpikeField() {
    for (const p of spikes) {
      drawSpikeColumn(p.x, 0, p.gapY, 'top');
      const bottomY = p.gapY + SPIKE_GAP;
      drawSpikeColumn(p.x, bottomY, SKY_H - bottomY, 'bottom');
    }
  }

  function drawSpikeColumn(x, y, h, which) {
    if (h <= 0) return;

    // basalt body
    const grad = ctx.createLinearGradient(x, 0, x + SPIKE_W, 0);
    grad.addColorStop(0, '#241310');
    grad.addColorStop(0.4, '#4a2b20');
    grad.addColorStop(1, '#1c0e0b');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, SPIKE_W, h);

    // faint lava veins in the rock
    ctx.strokeStyle = 'rgba(255, 110, 30, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (which === 'top') {
      ctx.moveTo(x + SPIKE_W * 0.3, y + 6);
      ctx.lineTo(x + SPIKE_W * 0.3, y + h - 26);
      ctx.moveTo(x + SPIKE_W * 0.72, y + 14);
      ctx.lineTo(x + SPIKE_W * 0.72, y + h - 30);
    } else {
      ctx.moveTo(x + SPIKE_W * 0.3, y + h - 6);
      ctx.lineTo(x + SPIKE_W * 0.3, y + 26);
      ctx.moveTo(x + SPIKE_W * 0.72, y + h - 14);
      ctx.lineTo(x + SPIKE_W * 0.72, y + 30);
    }
    ctx.stroke();

    // molten spikes pointing into the gap; tips end exactly at the collision edge
    const spikeLen = Math.min(22, h);
    const baseY = which === 'top' ? y + h - spikeLen : y + spikeLen;
    const tipY = which === 'top' ? y + h : y;
    const sg = ctx.createLinearGradient(0, baseY, 0, tipY);
    sg.addColorStop(0, '#3a2118');
    sg.addColorStop(0.7, '#b34a1d');
    sg.addColorStop(1, '#ff8c2e');

    const n = 4;
    const sw = SPIKE_W / n;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const sx = x + i * sw;
      ctx.moveTo(sx, baseY);
      ctx.lineTo(sx + sw / 2, tipY);
      ctx.lineTo(sx + sw, baseY);
    }
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawGround() {
    // dark basalt
    ctx.fillStyle = '#2b1a14';
    ctx.fillRect(0, SKY_H, W, GROUND_H);

    // molten seam along the top edge (pulsing glow)
    const pulse = 0.75 + 0.25 * Math.sin(wingTime * 0.06);
    ctx.fillStyle = 'rgba(255, 120, 30, ' + (0.3 * pulse).toFixed(3) + ')';
    ctx.fillRect(0, SKY_H - 4, W, 8);
    ctx.fillStyle = '#ff7b24';
    ctx.fillRect(0, SKY_H, W, 5);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, SKY_H + 5, W, 3);

    // moving diagonal rock stripes
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, SKY_H + 8, W, GROUND_H - 8);
    ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    const period = 48;
    for (let x = -period * 2 - groundOffset; x < W + period; x += period) {
      ctx.beginPath();
      ctx.moveTo(x, SKY_H + 8);
      ctx.lineTo(x + 24, SKY_H + 8);
      ctx.lineTo(x + 24 - 14, H);
      ctx.lineTo(x - 14, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawDragon() {
    ctx.save();
    ctx.translate(BIRD_X, bird.y);
    ctx.rotate(bird.rot);

    const BODY = '#7a8aa0';   // slate basalt
    const ACCENT = '#3e4a5e'; // dark slate

    // tail (tapered stroke with a spade tip)
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, 3);
    ctx.quadraticCurveTo(-18, 9, -22, 3);
    ctx.stroke();
    ctx.fillStyle = ACCENT;
    ctx.beginPath();
    ctx.moveTo(-17, 2);
    ctx.lineTo(-22, -3);
    ctx.lineTo(-27, 2);
    ctx.lineTo(-22, 7);
    ctx.closePath();
    ctx.fill();

    // body
    ctx.fillStyle = BODY;
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, BIRD_R + 2, BIRD_R - 1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // molten belly (glowing core)
    ctx.fillStyle = 'rgba(255, 140, 60, 0.3)';
    ctx.beginPath();
    ctx.ellipse(1, 4, 12.5, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb25e';
    ctx.beginPath();
    ctx.ellipse(1, 4, 10, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // back spikes
    ctx.fillStyle = ACCENT;
    const spike = (x, y) => {
      ctx.beginPath();
      ctx.moveTo(x - 3, y + 2);
      ctx.lineTo(x, y - 5);
      ctx.lineTo(x + 3, y + 2);
      ctx.closePath();
      ctx.fill();
    };
    spike(-9, -9);
    spike(0, -11);
    spike(8, -9.5);

    // little feet
    ctx.fillStyle = ACCENT;
    ctx.beginPath();
    ctx.ellipse(-4, 10.5, 3.5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(5, 10.5, 3.5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // bat wing (flaps via wingPhase)
    const wingAngle = Math.sin(bird.wingPhase) * 0.9;
    ctx.save();
    ctx.translate(-2, -7);
    ctx.rotate(wingAngle);
    ctx.fillStyle = 'rgba(255, 145, 60, 0.85)';
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(2, 2);
    ctx.quadraticCurveTo(-6, -14, -20, -12);   // leading edge
    ctx.quadraticCurveTo(-17, -5, -13, -4);    // membrane scallop
    ctx.quadraticCurveTo(-9, 1, -3, 3);        // back to body
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // head
    ctx.fillStyle = BODY;
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(11, -4, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // snout + nostril
    ctx.fillStyle = BODY;
    ctx.beginPath();
    ctx.ellipse(17, -1, 5.5, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.arc(19.5, -2.5, 1, 0, Math.PI * 2);
    ctx.fill();

    // mouth line
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(14, 2.5);
    ctx.quadraticCurveTo(18, 4.5, 21.5, 1.5);
    ctx.stroke();

    // horns
    ctx.fillStyle = '#f2e3b3';
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(7, -9);
    ctx.quadraticCurveTo(4, -15, 6, -18);
    ctx.quadraticCurveTo(8, -14, 10, -10.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12, -10.5);
    ctx.quadraticCurveTo(12, -16, 15, -18);
    ctx.quadraticCurveTo(15, -13, 16.5, -9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // eye (amber iris with slit pupil)
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(12.5, -5.5, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    ctx.arc(13.5, -5.5, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b1b1b';
    ctx.beginPath();
    ctx.ellipse(14, -5.5, 0.9, 2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // ---------- Main loop (dt in 60fps-frame units) ----------
  let lastTime = performance.now();
  function frame(now) {
    const dt = Math.min((now - lastTime) / (1000 / 60), 3);
    lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // ---------- Input ----------
  function onAction(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (state === 'ready') startGame();
    else if (state === 'playing') flap();
    else if (state === 'gameover' && performance.now() - gameoverAt > 500) startGame();
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') onAction(e);
  });

  canvas.addEventListener('mousedown', onAction);
  canvas.addEventListener('touchstart', onAction, { passive: false });

  startScreen.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (state === 'ready') startGame();
  });

  gameoverScreen.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (state === 'gameover' && performance.now() - gameoverAt > 500) startGame();
  });

  startBtn.addEventListener('click', () => startGame());
  restartBtn.addEventListener('click', () => startGame());

  // ---------- Go ----------
  reset();
  startBestEl.textContent = String(best);
  requestAnimationFrame(frame);
})();
