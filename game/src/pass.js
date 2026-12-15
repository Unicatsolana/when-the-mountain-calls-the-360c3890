// The pass itself: nine connected regions up Hollowpeak, generated from one
// seed. This file decides the shape of the mountain — where the regions sit,
// which quest the seed sets, where the gear lies, and how the storm rewrites
// the pass for the walk back down. It knows nothing about turns or drawing.

import { makeRng } from './rng.js';

export const W = 46;
export const H = 24;

// The nine regions snake up the face: east along the foothills, west across
// the middle ledges, east again to the summit. gx/gy place them on the
// minimap; neighbours in the list are joined by a pass (the » tiles).
export const REGION_DEFS = [
  { n: 1, name: 'Trailhead Pines', biome: 'forest', gx: 0, gy: 2 },
  { n: 2, name: 'Scree Slope', biome: 'scree', gx: 1, gy: 2 },
  { n: 3, name: 'Goat Ledges', biome: 'ledge', gx: 2, gy: 2 },
  { n: 4, name: 'The Icefall', biome: 'ice', gx: 2, gy: 1 },
  { n: 5, name: 'Meltwater Tarn', biome: 'tarn', gx: 1, gy: 1 },
  { n: 6, name: 'The Lightless Cave', biome: 'cave', gx: 0, gy: 1 },
  { n: 7, name: 'Windward Ridge', biome: 'ridge', gx: 0, gy: 0 },
  { n: 8, name: 'The White Shoulder', biome: 'snow', gx: 1, gy: 0 },
  { n: 9, name: 'Summit Shrine', biome: 'summit', gx: 2, gy: 0 },
];

// Gear is not treasure for its own sake: each piece opens a named danger.
// `gate` is the tile it lets you cross; the panel tells the player so.
export const GEAR = {
  crampons: { icon: '⌁', name: 'Crampons', why: 'ice slopes ^', gate: '^', foundIn: 2 },
  rope: { icon: '§', name: 'Rope', why: 'meltwater ~', gate: '~', foundIn: 4 },
  lantern: { icon: '✦', name: 'Lantern', why: 'dark cave', gate: null, foundIn: 5 },
  axe: { icon: '⚒', name: 'Ice axe', why: 'cracked X', gate: 'X', foundIn: 6 },
  cloak: { icon: '♜', name: 'Storm-cloak', why: 'storm', gate: null, foundIn: 7 },
};

// Which region's onward pass each gate guards, and the tile that guards it.
const GATES = { 3: '^', 5: '~', 6: 'X' };

const QUESTS = {
  relic: {
    title: 'Recover the Listening Bell',
    text: 'Take the bell from the Summit Shrine, carry it home.',
    clue: (r) => `The bell is in region 9, ${r} — gear lies before every gate.`,
  },
  curse: {
    title: 'Break the Summit Curse',
    text: 'Break the cursed shrine-stone that calls climbers up and keeps them.',
    clue: (r) => `The stone is in region 9, ${r} — carry the cave’s ice axe.`,
  },
  beast: {
    title: 'Drive Out the Hollow Beast',
    text: 'Drive the beast from the Summit Shrine, then get yourself home.',
    clue: (r) => `The beast dens in region 9, ${r} — never stand on red ground.`,
  },
};

export const idx = (x, y) => y * W + x;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

// Tiles nobody walks through, whatever they carry.
export const SOLID = new Set(['#', '♣', '†']);
export function gateGearFor(tile) {
  for (const [key, g] of Object.entries(GEAR)) if (g.gate === tile) return key;
  return null;
}
export function passable(region, x, y, gear) {
  if (!inBounds(x, y)) return false;
  const t = region.grid[idx(x, y)];
  if (SOLID.has(t) || t === '%') return false;
  const need = gateGearFor(t);
  if (need && !(gear && gear.has(need))) return false;
  return true;
}

