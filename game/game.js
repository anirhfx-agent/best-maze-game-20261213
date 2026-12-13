'use strict';
/* Ember Labyrinth — a procedurally generated maze adventure.
   Pure canvas + DOM, no external resources. Every level is built from a
   fixed seed, so the same level always generates the same labyrinth. */

/* ============================== utilities ============================== */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
}

const store = {
  read() {
    try { return JSON.parse(localStorage.getItem('ember-labyrinth') || '{}'); }
    catch (e) { return {}; }
  },
  write(data) {
    try { localStorage.setItem('ember-labyrinth', JSON.stringify(data)); } catch (e) { /* private mode */ }
  }
};

/* ============================== themes & levels ============================== */
const THEMES = [
  { name: 'Verdant Halls',   floorA: '#16241c', floorB: '#12201a', wall: '#3f7d55', wallTop: '#6fbf8a', glow: '#b8ffc9', fog: '#050a07' },
  { name: 'Ember Depths',    floorA: '#2a1710', floorB: '#221209', wall: '#8a4a26', wallTop: '#e08a4c', glow: '#ffd9a8', fog: '#0d0503' },
  { name: 'Frost Vault',     floorA: '#14222e', floorB: '#101c26', wall: '#3d6d8f', wallTop: '#7fc4e8', glow: '#d8f4ff', fog: '#04090f' },
  { name: 'Arcane Library',  floorA: '#211631', floorB: '#1a1128', wall: '#5f4491', wallTop: '#a07fd6', glow: '#e6d4ff', fog: '#08040f' },
  { name: 'Sunken Temple',   floorA: '#12262a', floorB: '#0e1f23', wall: '#2f7d7a', wallTop: '#5fc9c0', glow: '#c8fff4', fog: '#030a0b' },
  { name: 'Gilded Crypt',    floorA: '#29200f', floorB: '#211a0c', wall: '#8a7226', wallTop: '#e3c35c', glow: '#fff3c4', fog: '#0c0802' },
  { name: 'Crimson Court',   floorA: '#2b1218', floorB: '#230e14', wall: '#8f3350', wallTop: '#e06a8a', glow: '#ffd0dd', fog: '#0e0307' },
  { name: 'Storm Bastion',   floorA: '#182030', floorB: '#131a28', wall: '#46598a', wallTop: '#8298cc', glow: '#dbe6ff', fog: '#05070d' },
  { name: 'Void Garden',     floorA: '#1c1426', floorB: '#150f1f', wall: '#4c3a75', wallTop: '#8a6fd1', glow: '#e2d4ff', fog: '#06030d' },
  { name: 'The Ember Crown', floorA: '#2e1a0c', floorB: '#251408', wall: '#a85a1e', wallTop: '#ffb454', glow: '#ffe9c4', fog: '#0f0601' }
];
const CAMPAIGN_LEVELS = 10;

function levelSpec(level) {
  const t = Math.min(level, 14);
  return {
    w: Math.min(13 + (t - 1) * 2, 37),
    h: Math.min(9 + Math.floor((t - 1) * 1.15), 23),
    wardens: clamp(1 + Math.floor(level / 2), 1, 6),
    gems: 6 + level * 2,
    braid: clamp(0.05 + level * 0.012, 0.05, 0.2),
    theme: THEMES[(level - 1) % THEMES.length]
  };
}

/* ============================== maze generation ============================== */
/* Cells are W x H. vWalls[y][x] is the wall on the left edge of cell (x,y)
   (x in 0..W); hWalls[y][x] is the wall on the top edge (y in 0..H). */
function generateMaze(w, h, braid, rng) {
  const vWalls = Array.from({ length: h }, () => new Array(w + 1).fill(true));
  const hWalls = Array.from({ length: h + 1 }, () => new Array(w).fill(true));
  const seen = new Uint8Array(w * h);
  const stack = [[0, 0]];
  seen[0] = 1;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of dirs) {
      const nx = cx + dx, ny = cy + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h && !seen[ny * w + nx]) options.push([nx, ny, dx, dy]);
    }
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, dx, dy] = options[Math.floor(rng() * options.length)];
    if (dx === 1) vWalls[cy][cx + 1] = false;
    if (dx === -1) vWalls[cy][cx] = false;
    if (dy === 1) hWalls[cy + 1][cx] = false;
    if (dy === -1) hWalls[cy][cx] = false;
    seen[ny * w + nx] = 1;
    stack.push([nx, ny]);
  }
  /* Braiding: knock out some interior walls so the maze has loops and
     escape routes instead of being a pure tree of dead ends. */
  for (let y = 0; y < h; y++) {
    for (let x = 1; x < w; x++) if (vWalls[y][x] && rng() < braid) vWalls[y][x] = false;
  }
  for (let y = 1; y < h; y++) {
    for (let x = 0; x < w; x++) if (hWalls[y][x] && rng() < braid) hWalls[y][x] = false;
  }
  return { w, h, vWalls, hWalls };
}

function neighbours(maze, x, y) {
  const out = [];
  if (!maze.vWalls[y][x]) out.push([x - 1, y]);
  if (!maze.vWalls[y][x + 1]) out.push([x + 1, y]);
  if (!maze.hWalls[y][x]) out.push([x, y - 1]);
  if (!maze.hWalls[y + 1][x]) out.push([x, y + 1]);
  return out;
}

/* Breadth-first distances + parents from a start cell. */
function bfs(maze, sx, sy) {
  const { w, h } = maze;
  const dist = new Int32Array(w * h).fill(-1);
  const parent = new Int32Array(w * h).fill(-1);
  const queue = [sy * w + sx];
  dist[sy * w + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head], cx = cur % w, cy = Math.floor(cur / w);
    for (const [nx, ny] of neighbours(maze, cx, cy)) {
      const n = ny * w + nx;
      if (dist[n] === -1) { dist[n] = dist[cur] + 1; parent[n] = cur; queue.push(n); }
    }
  }
  return { dist, parent };
}

function pathTo(maze, parent, sx, sy, tx, ty) {
  const { w } = maze;
  const path = [];
  let cur = ty * w + tx;
  const start = sy * w + sx;
  if (cur !== start && parent[cur] === -1) return path;
  while (cur !== start && cur !== -1) {
    path.push([cur % w, Math.floor(cur / w)]);
    cur = parent[cur];
  }
  path.reverse();
  return path;
}

/* ============================== sound ============================== */
const Sound = {
  ctx: null, muted: false,
  ensure() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  tone(freq, dur, type, gain, slideTo) {
    if (this.muted) return;
    this.ensure();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain || 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  },
  gem() { this.tone(1180, 0.12, 'sine', 0.06, 1760); },
  key() { this.tone(660, 0.14, 'triangle', 0.09); setTimeout(() => this.tone(990, 0.2, 'triangle', 0.09), 90); },
  hurt() { this.tone(220, 0.25, 'sawtooth', 0.07, 90); },
  power() { this.tone(520, 0.18, 'triangle', 0.08, 1040); },
  banish() { this.tone(880, 0.22, 'square', 0.05, 220); },
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.24, 'triangle', 0.09), i * 120)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => this.tone(f, 0.28, 'triangle', 0.08), i * 150)); },
  locked() { this.tone(180, 0.12, 'square', 0.05); }
};

