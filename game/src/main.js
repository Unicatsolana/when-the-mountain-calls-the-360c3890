// The run itself: turns, combat, gear pickups, the quest, the storm, death.
// pass.js built the mountain, actors.js hunts on it, render.js draws it,
// input.js names the player's intent — this file is where they meet.

import { buildPass, applyStorm, passable, gateGearFor, GEAR, idx, inward } from './pass.js';
import { makeMonster, monsterTurn, lineOfSight } from './actors.js';
import { render } from './render.js';
import { bindInput } from './input.js';
import { makeRng, randomSeedText } from './rng.js';

const DIRS = {
  north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0],
  northwest: [-1, -1], northeast: [1, -1], southwest: [-1, 1], southeast: [1, 1],
};

let state = null;

function log(text, cls = '') {
  state.log.push({ text, cls });
  if (state.log.length > 60) state.log.shift();
}

function newRun(seedText) {
  const pass = buildPass(seedText);
  state = {
    seedText, regions: pass.regions, quest: pass.quest, questDone: false,
    region: pass.regions[0], phase: 'climb', turns: 0, kills: 0, score: 0,
    log: [], over: false, won: false, banner: null, choice: '', visible: null,
    rng: makeRng(`${seedText}:run`),
    player: {
      x: pass.regions[0].entry.x, y: pass.regions[0].entry.y,
      hp: 24, maxHp: 24, stamina: 10, maxStamina: 10,
      gear: new Set(), stones: 3, potions: 1, braced: false,
    },
    monstersByRegion: pass.regions.map((r) => r.spawns.map((s) => makeMonster(s, r.n))),
  };
  state.monsters = state.monstersByRegion[0];
  state.region.visited = true;
  log(`The mountain called, and seed “${seedText}” answered: ${state.quest.title.toLowerCase()}.`);
  log('Nine regions up. Gear before every gate. The clue is true — follow it.', 'warn');
  updateChoice();
  render(state);
}

function enterRegion(n, fromRegion) {
  const region = state.regions[n - 1];
  state.region = region;
  state.monsters = state.monstersByRegion[n - 1];
  const exit = region.exits.find((e) => e.to === fromRegion) || region.exits[0];
  const spot = exit ? inward(exit) : region.entry;
  state.player.x = spot.x;
  state.player.y = spot.y;
  if (!region.visited) {
    region.visited = true;
    state.score += 50;
    log(`Region ${region.n} of 9 — ${region.name}.`, 'warn');
    if (region.biome === 'cave' && !state.player.gear.has('lantern')) {
      log('No light reaches here. Without the storm lantern you see four paces.', 'bad');
    }
    if (region.n === 9) log('The summit. Whatever the seed sent you for is here.', 'warn');
  } else {
    log(`Back in ${region.name}${region.changed ? ' — changed since you climbed it' : ''}.`);
  }
}

function monsterAt(x, y) {
  return state.monsters.find((m) => m.hp > 0 && m.x === x && m.y === y) || null;
}

function nearCover(p) {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (state.region.grid[idx(p.x + dx, p.y + dy)] === '♣') return true;
  }
  return false;
}

function damagePlayer(amount, source, note) {
  const p = state.player;
  let dealt = amount;
  if (p.braced) dealt = Math.max(1, Math.ceil(amount / 2));
  p.hp -= dealt;
  log(`The ${source.name} hits you for ${dealt}${p.braced ? ' — your brace takes the rest' : ''}` +
    `${note ? ` (${note})` : ''}.`, 'bad');
  if (p.hp <= 0) die(`killed by a ${source.name} in ${state.region.name}`);
}

function die(cause) {
  state.over = true;
  state.won = false;
  state.deathCause = cause;
  showEnd();
}

function win() {
  state.over = true;
  state.won = true;
  state.score += 500 + Math.max(0, state.player.hp) * 10;
  log('Trailhead. Pine smoke, lamplight, ground that stays where you left it. You are home.', 'good');
  showEnd();
}