// Breadth-first distances over walkable tiles. Used for placement, for beast
// pathing, and to prove the storm never seals the way home.
export function distances(region, sx, sy, gear) {
  const dist = new Int16Array(W * H).fill(-1);
  const queue = [idx(sx, sy)];
  dist[idx(sx, sy)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % W, cy = (cur / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (!inBounds(nx, ny) || dist[idx(nx, ny)] >= 0) continue;
      if (!passable(region, nx, ny, gear)) continue;
      dist[idx(nx, ny)] = dist[cur] + 1;
      queue.push(idx(nx, ny));
    }
  }
  return dist;
}

function exitSpot(def, other) {
  // Where the pass to `other` leaves this region: middle of the shared edge.
  if (other.gx > def.gx) return { x: W - 1, y: H >> 1, dir: 'east' };
  if (other.gx < def.gx) return { x: 0, y: H >> 1, dir: 'west' };
  if (other.gy < def.gy) return { x: W >> 1, y: 0, dir: 'north' };
  return { x: W >> 1, y: H - 1, dir: 'south' };
}

const DECOR = {
  forest: [['♣', 0.16], [',', 0.04]],
  scree: [[',', 0.22], ['#', 0.04]],
  ledge: [[',', 0.12], ['#', 0.06]],
  ice: [['*', 0.20], ['^', 0.04]],
  tarn: [['~', 0.07], [',', 0.06], ['♣', 0.06]],
  cave: [[',', 0.07], ['#', 0.08]],
  ridge: [[',', 0.14], ['*', 0.07]],
  snow: [['*', 0.24], [',', 0.04]],
  summit: [['*', 0.14], ['#', 0.04]],
};

function buildRegion(def, rng, questType) {
  const grid = new Array(W * H).fill('.');
  for (let x = 0; x < W; x++) { grid[idx(x, 0)] = '#'; grid[idx(x, H - 1)] = '#'; }
  for (let y = 0; y < H; y++) { grid[idx(0, y)] = '#'; grid[idx(W - 1, y)] = '#'; }

  // Rock clusters: a few drunkard's walks, denser higher up.
  const clusters = 5 + def.n;
  for (let c = 0; c < clusters; c++) {
    let x = rng.range(3, W - 4), y = rng.range(3, H - 4);
    const steps = rng.range(4, 11);
    for (let s = 0; s < steps; s++) {
      grid[idx(x, y)] = '#';
      x = Math.max(1, Math.min(W - 2, x + rng.range(-1, 1)));
      y = Math.max(1, Math.min(H - 2, y + rng.range(-1, 1)));
    }
  }
  for (const [ch, p] of DECOR[def.biome]) {
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (grid[idx(x, y)] === '.' && rng.chance(p)) grid[idx(x, y)] = ch;
    }
  }

  const prev = REGION_DEFS[def.n - 2] || null;
  const next = REGION_DEFS[def.n] || null;
  const exits = [];
  if (prev) exits.push({ ...exitSpot(def, prev), to: prev.n, label: `back to ${prev.name}` });
  if (next) exits.push({ ...exitSpot(def, next), to: next.n, label: `on to ${next.name}` });

  // Carve a two-wide path entry -> onward exit (or to the shrine) so the
  // region is always crossable; the gate band is laid over it afterwards.
  const entry = exits[0] ? inward(exits[0]) : { x: 3, y: H >> 1 };
  const goal = exits[1] ? inward(exits[1]) : { x: W - 6, y: H >> 1 };
  carve(grid, entry, goal, rng);
  for (const e of exits) {
    grid[idx(e.x, e.y)] = '»';
    const inn = inward(e);
    grid[idx(inn.x, inn.y)] = '.';
  }

  // The gate band: a full line of danger tiles between you and the onward
  // pass. Crossable only with the gear the clue promised was lying before it.
  const gate = GATES[def.n];
  if (gate && exits[1]) {
    const e = exits[1];
    if (e.dir === 'north') for (let x = 1; x < W - 1; x++) grid[idx(x, 4)] = gate;
    if (e.dir === 'south') for (let x = 1; x < W - 1; x++) grid[idx(x, H - 5)] = gate;
    if (e.dir === 'west') for (let y = 1; y < H - 1; y++) grid[idx(4, y)] = gate;
    if (e.dir === 'east') for (let y = 1; y < H - 1; y++) grid[idx(W - 5, y)] = gate;
  }

  const region = {
    ...def, grid, exits, entry, goal,
    items: [], spawns: [], explored: new Uint8Array(W * H),
    changed: false, visited: false,
  };

  if (def.n === 1) {
    region.home = { x: 3, y: H >> 1 };
    grid[idx(region.home.x, region.home.y)] = '⌂';
    region.entry = { x: 4, y: H >> 1 };
    grid[idx(region.entry.x, region.entry.y)] = '.';
  }
  if (def.n === 9) {
    // The shrine court at the far end: open ground, the quest at its heart.
    for (let y = 6; y < H - 6; y++) for (let x = W - 14; x < W - 2; x++) {
      if (grid[idx(x, y)] === '#') grid[idx(x, y)] = '*';
    }
    region.shrine = { x: W - 7, y: H >> 1 };
    if (questType === 'relic') region.items.push({ x: region.shrine.x, y: region.shrine.y, kind: 'relic' });
    if (questType === 'curse') grid[idx(region.shrine.x, region.shrine.y)] = '†';
    if (questType === 'beast') region.spawns.push({ kind: 'beast', x: region.shrine.x, y: region.shrine.y });
  }
  return region;
}