/* ============================== game state ============================== */
const canvas = $('board');
const ctx = canvas.getContext('2d');
const minimap = $('minimap');
const mctx = minimap.getContext('2d');

const G = {
  mode: 'title',           // title | playing | paused | help | levels | complete | gameover | victory
  returnMode: 'title',
  level: 1,
  maze: null, theme: THEMES[0],
  start: { x: 0, y: 0 }, exit: { x: 0, y: 0 }, keyCell: { x: 0, y: 0 },
  player: { x: 0.5, y: 0.5, dirX: 1, dirY: 0, moving: false, invuln: 0, trail: [] },
  wardens: [], gems: [], powerups: [],
  hasKey: false, gemsGot: 0, gemsTotal: 0,
  hearts: 3, score: 0, scoreAtStart: 0, time: 0, par: 60,
  star: 0, frost: 0, lantern: 0,
  explored: null, revealAll: false,
  keys: {}, pathQueue: [], pathTarget: null, stuckTime: 0, repaths: 0, particles: [],
  toastTimer: 0, lockedToastAt: -9, shake: 0,
  progress: Object.assign({ unlocked: 1, stars: {}, best: 0, cleared: 0 }, store.read()),
  hudCache: {}
};

const params = new URLSearchParams(location.search);
if (params.get('reveal') === '1') G.revealAll = true;

function saveProgress() { store.write(G.progress); }

/* ============================== level setup ============================== */
function buildLevel(level) {
  const spec = levelSpec(level);
  const rng = mulberry32(0x9E3779B9 ^ (level * 2654435761));
  const maze = generateMaze(spec.w, spec.h, spec.braid, rng);
  G.maze = maze;
  G.theme = spec.theme;
  G.level = level;

  const start = { x: 0, y: spec.h - 1 };
  G.start = start;
  const fromStart = bfs(maze, start.x, start.y);

  /* Exit: the farthest reachable cell from the start. */
  let exit = start, best = -1;
  for (let y = 0; y < spec.h; y++) for (let x = 0; x < spec.w; x++) {
    const d = fromStart.dist[y * spec.w + x];
    if (d > best) { best = d; exit = { x, y }; }
  }
  G.exit = exit;

  /* Key: far from the start and far from the exit, so the route bends. */
  const fromExit = bfs(maze, exit.x, exit.y);
  let keyCell = start, keyScore = -1;
  for (let y = 0; y < spec.h; y++) for (let x = 0; x < spec.w; x++) {
    if ((x === start.x && y === start.y) || (x === exit.x && y === exit.y)) continue;
    const dS = fromStart.dist[y * spec.w + x];
    const dE = fromExit.dist[y * spec.w + x];
    const s = Math.min(dS, dE) * 2 + dS + rng() * 4;
    if (s > keyScore) { keyScore = s; keyCell = { x, y }; }
  }
  G.keyCell = keyCell;
  G.par = Math.max(18, (fromStart.dist[keyCell.y * spec.w + keyCell.x] +
    fromExit.dist[keyCell.y * spec.w + keyCell.x]) * 0.42);

  const occupied = new Set([
    start.y * spec.w + start.x, exit.y * spec.w + exit.x, keyCell.y * spec.w + keyCell.x
  ]);
  const freeCell = (minDist) => {
    for (let tries = 0; tries < 300; tries++) {
      const x = Math.floor(rng() * spec.w), y = Math.floor(rng() * spec.h);
      const id = y * spec.w + x;
      if (!occupied.has(id) && fromStart.dist[id] >= minDist) { occupied.add(id); return { x, y }; }
    }
    return null;
  };

  G.gems = [];
  for (let i = 0; i < spec.gems; i++) {
    const c = freeCell(3);
    if (c) G.gems.push({ x: c.x, y: c.y, taken: false, phase: rng() * Math.PI * 2 });
  }
  G.gemsTotal = G.gems.length;
  G.gemsGot = 0;

  const kinds = ['star', 'frost', 'lantern', 'heart'];
  G.powerups = [];
  for (let i = 0; i < Math.min(2 + Math.floor(level / 3), 4); i++) {
    const c = freeCell(5);
    if (c) G.powerups.push({ x: c.x, y: c.y, type: kinds[i % kinds.length], taken: false, phase: rng() * Math.PI * 2 });
  }

  const fromKey = bfs(maze, keyCell.x, keyCell.y);
  const wardenCell = () => {
    for (let tries = 0; tries < 300; tries++) {
      const x = Math.floor(rng() * spec.w), y = Math.floor(rng() * spec.h);
      const id = y * spec.w + x;
      if (!occupied.has(id) && fromStart.dist[id] >= Math.floor(best * 0.45) &&
          fromKey.dist[id] >= 5 && fromExit.dist[id] >= 5) {
        occupied.add(id);
        return { x, y };
      }
    }
    return freeCell(Math.floor(best * 0.45));
  };
  G.wardens = [];
  for (let i = 0; i < spec.wardens; i++) {
    const c = wardenCell() || { x: spec.w - 1, y: 0 };
    G.wardens.push({
      x: c.x + 0.5, y: c.y + 0.5, home: c,
      kind: i % 2 === 0 ? 'chaser' : 'patroller',
      speed: 1.3 + level * 0.08 + (i % 2) * 0.2,
      path: [], repath: rng() * 0.4, banished: 0, phase: rng() * Math.PI * 2
    });
  }

  G.player.x = start.x + 0.5;
  G.player.y = start.y + 0.5;
  G.player.dirX = 1; G.player.dirY = 0;
  G.player.invuln = 0;
  G.player.trail = [];
  G.hasKey = false;
  G.time = 0;
  G.star = 0; G.frost = 0; G.lantern = 0;
  G.pathQueue = [];
  G.pathTarget = null;
  G.particles = [];
  G.explored = new Uint8Array(spec.w * spec.h);
  markExplored();
  $('level-name').textContent = 'Level ' + level + ' · ' + spec.theme.name +
    (level > CAMPAIGN_LEVELS ? ' (endless)' : '');
  updateQuest();
  updateHud(true);
}

function startLevel(level, keepScore) {
  if (!keepScore) { G.score = 0; G.hearts = 3; }
  buildLevel(level);
  G.scoreAtStart = G.score;
  G.mode = 'playing';
  hideOverlay();
  toast('Level ' + level + ' — find the ember key');
}

function markExplored() {
  if (!G.maze) return;
  const { w, h } = G.maze;
  const px = Math.floor(G.player.x), py = Math.floor(G.player.y);
  const radius = G.lantern > 0 ? 6.4 : 3.9;
  for (let y = Math.max(0, py - 7); y <= Math.min(h - 1, py + 7); y++) {
    for (let x = Math.max(0, px - 7); x <= Math.min(w - 1, px + 7); x++) {
      if (dist2(x + 0.5, y + 0.5, G.player.x, G.player.y) <= radius * radius) {
        G.explored[y * w + x] = 1;
      }
    }
  }
}

/* ============================== movement & collision ============================== */
const PLAYER_R = 0.3;