function showEnd() {
  const p = state.player;
  document.getElementById('end-title').textContent = state.won
    ? 'You answered, and came back'
    : 'The mountain keeps you';
  document.getElementById('end-sub').textContent = state.won
    ? `${state.quest.title} — done, and the changed pass crossed. Seed “${state.seedText}”.`
    : `Death is permanent. You were ${state.deathCause}. Seed “${state.seedText}” — retry it and read the beasts better.`;
  document.getElementById('end-stats').innerHTML =
    `Outcome: <b>${state.won ? 'quest complete, home again' : 'dead'}</b><br>` +
    `Quest: <b>${state.quest.title}</b> ${state.questDone ? '(done)' : '(unfinished)'}<br>` +
    `Regions reached: <b>${state.regions.filter((r) => r.visited).length} of 9</b> · ` +
    `Kills: <b>${state.kills}</b> · Turns: <b>${state.turns}</b><br>` +
    `Gear carried: <b>${[...p.gear].map((g) => GEAR[g].name).join(', ') || 'none'}</b><br>` +
    `Score: <b>${state.score}</b>`;
  document.getElementById('end').style.display = 'flex';
}

function completeQuest(how) {
  if (state.questDone) return;
  state.questDone = true;
  state.phase = 'return';
  state.score += 300;
  log(how, 'good');
  // The pass changes behind you — every region, all at once, storm-driven.
  state.regions.forEach((region, i) => {
    const fresh = applyStorm(region, makeRng(`${state.seedText}:storm-${region.n}`));
    for (const spec of fresh) {
      if (region === state.region
          && Math.abs(spec.x - state.player.x) + Math.abs(spec.y - state.player.y) < 6) continue;
      state.monstersByRegion[i].push(makeMonster(spec, region.n));
    }
  });
  // Never bury the climber under their own rockfall.
  const here = idx(state.player.x, state.player.y);
  if (state.region.grid[here] === '%') state.region.grid[here] = '.';
  state.banner = '⚠ THE PASS HAS CHANGED — storm, rockfall, fresh beasts';
  log('Wind takes the summit. Below, the pass rearranges itself: rockfalls, meltwater, new dens.', 'warn');
}

function pickupAt(x, y) {
  const region = state.region;
  const i = region.items.findIndex((it) => it.x === x && it.y === y);
  if (i < 0) return;
  const [item] = region.items.splice(i, 1);
  const p = state.player;
  if (item.kind === 'gear') {
    p.gear.add(item.gear);
    state.score += 40;
    log(`You take the ${GEAR[item.gear].name.toLowerCase()} — ${GEAR[item.gear].why}.`, 'good');
  } else if (item.kind === 'potion') {
    p.potions++;
    log('A trail tonic, still sealed. (Q to drink)', 'good');
  } else if (item.kind === 'stones') {
    p.stones += 3;
    log('Three good throwing stones. (T to throw)', 'good');
  } else if (item.kind === 'gold') {
    state.score += 60;
    log('Old climbers’ gold, left by someone who did not come back for it. +60.', 'good');
  } else if (item.kind === 'relic') {
    completeQuest('The Listening Bell comes off its beam, cold and heavier than bronze should be. It hums once, like it approves.');
  }
}

function strikeMonster(m, base, verb) {
  const p = state.player;
  let dmg = base + state.rng.range(0, 3);
  if (verb === 'strike' && p.gear.has('axe')) dmg += 2;
  if (p.stamina <= 0) dmg = Math.max(1, Math.ceil(dmg / 2));
  const interrupted = !!m.intent;
  m.hp -= dmg;
  m.awake = true;
  if (interrupted) m.intent = null;
  if (m.hp <= 0) {
    state.kills++;
    state.score += m.score;
    log(`The ${m.name} goes down. +${m.score}.`, 'good');
    if (state.rng.chance(0.3)) {
      state.region.items.push({ x: m.x, y: m.y, kind: state.rng.chance(0.5) ? 'potion' : 'stones' });
    }
    if (m.kind === 'beast') {
      completeQuest('The Hollow Beast breaks for the far ridge and does not look back. The shrine is quiet for the first spring in years.');
    }
  } else {
    log(`You ${verb} the ${m.name} for ${dmg}${interrupted ? ' — its wound-up strike is spoiled' : ''}. (${m.hp} HP left)`,
      interrupted ? 'good' : '');
  }
}

