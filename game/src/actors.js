// The beasts of the pass, and how they hunt. Every dangerous blow is wound
// up a turn ahead — a red ! over the beast and shaded ground where it will
// land — so an ordinary encounter is a choice, not a dice roll: step off the
// shaded tiles, brace and take it halved, or interrupt it with a thrown stone.

import { W, H, idx, inBounds, passable, distances } from './pass.js';

export const KINDS = {
  wolf: {
    glyph: 'w', name: 'ridge wolf', hp: 7, dmg: 4, sight: 10, score: 30,
    windup: 'crouches, teeth bared — it will lunge at the shaded ground',
  },
  goat: {
    glyph: 'g', name: 'scree goat', hp: 9, dmg: 5, sight: 11, score: 40,
    windup: 'paws the scree, head low — it will charge down the shaded line',
  },
  imp: {
    glyph: 'i', name: 'stone imp', hp: 5, dmg: 3, sight: 9, score: 35,
    windup: 'hefts a sharp stone — it will throw at the shaded ground',
  },
  beast: {
    glyph: 'B', name: 'Hollow Beast', hp: 34, dmg: 8, sight: 14, score: 500,
    windup: 'rears up over the shrine — its slam will crater the shaded ring',
  },
};

let nextId = 1;
export function makeMonster(spec, regionN) {
  const base = KINDS[spec.kind];
  const scale = 1 + Math.max(0, regionN - 2) * 0.16;
  return {
    id: nextId++, kind: spec.kind, glyph: base.glyph, name: base.name,
    x: spec.x, y: spec.y, region: regionN,
    hp: Math.round(base.hp * (spec.kind === 'beast' ? 1 : scale)),
    maxHp: Math.round(base.hp * (spec.kind === 'beast' ? 1 : scale)),
    dmg: Math.round(base.dmg * (spec.kind === 'beast' ? 1 : 1 + Math.max(0, regionN - 3) * 0.12)),
    sight: base.sight, score: base.score,
    intent: null, rest: 0, awake: false, storm: !!spec.storm,
  };
}

export function lineOfSight(region, x0, y0, x1, y1) {
  let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, x = x0, y = y0;
  for (let guard = 0; guard < 80; guard++) {
    if (x === x1 && y === y1) return true;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
    if (x === x1 && y === y1) return true;
    const t = region.grid[idx(x, y)];
    if (t === '#' || t === '♣') return false;
  }
  return false;
}

const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// One beast's turn. ctx carries the world it may touch: the region, the
// player, a log, and damagePlayer(amount, source) which applies bracing.
export function monsterTurn(m, ctx) {
  const { region, player, rng } = ctx;
  const dist = manhattan(m, player);
  if (dist <= m.sight && lineOfSight(region, m.x, m.y, player.x, player.y)) m.awake = true;
  if (!m.awake) return wander(m, ctx);

  // A wound-up strike lands now, on the ground it promised.
  if (m.intent) {
    const hit = m.intent.tiles.some((t) => t.x === player.x && t.y === player.y);
    const kind = m.intent.kind;
    m.intent = null;
    m.rest = 1;
    if (hit) {
      const cover = kind === 'throw' && ctx.nearCover(player);
      ctx.damagePlayer(cover ? Math.ceil(m.dmg / 2) : m.dmg, m,
        cover ? 'the pines take half the stone' : null);
    } else {
      ctx.log(`The ${m.name}'s ${kind} crashes into empty ground. You read it right.`, 'good');
      ctx.score += 5;
    }
    return;
  }
  if (m.rest > 0) { m.rest--; return stepToward(m, ctx, 1); }

  // Decide whether this is the turn to wind up.
  if (m.kind === 'wolf' && dist === 1) return windUp(m, ctx, 'lunge', [{ x: player.x, y: player.y }]);
  if (m.kind === 'beast' && dist <= 2) {
    const ring = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (dx || dy) ring.push({ x: m.x + dx, y: m.y + dy });
    }
    return windUp(m, ctx, 'slam', ring);
  }
  if (m.kind === 'goat' && (m.x === player.x || m.y === player.y) && dist >= 2 && dist <= 6
      && lineOfSight(region, m.x, m.y, player.x, player.y)) {
    const tiles = [];
    const dx = Math.sign(player.x - m.x), dy = Math.sign(player.y - m.y);
    for (let i = 1; i <= dist + 1; i++) tiles.push({ x: m.x + dx * i, y: m.y + dy * i });
    return windUp(m, ctx, 'charge', tiles);
  }
  if (m.kind === 'imp') {
    if (dist === 1) return stepAway(m, ctx);
    if (dist >= 3 && dist <= 7 && lineOfSight(region, m.x, m.y, player.x, player.y)) {
      return windUp(m, ctx, 'throw', [{ x: player.x, y: player.y }]);
    }
  }
  if (m.kind === 'beast' && dist === 1) return windUp(m, ctx, 'lunge', [{ x: player.x, y: player.y }]);
  stepToward(m, ctx, m.kind === 'wolf' && dist > 4 ? 1 : 1);
}

function windUp(m, ctx, kind, tiles) {
  m.intent = { kind, tiles };
  ctx.log(`The ${m.name} ${KINDS[m.kind].windup}.`, 'warn');
}

function occupied(ctx, x, y, self) {
  if (ctx.player.x === x && ctx.player.y === y) return true;
  return ctx.monsters.some((o) => o !== self && o.hp > 0 && o.x === x && o.y === y);
}

function tryStep(m, ctx, nx, ny) {
  if (!inBounds(nx, ny) || occupied(ctx, nx, ny, m)) return false;
  // Beasts know the mountain: ice and water do not stop them, rock does.
  const t = ctx.region.grid[idx(nx, ny)];
  if (t === '#' || t === '♣' || t === '%' || t === '†' || t === '»') return false;
  m.x = nx; m.y = ny;
  return true;
}

function stepToward(m, ctx, steps) {
  for (let s = 0; s < steps; s++) {
    const dist = distances(ctx.region, ctx.player.x, ctx.player.y,
      new Set(['crampons', 'rope', 'axe']));
    let best = null, bestD = dist[idx(m.x, m.y)];
    for (const [dx, dy] of ctx.rng.shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]])) {
      const nx = m.x + dx, ny = m.y + dy;
      if (!inBounds(nx, ny)) continue;
      const d = dist[idx(nx, ny)];
      if (d >= 0 && d < bestD && !occupied(ctx, nx, ny, m)) { best = { x: nx, y: ny }; bestD = d; }
    }
    if (!best || !tryStep(m, ctx, best.x, best.y)) break;
  }
}

function stepAway(m, ctx) {
  const options = ctx.rng.shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]])
    .map(([dx, dy]) => ({ x: m.x + dx, y: m.y + dy }))
    .filter((p) => manhattan(p, ctx.player) > 1);
  for (const p of options) if (tryStep(m, ctx, p.x, p.y)) return;
}

function wander(m, ctx) {
  if (!ctx.rng.chance(0.35)) return;
  const [dx, dy] = ctx.rng.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
  tryStep(m, ctx, m.x + dx, m.y + dy);
}

export { W, H };