function collides(x, y) {
  const { w, h, vWalls, hWalls } = G.maze;
  if (x < PLAYER_R || y < PLAYER_R || x > w - PLAYER_R || y > h - PLAYER_R) return true;
  const cx = Math.floor(x), cy = Math.floor(y);
  for (let gy = cy - 1; gy <= cy + 1; gy++) {
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      /* vertical wall segment on the left edge of cell (gx,gy) */
      if (gx >= 0 && gx <= w && gy >= 0 && gy < h && vWalls[gy][gx]) {
        const nearY = clamp(y, gy, gy + 1);
        if (dist2(x, y, gx, nearY) < PLAYER_R * PLAYER_R) return true;
      }
      /* horizontal wall segment on the top edge of cell (gx,gy) */
      if (gx >= 0 && gx < w && gy >= 0 && gy <= h && hWalls[gy][gx]) {
        const nearX = clamp(x, gx, gx + 1);
        if (dist2(x, y, nearX, gy) < PLAYER_R * PLAYER_R) return true;
      }
    }
  }
  return false;
}

function movePlayer(dt) {
  let dx = 0, dy = 0;
  if (G.keys.left) dx -= 1;
  if (G.keys.right) dx += 1;
  if (G.keys.up) dy -= 1;
  if (G.keys.down) dy += 1;

  if (dx !== 0 || dy !== 0) {
    G.pathQueue = [];
    G.pathTarget = null;
  } else if (G.pathTarget) {
    G.routeTimer = (G.routeTimer || 0) + dt;
    if (G.routeTimer > 1.2 && !G.evading) walkTo(G.pathTarget.x, G.pathTarget.y, true);
    if (G.star <= 0 && G.frost <= 0 && G.player.invuln <= 0) {
    /* Click-to-walk dodges: if a warden is about to meet you head-on in a
       corridor, step aside into the safest neighbouring cell, then resume
       the journey once it has passed. */
    let nearest = null, nearestD = 1.7;
    for (const wd of G.wardens) {
      if (wd.banished > 0) continue;
      const d = Math.hypot(wd.x - G.player.x, wd.y - G.player.y);
      if (d < nearestD) { nearestD = d; nearest = wd; }
    }
    if (nearest) {
      const pcx = Math.floor(G.player.x), pcy = Math.floor(G.player.y);
      const options = [[pcx, pcy], ...neighbours(G.maze, pcx, pcy)];
      let bestCell = null, bestScore = -1;
      for (const [ox, oy] of options) {
        let minD = Infinity;
        for (const wd of G.wardens) {
          if (wd.banished > 0) continue;
          minD = Math.min(minD, Math.hypot(wd.x - (ox + 0.5), wd.y - (oy + 0.5)));
        }
        if (minD > bestScore) { bestScore = minD; bestCell = [ox, oy]; }
      }
      if (bestCell && (bestCell[0] !== pcx || bestCell[1] !== pcy)) {
        G.pathQueue = [bestCell];
        G.evading = true;
      }
    } else if (G.evading) {
      G.evading = false;
      walkTo(G.pathTarget.x, G.pathTarget.y, true);
    }
    if (G.pathQueue.length) {
      const [tx, ty] = G.pathQueue[0];
      const vx = tx + 0.5 - G.player.x, vy = ty + 0.5 - G.player.y;
      if (Math.abs(vx) < 0.13 && Math.abs(vy) < 0.13) G.pathQueue.shift();
      else { dx = vx; dy = vy; }
    }
    } else if (G.pathQueue.length) {
      const [tx, ty] = G.pathQueue[0];
      const vx = tx + 0.5 - G.player.x, vy = ty + 0.5 - G.player.y;
      if (Math.abs(vx) < 0.13 && Math.abs(vy) < 0.13) {
        G.pathQueue.shift();
        if (!G.pathQueue.length) G.pathTarget = null;
      } else { dx = vx; dy = vy; }
    }
  } else if (G.pathQueue.length) {
    const [tx, ty] = G.pathQueue[0];
    const vx = tx + 0.5 - G.player.x, vy = ty + 0.5 - G.player.y;
    if (Math.abs(vx) < 0.13 && Math.abs(vy) < 0.13) {
      G.pathQueue.shift();
      if (!G.pathQueue.length) G.pathTarget = null;
    } else { dx = vx; dy = vy; }
  }

  G.player.moving = dx !== 0 || dy !== 0;
  if (!G.player.moving) return;
  const len = Math.hypot(dx, dy);
  dx /= len; dy /= len;
  G.player.dirX = dx; G.player.dirY = dy;
  const speed = 4.4 * (G.star > 0 ? 1.12 : 1);
  const beforeX = G.player.x, beforeY = G.player.y;
  const nx = G.player.x + dx * speed * dt;
  if (!collides(nx, G.player.y)) G.player.x = nx;
  const ny = G.player.y + dy * speed * dt;
  if (!collides(G.player.x, ny)) G.player.y = ny;

  /* Click-to-walk robustness: if a corner snags the route, repath from the
     current cell instead of pushing against the wall forever. */
  if (G.pathTarget) {
    const moved = Math.hypot(G.player.x - beforeX, G.player.y - beforeY);
    if (moved < speed * dt * 0.25) {
      G.stuckTime += dt;
      if (G.stuckTime > 0.45) {
        G.stuckTime = 0;
        if (++G.repaths > 4) { G.pathQueue = []; G.pathTarget = null; G.repaths = 0; }
        else walkTo(G.pathTarget.x, G.pathTarget.y, true);
      }
    } else {
      G.stuckTime = 0;
      G.repaths = 0;
    }
  }

  G.player.trail.push({ x: G.player.x, y: G.player.y, life: 0.35 });
  if (G.player.trail.length > 26) G.player.trail.shift();
}

function moveWardens(dt) {
  const pcx = Math.floor(G.player.x), pcy = Math.floor(G.player.y);
  for (const wd of G.wardens) {
    if (wd.banished > 0) { wd.banished -= dt; continue; }
    if (G.frost > 0) continue;
    wd.repath -= dt;
    if (wd.repath <= 0 || !wd.path.length) {
      wd.repath = 0.45;
      const wx = Math.floor(wd.x), wy = Math.floor(wd.y);
      let tx, ty;
      /* Chasers hunt by shortest path, but only while they can sense the
         player nearby; beyond that they fall back to patrolling, so the
         fog is a real hiding place and not just decoration. */
      const sense = Math.min(6.5 + G.level * 0.35, 10.5);
      const hunting = wd.kind === 'chaser' &&
        Math.hypot(G.player.x - wd.x, G.player.y - wd.y) <= sense;
      if (hunting) { tx = pcx; ty = pcy; }
      else {
        const near = bfs(G.maze, wx, wy);
        let bestCell = [wx, wy], bestScore = -1;
        for (let i = 0; i < 24; i++) {
          const rx = Math.floor(Math.random() * G.maze.w);
          const ry = Math.floor(Math.random() * G.maze.h);
          const d = near.dist[ry * G.maze.w + rx];
          if (d > 4 && d < 16 && d > bestScore) { bestScore = d; bestCell = [rx, ry]; }
        }
        [tx, ty] = bestCell;
      }
      const { parent } = bfs(G.maze, wx, wy);
      wd.path = pathTo(G.maze, parent, wx, wy, tx, ty);
    }
    if (!wd.path.length) continue;
    const [tx, ty] = wd.path[0];
    const vx = tx + 0.5 - wd.x, vy = ty + 0.5 - wd.y;
    const d = Math.hypot(vx, vy);
    const step = wd.speed * dt;
    if (d <= step) { wd.x = tx + 0.5; wd.y = ty + 0.5; wd.path.shift(); }
    else { wd.x += (vx / d) * step; wd.y += (vy / d) * step; }
  }
}

