/* Cedarwood Defense — map.js: grid helpers, path geometry, level rendering (Task 2)
 * Waypoints are [col,row] cell coords; pixel center = col*60+30, row*60+30.
 */
(function () {
  'use strict';

  const CELL = CD.GRID.cell;
  const COLS = CD.GRID.cols;
  const ROWS = CD.GRID.rows;
  const W = COLS * CELL;
  const H = ROWS * CELL;
  const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

  const map = {};
  CD.map = map;

  // Currently active level (game.js sets this when a game starts).
  map.level = null;
  const cache = {}; // level.id -> precomputed path data

  /* ---------- geometry ---------- */

  function computeData(level) {
    if (cache[level.id]) return cache[level.id];
    const d = {};

    // Pixel centers of each waypoint (first/last may be off-canvas).
    d.wps = level.path.map(function (p) {
      return { x: p[0] * CELL + CELL / 2, y: p[1] * CELL + CELL / 2 };
    });

    // Cumulative distance at each waypoint.
    d.cum = [0];
    for (let i = 1; i < d.wps.length; i++) {
      const dx = d.wps[i].x - d.wps[i - 1].x;
      const dy = d.wps[i].y - d.wps[i - 1].y;
      d.cum.push(d.cum[i - 1] + Math.sqrt(dx * dx + dy * dy));
    }
    d.total = d.cum[d.cum.length - 1];

    // Path cells (in-grid) + which hallway direction(s) pass through each cell.
    d.cells = {};
    d.dirs = {};
    for (let i = 0; i < level.path.length - 1; i++) {
      const a = level.path[i], b = level.path[i + 1];
      const dc = Math.sign(b[0] - a[0]);
      const dr = Math.sign(b[1] - a[1]);
      let c = a[0], r = a[1];
      for (;;) {
        if (c >= 0 && c < COLS && r >= 0 && r < ROWS) {
          const idx = r * COLS + c;
          d.cells[idx] = true;
          const dir = d.dirs[idx] || (d.dirs[idx] = {});
          if (dc !== 0) dir.h = true;
          if (dr !== 0) dir.v = true;
        }
        if (c === b[0] && r === b[1]) break;
        c += dc;
        r += dr;
      }
    }

    d.schoolIdx = level.school[1] * COLS + level.school[0];
    // Dad's Workshop tile (Task 8): fixed per level, not buildable.
    d.workshop = level.workshop ? { col: level.workshop[0], row: level.workshop[1] } : null;
    d.workshopIdx = d.workshop ? d.workshop.row * COLS + d.workshop.col : -1;
    cache[level.id] = d;
    return d;
  }

  map.setLevel = function (level) {
    map.level = level;
  };

  // Pixel centers of the path waypoints. Read-only — do not mutate.
  map.pathWaypoints = function (level) {
    return computeData(level || map.level).wps;
  };

  map.pathLength = function () {
    return computeData(map.level).total;
  };

  // Position + heading at a distance along the polyline (clamped to [0, total]).
  // Enemies use this in Task 3.
  map.pointAlongPath = function (dist) {
    const d = computeData(map.level);
    const t = CD.clamp(dist, 0, d.total);
    let i = 1;
    while (i < d.cum.length - 1 && d.cum[i] < t) i++;
    const segLen = d.cum[i] - d.cum[i - 1];
    const f = segLen > 0 ? (t - d.cum[i - 1]) / segLen : 0;
    const a = d.wps[i - 1], b = d.wps[i];
    return {
      x: CD.lerp(a.x, b.x, f),
      y: CD.lerp(a.y, b.y, f),
      angle: Math.atan2(b.y - a.y, b.x - a.x)
    };
  };

  map.isPathCell = function (col, row) {
    if (!map.level) return false;
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return false;
    return !!computeData(map.level).cells[row * COLS + col];
  };

  // Any in-grid cell that is neither path, school, nor the workshop (Task 8).
  map.canBuild = function (level, col, row) {
    const lv = level || map.level;
    if (!lv) return false;
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return false;
    const d = computeData(lv);
    const idx = row * COLS + col;
    return !d.cells[idx] && idx !== d.schoolIdx && idx !== d.workshopIdx;
  };

  // Dad's Workshop cell for the current level (Task 8); null if the level has none.
  map.workshopCell = function () {
    const d = computeData(map.level);
    return d.workshop ? { col: d.workshop.col, row: d.workshop.row } : null;
  };

  /* ---------- rendering ---------- */

  map.render = function (ctx, level, t) {
    const d = computeData(level);
    const P = level.palette;

    // Dark backrooms background.
    ctx.fillStyle = P.bg;
    ctx.fillRect(0, 0, W, H);

    // L3: the center of the grid is an 8x8 checkerboard (Task 9), drawn under the path.
    if (level.checker) {
      const cw = 8, ch = 8;
      const ox = Math.floor((COLS - cw) / 2), oy = Math.floor((ROWS - ch) / 2);
      for (let r = 0; r < ch; r++) {
        for (let c = 0; c < cw; c++) {
          ctx.fillStyle = ((c + r) % 2 === 0) ? level.checker.a : level.checker.b;
          ctx.fillRect((ox + c) * CELL, (oy + r) * CELL, CELL, CELL);
        }
      }
    }

    // One global fluorescent flicker — a single alpha wobble, cheap (plan pitfall).
    const flick = 0.6 + 0.15 * Math.sin(t * 7);

    // Path tiles: yellow hallway panels with edges.
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const idx = r * COLS + c;
        if (!d.cells[idx]) continue;
        const x = c * CELL, y = r * CELL;
        ctx.fillStyle = P.path;
        ctx.fillRect(x, y, CELL, CELL);
        ctx.strokeStyle = P.pathEdge;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, CELL - 2, CELL - 2);
      }
    }

    // Fluorescent center stripe running down each hallway (flickers with the wobble).
    // Color comes from the level palette (Task 9): cream on L1, dim orange on L2.
    const st = P.stripe || [255, 250, 214];
    ctx.fillStyle = 'rgba(' + st[0] + ', ' + st[1] + ', ' + st[2] + ', ' + flick.toFixed(3) + ')';
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const idx = r * COLS + c;
        if (!d.cells[idx]) continue;
        const dir = d.dirs[idx] || {};
        const x = c * CELL, y = r * CELL;
        if (dir.h) ctx.fillRect(x, y + CELL / 2 - 4, CELL, 8);
        if (dir.v) ctx.fillRect(x + CELL / 2 - 4, y, 8, CELL);
      }
    }

    // Buildable cells: faint dashed squares.
    ctx.save();
    ctx.setLineDash([5, 5]);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!map.canBuild(level, c, r)) continue;
        const x = c * CELL, y = r * CELL;
        ctx.fillStyle = P.spot;
        ctx.fillRect(x + 4, y + 4, CELL - 8, CELL - 8);
        ctx.strokeStyle = 'rgba(255, 233, 74, 0.16)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 4.5, y + 4.5, CELL - 9, CELL - 9);
      }
    }
    ctx.restore();

    // School at the end of the hallway: big emoji + label (right-aligned so it
    // never clips off the right edge).
    const sx = level.school[0] * CELL + CELL / 2;
    const sy = level.school[1] * CELL + CELL / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '42px ' + FONT;
    ctx.fillText('\u{1F3EB}', sx, sy - 4);
    ctx.fillStyle = CD.COLORS.accent;
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'right';
    ctx.fillText('CedarWood Elementary', W - 6, sy - 38);

    // Dad's Workshop tile (Task 8): dark pad + wrench emoji + name. Tap opens the panel.
    if (d.workshop) {
      const wx = d.workshop.col * CELL + CELL / 2;
      const wy = d.workshop.row * CELL + CELL / 2;
      ctx.fillStyle = 'rgba(55, 230, 255, 0.10)';
      ctx.strokeStyle = 'rgba(55, 230, 255, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.rect(d.workshop.col * CELL + 4, d.workshop.row * CELL + 4, CELL - 8, CELL - 8);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.font = '26px ' + FONT;
      ctx.fillText('\u{1F6E0}\uFE0F', wx, wy - 8);
      ctx.fillStyle = CD.COLORS.cyan;
      ctx.font = 'bold 10px ' + FONT;
      ctx.fillText("Dad's Workshop", wx, wy + 19);
    }
  };
})();