function tryMove(dx, dy) {
  const p = state.player;
  const nx = p.x + dx, ny = p.y + dy;
  const m = monsterAt(nx, ny);
  if (m) {
    p.stamina = Math.max(0, p.stamina - 1);
    strikeMonster(m, 3, 'strike');
    return endTurn();
  }
  const tile = state.region.grid[idx(nx, ny)];
  if (tile === '†') {
    if (p.gear.has('axe')) {
      state.region.grid[idx(nx, ny)] = '*';
      completeQuest('The ice axe bites, the cursed stone splits with a sound like a held breath let go. Whatever was calling stops mid-word.');
      return endTurn();
    }
    log('The cursed stone will not break to bare hands. The clue said: carry the ice axe from the cave.', 'warn');
    return refresh();
  }
  const need = gateGearFor(tile);
  if (need && !p.gear.has(need)) {
    const g = GEAR[need];
    log(tile === '^' ? `Ice slope, glass-smooth. Without ${g.name.toLowerCase()} (region ${g.foundIn}) you would slide to the valley.`
      : tile === '~' ? `Meltwater, waist-deep and fast. Without a ${g.name.toLowerCase()} (region ${g.foundIn}) it takes you.`
      : `Cracked ice, a handspan thick over black air. The ${g.name.toLowerCase()} (region ${g.foundIn}) would break a way through.`, 'warn');
    return refresh();
  }
  if (!passable(state.region, nx, ny, p.gear)) {
    log(tile === '♣' ? 'Pines, dense as a wall. They make good cover, though.'
      : tile === '%' ? 'Fresh rockfall. The storm put it here; go around.'
      : 'Rock. The mountain is not moving for you.');
    return refresh();
  }
  p.x = nx; p.y = ny;
  if (tile === ',') p.stamina = Math.max(0, p.stamina - 1);
  if (tile === '~') { p.stamina = Math.max(0, p.stamina - 1); log('You haul yourself across on the rope, boots full of meltwater.'); }
  if (tile === '^') log('Crampons bite. The ice slope is a staircase now.');
  pickupAt(nx, ny);
  if (tile === '»') {
    const exit = state.region.exits.find((e) => e.x === nx && e.y === ny);
    if (exit) {
      const from = state.region.n;
      enterRegion(exit.to, from);
      log(`Through the pass — ${exit.label}.`);
    }
  }
  if (tile === '⌂') {
    if (state.questDone) return win(), refresh();
    log('The trailhead. Home is right here — but the quest is not done, and the mountain knows it.', 'warn');
  }
  endTurn();
}

function throwStone(target) {
  const p = state.player;
  if (p.stones <= 0) { log('No stones left. Scree fields are full of them — look for ◦.', 'warn'); return refresh(); }
  const candidates = state.monsters.filter((m) => m.hp > 0
    && Math.abs(m.x - p.x) + Math.abs(m.y - p.y) <= 7
    && lineOfSight(state.region, p.x, p.y, m.x, m.y));
  const m = target && candidates.includes(target) ? target
    : candidates.sort((a, b) =>
        (Math.abs(a.x - p.x) + Math.abs(a.y - p.y)) - (Math.abs(b.x - p.x) + Math.abs(b.y - p.y)))[0];
  if (!m) { log('Nothing in stone’s reach. Get closer, or let it come to you.', 'warn'); return refresh(); }
  p.stones--;
  p.stamina = Math.max(0, p.stamina - 1);
  if (state.rng.chance(0.85)) strikeMonster(m, 4, 'stone');
  else log(`Your stone cracks off the rock beside the ${m.name}.`, 'bad');
  endTurn();
}

function endTurn() {
  if (state.over) return refresh();
  state.turns++;
  const p = state.player;
  const ctx = {
    region: state.region, player: p, monsters: state.monsters, rng: state.rng,
    log, damagePlayer, nearCover, score: state.score,
  };
  for (const m of state.monsters) {
    if (m.hp > 0 && !state.over) monsterTurn(m, ctx);
  }
  state.score = ctx.score;
  p.braced = false;
  if (p.stamina < p.maxStamina) p.stamina++;
  if (state.phase === 'return' && state.turns % 14 === 0 && !state.over) {
    if (p.gear.has('cloak')) log('The storm claws at your cloak and finds no way in.');
    else {
      p.hp -= 2;
      log('The storm bites through your clothes: −2 HP. The wool cloak in region 7 would have stopped this.', 'bad');
      if (p.hp <= 0) die('taken by the returning storm');
    }
  }
  refresh();
}