/* ============================== pickups, hits, win/lose ============================== */
function burst(x, y, color, n) {
  for (let i = 0; i < (n || 14); i++) {
    const a = Math.random() * Math.PI * 2, s = 0.8 + Math.random() * 2.2;
    G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.55, color });
  }
}

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  G.toastTimer = 2.2;
}

function checkInteractions(dt) {
  const px = G.player.x, py = G.player.y;
  const cellX = Math.floor(px), cellY = Math.floor(py);

  if (!G.hasKey && cellX === G.keyCell.x && cellY === G.keyCell.y &&
      dist2(px, py, G.keyCell.x + 0.5, G.keyCell.y + 0.5) < 0.2) {
    G.hasKey = true;
    G.score += 250;
    Sound.key();
    burst(px, py, '#ffb454', 22);
    toast('Ember key claimed — the gate is open');
    updateQuest();
  }

  for (const gem of G.gems) {
    if (!gem.taken && dist2(px, py, gem.x + 0.5, gem.y + 0.5) < 0.16) {
      gem.taken = true;
      G.gemsGot++;
      G.score += 100;
      Sound.gem();
      burst(gem.x + 0.5, gem.y + 0.5, '#7fe7ff', 10);
      updateQuest();
    }
  }

  for (const p of G.powerups) {
    if (p.taken || dist2(px, py, p.x + 0.5, p.y + 0.5) >= 0.18) continue;
    p.taken = true;
    Sound.power();
    if (p.type === 'star') { G.star = 8; toast('Starlight — wardens cannot touch you'); burst(px, py, '#ffe066', 20); }
    if (p.type === 'frost') { G.frost = 6; toast('Frost sigil — wardens are stilled'); burst(px, py, '#a8e6ff', 20); }
    if (p.type === 'lantern') { G.lantern = 14; toast('Lantern lit — the fog retreats'); burst(px, py, '#ffd9a8', 20); }
    if (p.type === 'heart') {
      if (G.hearts < 5) { G.hearts++; toast('+1 heart'); }
      else { G.score += 300; toast('Full hearts — +300 score'); }
      burst(px, py, '#ff8fa3', 16);
    }
  }

  if (G.player.invuln > 0) G.player.invuln -= dt;
  for (const wd of G.wardens) {
    if (wd.banished > 0) continue;
    if (dist2(px, py, wd.x, wd.y) >= 0.22) continue;
    if (G.star > 0) {
      wd.banished = 5;
      wd.x = wd.home.x + 0.5; wd.y = wd.home.y + 0.5; wd.path = [];
      G.score += 200;
      Sound.banish();
      burst(wd.x, wd.y, '#c9a7ff', 24);
      toast('Warden banished +200');
    } else if (G.player.invuln <= 0 && G.frost <= 0) {
      G.hearts--;
      G.shake = 0.35;
      Sound.hurt();
      burst(px, py, '#ff6b6b', 20);
      if (G.hearts <= 0) { gameOver(); return; }
      toast('Caught by a warden — ' + G.hearts + (G.hearts === 1 ? ' heart' : ' hearts') + ' left');
      /* The warden that caught you drags you back, then returns home and
         rests — the retry is a fresh run, not an ambush at the door. */
      wd.banished = 4;
      wd.x = wd.home.x + 0.5; wd.y = wd.home.y + 0.5; wd.path = [];
      G.player.x = G.start.x + 0.5;
      G.player.y = G.start.y + 0.5;
      G.player.invuln = 2;
      /* Resume a click-to-walk journey from the entrance. */
      if (G.pathTarget) walkTo(G.pathTarget.x, G.pathTarget.y);
      else G.pathQueue = [];
    }
  }

  if (cellX === G.exit.x && cellY === G.exit.y &&
      dist2(px, py, G.exit.x + 0.5, G.exit.y + 0.5) < 0.18) {
    if (G.hasKey) completeLevel();
    else if (G.time - G.lockedToastAt > 2.5) {
      G.lockedToastAt = G.time;
      Sound.locked();
      toast('The gate is locked — find the ember key');
    }
  }
}

function completeLevel() {
  const timeBonus = Math.max(0, Math.round((G.par * 1.6 - G.time) * 6));
  const heartBonus = G.hearts * 150;
  G.score += 500 + timeBonus + heartBonus;
  const stars = 1 + (G.gemsGot >= Math.ceil(G.gemsTotal * 0.6) ? 1 : 0) +
    (G.time <= G.par ? 1 : 0);
  const prog = G.progress;
  prog.stars[G.level] = Math.max(prog.stars[G.level] || 0, stars);
  prog.unlocked = Math.max(prog.unlocked, Math.min(G.level + 1, CAMPAIGN_LEVELS));
  prog.cleared = Math.max(prog.cleared, Math.min(G.level, CAMPAIGN_LEVELS));
  prog.best = Math.max(prog.best, G.score);
  saveProgress();
  Sound.win();
  burst(G.exit.x + 0.5, G.exit.y + 0.5, '#5fd68a', 36);

  const last = G.level === CAMPAIGN_LEVELS;
  G.mode = last ? 'victory' : 'complete';
  showOverlay({
    title: last ? 'The Ember Crown is yours' : 'Level ' + G.level + ' escaped',
    body: last
      ? 'Ten labyrinths behind you, the crown still warm. Keep going into the endless depths, or replay a level to chase three stars.'
      : 'The gate sighs shut behind you. The next labyrinth is already shifting its walls.',
    stars,
    stats: [
      ['Time', fmtTime(G.time)], ['Par', fmtTime(G.par)],
      ['Gems', G.gemsGot + '/' + G.gemsTotal], ['Score', G.score]
    ],
    primary: last ? 'Into the endless depths' : 'Next level',
    onPrimary: () => startLevel(G.level + 1, true),
    secondary: 'Level select',
    onSecondary: () => showLevels()
  });
  updateProgressLine();
}

function gameOver() {
  G.progress.best = Math.max(G.progress.best, G.score);
  saveProgress();
  Sound.lose();
  G.mode = 'gameover';
  showOverlay({
    title: 'The labyrinth keeps you',
    body: 'The wardens close in and the ember light gutters out on level ' + G.level +
      '. The maze remembers — try a different route.',
    stats: [
      ['Level', G.level], ['Time', fmtTime(G.time)],
      ['Gems', G.gemsGot + '/' + G.gemsTotal], ['Score', G.score]
    ],
    primary: 'Try again',
    onPrimary: () => { G.hearts = 3; G.score = G.scoreAtStart; buildLevel(G.level); G.mode = 'playing'; hideOverlay(); },
    secondary: 'Level select',
    onSecondary: () => showLevels()
  });
  updateProgressLine();
}

/* ============================== overlay / HUD ============================== */
let overlayPrimaryFn = null, overlaySecondaryFn = null;

