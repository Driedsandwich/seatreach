/* Pure geometry and routing; no DOM or dependencies.
 * Units: centimetres. Layout analysis uses the actual table, chair and wall
 * boundaries. Expand each obstacle by half the mover's width and route its
 * centre on the resulting rectilinear graph. Touching boundaries is allowed.
 * Seat access means touching the outer chair edge with the centre aligned
 * along that edge. Widest routes use the widths where graph lines meet.
 * The 10 cm placement snap does not round routes or measured widths.
 * The standalone fixed-cell helpers below are retained for grid callers.
 * Classic-script export intentionally supports file://, including tests.html.
 */
(function (root) {
  'use strict';
  const CELL = 10;
  const ROOM = Object.freeze({ width: 1200, height: 800, cell: CELL, entrance: { start: 90, end: 210 } });
  function geometry(table) {
    const vertical = !!table.rotated;
    const w = vertical ? 75 : 180, h = vertical ? 180 : 75;
    const seats = [];
    for (let side = 0; side < 2; side++) for (let n = 0; n < 3; n++) {
      const along = 7.5 + n * 60;
      seats.push({ id: table.id + '-' + side + '-' + n, tableId: table.id,
        x: table.x + (vertical ? (side ? w : -45) : along),
        y: table.y + (vertical ? along : (side ? h : -45)),
        w: 45, h: 45, dx: vertical ? (side ? 1 : -1) : 0, dy: vertical ? 0 : (side ? 1 : -1) });
    }
    return { ...table, w, h, seats };
  }
  function rasterize(tables, room = ROOM) {
    const cols = room.width / room.cell, rows = room.height / room.cell;
    const occupied = new Uint8Array(cols * rows);
    const shapes = tables.map(geometry);
    for (const table of shapes) for (const r of [table, ...table.seats]) {
      const x0 = Math.max(0, Math.ceil(r.x / room.cell - .5));
      const y0 = Math.max(0, Math.ceil(r.y / room.cell - .5));
      const x1 = Math.min(cols, Math.ceil((r.x + r.w) / room.cell - .5));
      const y1 = Math.min(rows, Math.ceil((r.y + r.h) / room.cell - .5));
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) occupied[y * cols + x] = 1;
    }
    return { occupied, cols, rows, shapes };
  }
  function clearanceMap(occupied, cols, rows, cell = CELL, entrance = null) {
    const distance = new Float32Array(occupied.length);
    for (let i = 0; i < distance.length; i++) distance[i] = occupied[i] ? 0 : 1e6;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if (x) distance[i] = Math.min(distance[i], distance[i - 1] + 1);
      if (y) {
        distance[i] = Math.min(distance[i], distance[i - cols] + 1);
        if (x) distance[i] = Math.min(distance[i], distance[i - cols - 1] + 1);
        if (x + 1 < cols) distance[i] = Math.min(distance[i], distance[i - cols + 1] + 1);
      }
    }
    for (let y = rows - 1; y >= 0; y--) for (let x = cols - 1; x >= 0; x--) {
      const i = y * cols + x;
      if (x + 1 < cols) distance[i] = Math.min(distance[i], distance[i + 1] + 1);
      if (y + 1 < rows) {
        distance[i] = Math.min(distance[i], distance[i + cols] + 1);
        if (x) distance[i] = Math.min(distance[i], distance[i + cols - 1] + 1);
        if (x + 1 < cols) distance[i] = Math.min(distance[i], distance[i + cols + 1] + 1);
      }
    }
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x, cx = (x + .5) * cell, cy = (y + .5) * cell;
      let bottom = rows * cell - cy;
      if (entrance && cx >= entrance.start && cx <= entrance.end)
        bottom = Math.max(bottom, Math.min(cx - entrance.start, entrance.end - cx));
      distance[i] = occupied[i] ? 0 : Math.max(0, Math.min((distance[i] - .5) * cell, cx, cols * cell - cx, cy, bottom));
    }
    return distance;
  }
  function neighbours(i, cols, rows, visit) {
    const x = i % cols;
    if (x) visit(i - 1);
    if (x + 1 < cols) visit(i + 1);
    if (i >= cols) visit(i - cols);
    if (i < (rows - 1) * cols) visit(i + cols);
  }
  function flood(clearance, cols, rows, starts, width) {
    const reached = new Uint8Array(clearance.length), queue = new Int32Array(clearance.length);
    let head = 0, tail = 0;
    for (const i of starts) if (!reached[i] && clearance[i] >= width / 2 && clearance[i] > 0) { reached[i] = 1; queue[tail++] = i; }
    while (head < tail) neighbours(queue[head++], cols, rows, i => {
      if (!reached[i] && clearance[i] > 0 && clearance[i] >= width / 2) { reached[i] = 1; queue[tail++] = i; }
    });
    return reached;
  }
  function widestPaths(clearance, cols, rows, starts) {
    const best = new Float32Array(clearance.length), parent = new Int32Array(clearance.length).fill(-1);
    const heap = [];
    function push(i, value) {
      let p = heap.length; heap.push([i, value]);
      while (p > 0) { const q = (p - 1) >> 1; if (heap[q][1] >= value) break; heap[p] = heap[q]; p = q; }
      heap[p] = [i, value];
    }
    function pop() {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        let p = 0;
        while (p * 2 + 1 < heap.length) {
          let q = p * 2 + 1;
          if (q + 1 < heap.length && heap[q + 1][1] > heap[q][1]) q++;
          if (heap[q][1] <= last[1]) break;
          heap[p] = heap[q]; p = q;
        }
        heap[p] = last;
      }
      return top;
    }
    for (const i of starts) if (clearance[i] > best[i]) { best[i] = clearance[i]; push(i, best[i]); }
    while (heap.length) {
      const [i, value] = pop();
      if (value !== best[i]) continue;
      neighbours(i, cols, rows, n => {
        const candidate = Math.min(value, clearance[n]);
        if (candidate > best[n]) { best[n] = candidate; parent[n] = i; push(n, candidate); }
      });
    }
    return { best, parent };
  }
  function tracePath(target, paths, clearance, cols = 0) {
    if (target < 0 || !paths.best[target]) return { cells: [], pinch: -1, gap: 0 };
    const cells = []; let i = target, pinch = target, minimum = Infinity, bounded = false;
    // Prefer a bottleneck with opposing boundaries on its cross-section,
    // rather than an equally narrow cell merely following one distant wall.
    const acrossGap = i => {
      if (!cols) return false;
      const n = Math.ceil(clearance[i] / CELL + .5), x = i % cols;
      return ((x - n < 0 || clearance[i - n] === 0) && (x + n >= cols || clearance[i + n] === 0)) ||
        ((i - n * cols < 0 || clearance[i - n * cols] === 0) && (i + n * cols >= clearance.length || clearance[i + n * cols] === 0));
    };
    while (i >= 0 && cells.length <= clearance.length) {
      cells.push(i);
      const constrained = acrossGap(i);
      if (clearance[i] < minimum || (clearance[i] === minimum && (constrained || !bounded))) {
        minimum = clearance[i]; pinch = i; bounded = constrained;
      }
      i = paths.parent[i];
    }
    cells.reverse();
    return { cells, pinch, gap: 2 * paths.best[target] };
  }
  function approachCells(seat, width, cols, rows, cell = CELL) {
    const result = [], half = width / 2;
    let x0, x1, y0, y1;
    if (seat.dx) {
      const edge = Math.ceil((seat.dx < 0 ? seat.x : seat.x + seat.w) / cell - .5) * cell;
      const cx = seat.dx < 0 ? Math.floor((edge - half) / cell - .5) : Math.ceil((edge + half) / cell - .5);
      x0 = cx; x1 = cx + 1; y0 = Math.ceil(seat.y / cell - .5); y1 = Math.ceil((seat.y + seat.h) / cell - .5);
    } else {
      const edge = Math.ceil((seat.dy < 0 ? seat.y : seat.y + seat.h) / cell - .5) * cell;
      const cy = seat.dy < 0 ? Math.floor((edge - half) / cell - .5) : Math.ceil((edge + half) / cell - .5);
      y0 = cy; y1 = cy + 1; x0 = Math.ceil(seat.x / cell - .5); x1 = Math.ceil((seat.x + seat.w) / cell - .5);
    }
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (x >= 0 && y >= 0 && x < cols && y < rows) result.push(y * cols + x);
    return result;
  }
  // Retain the rounding residual of each sum for ordering graph lines. A
  // barely oversized square must not make two distinct lines appear to meet.
  function coordinate(base, offset = 0) {
    const value = base + offset, added = value - base;
    const residual = (base - (value - added)) + (offset - added);
    return { value, residual, key: residual ? `${value}/${residual}` : value };
  }
  function compare(a, b) { return a.value - b.value || a.residual - b.residual; }
  function contactWidth(a, b, scale = 1) {
    const { value, residual } = coordinate(a, -b), width = value * scale;
    if (residual >= 0 || width <= 0) return width;
    // The exact difference falls between two Numbers. Use the one that fits.
    const bits = new DataView(new ArrayBuffer(8));
    bits.setFloat64(0, width);
    bits.setBigUint64(0, bits.getBigUint64(0) - 1n);
    return bits.getFloat64(0);
  }

  // A fixed-width search uses the boundaries of the expanded obstacles as
  // graph lines. Even slots are intersections; odd slots test edges and faces.
  // A free face includes its boundary, so following graph edges preserves
  // connectivity, including passages whose free centres form only a line.
  function search(rects, seats, width, room) {
    const half = width / 2;
    const left = coordinate(0, half), right = coordinate(room.width, -half), top = left, bottom = coordinate(room.height);
    const doorLeft = coordinate(room.entrance.start, half), doorRight = coordinate(room.entrance.end, -half);
    if (compare(left, right) > 0 || compare(top, bottom) > 0 || compare(doorLeft, doorRight) > 0) return null;
    const xs = new Map([[left.key, left], [right.key, right]]), ys = new Map([[top.key, top], [bottom.key, bottom]]);
    function add(axis, line, min, max) {
      if (compare(line, min) > 0 && compare(line, max) < 0) axis.set(line.key, line);
    }
    const obstacles = [];
    for (const r of rects) {
      const x0 = coordinate(r.x, -half), x1 = coordinate(r.right, half);
      const y0 = coordinate(r.y, -half), y1 = coordinate(r.bottom, half);
      if (compare(x1, left) <= 0 || compare(x0, right) >= 0 || compare(y1, top) <= 0 || compare(y0, bottom) >= 0) continue;
      obstacles.push({ x0, x1, y0, y1 });
      add(xs, x0, left, right); add(xs, x1, left, right);
      add(ys, y0, top, bottom); add(ys, y1, top, bottom);
    }
    // The chair's full outer edge is a goal, including its endpoints.
    for (const seat of seats) {
      const axis = seat.dx ? ys : xs, start = seat.dx ? seat.y : seat.x;
      const low = seat.dx ? top : left, high = seat.dx ? bottom : right;
      add(axis, coordinate(start), low, high);
      add(axis, coordinate(start + (seat.dx ? seat.h : seat.w)), low, high);
    }
    const x = [...xs.values()].sort(compare), y = [...ys.values()].sort(compare);
    const xi = new Map(x.map((v, i) => [v.key, i])), yi = new Map(y.map((v, i) => [v.key, i]));
    const cols = x.length, rows = y.length, stride = 2 * cols;
    const blocked = new Int32Array(stride * 2 * rows);
    for (const r of obstacles) {
      const x0 = compare(r.x0, left) < 0 ? 0 : 2 * xi.get(r.x0.key) + 1;
      const x1 = compare(r.x1, right) > 0 ? stride - 1 : 2 * xi.get(r.x1.key);
      const y0 = compare(r.y0, top) < 0 ? 0 : 2 * yi.get(r.y0.key) + 1;
      const y1 = compare(r.y1, bottom) > 0 ? 2 * rows - 1 : 2 * yi.get(r.y1.key);
      blocked[y0 * stride + x0]++;
      blocked[y0 * stride + x1]--;
      blocked[y1 * stride + x0]--;
      blocked[y1 * stride + x1]++;
    }
    for (let j = 0; j < 2 * rows - 1; j++) {
      let sum = 0;
      for (let i = j * stride; i < (j + 1) * stride - 1; i++) {
        sum += blocked[i];
        blocked[i] = sum + (j ? blocked[i - stride] : 0);
      }
    }
    const reached = new Uint8Array(cols * rows), parent = new Int32Array(reached.length).fill(-1);
    const queue = new Int32Array(reached.length);
    let head = 0, tail = 0;
    function visit(i, previous) {
      reached[i] = 1; parent[i] = previous; queue[tail++] = i;
    }
    for (let i = 0; i < cols; i++) {
      if (compare(x[i], doorLeft) >= 0 && compare(x[i], doorRight) <= 0 &&
          !blocked[2 * ((rows - 1) * stride + i)]) visit((rows - 1) * cols + i, -1);
    }
    while (head < tail) {
      const i = queue[head++], col = i % cols, row = (i - col) / cols;
      const slot = 2 * (row * stride + col);
      if (col && !reached[i - 1] && !blocked[slot - 1] && !blocked[slot - 2]) visit(i - 1, i);
      if (col + 1 < cols && !reached[i + 1] && !blocked[slot + 1] && !blocked[slot + 2]) visit(i + 1, i);
      if (row && !reached[i - cols] && !blocked[slot - stride] && !blocked[slot - 2 * stride]) visit(i - cols, i);
      if (row + 1 < rows && !reached[i + cols] && !blocked[slot + stride] && !blocked[slot + 2 * stride]) visit(i + cols, i);
    }
    const targets = seats.map(seat => {
      const across = seat.dx ? y : x, along = seat.dx ? xi : yi;
      const sign = seat.dx || seat.dy, edge = seat.dx ? seat.x + (sign > 0 ? seat.w : 0) : seat.y + (sign > 0 ? seat.h : 0);
      const fixed = along.get(coordinate(edge, sign * half).key);
      if (fixed === undefined) return -1;
      const low = coordinate(seat.dx ? seat.y : seat.x), high = coordinate(low.value + (seat.dx ? seat.h : seat.w));
      for (let i = 0; i < across.length; i++) {
        const target = seat.dx ? i * cols + fixed : fixed * cols + i;
        if (reached[target] && compare(across[i], low) >= 0 && compare(across[i], high) <= 0) return target;
      }
      return -1;
    });
    return { x: x.map(c => c.value), y: y.map(c => c.value), cols, rows, reached, parent, blocked, targets, stride };
  }

  // Connectivity and chair contact can change only when two graph lines meet.
  // Each line is an original coordinate plus -half, +half or zero.
  function criticalWidths(rects, seats, room) {
    const xs = [new Set(), new Set(), new Set()], ys = [new Set(), new Set(), new Set()];
    xs[0].add(room.width); xs[2].add(0);
    ys[1].add(room.height); ys[2].add(0);
    for (const r of rects) {
      xs[0].add(r.x); xs[2].add(r.right);
      ys[0].add(r.y); ys[2].add(r.bottom);
    }
    for (const s of seats) {
      const fixed = s.dx ? ys[1] : xs[1], start = s.dx ? s.y : s.x;
      fixed.add(start); fixed.add(start + (s.dx ? s.h : s.w));
    }
    const limit = Math.min(room.width, 2 * room.height, contactWidth(room.entrance.end, room.entrance.start));
    const widths = new Set([limit]);
    for (const axis of [xs, ys]) for (let low = 0; low < 2; low++) for (let high = low + 1; high < 3; high++) {
      for (const a of axis[low]) for (const b of axis[high]) {
        const width = contactWidth(a, b, 2 / (high - low));
        if (width > 0 && width < limit) widths.add(width);
      }
    }
    return [...widths].sort((a, b) => a - b);
  }

  function routeTo(graph, target) {
    const points = [];
    for (let i = target; i >= 0; i = graph.parent[i]) points.push({ x: graph.x[i % graph.cols], y: graph.y[Math.floor(i / graph.cols)] });
    return points.reverse();
  }

  // True when the mover's centre can come within `slack` of p.
  function comesNear(graph, p, slack) {
    if (!graph) return false;
    const { x, y, cols, rows, blocked, reached, stride } = graph;
    const near = (v, low, high) => v >= low - slack && v <= high + slack;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      if (!reached[j * cols + i]) continue;
      const slot = 2 * (j * stride + i), right = i + 1 < cols, down = j + 1 < rows;
      if (near(p.x, x[i], x[i]) && near(p.y, y[j], y[j])) return true;
      if (right && !blocked[slot + 1] && near(p.x, x[i], x[i + 1]) && near(p.y, y[j], y[j])) return true;
      if (down && !blocked[slot + stride] && near(p.x, x[i], x[i]) && near(p.y, y[j], y[j + 1])) return true;
      if (right && down && !blocked[slot + stride + 1] && near(p.x, x[i], x[i + 1]) && near(p.y, y[j], y[j + 1])) return true;
    }
    return false;
  }

  // `wider` is the search for a barely wider mover. Where it can still go, by
  // this route or another, is not what holds the seat back.
  function bottleneck(points, width, rects, wider, slack) {
    const half = width / 2;
    let fallback, first = points.length;
    while (first > 0 && !comesNear(wider, points[first - 1], slack)) first--;
    // Keep a bottleneck found beyond the wider mover's reach. If there
    // is none, also check the point where it could approach the pinch.
    const candidates = points.slice(first), approach = points[first - 1];
    if (approach) candidates.push(approach);
    for (const p of candidates) {
      if (p === approach && fallback) break;
      const left = p.x - half, right = p.x + half, top = p.y - half, bottom = p.y + half;
      const west = [], east = [], north = [], south = [];
      for (const r of rects) {
        if (r.y <= bottom && r.bottom >= top) {
          if (r.right === left) west.push(r);
          if (r.x === right) east.push(r);
        }
        if (r.x <= right && r.right >= left) {
          if (r.bottom === top) north.push(r);
          if (r.y === bottom) south.push(r);
        }
      }
      for (const a of west) for (const b of east) {
        const lo = Math.max(a.y, b.y), hi = Math.min(a.bottom, b.bottom);
        if (lo <= hi) {
          let y = (lo + hi) / 2;
          // Prefer a shared marker for this pair of boundaries. If another
          // obstacle crosses it there, keep the line inside the free footprint.
          if (rects.some(r => r.x < right && r.right > left && r.y < y && r.bottom > y)) {
            y = (Math.max(lo, top) + Math.min(hi, bottom)) / 2;
          }
          return { x: p.x, y, axis: 'x', gap: width };
        }
      }
      for (const a of north) for (const b of south) {
        const lo = Math.max(a.x, b.x), hi = Math.min(a.right, b.right);
        if (lo <= hi) {
          let x = (lo + hi) / 2;
          if (rects.some(r => r.y < bottom && r.bottom > top && r.x < x && r.right > x)) {
            x = (Math.max(lo, left) + Math.min(hi, right)) / 2;
          }
          return { x, y: p.y, axis: 'y', gap: width };
        }
      }
      if (!fallback && ((west.length && east.length) || (north.length && south.length))) fallback = p;
    }
    return { ...(fallback || points[points.length - 1]), axis: null, gap: width };
  }

  function reachableFloor(graph) {
    if (!graph) return [];
    const { x, y, cols, rows, blocked, reached, stride } = graph;
    const floor = [];
    for (let j = 0; j + 1 < rows; j++) for (let i = 0; i + 1 < cols; i++) {
      if (reached[j * cols + i] && !blocked[(2 * j + 1) * stride + 2 * i + 1]) {
        floor.push({ x: x[i], y: y[j], w: x[i + 1] - x[i], h: y[j + 1] - y[j] });
      }
    }
    return floor;
  }

  function analyze(tables, width = 90, room = ROOM) {
    const shapes = tables.map(geometry), chairs = shapes.flatMap(t => t.seats);
    const { start, end } = room.entrance, { width: w, height: h } = room;
    const rects = shapes.concat(chairs).map(r => ({ x: r.x, right: r.x + r.w, y: r.y, bottom: r.y + r.h }));
    rects.push({ x: 0, right: start, y: h, bottom: h }, { x: end, right: w, y: h, bottom: h });
    const walls = rects.concat([
      { x: 0, right: 0, y: 0, bottom: h }, { x: w, right: w, y: 0, bottom: h }, { x: 0, right: w, y: 0, bottom: 0 }
    ]);
    const widths = criticalWidths(rects, chairs, room), searches = new Map();
    function at(candidate) {
      if (!searches.has(candidate)) searches.set(candidate, search(rects, chairs, candidate, room));
      return searches.get(candidate);
    }
    const requested = at(width), pinches = [];
    const seats = chairs.map((seat, i) => {
      const reachable = requested !== null && requested.targets[i] >= 0;
      let lo = -1, hi = widths.length;
      // A narrower square can follow the same route, then advance to touch.
      // Share each fixed-width search among all seats that need that width.
      if (reachable) {
        while (lo + 1 < hi && widths[lo + 1] < width) lo++;
      } else {
        while (hi > 0 && widths[hi - 1] >= width) hi--;
      }
      // Many seats can use the full entrance width. Try the highest possible
      // width first so those seats can all reuse the same search immediately.
      for (let mid = hi - 1; lo + 1 < hi; mid = (lo + hi) >> 1) {
        const graph = at(widths[mid]);
        if (graph && graph.targets[i] >= 0) lo = mid;
        else hi = mid;
      }
      if (lo < 0) return { ...seat, reachable, route: [], pinch: null, gap: 0 };
      const gap = widths[lo], graph = at(gap), route = routeTo(graph, graph.targets[i]);
      let pinch = null;
      if (reachable && width < gap) {
        const p = route[route.length - 1], advance = (gap - width) / 2;
        route.push({ x: p.x - seat.dx * advance, y: p.y - seat.dy * advance });
      } else if (!reachable) {
        // Below the next critical width, a wider mover meets the same choices.
        const extra = Math.min(.01, ((widths[lo + 1] ?? Infinity) - gap) / 2);
        const mark = bottleneck(route, gap, walls, at(gap + extra), extra);
        pinch = pinches.find(p => p.x === mark.x && p.y === mark.y && p.axis === mark.axis && p.gap === gap);
        if (!pinch) { pinch = mark; pinches.push(pinch); }
      }
      return { ...seat, reachable, route, pinch, gap };
    });
    return { shapes, reached: requested?.reached || new Uint8Array(), floor: reachableFloor(requested),
      seats, pinches, reachable: seats.filter(s => s.reachable).length, width };
  }
  function preset() {
    return [
      { id: 'T1', x: 120, y: 170, rotated: false },
      { id: 'T2', x: 440, y: 170, rotated: false },
      { id: 'T3', x: 120, y: 540, rotated: false },
      { id: 'T4', x: 440, y: 540, rotated: false },
      { id: 'T5', x: 950, y: 160, rotated: true },
      { id: 'T6', x: 1010, y: 510, rotated: true }
    ];
  }
  function canPlace(candidate, tables, room = ROOM) {
    const g = geometry(candidate), parts = [g, ...g.seats];
    if (parts.some(r => r.x < 0 || r.y < 0 || r.x + r.w > room.width || r.y + r.h > room.height)) return false;
    return !tables.filter(t => t.id !== candidate.id).map(geometry).some(t => parts.some(a => [t, ...t.seats].some(b => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y)));
  }
  root.SeatReachCore = Object.freeze({ CELL, ROOM, geometry, rasterize, clearanceMap, flood, widestPaths, tracePath, approachCells, analyze, preset, canPlace });
})(globalThis);