function updateChoice() {
  const p = state.player;
  if (state.over) { state.choice = state.won ? 'Home. Press R to climb a new seed.' : 'Dead. Press R for a new seed, or retry this one.'; return; }
  const winding = state.monsters.find((m) => m.hp > 0 && m.intent);
  if (winding) {
    state.choice = `The ${winding.name} will ${winding.intent.kind} on the red ground next turn — ` +
      `step off it, brace (B) to halve it, or stone it (T) to spoil it.`;
    return;
  }
  const near = state.monsters.filter((m) => m.hp > 0 && m.awake)
    .sort((a, b) => (Math.abs(a.x - p.x) + Math.abs(a.y - p.y)) - (Math.abs(b.x - p.x) + Math.abs(b.y - p.y)))[0];
  if (near) {
    const d = Math.abs(near.x - p.x) + Math.abs(near.y - p.y);
    state.choice = `A ${near.name} (${near.hp} HP) is ${d} paces off. Close and strike, stone it from here (T), ` +
      `or give ground and let it wind up where you can read it.`;
    return;
  }
  const gearHere = state.region.items.find((i) => i.kind === 'gear');
  if (gearHere) {
    state.choice = `The ${GEAR[gearHere.gear].name.toLowerCase()} lies in this region — ${GEAR[gearHere.gear].why}. Take it before you climb on.`;
    return;
  }
  state.choice = state.phase === 'return'
    ? 'Quest done. The pass has changed: rockfalls, floodwater, fresh dens. Reach the trailhead ⌂ in region 1 — every region’s back-pass » leads down.'
    : `Climb: follow the » pass to region ${Math.min(9, state.region.n + 1)}. Read the clue, take the gear before each gate, and never stand on red ground.`;
}

function refresh() {
  updateChoice();
  render(state);
}

function dispatch(action) {
  const help = document.getElementById('help');
  if (action === 'help') {
    help.style.display = help.style.display === 'flex' ? 'none' : 'flex';
    return;
  }
  if (action === 'restart') {
    document.getElementById('end').style.display = 'none';
    help.style.display = 'none';
    return newRun(randomSeedText());
  }
  if (action === 'retry') {
    document.getElementById('end').style.display = 'none';
    return newRun(state.seedText);
  }
  if (state.over || help.style.display === 'flex') return;
  state.banner = state.phase === 'return' && state.turns < 2 ? state.banner : null;
  if (DIRS[action]) return tryMove(...DIRS[action]);
  const p = state.player;
  if (action === 'brace') {
    if (p.stamina < 2) { log('Too winded to brace. Wait a turn (.) and breathe.', 'warn'); return refresh(); }
    p.stamina -= 2;
    p.braced = true;
    log('You plant your feet and set your shoulders. Whatever comes, comes halved.');
    return endTurn();
  }
  if (action === 'throw') return throwStone(null);
  if (action === 'potion') {
    if (p.potions <= 0) { log('No tonics left. Beasts and old caches carry them (!).', 'warn'); return refresh(); }
    if (p.hp >= p.maxHp) { log('You are unhurt. Save the tonic for the mountain’s opinion.', 'warn'); return refresh(); }
    p.potions--;
    p.hp = Math.min(p.maxHp, p.hp + 10);
    log(`Trail tonic: pine resin and spite. +10 HP (now ${p.hp}).`, 'good');
    return endTurn();
  }
  if (action === 'wait') {
    p.stamina = Math.min(p.maxStamina, p.stamina + 2);
    log('You wait, breathing slow, watching the pass decide.');
    return endTurn();
  }
}

function clickTile(x, y) {
  if (state.over) return;
  const p = state.player;
  const m = monsterAt(x, y);
  if (m && Math.abs(x - p.x) + Math.abs(y - p.y) > 1) return throwStone(m);
  const dx = Math.sign(x - p.x), dy = Math.sign(y - p.y);
  if (dx || dy) tryMove(dx, dy);
}