function showOverlay(opts) {
  $('overlay-title').textContent = opts.title;
  $('overlay-body').innerHTML = opts.body || '';
  const starsEl = $('overlay-stars');
  if (opts.stars) {
    starsEl.innerHTML = [1, 2, 3].map((i) =>
      '<span class="' + (i <= opts.stars ? 'lit' : '') + '">★</span>').join('');
    starsEl.classList.remove('hidden');
  } else starsEl.classList.add('hidden');
  const statsEl = $('overlay-stats');
  if (opts.stats) {
    statsEl.innerHTML = opts.stats.map(([k, v]) =>
      '<div><span>' + k + '</span><b>' + v + '</b></div>').join('');
    statsEl.classList.remove('hidden');
  } else statsEl.classList.add('hidden');
  $('level-grid').classList.add('hidden');
  const primary = $('overlay-primary');
  primary.textContent = opts.primary || 'Start';
  primary.classList.remove('hidden');
  overlayPrimaryFn = opts.onPrimary || null;
  const secondary = $('overlay-secondary');
  if (opts.secondary) {
    secondary.textContent = opts.secondary;
    secondary.classList.remove('hidden');
    overlaySecondaryFn = opts.onSecondary || null;
  } else {
    secondary.classList.add('hidden');
    overlaySecondaryFn = null;
  }
  $('overlay').classList.remove('hidden');
}

function hideOverlay() { $('overlay').classList.add('hidden'); }

function showTitle() {
  G.mode = 'title';
  showOverlay({
    title: 'Ember Labyrinth',
    body: 'Ten shifting labyrinths guard the Ember Crown. In each one, <b>find the ember key</b>, ' +
      'gather what gems you dare, and <b>escape through the gate</b> — while the wardens hunt you ' +
      'by the shortest path. Fog hides the corridors you have not walked; the minimap remembers them.',
    primary: G.progress.unlocked > 1 ? 'Continue · Level ' + G.progress.unlocked : 'Enter the labyrinth',
    onPrimary: () => startLevel(Math.min(G.progress.unlocked, CAMPAIGN_LEVELS), false),
    secondary: 'Level select',
    onSecondary: () => showLevels()
  });
}

function showHelp() {
  G.returnMode = G.mode === 'help' ? 'title' : G.mode;
  G.mode = 'help';
  showOverlay({
    title: 'How to play',
    body: '<b>Move</b> with WASD / arrow keys, click or tap a corridor to walk there, or swipe. ' +
      '<b>Goal:</b> claim the ember key, then reach the green gate. Gems are worth 100, the key 250, ' +
      'escaping 500 plus time and heart bonuses. Three stars need most of the gems and a finish under par.<br><br>' +
      '<b>Wardens</b> chase or patrol by shortest path — being caught costs a heart and sends you to the entrance. ' +
      '<b>★ Starlight</b> makes you untouchable and banishes wardens on contact. ' +
      '<b>❄ Frost</b> stills every warden. <b>Lantern</b> pushes back the fog. <b>♥ Heart</b> restores health.',
    primary: G.returnMode === 'playing' || G.returnMode === 'paused' ? 'Back to the maze' : 'Enter the labyrinth',
    onPrimary: () => {
      if (G.returnMode === 'playing' || G.returnMode === 'paused') { G.mode = 'playing'; hideOverlay(); }
      else startLevel(Math.min(G.progress.unlocked, CAMPAIGN_LEVELS), false);
    },
    secondary: 'Level select',
    onSecondary: () => showLevels()
  });
}

function showLevels() {
  G.mode = 'levels';
  showOverlay({
    title: 'Level select',
    body: 'Levels unlock as you escape. Stars mark your best escape in each labyrinth.',
    primary: 'Back',
    onPrimary: () => { if (G.maze && G.time > 0) { G.mode = 'paused'; showPause(); } else showTitle(); }
  });
  const grid = $('level-grid');
  grid.innerHTML = '';
  for (let lv = 1; lv <= CAMPAIGN_LEVELS; lv++) {
    const btn = document.createElement('button');
    const stars = G.progress.stars[lv] || 0;
    btn.innerHTML = lv + '<small>' + (lv <= G.progress.unlocked
      ? ('★'.repeat(stars) + '☆'.repeat(3 - stars)) : 'locked') + '</small>';
    btn.disabled = lv > G.progress.unlocked;
    if (lv === G.level) btn.classList.add('current');
    btn.title = 'Level ' + lv + ' · ' + THEMES[(lv - 1) % THEMES.length].name;
    btn.addEventListener('click', () => startLevel(lv, false));
    grid.appendChild(btn);
  }
  grid.classList.remove('hidden');
}

function showPause() {
  G.mode = 'paused';
  showOverlay({
    title: 'Paused',
    body: 'The wardens hold their breath. Level ' + G.level + ' · ' + G.theme.name +
      ' — ' + (G.hasKey ? 'key in hand, gate open.' : 'the key is still out there.'),
    primary: 'Resume',
    onPrimary: () => { G.mode = 'playing'; hideOverlay(); },
    secondary: 'Restart level',
    onSecondary: () => { G.score = G.scoreAtStart; buildLevel(G.level); G.mode = 'playing'; hideOverlay(); }
  });
}

function updateQuest() {
  $('quest-key').classList.toggle('done', G.hasKey);
  $('quest-gems').classList.toggle('done', G.gemsTotal > 0 && G.gemsGot >= Math.ceil(G.gemsTotal * 0.6));
  $('quest-gems').textContent = 'Gather gems for bonus score (' + G.gemsGot + '/' + G.gemsTotal + ')';
  $('quest-exit').classList.toggle('done', false);
}

function updateProgressLine() {
  $('progress-line').textContent = 'Best score ' + G.progress.best +
    ' · Levels cleared ' + G.progress.cleared + '/' + CAMPAIGN_LEVELS;
}

function setHud(id, value) {
  if (G.hudCache[id] !== value) { G.hudCache[id] = value; $(id).textContent = value; }
}

function updateHud(force) {
  if (force) G.hudCache = {};
  setHud('hud-score', String(G.score));
  setHud('hud-time', fmtTime(G.time));
  setHud('hud-gems', G.gemsGot + '/' + G.gemsTotal);
  setHud('hud-key', G.hasKey ? '⚿ held' : '—');
  $('hud-key').className = 'hud-value ' + (G.hasKey ? 'key-held' : 'key-missing');
  setHud('hud-hearts', '♥'.repeat(Math.max(0, G.hearts)) + '♡'.repeat(Math.max(0, 3 - G.hearts)));
  const power = G.star > 0 ? ['★ Starlight', G.star / 8]
    : G.frost > 0 ? ['❄ Frost', G.frost / 6]
    : G.lantern > 0 ? ['Lantern', G.lantern / 14] : null;
  $('power-row').classList.toggle('hidden', !power);
  if (power) {
    $('power-label').textContent = power[0];
    $('power-fill').style.width = Math.round(clamp(power[1], 0, 1) * 100) + '%';
  }
}

/* ============================== rendering ============================== */
function boardGeom() {
  const { w, h } = G.maze;
  const cell = Math.min(canvas.width / w, canvas.height / h);
  return { cell, ox: (canvas.width - cell * w) / 2, oy: (canvas.height - cell * h) / 2 };
}