function inward(e) {
  if (e.dir === 'east') return { x: e.x - 1, y: e.y };
  if (e.dir === 'west') return { x: e.x + 1, y: e.y };
  if (e.dir === 'north') return { x: e.x, y: e.y + 1 };
  return { x: e.x, y: e.y - 1 };
}
export { inward };

function carve(grid, a, b, rng) {
  let { x, y } = a;
  const clear = (cx, cy) => {
    // The carved line is the old climbers' trail, drawn ':' so the route
    // across each region reads at a glance — until the storm buries it.
    for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const nx = cx + ox, ny = cy + oy;
      if (nx > 0 && ny > 0 && nx < W - 1 && ny < H - 1
          && (grid[idx(nx, ny)] !== '♣' || (ox === 0 && oy === 0))) {
        grid[idx(nx, ny)] = (ox === 0 && oy === 0) ? ':' : '.';
      }
    }
  };
  let guard = 0;
  while ((x !== b.x || y !== b.y) && guard++ < 400) {
    clear(x, y);
    if (x !== b.x && (y === b.y || rng.chance(0.62))) x += Math.sign(b.x - x);
    else if (y !== b.y) y += Math.sign(b.y - y);
  }
  clear(b.x, b.y);
}

// Pick a reachable floor tile at least `minDist` steps from the entry, on the
// near side of any gate (gear must be findable before the danger it opens).
function placeSpot(region, rng, minDist, taken) {
  const dist = distances(region, region.entry.x, region.entry.y, new Set());
  const options = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const t = region.grid[idx(x, y)];
    if ((t === '.' || t === ',' || t === '*' || t === ':') && dist[idx(x, y)] >= minDist && !taken.has(idx(x, y))) {
      options.push({ x, y });
    }
  }
  if (!options.length) return null;
  const spot = rng.pick(options);
  taken.add(idx(spot.x, spot.y));
  return spot;
}

const BEASTS_BY_REGION = [
  [], ['wolf'], ['wolf', 'goat'], ['goat', 'wolf'], ['imp', 'goat'],
  ['imp', 'wolf'], ['imp', 'goat', 'wolf'], ['goat', 'imp'], ['wolf', 'imp'], ['wolf', 'goat'],
];

