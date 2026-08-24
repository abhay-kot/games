"use strict";
const fs = require("fs");
const vm = require("vm");

const code = fs.readFileSync(require("path").join(__dirname, "game.js"), "utf8");

function makeCtx() {
  return new Proxy(
    {},
    {
      get: (t, p) => (p in t ? t[p] : () => {}),
      set: (t, p, v) => ((t[p] = v), true),
    }
  );
}

function makeEl(id) {
  return {
    id,
    textContent: "",
    style: {},
    dataset: {},
    classList: { add() {}, remove() {} },
    width: id === "board" ? 300 : 100,
    height: id === "board" ? 600 : id === "next" ? 260 : 100,
    getContext: () => makeCtx(),
    addEventListener() {},
  };
}

const els = {};
const sandbox = {
  console,
  performance,
  document: {
    getElementById: (id) => (els[id] ||= makeEl(id)),
    querySelectorAll: () => [],
  },
  requestAnimationFrame: () => {}, // don't auto-run the rAF loop
  addEventListener() {},
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: "game.js" });

// Top-level let/const bindings live in the context's lexical scope,
// not on the global object — expose them via an accessor script.
vm.runInContext(
  `
  globalThis.__t = {
    get state() { return state; },
    get current() { return current; },
    set current(v) { current = v; },
    get queue() { return queue; },
    get holdType() { return holdType; },
    get canHold() { return canHold; },
    get grid() { return grid; },
    set grid(v) { grid = v; },
    get lines() { return lines; },
    get score() { return score; },
    get clearing() { return clearing; },
    get SHAPES() { return SHAPES; },
  };
  `,
  sandbox
);
// Live view: functions from the global object, state vars via accessors.
const S = new Proxy(sandbox, {
  get: (t, p) => (p in sandbox.__t ? sandbox.__t[p] : t[p]),
  set: (t, p, v) => {
    if (p in sandbox.__t) {
      sandbox.__t[p] = v;
      return true;
    }
    t[p] = v;
    return true;
  },
});
let failures = 0;
function check(name, cond) {
  console.log((cond ? "PASS " : "FAIL ") + name);
  if (!cond) failures++;
}

// --- basic start ---
S.startGame();
check("game starts in playing state", S.state === "playing");
check("current piece exists", !!S.current);
check("queue has 3 previews", S.queue.length === 3);

// --- rotation (all 4 states, both directions) ---
for (let i = 0; i < 4; i++) S.tryRotate(1);
check("CW rotation x4 returns to spawn rot", S.current.rot === 0);
S.tryRotate(-1);
check("CCW rotation works", S.current.rot === 3);

// --- movement clamped to walls ---
// Invariant: no *filled* cell may leave the board (matrix origin may).
function filledCols(p) {
  let minx = 9,
    maxx = -1;
  p.matrix.forEach((row, y) =>
    row.forEach((v, x) => {
      if (v) {
        minx = Math.min(minx, p.x + x);
        maxx = Math.max(maxx, p.x + x);
      }
    })
  );
  return [minx, maxx];
}
for (let i = 0; i < 20; i++) S.moveH(-1);
check("left wall: no filled cell left of board", filledCols(S.current)[0] >= 0);
for (let i = 0; i < 20; i++) S.moveH(1);
check("right wall: no filled cell right of board", filledCols(S.current)[1] <= 9);

// --- hold ---
const beforeHold = S.current.type;
S.doHold();
check("hold stores piece", S.holdType === beforeHold);
check("hold cannot repeat immediately", S.canHold === false);
const typeAfterHold = S.current.type;
S.doHold(); // should be ignored now
check(
  "second hold ignored",
  S.holdType === beforeHold && S.current.type === typeAfterHold
);

// --- hard drop + simulated frames until lock/game-over ---
let steps = 0;
while (S.state === "playing" && steps < 500) {
  if (S.current) S.hardDrop();
  else S.update(16);
  steps++;
}
check("game progresses to game over by stacking", S.state === "over");

// --- fresh game, force a line clear ---
S.startGame();
S.grid = Array.from({ length: 20 }, () => Array(10).fill(null));
for (let x = 0; x < 6; x++) S.grid[19][x] = "X";
// I piece: filled row is index 1 -> place at y=18 so it lands on row 19,
// covering cols 6..7..8..9 which together with the pre-filled 0..5 complete the row
S.current = { type: "I", matrix: S.SHAPES.I.map((r) => [...r]), rot: 0, x: 6, y: 18 };
const linesBefore = S.lines;
S.lockPiece();
check("full row triggers clearing animation", !!S.clearing && S.clearing.rows.length === 1);
check("lines counter incremented", S.lines === linesBefore + 1);
check("score awarded for single line", S.score >= 100);
S.update(400); // finish the clear animation
check("clearing finished, grid has 20 rows", S.grid.length === 20 && !S.clearing);
check("cleared row is empty now", S.grid[19].every((c) => !c));
check("next piece spawned after clear", !!S.current);

// --- gravity falls the piece over time ---
const y0 = S.current.y;
for (let i = 0; i < 120; i++) S.update(16); // ~1.9s at level 1
check("gravity moved piece down", S.current && S.current.y > y0);

// --- pause toggle ---
S.togglePause();
check("pause works", S.state === "paused");
S.togglePause();
check("resume works", S.state === "playing");

console.log(failures === 0 ? "\nALL TESTS PASSED" : `\n${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
