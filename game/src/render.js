// Drawing: the ASCII map on canvas, and the panels around it that make the
// seed, region, quest, clue and gear readable at a glance — including in a
// screenshot shrunk to a contact sheet. No game rules live here.

import { W, H, idx, GEAR, REGION_DEFS } from './pass.js';
import { lineOfSight } from './actors.js';

const CELL_W = 20, CELL_H = 19;
const TILE_STYLE = {
  '#': ['#8fa8c8', '#1a2438'], '.': ['#41536e', '#0d1420'], ',': ['#a08b62', '#141109'],
  ':': ['#e0c491', '#1d1508'],
  '*': ['#cfe6ff', '#101a2a'], '♣': ['#4fae62', '#0c1a10'], '^': ['#9fe8ff', '#0e2a3a'],
  '~': ['#4db8e8', '#0a2438'], 'X': ['#bfefff', '#14304a'], '%': ['#e08a5c', '#241209'],
  '»': ['#e3b8ff', '#221236'], '⌂': ['#ffd97a', '#241c08'], '†': ['#ff7a9d', '#2a0e18'],
};
const ITEM_STYLE = {
  gear: '#ffe27a', potion: '#ff8ab0', stones: '#cfd8e6', gold: '#ffd700', relic: '#ffe27a',
};
const ITEM_GLYPH = { potion: '!', stones: '◦', gold: '$', relic: 'Ω' };

export function sightRadius(state) {
  const cave = state.region.biome === 'cave';
  if (cave && !state.player.gear.has('lantern')) return 4;
  if (state.phase === 'return') return state.player.gear.has('lantern') ? 11 : 8;
  return state.player.gear.has('lantern') ? 12 : 9;
}

export function computeVisible(state) {
  const { region, player } = state;
  const radius = sightRadius(state);
  const visible = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = Math.hypot(x - player.x, y - player.y);
    if (d > radius) continue;
    if (d <= 1.5 || lineOfSight(region, player.x, player.y, x, y)) {
      visible[idx(x, y)] = 1;
      region.explored[idx(x, y)] = 1;
    }
  }
  return visible;
}

