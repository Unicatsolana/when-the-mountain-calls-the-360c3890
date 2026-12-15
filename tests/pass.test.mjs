// Logic tests for the pass generator and beast telegraphs. Run: node tests/pass.test.mjs
import assert from 'node:assert';
import { buildPass, applyStorm, distances, inward, GEAR, idx } from '../game/src/pass.js';
import { makeMonster, monsterTurn } from '../game/src/actors.js';
import { makeRng } from '../game/src/rng.js';

let passed = 0;
const ok = (name, fn) => { fn(); passed++; console.log(`ok - ${name}`); };

for (const seed of ['frost-larch-42', 'ash-ember-7', 'zephyr-yew-99', 'mist-onyx-13', 'gale-pine-55']) {
  const pass = buildPass(seed);
  ok(`${seed}: nine connected regions, exits join neighbours`, () => {
    assert.equal(pass.regions.length, 9);
    pass.regions.forEach((r, i) => {
      if (i > 0) assert.ok(r.exits.some((e) => e.to === i), `region ${r.n} links back`);
      if (i < 8) assert.ok(r.exits.some((e) => e.to === i + 2), `region ${r.n} links on`);
    });
  });
  ok(`${seed}: exactly one quest with a true clue naming region 9`, () => {
    assert.ok(['relic', 'curse', 'beast'].includes(pass.quest.type));
    assert.match(pass.quest.clueText, /region 9/);
  });
  ok(`${seed}: every gear piece lies reachable before its gate`, () => {
    for (const [key, g] of Object.entries(GEAR)) {
      const region = pass.regions[g.foundIn - 1];
      const item = region.items.find((i) => i.kind === 'gear' && i.gear === key);
      assert.ok(item, `${key} placed in region ${g.foundIn}`);
      const dist = distances(region, region.entry.x, region.entry.y, new Set());
      assert.ok(dist[idx(item.x, item.y)] >= 0, `${key} reachable without any gear`);
    }
  });
  ok(`${seed}: gates block without gear and open with it`, () => {
    const gateRegions = { 3: 'crampons', 5: 'rope', 6: 'axe' };
    for (const [n, gear] of Object.entries(gateRegions)) {
      const region = pass.regions[n - 1];
      const onward = inward(region.exits[1]);
      const without = distances(region, region.entry.x, region.entry.y, new Set());
      assert.equal(without[idx(onward.x, onward.y)], -1, `region ${n} sealed without ${gear}`);
      const withGear = distances(region, region.entry.x, region.entry.y, new Set([gear]));
      assert.ok(withGear[idx(onward.x, onward.y)] >= 0, `region ${n} opens with ${gear}`);
    }
  });
  ok(`${seed}: storm changes regions but never seals the way home`, () => {
    const all = new Set(Object.keys(GEAR));
    for (const region of pass.regions) {
      const before = region.grid.join('');
      applyStorm(region, makeRng(`${seed}:storm-${region.n}`));
      assert.notEqual(region.grid.join(''), before, `region ${region.n} changed`);
      const a = inward(region.exits[0] || { x: region.entry.x + 1, y: region.entry.y, dir: 'west' });
      const b = region.exits[1] ? inward(region.exits[1]) : region.goal;
      const dist = distances(region, a.x, a.y, all);
      assert.ok(dist[idx(b.x, b.y)] >= 0, `region ${region.n} route home open`);
    }
  });
}

ok('same seed builds the same mountain; a new seed does not', () => {
  const a = buildPass('frost-larch-42').regions.map((r) => r.grid.join('')).join('|');
  const b = buildPass('frost-larch-42').regions.map((r) => r.grid.join('')).join('|');
  const c = buildPass('ash-ember-7').regions.map((r) => r.grid.join('')).join('|');
  assert.equal(a, b);
  assert.notEqual(a, c);
});

ok('wolf winds up a telegraphed lunge, then strikes the promised tile', () => {
  const pass = buildPass('frost-larch-42');
  const region = pass.regions[1];
  const wolf = makeMonster({ kind: 'wolf', x: 10, y: 10 }, 2);
  const player = { x: 11, y: 10, hp: 24 };
  const logs = [];
  let dealt = 0;
  const ctx = {
    region, player, monsters: [wolf], rng: makeRng('test'),
    log: (t) => logs.push(t), nearCover: () => false, score: 0,
    damagePlayer: (n) => { dealt += n; },
  };
  monsterTurn(wolf, ctx);
  assert.ok(wolf.intent, 'intent telegraphed');
  assert.deepEqual(wolf.intent.tiles, [{ x: 11, y: 10 }]);
  monsterTurn(wolf, ctx);
  assert.ok(dealt > 0, 'strike lands if player stays');
  // And stepping off the shaded ground dodges it entirely.
  dealt = 0;
  wolf.rest = 0;
  monsterTurn(wolf, ctx);
  player.x = 11; player.y = 13;
  monsterTurn(wolf, ctx);
  assert.equal(dealt, 0, 'dodged by leaving the shaded tile');
});

console.log(`\n${passed} tests passed`);
