"use strict";

/* ================= Constants ================= */
const COLS = 10;
const ROWS = 20;
const CELL = 30; // board cell size in px

const DAS_DELAY = 160; // ms before held arrow auto-repeats
const ARR = 40; // auto-repeat rate (ms)
const SOFT_DROP_RATE = 40; // ms per soft-drop step while held
const LOCK_DELAY = 500; // ms a grounded piece waits before locking
const MAX_LOCK_RESETS = 15; // max move/rotate lock-delay resets
const CLEAR_ANIM_MS = 260; // line-clear flash duration

const SHAPES = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
};

const COLORS = {
  I: "#45d6e0",
  J: "#5c7cf0",
  L: "#f59e42",
  O: "#f5d33f",
  S: "#5fd66b",
  T: "#b06ef5",
  Z: "#f05c5c",
};

// SRS wall-kick tables. Offsets are [dx, dy] with +dy meaning UP;
// converted to grid coordinates (y-down) at apply time.
const KICKS_JLSTZ = {
  "0>1": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  "1>0": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  "1>2": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  "2>1": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  "2>3": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  "3>2": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  "3>0": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  "0>3": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
};

const KICKS_I = {
  "0>1": [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  "1>0": [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  "1>2": [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  "2>1": [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  "2>3": [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  "3>2": [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  "3>0": [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  "0>3": [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};

/* ================= DOM ================= */
const boardCanvas = document.getElementById("board");
const bctx = boardCanvas.getContext("2d");
const nextCanvas = document.getElementById("next");
const nctx = nextCanvas.getContext("2d");
const holdCanvas = document.getElementById("hold");
const hctx = holdCanvas.getContext("2d");
const scoreEl = document.getElementById("score");
const linesEl = document.getElementById("lines");
const levelEl = document.getElementById("level");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlay-title");
const overlayText = document.getElementById("overlay-text");
const startBtn = document.getElementById("start-btn");

/* ================= State ================= */
let grid; // ROWS x COLS, null or piece type letter
let current = null; // { type, matrix, rot, x, y }
let holdType = null;
let canHold = true;
let bag = [];
let queue = []; // upcoming piece types (kept at 3)
let score = 0;
let lines = 0;
let level = 1;
let state = "menu"; // menu | playing | paused | over
let gravityAccum = 0;
let lockTimer = 0;
let lockResets = 0;
let clearing = null; // { rows: number[], timer: number }

// input tracking
const held = { left: false, right: false, down: false };
const das = {
  left: { t: 0, arr: 0 },
  right: { t: 0, arr: 0 },
  soft: { t: 0 },
};

/* ================= Piece / bag logic ================= */
function refillBag() {
  const types = Object.keys(SHAPES);
  for (let i = types.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [types[i], types[j]] = [types[j], types[i]];
  }
  bag.push(...types);
}

function ensureQueue() {
  while (queue.length < 3) {
    if (bag.length === 0) refillBag();
    queue.push(bag.shift());
  }
}

function spawnPiece(type) {
  const matrix = SHAPES[type].map((row) => [...row]);
  const p = {
    type,
    matrix,
    rot: 0,
    x: Math.floor((COLS - matrix.length) / 2),
    y: 0,
  };
  if (collides(p.matrix, p.x, p.y)) return null; // blocked spawn
  return p;
}

function spawnNext() {
  ensureQueue();
  const type = queue.shift();
  ensureQueue();
  current = spawnPiece(type);
  gravityAccum = 0;
  lockTimer = 0;
  lockResets = 0;
  if (!current) gameOver();
  drawNext();
}

/* ================= Collision / movement ================= */
function collides(matrix, px, py) {
  for (let y = 0; y < matrix.length; y++) {
    for (let x = 0; x < matrix[y].length; x++) {
      if (!matrix[y][x]) continue;
      const gx = px + x;
      const gy = py + y;
      if (gx < 0 || gx >= COLS || gy >= ROWS) return true;
      if (gy >= 0 && grid[gy][gx]) return true;
    }
  }
  return false;
}

function canMove(dx, dy) {
  return !!current && !collides(current.matrix, current.x + dx, current.y + dy);
}

function applyMove(dx, dy) {
  current.x += dx;
  current.y += dy;
  // Successful move while grounded: reset lock delay (capped).
  if (!canMove(0, 1) && lockResets < MAX_LOCK_RESETS) {
    lockTimer = 0;
    lockResets++;
  }
}

function moveH(dir) {
  if (canMove(dir, 0)) applyMove(dir, 0);
}

function rotateMatrix(m, dir) {
  const N = m.length;
  const out = Array.from({ length: N }, () => Array(N).fill(0));
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (dir > 0) out[x][N - 1 - y] = m[y][x]; // clockwise
      else out[N - 1 - x][y] = m[y][x]; // counter-clockwise
    }
  }
  return out;
}

function tryRotate(dir) {
  if (!current || current.type === "O") return; // O is symmetric
  const from = current.rot;
  const to = (from + dir + 4) % 4;
  const rotated = rotateMatrix(current.matrix, dir);
  const table = current.type === "I" ? KICKS_I : KICKS_JLSTZ;
  for (const [dx, dy] of table[`${from}>${to}`]) {
    const nx = current.x + dx;
    const ny = current.y - dy; // SRS uses y-up; grid is y-down
    if (!collides(rotated, nx, ny)) {
      current.matrix = rotated;
      current.rot = to;
      current.x = nx;
      current.y = ny;
      if (!canMove(0, 1) && lockResets < MAX_LOCK_RESETS) {
        lockTimer = 0;
        lockResets++;
      }
      return;
    }
  }
}

function ghostY() {
  let y = current.y;
  while (!collides(current.matrix, current.x, y + 1)) y++;
  return y;
}

/* ================= Scoring / locking ================= */
const LINE_SCORES = [0, 100, 300, 500, 800];

function dropInterval() {
  // Guideline gravity curve: ~1s at level 1, faster each level.
  return Math.pow(0.8 - (level - 1) * 0.007, level - 1) * 1000;
}

function lockPiece() {
  const p = current;
  let topOut = false;
  p.matrix.forEach((row, y) =>
    row.forEach((v, x) => {
      if (!v) return;
      const gy = p.y + y;
      const gx = p.x + x;
      if (gy < 0) {
        topOut = true;
        return;
      }
      grid[gy][gx] = p.type;
    })
  );

  current = null;
  canHold = true;
  gravityAccum = 0;
  lockTimer = 0;
  lockResets = 0;

  if (topOut) {
    gameOver();
    return;
  }

  const full = [];
  for (let y = 0; y < ROWS; y++) {
    if (grid[y].every((c) => c)) full.push(y);
  }

  score += LINE_SCORES[full.length] * level;
  if (full.length > 0) {
    lines += full.length;
    level = Math.floor(lines / 10) + 1;
    clearing = { rows: full, timer: CLEAR_ANIM_MS };
  } else {
    spawnNext();
  }
  updateHUD();
}

function finishClearing() {
  for (const y of clearing.rows) {
    grid.splice(y, 1);
    grid.unshift(Array(COLS).fill(null));
  }
  clearing = null;
  spawnNext();
}

function hardDrop() {
  if (!current) return;
  let dist = 0;
  while (canMove(0, 1)) {
    applyMove(0, 1);
    dist++;
  }
  score += dist * 2;
  updateHUD();
  lockPiece();
}

function doHold() {
  if (!current || !canHold) return;
  const t = current.type;
  canHold = false;
  gravityAccum = 0;
  lockTimer = 0;
  lockResets = 0;
  if (holdType) {
    const swapped = spawnPiece(holdType);
    if (!swapped) {
      // Swapped-in piece would overlap the stack: top-out.
      holdType = t;
      drawHold();
      gameOver();
      return;
    }
    holdType = t;
    current = swapped;
  } else {
    holdType = t;
    spawnNext();
  }
  drawHold();
}

/* ================= Game flow ================= */
function startGame() {
  grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  score = 0;
  lines = 0;
  level = 1;
  bag = [];
  queue = [];
  ensureQueue();
  holdType = null;
  canHold = true;
  clearing = null;
  current = null;
  held.left = held.right = held.down = false;
  state = "playing";
  hideOverlay();
  spawnNext();
  updateHUD();
  drawHold();
}

function gameOver() {
  state = "over";
  showOverlay("GAME OVER", `Final score: ${score}`, "Play Again");
}

function togglePause() {
  if (state === "playing") {
    state = "paused";
    showOverlay("PAUSED", "Press P or click Resume", "Resume");
  } else if (state === "paused") {
    state = "playing";
    hideOverlay();
  }
}

function showOverlay(title, text, btnLabel) {
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  startBtn.textContent = btnLabel;
  overlay.classList.remove("hidden");
}

function hideOverlay() {
  overlay.classList.add("hidden");
}

function updateHUD() {
  scoreEl.textContent = score;
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

/* ================= Update loop ================= */
function update(dt) {
  if (clearing) {
    clearing.timer -= dt;
    if (clearing.timer <= 0) finishClearing();
    return;
  }
  if (!current) return;

  // Horizontal auto-repeat (DAS / ARR)
  for (const [name, dir] of [["left", -1], ["right", 1]]) {
    if (!held[name]) continue;
    das[name].t += dt;
    if (das[name].t >= DAS_DELAY) {
      das[name].arr += dt;
      while (das[name].arr >= ARR) {
        das[name].arr -= ARR;
        moveH(dir);
      }
    }
  }

  // Soft drop while held
  if (held.down && current) {
    das.soft.t += dt;
    while (das.soft.t >= SOFT_DROP_RATE) {
      das.soft.t -= SOFT_DROP_RATE;
      if (canMove(0, 1)) {
        applyMove(0, 1);
        score += 1;
        updateHUD();
      }
    }
  }

  if (!current) return;

  // Gravity + lock delay
  if (canMove(0, 1)) {
    lockTimer = 0;
    lockResets = 0;
    gravityAccum += dt;
    const interval = dropInterval();
    while (gravityAccum >= interval && canMove(0, 1)) {
      gravityAccum -= interval;
      applyMove(0, 1);
    }
    if (!canMove(0, 1)) gravityAccum = 0; // just landed
  } else {
    gravityAccum = 0;
    lockTimer += dt;
    if (lockTimer >= LOCK_DELAY) lockPiece();
  }
}

/* ================= Rendering ================= */
function drawBlock(ctx, px, py, size, color) {
  const edge = Math.max(3, Math.round(size * 0.14));
  ctx.fillStyle = color;
  ctx.fillRect(px + 1, py + 1, size - 2, size - 2);
  // top + left highlight
  ctx.fillStyle = "rgba(255,255,255,0.28)";
  ctx.fillRect(px + 1, py + 1, size - 2, edge);
  ctx.fillRect(px + 1, py + 1, edge, size - 2);
  // bottom + right shadow
  ctx.fillStyle = "rgba(0,0,0,0.30)";
  ctx.fillRect(px + 1, py + size - 1 - edge, size - 2, edge);
  ctx.fillRect(px + size - 1 - edge, py + 1, edge, size - 2);
}

function drawGridLines() {
  bctx.strokeStyle = "rgba(255,255,255,0.05)";
  bctx.lineWidth = 1;
  for (let x = 1; x < COLS; x++) {
    bctx.beginPath();
    bctx.moveTo(x * CELL + 0.5, 0);
    bctx.lineTo(x * CELL + 0.5, ROWS * CELL);
    bctx.stroke();
  }
  for (let y = 1; y < ROWS; y++) {
    bctx.beginPath();
    bctx.moveTo(0, y * CELL + 0.5);
    bctx.lineTo(COLS * CELL, y * CELL + 0.5);
    bctx.stroke();
  }
}

function drawPiece(ctx, p) {
  p.matrix.forEach((row, y) =>
    row.forEach((v, x) => {
      if (!v) return;
      const py = (p.y + y) * CELL;
      if (py < 0) return; // above the visible board
      drawBlock(ctx, (p.x + x) * CELL, py, CELL, COLORS[p.type]);
    })
  );
}

function drawGhost() {
  const gy = ghostY();
  if (gy === current.y) return;
  current.matrix.forEach((row, y) =>
    row.forEach((v, x) => {
      if (!v) return;
      const py = (gy + y) * CELL;
      if (py < 0) return;
      bctx.strokeStyle = COLORS[current.type] + "99";
      bctx.lineWidth = 2;
      bctx.strokeRect((current.x + x) * CELL + 3, py + 3, CELL - 6, CELL - 6);
    })
  );
}

function drawMini(ctx, type, cx, cy, size, alpha) {
  const m = SHAPES[type];
  let minx = 9, maxx = -1, miny = 9, maxy = -1;
  m.forEach((row, y) =>
    row.forEach((v, x) => {
      if (!v) return;
      minx = Math.min(minx, x);
      maxx = Math.max(maxx, x);
      miny = Math.min(miny, y);
      maxy = Math.max(maxy, y);
    })
  );
  const w = (maxx - minx + 1) * size;
  const h = (maxy - miny + 1) * size;
  const ox = cx - w / 2;
  const oy = cy - h / 2;
  ctx.globalAlpha = alpha;
  m.forEach((row, y) =>
    row.forEach((v, x) => {
      if (v) drawBlock(ctx, ox + (x - minx) * size, oy + (y - miny) * size, size, COLORS[type]);
    })
  );
  ctx.globalAlpha = 1;
}

function drawNext() {
  nctx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  for (let i = 0; i < Math.min(3, queue.length); i++) {
    drawMini(nctx, queue[i], nextCanvas.width / 2, 43 + i * 86, 16, 1);
  }
}

function drawHold() {
  hctx.clearRect(0, 0, holdCanvas.width, holdCanvas.height);
  if (holdType) {
    drawMini(hctx, holdType, holdCanvas.width / 2, holdCanvas.height / 2, 18, canHold ? 1 : 0.35);
  }
}

function draw() {
  bctx.clearRect(0, 0, boardCanvas.width, boardCanvas.height);
  drawGridLines();

  if (grid) {
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x]) drawBlock(bctx, x * CELL, y * CELL, CELL, COLORS[grid[y][x]]);
      }
    }
  }

  // Line-clear flash
  if (clearing) {
    bctx.fillStyle = "rgba(255,255,255,0.85)";
    for (const y of clearing.rows) {
      bctx.fillRect(0, y * CELL, COLS * CELL, CELL);
    }
  }

  if (current && state !== "over") {
    drawGhost();
    drawPiece(bctx, current);
  }
}

/* ================= Input: keyboard ================= */
window.addEventListener("keydown", (e) => {
  const k = e.key;
  if (["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", " "].includes(k)) {
    e.preventDefault();
  }

  // Start / restart from menu or game over
  if ((state === "menu" || state === "over") && (k === "Enter" || k === " ")) {
    startGame();
    return;
  }
  // Pause toggle
  if ((k === "p" || k === "P" || k === "Escape") && (state === "playing" || state === "paused")) {
    togglePause();
    return;
  }
  if (state !== "playing" || e.repeat) return;

  switch (k) {
    case "ArrowLeft":
      held.left = true;
      das.left.t = 0;
      das.left.arr = 0;
      moveH(-1);
      break;
    case "ArrowRight":
      held.right = true;
      das.right.t = 0;
      das.right.arr = 0;
      moveH(1);
      break;
    case "ArrowDown":
      held.down = true;
      das.soft.t = 0;
      if (canMove(0, 1)) {
        applyMove(0, 1);
        score += 1;
        updateHUD();
      }
      break;
    case "ArrowUp":
    case "x":
    case "X":
      tryRotate(1);
      break;
    case "z":
    case "Z":
      tryRotate(-1);
      break;
    case " ":
      hardDrop();
      break;
    case "c":
    case "C":
      doHold();
      break;
  }
});

window.addEventListener("keyup", (e) => {
  switch (e.key) {
    case "ArrowLeft":
      held.left = false;
      das.left.t = 0;
      das.left.arr = 0;
      break;
    case "ArrowRight":
      held.right = false;
      das.right.t = 0;
      das.right.arr = 0;
      break;
    case "ArrowDown":
      held.down = false;
      das.soft.t = 0;
      break;
  }
});

// Auto-pause when the window loses focus
window.addEventListener("blur", () => {
  if (state === "playing") togglePause();
});

/* ================= Input: touch buttons ================= */
document.querySelectorAll(".touch-controls button").forEach((btn) => {
  const action = btn.dataset.action;
  let interval = null;
  const act = () => {
    if (state !== "playing") return;
    switch (action) {
      case "left": moveH(-1); break;
      case "right": moveH(1); break;
      case "down":
        if (canMove(0, 1)) {
          applyMove(0, 1);
          score += 1;
          updateHUD();
        }
        break;
      case "rotate": tryRotate(1); break;
      case "drop": hardDrop(); break;
      case "hold": doHold(); break;
    }
  };
  const stop = () => {
    if (interval) {
      clearInterval(interval);
      interval = null;
    }
  };
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    act();
    if (["left", "right", "down"].includes(action)) {
      interval = setInterval(act, action === "down" ? SOFT_DROP_RATE : ARR);
    }
  });
  ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => btn.addEventListener(ev, stop));
});

/* ================= Main loop / init ================= */
startBtn.addEventListener("click", () => {
  if (state === "paused") togglePause();
  else startGame();
});

let lastTime = performance.now();
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(t - lastTime, 100); // clamp after tab switches
  lastTime = t;
  if (state === "playing") update(dt);
  draw();
}

// Initial board so the first frame renders cleanly
grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
updateHUD();
showOverlay("TETRIS", "Press Enter or click Start", "Start Game");
requestAnimationFrame(loop);