function draw(now) {
  const { w, h, vWalls, hWalls } = G.maze;
  const theme = G.theme;
  const { cell, ox, oy } = boardGeom();
  const X = (gx) => ox + gx * cell;
  const Y = (gy) => oy + gy * cell;

  ctx.save();
  if (G.shake > 0) {
    ctx.translate((Math.random() - 0.5) * 10 * G.shake, (Math.random() - 0.5) * 10 * G.shake);
  }
  ctx.fillStyle = theme.fog;
  ctx.fillRect(-16, -16, canvas.width + 32, canvas.height + 32);

  /* floor */
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? theme.floorA : theme.floorB;
      ctx.fillRect(X(x), Y(y), cell + 0.5, cell + 0.5);
    }
  }
  /* start + exit pads */
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.beginPath(); ctx.arc(X(G.start.x + 0.5), Y(G.start.y + 0.5), cell * 0.34, 0, Math.PI * 2); ctx.fill();

  /* exit gate */
  drawGate(X(G.exit.x), Y(G.exit.y), cell, now);

  /* items */
  if (!G.hasKey) drawKey(X(G.keyCell.x + 0.5), Y(G.keyCell.y + 0.5), cell, now);
  for (const gem of G.gems) if (!gem.taken) drawGem(X(gem.x + 0.5), Y(gem.y + 0.5), cell, now + gem.phase);
  for (const p of G.powerups) if (!p.taken) drawPowerup(p, X(p.x + 0.5), Y(p.y + 0.5), cell, now);

  /* walls: thick rounded segments with a lit top edge */
  ctx.lineCap = 'round';
  const wallW = Math.max(3, cell * 0.16);
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass === 0 ? theme.wall : theme.wallTop;
    ctx.lineWidth = pass === 0 ? wallW : Math.max(1.4, wallW * 0.38);
    const lift = pass === 0 ? 0 : -wallW * 0.22;
    ctx.beginPath();
    for (let y = 0; y < h; y++) for (let x = 0; x <= w; x++) {
      if (vWalls[y][x]) { ctx.moveTo(X(x), Y(y) + lift); ctx.lineTo(X(x), Y(y + 1) + lift); }
    }
    for (let y = 0; y <= h; y++) for (let x = 0; x < w; x++) {
      if (hWalls[y][x]) { ctx.moveTo(X(x), Y(y) + lift); ctx.lineTo(X(x + 1), Y(y) + lift); }
    }
    ctx.stroke();
  }

  /* click-to-move path hint */
  if (G.pathQueue.length > 1) {
    ctx.strokeStyle = 'rgba(255,209,102,0.5)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(X(G.player.x), Y(G.player.y));
    for (const [cx, cy] of G.pathQueue) ctx.lineTo(X(cx + 0.5), Y(cy + 0.5));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /* wardens */
  for (const wd of G.wardens) {
    if (wd.banished > 0) continue;
    drawWarden(X(wd.x), Y(wd.y), cell, now + wd.phase, wd.kind);
  }

  /* player trail + body */
  for (const t of G.player.trail) {
    ctx.fillStyle = 'rgba(255,180,84,' + (0.20 * (t.life / 0.35)).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(X(t.x), Y(t.y), cell * 0.20, 0, Math.PI * 2); ctx.fill();
  }
  drawPlayer(X(G.player.x), Y(G.player.y), cell, now);

  /* particles */
  for (const p of G.particles) {
    ctx.globalAlpha = clamp(p.life / 0.55, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), Math.max(1.6, cell * 0.055), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  /* fog of war */
  if (!G.revealAll && G.mode !== 'title') {
    const radius = G.lantern > 0 ? 6.4 : 3.9;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const d = Math.sqrt(dist2(x + 0.5, y + 0.5, G.player.x, G.player.y));
        let alpha;
        if (d <= radius) alpha = clamp((d - radius * 0.55) / (radius * 0.45), 0, 1) * 0.55;
        else alpha = G.explored[y * w + x] ? 0.55 : 0.88;
        if (alpha > 0.01) {
          ctx.fillStyle = 'rgba(4,6,10,' + alpha.toFixed(3) + ')';
          ctx.fillRect(X(x) - 0.5, Y(y) - 0.5, cell + 1, cell + 1);
        }
      }
    }
    /* torch glow around the player */
    const glowR = cell * (G.lantern > 0 ? 5.2 : 3.1);
    const grad = ctx.createRadialGradient(X(G.player.x), Y(G.player.y), cell * 0.3,
      X(G.player.x), Y(G.player.y), glowR);
    grad.addColorStop(0, 'rgba(255,190,100,0.20)');
    grad.addColorStop(1, 'rgba(255,190,100,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(X(G.player.x) - glowR, Y(G.player.y) - glowR, glowR * 2, glowR * 2);
  }
  ctx.restore();
  if (now - (draw.lastMinimap || 0) > 0.15) {
    draw.lastMinimap = now;
    drawMinimap();
  }
}

function drawGate(x, y, cell, now) {
  const open = G.hasKey;
  const pulse = 0.5 + 0.5 * Math.sin(now * 3);
  ctx.save();
  ctx.fillStyle = open ? 'rgba(95,214,138,' + (0.16 + pulse * 0.12) + ')' : 'rgba(255,107,107,0.10)';
  ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
  ctx.strokeStyle = open ? '#5fd68a' : '#8a5a5a';
  ctx.lineWidth = Math.max(2, cell * 0.07);
  ctx.beginPath();
  ctx.moveTo(x + cell * 0.22, y + cell * 0.92);
  ctx.lineTo(x + cell * 0.22, y + cell * 0.42);
  ctx.quadraticCurveTo(x + cell * 0.5, y + cell * 0.08, x + cell * 0.78, y + cell * 0.42);
  ctx.lineTo(x + cell * 0.78, y + cell * 0.92);
  ctx.stroke();
  ctx.fillStyle = open ? '#b8ffd2' : '#c9a0a0';
  ctx.beginPath(); ctx.arc(x + cell * 0.5, y + cell * 0.55, cell * 0.09, 0, Math.PI * 2); ctx.fill();
  if (!open) ctx.fillRect(x + cell * 0.47, y + cell * 0.55, cell * 0.06, cell * 0.2);
  ctx.restore();
}