export function drawMap(state) {
  const canvas = document.getElementById('map');
  const ctx = canvas.getContext('2d');
  const { region, player } = state;
  const visible = computeVisible(state);
  state.visible = visible;
  ctx.fillStyle = '#0d1420';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = 'bold 19px "DejaVu Sans Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const danger = new Set();
  for (const m of state.monsters) {
    if (m.hp > 0 && m.intent) for (const t of m.intent.tiles) danger.add(idx(t.x, t.y));
  }

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = idx(x, y);
    if (!region.explored[i]) continue;
    const tile = region.grid[i];
    const [fg, bg] = TILE_STYLE[tile] || TILE_STYLE['.'];
    const px = x * CELL_W, py = y * CELL_H;
    ctx.globalAlpha = visible[i] ? 1 : 0.58;
    ctx.fillStyle = bg;
    ctx.fillRect(px, py, CELL_W, CELL_H);
    if (danger.has(i) && visible[i]) {
      ctx.fillStyle = 'rgba(220,50,40,0.45)';
      ctx.fillRect(px, py, CELL_W, CELL_H);
      ctx.strokeStyle = 'rgba(255,90,70,0.9)';
      ctx.strokeRect(px + 0.5, py + 0.5, CELL_W - 1, CELL_H - 1);
    }
    ctx.fillStyle = fg;
    const glyph = tile === '.' ? ((x * 31 + y * 17) % 11 === 0 ? '·' : ' ') : tile;
    ctx.fillText(glyph, px + CELL_W / 2, py + CELL_H / 2 + 1);
  }
  ctx.globalAlpha = 1;

  for (const item of region.items) {
    const i = idx(item.x, item.y);
    if (!visible[i]) continue;
    const glyph = item.kind === 'gear' ? GEAR[item.gear].icon : ITEM_GLYPH[item.kind];
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.arc(item.x * CELL_W + 10, item.y * CELL_H + CELL_H / 2, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ITEM_STYLE[item.kind];
    ctx.fillText(glyph, item.x * CELL_W + 10, item.y * CELL_H + CELL_H / 2 + 1);
  }

  for (const m of state.monsters) {
    if (m.hp <= 0 || !visible[idx(m.x, m.y)]) continue;
    const px = m.x * CELL_W, py = m.y * CELL_H;
    ctx.fillStyle = m.kind === 'beast' ? 'rgba(120,10,30,0.85)' : 'rgba(60,16,12,0.8)';
    ctx.beginPath();
    ctx.arc(px + 10, py + CELL_H / 2, m.kind === 'beast' ? 11 : 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = m.kind === 'beast' ? '#ff5a7a' : '#ff9d7a';
    ctx.font = `bold ${m.kind === 'beast' ? 22 : 19}px "DejaVu Sans Mono", monospace`;
    ctx.fillText(m.glyph, px + 10, py + CELL_H / 2 + 1);
    ctx.font = 'bold 19px "DejaVu Sans Mono", monospace';
    if (m.intent) {
      ctx.fillStyle = '#ff4030';
      ctx.font = 'bold 17px "DejaVu Sans Mono", monospace';
      ctx.fillText('!', px + 17, py + 5);
      ctx.font = 'bold 19px "DejaVu Sans Mono", monospace';
    }
    if (m.hp < m.maxHp) {
      ctx.fillStyle = '#3a1414';
      ctx.fillRect(px + 2, py + CELL_H - 4, CELL_W - 4, 3);
      ctx.fillStyle = '#e0564b';
      ctx.fillRect(px + 2, py + CELL_H - 4, (CELL_W - 4) * (m.hp / m.maxHp), 3);
    }
  }

  // The adventurer, ringed so the eye finds @ first.
  const px = player.x * CELL_W, py = player.y * CELL_H;
  ctx.fillStyle = 'rgba(90,70,0,0.9)';
  ctx.beginPath();
  ctx.arc(px + 10, py + CELL_H / 2, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = player.braced ? '#7dd87d' : '#ffe27a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.fillStyle = '#ffe27a';
  ctx.font = 'bold 21px "DejaVu Sans Mono", monospace';
  ctx.fillText('@', px + 10, py + CELL_H / 2 + 1);
  if (danger.has(idx(player.x, player.y))) {
    // Standing on promised ground: a red dashed ring, impossible to miss.
    ctx.strokeStyle = '#ff4030';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(px + 10, py + CELL_H / 2, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
  }

  if (state.phase === 'return') {
    // Storm streaks over the whole region: the pass is not as you left it.
    ctx.strokeStyle = 'rgba(180,210,255,0.20)';
    ctx.beginPath();
    for (let i = 0; i < 46; i++) {
      const sx = ((i * 197 + state.turns * 31) % canvas.width);
      const sy = ((i * 89 + state.turns * 47) % canvas.height);
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 9, sy + 15);
    }
    ctx.stroke();
  }
}

const el = (id) => document.getElementById(id);

export function updatePanels(state) {
  const { region, player } = state;
  el('region-line').textContent = `Region ${region.n}/9 · ${region.name}`;
  el('seed-line').textContent = `Seed ${state.seedText} · turn ${state.turns}`;

  // 3x3 minimap of the nine regions: [@] here, ★ the quest, ⌂ home.
  const cells = [];
  for (let gy = 0; gy < 3; gy++) {
    let row = '';
    for (let gx = 0; gx < 3; gx++) {
      const def = REGION_DEFS.find((d) => d.gx === gx && d.gy === gy);
      const seen = state.regions[def.n - 1].visited;
      const color = def.n === region.n ? '#ffe27a' : def.n === 9 ? '#ff7a9d'
        : seen ? '#a8d8ff' : '#54677f';
      const mark = def.n === 9 ? '★' : def.n === 1 ? '⌂' : String(def.n);
      row += `<span style="color:${color}">${def.n === region.n ? `[${def.n}]` : ` ${mark} `}</span> `;
    }
    cells.push(row);
  }
  el('minimap').innerHTML = cells.join('<br>');

  el('hp-fill').style.width = `${Math.max(0, (player.hp / player.maxHp) * 100)}%`;
  el('hp-text').textContent = `HP ${Math.max(0, player.hp)} / ${player.maxHp}${player.braced ? ' · BRACED' : ''}`;
  el('st-fill').style.width = `${(player.stamina / player.maxStamina) * 100}%`;
  el('st-text').textContent = `Stamina ${player.stamina} / ${player.maxStamina}`;
  el('stats').innerHTML =
    `<span>Score <b>${state.score}</b></span><span>Kills <b>${state.kills}</b></span>` +
    `<span>Stones <b>${player.stones}</b> (T)</span><span>Potions <b>${player.potions}</b> (Q)</span>`;

  el('quest-text').innerHTML = `<b>${state.quest.title}</b> — ${state.questDone
    ? 'done. Now get home: reach the trailhead ⌂ in region 1 through the changed pass.'
    : state.quest.text}`;
  el('clue-text').textContent = state.quest.clueText;

  el('gear-list').innerHTML = Object.entries(GEAR).map(([key, g]) => {
    const have = player.gear.has(key);
    return `<li class="${have ? 'have' : 'lack'}">${have ? '✓' : '○'} ${g.icon} ${g.name} ` +
      `<span class="why">— ${have ? g.why : `region ${g.foundIn} · ${g.why}`}</span></li>`;
  }).join('');

  el('choice-text').textContent = state.choice;
  const phase = el('phase');
  phase.textContent = state.over
    ? (state.won ? 'HOME AGAIN' : 'THE MOUNTAIN KEEPS YOU')
    : state.phase === 'return' ? '▼ CHANGED PASS — HOME' : '▲ THE CLIMB';
  phase.className = state.phase === 'return' || state.over ? 'return' : '';

  const banner = el('banner');
  if (state.banner) { banner.textContent = state.banner; banner.style.display = 'block'; }
  else banner.style.display = 'none';

  el('log').innerHTML = state.log.slice(-3).map((entry, i, arr) =>
    `<div class="${entry.cls || ''} ${i < arr.length - 2 ? 'old' : ''}">${entry.text}</div>`).join('');
}

export function render(state) {
  drawMap(state);
  updatePanels(state);
}