export function buildPass(seedText) {
  const rng = makeRng(seedText);
  const questType = rng.pick(['relic', 'curse', 'beast']);
  const regions = REGION_DEFS.map((def) => buildRegion(def, rng.fork(`region-${def.n}`), questType));

  for (const region of regions) {
    const r = rng.fork(`loot-${region.n}`);
    const taken = new Set(region.items.map((i) => idx(i.x, i.y)));
    taken.add(idx(region.entry.x, region.entry.y));

    for (const [key, g] of Object.entries(GEAR)) {
      if (g.foundIn !== region.n) continue;
      const spot = placeSpot(region, r, 7, taken);
      if (spot) region.items.push({ ...spot, kind: 'gear', gear: key });
    }
    const potions = region.n === 1 ? 1 : r.range(0, 2);
    for (let i = 0; i < potions; i++) {
      const spot = placeSpot(region, r, 5, taken);
      if (spot) region.items.push({ ...spot, kind: 'potion' });
    }
    for (let i = 0; i < r.range(1, 3); i++) {
      const spot = placeSpot(region, r, 4, taken);
      if (spot) region.items.push({ ...spot, kind: 'stones' });
    }
    if (region.n > 2 && r.chance(0.8)) {
      const spot = placeSpot(region, r, 9, taken);
      if (spot) region.items.push({ ...spot, kind: 'gold' });
    }

    // Beasts: more and meaner the higher you climb. None at the trailhead —
    // the first region teaches walking before it teaches bleeding.
    const kinds = BEASTS_BY_REGION[region.n];
    const count = region.n === 1 ? 0 : Math.min(2 + ((region.n / 2) | 0), 5);
    for (let i = 0; i < count; i++) {
      const spot = placeSpot(region, r, 10, taken);
      if (spot) region.spawns.push({ kind: r.pick(kinds), ...spot });
    }
  }

  const quest = { type: questType, ...QUESTS[questType] };
  quest.clueText = QUESTS[questType].clue(REGION_DEFS[8].name);
  return { seedText, regions, quest };
}

// The storm rewrites a region for the return: rockfalls choke old lines,
// meltwater spreads, snow buries the path, fresh beasts move in. It must
// never seal the way home — every change is checked against the route
// between the region's two passes (with the gear the climber now carries).
export function applyStorm(region, rng) {
  if (region.changed) return [];
  region.changed = true;
  const allGear = new Set(Object.keys(GEAR));
  const a = region.exits[0] ? inward(region.exits[0]) : region.entry;
  const b = region.exits[1] ? inward(region.exits[1]) : region.goal;
  const routeOpen = () => distances(region, a.x, a.y, allGear)[idx(b.x, b.y)] >= 0;

  let falls = 0;
  for (let tries = 0; tries < 60 && falls < 7; tries++) {
    const x = rng.range(2, W - 3), y = rng.range(2, H - 3);
    const t = region.grid[idx(x, y)];
    if (t !== '.' && t !== ',' && t !== '*') continue;
    if (Math.abs(x - a.x) + Math.abs(y - a.y) < 3 || Math.abs(x - b.x) + Math.abs(y - b.y) < 3) continue;
    region.grid[idx(x, y)] = '%';
    if (!routeOpen()) { region.grid[idx(x, y)] = t; continue; }
    falls++;
  }
  // Meltwater and new snow spread over open ground.
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const t = region.grid[idx(x, y)];
    if (t === '.' && rng.chance(region.biome === 'tarn' || region.biome === 'ice' ? 0.10 : 0.03)) {
      region.grid[idx(x, y)] = '~';
      if (!routeOpen()) region.grid[idx(x, y)] = t;
    } else if ((t === '.' || t === ',') && rng.chance(0.14)) {
      region.grid[idx(x, y)] = '*';
    }
  }
  // Fresh beasts den in the changed pass.
  const fresh = [];
  const kinds = BEASTS_BY_REGION[region.n].length ? BEASTS_BY_REGION[region.n] : ['wolf'];
  const taken = new Set();
  for (let i = 0; i < (region.n === 1 ? 2 : 3); i++) {
    const spot = placeSpot(region, rng, 12, taken);
    if (spot) fresh.push({ kind: rng.pick(kinds), ...spot, storm: true });
  }
  return fresh;
}