function drawKey(x, y, cell, now) {
  const bob = Math.sin(now * 2.6) * cell * 0.05;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(-0.6);
  ctx.strokeStyle = '#ffb454';
  ctx.fillStyle = '#ffb454';
  ctx.lineWidth = Math.max(2, cell * 0.09);
  ctx.shadowColor = 'rgba(255,180,84,0.8)';
  ctx.shadowBlur = cell * 0.35;
  ctx.beginPath(); ctx.arc(-cell * 0.14, 0, cell * 0.15, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(cell * 0.34, 0); ctx.stroke();
  ctx.fillRect(cell * 0.2, 0, cell * 0.07, cell * 0.16);
  ctx.fillRect(cell * 0.31, 0, cell * 0.07, cell * 0.12);
  ctx.restore();
}

function drawGem(x, y, cell, t) {
  const bob = Math.sin(t * 3) * cell * 0.04;
  const r = cell * 0.17;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = 'rgba(127,231,255,0.22)';
  ctx.beginPath(); ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7fe7ff';
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r * 0.75, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.75, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r * 0.38, -r * 0.1); ctx.lineTo(0, r * 0.25); ctx.lineTo(-r * 0.38, -r * 0.1);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawPowerup(p, x, y, cell, now) {
  const bob = Math.sin(now * 2.4 + p.phase) * cell * 0.05;
  const glyphs = { star: '★', frost: '❄', lantern: '✦', heart: '♥' };
  const colors = { star: '#ffe066', frost: '#a8e6ff', lantern: '#ffd9a8', heart: '#ff8fa3' };
  ctx.save();
  ctx.fillStyle = 'rgba(10,14,22,0.72)';
  ctx.beginPath(); ctx.arc(x, y + bob, cell * 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = colors[p.type];
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = colors[p.type];
  ctx.font = '700 ' + Math.round(cell * 0.42) + 'px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(glyphs[p.type], x, y + bob + 1);
  ctx.restore();
}

function drawWarden(x, y, cell, t, kind) {
  const bob = Math.sin(t * 5) * cell * 0.03;
  const r = cell * 0.34;
  ctx.save();
  ctx.translate(x, y + bob);
  if (G.frost > 0) ctx.globalAlpha = 0.75;
  const body = ctx.createLinearGradient(0, -r, 0, r);
  body.addColorStop(0, kind === 'chaser' ? '#5a2a6e' : '#2a3a6e');
  body.addColorStop(1, kind === 'chaser' ? '#33163f' : '#16203f');
  ctx.fillStyle = 'rgba(160,90,255,0.16)';
  ctx.beginPath(); ctx.arc(0, 0, r * 1.35, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.95, -r * 0.55, r * 0.8, r * 0.55);
  ctx.lineTo(r * 0.45, r * 0.35); ctx.lineTo(r * 0.15, r * 0.8);
  ctx.lineTo(-r * 0.15, r * 0.35); ctx.lineTo(-r * 0.45, r * 0.8);
  ctx.lineTo(-r * 0.8, r * 0.55);
  ctx.quadraticCurveTo(-r * 0.95, -r * 0.55, 0, -r);
  ctx.fill();
  ctx.fillStyle = G.frost > 0 ? '#a8e6ff' : '#ff5a5a';
  const eyeY = -r * 0.28, eyeDX = r * 0.34;
  ctx.beginPath(); ctx.arc(-eyeDX, eyeY, r * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(eyeDX, eyeY, r * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawPlayer(x, y, cell, now) {
  const r = cell * 0.32;
  const blink = G.player.invuln > 0 && Math.floor(now * 10) % 2 === 0;
  ctx.save();
  ctx.translate(x, y);
  if (blink) ctx.globalAlpha = 0.35;
  const body = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.15, 0, 0, r);
  body.addColorStop(0, '#ffe9c4');
  body.addColorStop(0.55, '#ffb454');
  body.addColorStop(1, '#e07a2e');
  ctx.fillStyle = body;
  ctx.shadowColor = G.star > 0 ? 'rgba(255,224,102,0.95)' : 'rgba(255,170,80,0.7)';
  ctx.shadowBlur = cell * (G.star > 0 ? 0.75 : 0.45);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  /* ember crest */
  ctx.fillStyle = '#ff7a45';
  const flick = Math.sin(now * 9) * r * 0.08;
  ctx.beginPath();
  ctx.moveTo(-r * 0.32, -r * 0.78);
  ctx.quadraticCurveTo(0, -r * 1.45 + flick, r * 0.32, -r * 0.78);
  ctx.quadraticCurveTo(0, -r * 0.55, -r * 0.32, -r * 0.78);
  ctx.fill();
  /* eyes look toward travel direction */
  const ex = G.player.dirX * r * 0.16, ey = G.player.dirY * r * 0.16;
  ctx.fillStyle = '#2a1602';
  ctx.beginPath(); ctx.arc(-r * 0.32 + ex, -r * 0.08 + ey, r * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(r * 0.32 + ex, -r * 0.08 + ey, r * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2a1602';
  ctx.lineWidth = Math.max(1.4, r * 0.09);
  ctx.beginPath(); ctx.arc(ex, r * 0.18 + ey, r * 0.3, 0.25, Math.PI - 0.25); ctx.stroke();
  if (G.hasKey) {
    ctx.fillStyle = '#fff3c4';
    ctx.font = '700 ' + Math.round(cell * 0.34) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚿', r * 0.95, -r * 0.55);
  }
  ctx.restore();
}

function drawMinimap() {
  const { w, h, vWalls, hWalls } = G.maze;
  const cw = minimap.width / w, ch = minimap.height / h;
  mctx.fillStyle = '#0a0f18';
  mctx.fillRect(0, 0, minimap.width, minimap.height);
  mctx.strokeStyle = 'rgba(157,176,202,0.75)';
  mctx.lineWidth = 1;
  mctx.beginPath();
  for (let y = 0; y < h; y++) for (let x = 0; x <= w; x++) {
    if (vWalls[y][x] && (G.revealAll || G.explored[y * w + Math.min(x, w - 1)])) {
      mctx.moveTo(x * cw, y * ch); mctx.lineTo(x * cw, (y + 1) * ch);
    }
  }
  for (let y = 0; y <= h; y++) for (let x = 0; x < w; x++) {
    if (hWalls[y][x] && (G.revealAll || G.explored[Math.min(y, h - 1) * w + x])) {
      mctx.moveTo(x * cw, y * ch); mctx.lineTo((x + 1) * cw, y * ch);
    }
  }
  mctx.stroke();
  const dot = (gx, gy, color, r) => {
    mctx.fillStyle = color;
    mctx.beginPath(); mctx.arc(gx * cw, gy * ch, r || 3, 0, Math.PI * 2); mctx.fill();
  };
  if (!G.hasKey && (G.revealAll || G.explored[G.keyCell.y * w + G.keyCell.x])) {
    dot(G.keyCell.x + 0.5, G.keyCell.y + 0.5, '#ffb454', 3.4);
  }
  if (G.revealAll || G.explored[G.exit.y * w + G.exit.x]) {
    dot(G.exit.x + 0.5, G.exit.y + 0.5, '#5fd68a', 3.4);
  }
  for (const wd of G.wardens) {
    if (wd.banished <= 0 && (G.revealAll || G.explored[Math.floor(wd.y) * w + Math.floor(wd.x)])) {
      dot(wd.x, wd.y, '#ff6b6b', 2.6);
    }
  }
  dot(G.player.x, G.player.y, '#ffd166', 3.6);
}

/* ============================== main loop ============================== */
let lastTs = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  const now = ts / 1000;
  const dt = clamp(now - (lastTs || now), 0, 0.05);
  lastTs = now;
  if (G.toastTimer > 0) {
    G.toastTimer -= dt;
    if (G.toastTimer <= 0) $('toast').classList.add('hidden');
  }
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt);
  for (const t of G.player.trail) t.life -= dt;
  G.player.trail = G.player.trail.filter((t) => t.life > 0);
  for (const p of G.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.92; p.vy *= 0.92; p.life -= dt;
  }
  G.particles = G.particles.filter((p) => p.life > 0);

  if (G.mode === 'playing') {
    G.time += dt;
    if (G.star > 0) G.star -= dt;
    if (G.frost > 0) G.frost -= dt;
    if (G.lantern > 0) G.lantern -= dt;
    movePlayer(dt);
    moveWardens(dt);
    checkInteractions(dt);
    markExplored();
    updateHud(false);
  }
  if (G.maze) draw(now);
}

/* ============================== input ============================== */
const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down'
};
window.addEventListener('keydown', (e) => {
  if (KEYMAP[e.code]) {
    G.keys[KEYMAP[e.code]] = true;
    Sound.ensure();
    if (G.mode === 'playing') e.preventDefault();
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (G.mode === 'playing') showPause();
    else if (G.mode === 'paused') { G.mode = 'playing'; hideOverlay(); }
  } else if (e.code === 'KeyR') {
    if (G.mode === 'playing' || G.mode === 'paused' || G.mode === 'gameover') {
      G.hearts = Math.max(G.hearts, 1);
      if (G.mode === 'gameover') G.hearts = 3;
      G.score = G.scoreAtStart;
      buildLevel(G.level);
      G.mode = 'playing';
      hideOverlay();
    }
  } else if (e.code === 'KeyH') {
    if (G.mode !== 'help') showHelp();
  } else if (e.code === 'KeyM') {
    toggleSound();
  } else if (e.code === 'Enter' || e.code === 'Space') {
    if (G.mode !== 'playing' && overlayPrimaryFn && !$('overlay').classList.contains('hidden')) {
      e.preventDefault();
      overlayPrimaryFn();
    }
  }
});
window.addEventListener('keyup', (e) => {
  if (KEYMAP[e.code]) G.keys[KEYMAP[e.code]] = false;
});

function canvasCell(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const px = (clientX - rect.left) * (canvas.width / rect.width);
  const py = (clientY - rect.top) * (canvas.height / rect.height);
  const { cell, ox, oy } = boardGeom();
  return { x: Math.floor((px - ox) / cell), y: Math.floor((py - oy) / cell) };
}

let touchStart = null;
canvas.addEventListener('pointerdown', (e) => {
  Sound.ensure();
  touchStart = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointerup', (e) => {
  if (G.mode !== 'playing' || !touchStart) { touchStart = null; return; }
  const dx = e.clientX - touchStart.x, dy = e.clientY - touchStart.y;
  touchStart = null;
  if (Math.hypot(dx, dy) > 28) {
    /* swipe: step one corridor in that direction via pathfinding */
    const dir = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
    const pcx = Math.floor(G.player.x), pcy = Math.floor(G.player.y);
    const tx = clamp(pcx + dir[0] * 3, 0, G.maze.w - 1);
    const ty = clamp(pcy + dir[1] * 3, 0, G.maze.h - 1);
    walkTo(tx, ty);
  } else {
    const c = canvasCell(e.clientX, e.clientY);
    if (c.x >= 0 && c.y >= 0 && c.x < G.maze.w && c.y < G.maze.h) walkTo(c.x, c.y);
  }
});

function walkTo(tx, ty, isRepath) {
  /* Dijkstra over cells where corridors near a warden cost extra, so
     click-to-walk routes around danger instead of through it. The route
     is refreshed while walking (see movePlayer) as wardens move. */
  const { w, h } = G.maze;
  const pcx = Math.floor(G.player.x), pcy = Math.floor(G.player.y);
  const cost = new Float64Array(w * h).fill(Infinity);
  const parent = new Int32Array(w * h).fill(-1);
  const done = new Uint8Array(w * h);
  const startId = pcy * w + pcx, targetId = ty * w + tx;
  cost[startId] = 0;
  const danger = (x, y) => {
    if (x === tx && y === ty) return 0;
    let penalty = 0;
    for (const wd of G.wardens) {
      if (wd.banished > 0 || G.frost > 0 || G.star > 0) continue;
      const d = Math.hypot(wd.x - (x + 0.5), wd.y - (y + 0.5));
      if (d < 3.2) penalty += (3.2 - d) * 5;
    }
    return penalty;
  };
  for (;;) {
    let cur = -1, bestCost = Infinity;
    for (let i = 0; i < w * h; i++) {
      if (!done[i] && cost[i] < bestCost) { bestCost = cost[i]; cur = i; }
    }
    if (cur === -1 || cur === targetId) break;
    done[cur] = 1;
    const cx = cur % w, cy = Math.floor(cur / w);
    for (const [nx, ny] of neighbours(G.maze, cx, cy)) {
      const nid = ny * w + nx;
      const next = cost[cur] + 1 + danger(nx, ny);
      if (next < cost[nid]) { cost[nid] = next; parent[nid] = cur; }
    }
  }
  if (!Number.isFinite(cost[targetId])) return;
  G.pathQueue = pathTo(G.maze, parent, pcx, pcy, tx, ty);
  G.pathTarget = G.pathQueue.length ? { x: tx, y: ty } : null;
  G.routeTimer = 0;
  if (!isRepath) { G.stuckTime = 0; G.repaths = 0; }
}

document.querySelectorAll('#dpad button').forEach((btn) => {
  const dir = btn.dataset.dir;
  const on = (e) => { e.preventDefault(); Sound.ensure(); G.keys[dir] = true; };
  const off = () => { G.keys[dir] = false; };
  btn.addEventListener('pointerdown', on);
  btn.addEventListener('pointerup', off);
  btn.addEventListener('pointerleave', off);
  btn.addEventListener('pointercancel', off);
});

function toggleSound() {
  Sound.muted = !Sound.muted;
  $('btn-sound').classList.toggle('off', Sound.muted);
  if (!Sound.muted) Sound.ensure();
}

$('overlay-primary').addEventListener('click', () => { Sound.ensure(); if (overlayPrimaryFn) overlayPrimaryFn(); });
$('overlay-secondary').addEventListener('click', () => { Sound.ensure(); if (overlaySecondaryFn) overlaySecondaryFn(); });
$('btn-help').addEventListener('click', () => { if (G.mode !== 'help') showHelp(); });
$('btn-sound').addEventListener('click', toggleSound);
$('btn-pause').addEventListener('click', () => {
  if (G.mode === 'playing') showPause();
  else if (G.mode === 'paused') { G.mode = 'playing'; hideOverlay(); }
});
$('btn-restart').addEventListener('click', () => {
  if (G.mode === 'playing' || G.mode === 'paused') {
    G.score = G.scoreAtStart;
    buildLevel(G.level);
    G.mode = 'playing';
    hideOverlay();
  }
});
$('btn-levels').addEventListener('click', () => showLevels());

/* ============================== boot ============================== */
buildLevel(1);
updateProgressLine();
const startParam = parseInt(params.get('level') || '', 10);
if (Number.isFinite(startParam) && startParam >= 1) {
  startLevel(startParam, false);
} else {
  showTitle();
}
requestAnimationFrame(frame);

/* Small handle for headless testing and screenshots. */
window.__maze = {
  state: G,
  startLevel,
  walkTo,
  completeLevel,
  showHelp,
  showLevels
};