// ---- Staging for screenshots: ?seed=…&stage=cover|gate|return|end|help ----
// Real game state, arranged: same code paths a player reaches, set up so the
// quest, gear, telegraphed strike and changed pass are all on screen at once.
function stage(name) {
  const p = state.player;
  const reveal = (region) => region.explored.fill(1);
  const putMonster = (region, i, x, y, intent) => {
    const m = state.monstersByRegion[region.n - 1][i];
    if (!m) return null;
    m.x = x; m.y = y; m.awake = true;
    if (intent) m.intent = intent;
    return m;
  };
  const clearAround = (region, x, y, r) => {
    for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) {
      const t = region.grid[idx(xx, yy)];
      if (t === '#' || t === '♣') region.grid[idx(xx, yy)] = '.';
    }
  };

  if (name === 'cover') {
    state.regions.slice(0, 4).forEach((r) => { r.visited = true; });
    enterRegion(4, 3);
    p.gear = new Set(['crampons']);
    p.hp = 17; p.stones = 4; p.potions = 2;
    p.x = 20; p.y = 12;
    clearAround(state.region, 20, 12, 4);
    state.region.grid[idx(17, 10)] = '♣'; state.region.grid[idx(24, 15)] = '♣';
    state.region.items.push({ x: 23, y: 10, kind: 'potion' }, { x: 16, y: 14, kind: 'stones' });
    putMonster(state.region, 0, 21, 12, { kind: 'lunge', tiles: [{ x: 20, y: 12 }] });
    putMonster(state.region, 1, 20, 7, {
      kind: 'charge',
      tiles: [8, 9, 10, 11, 12, 13].map((y) => ({ x: 20, y })),
    });
    if (state.monsters[0]) state.monsters[0].kind = 'wolf';
    if (state.monsters[1]) { state.monsters[1].kind = 'goat'; state.monsters[1].glyph = 'g'; state.monsters[1].name = 'scree goat'; }
    if (state.monsters[0]) { state.monsters[0].glyph = 'w'; state.monsters[0].name = 'ridge wolf'; }
    state.turns = 96; state.kills = 5; state.score = 430;
    reveal(state.region);
    log('Crampons bite. The ice slope is a staircase now.');
    log('The ridge wolf crouches, teeth bared — it will lunge at the shaded ground.', 'warn');
    log('The scree goat paws the scree, head low — it will charge down the shaded line.', 'warn');
  } else if (name === 'gate') {
    state.regions.slice(0, 5).forEach((r) => { r.visited = true; });
    enterRegion(5, 4);
    p.gear = new Set(['crampons', 'rope']);
    p.hp = 20; p.stones = 5; p.potions = 2;
    p.x = 6; p.y = 12;
    clearAround(state.region, 9, 12, 4);
    // The lantern lies just past the water, where the clue said gear would be.
    const lantern = state.region.items.find((i) => i.kind === 'gear');
    if (lantern) { lantern.x = 9; lantern.y = 10; }
    state.region.items.push({ x: 11, y: 14, kind: 'gold' });
    putMonster(state.region, 0, 13, 9, { kind: 'throw', tiles: [{ x: 6, y: 12 }] });
    if (state.monsters[0]) { state.monsters[0].kind = 'imp'; state.monsters[0].glyph = 'i'; state.monsters[0].name = 'stone imp'; }
    state.turns = 141; state.kills = 8; state.score = 690;
    reveal(state.region);
    log('Meltwater, waist-deep and fast — the rope holds, and you cross.');
    log('Past the water: the storm lantern, exactly where gear was promised.', 'good');
    log('The stone imp hefts a sharp stone — it will throw at the shaded ground.', 'warn');
  } else if (name === 'return') {
    state.regions.forEach((r) => { r.visited = true; });
    p.gear = new Set(['crampons', 'rope', 'lantern', 'axe', 'cloak']);
    completeQuest(state.quest.type === 'relic'
      ? 'The Listening Bell comes off its beam. It hums once, like it approves.'
      : state.quest.type === 'curse'
        ? 'The cursed stone splits. Whatever was calling stops mid-word.'
        : 'The Hollow Beast breaks for the far ridge and does not look back.');
    enterRegion(3, 4);
    p.hp = 13; p.stones = 2; p.potions = 1;
    p.x = 22; p.y = 12;
    clearAround(state.region, 22, 12, 3);
    state.region.grid[idx(18, 9)] = '%'; state.region.grid[idx(19, 9)] = '%';
    state.region.grid[idx(26, 15)] = '~'; state.region.grid[idx(27, 15)] = '~';
    putMonster(state.region, 0, 25, 11, { kind: 'lunge', tiles: [{ x: 22, y: 12 }] });
    if (state.monsters[0]) { state.monsters[0].x = 23; state.monsters[0].y = 12; }
    state.turns = 268; state.kills = 14; state.score = 1240;
    reveal(state.region);
    log('Rockfall where the path was. Meltwater where it was dry. The pass has changed.', 'warn');
  } else if (name === 'end') {
    state.regions.forEach((r) => { r.visited = true; });
    p.gear = new Set(['crampons', 'rope', 'lantern', 'axe', 'cloak']);
    completeQuest('The quest is done.');
    state.banner = null;
    enterRegion(1, 2);
    p.x = state.region.home.x; p.y = state.region.home.y;
    p.hp = 11; state.turns = 342; state.kills = 17; state.score = 1610;
    reveal(state.region);
    win();
  } else if (name === 'help') {
    document.getElementById('help').style.display = 'flex';
  }
  refresh();
}

const params = new URLSearchParams(location.search);
newRun(params.get('seed') || randomSeedText());
if (params.get('stage')) stage(params.get('stage'));
bindInput({ dispatch, clickTile });
window.__mountain = { get state() { return state; }, dispatch };
