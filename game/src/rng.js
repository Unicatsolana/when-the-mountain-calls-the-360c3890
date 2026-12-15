// Seeded randomness. One seed builds the whole pass: the nine regions, the
// quest, where the gear lies and what waits on the way back down. Same seed,
// same mountain — so a run can be retried, shared, and staged for a screenshot.

export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// mulberry32: tiny, fast, good enough for a mountain.
export function makeRng(seed) {
  let a = (typeof seed === 'number' ? seed : hashSeed(seed)) >>> 0;
  if (a === 0) a = 0x9e3779b9;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int(n) { return Math.floor(next() * n); },
    range(lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); },
    chance(p) { return next() < p; },
    pick(list) { return list[Math.floor(next() * list.length)]; },
    shuffle(list) {
      const out = list.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
    // A named sub-stream, so region 4's layout does not shift when region 3
    // happens to roll one more pine tree.
    fork(label) { return makeRng(hashSeed(`${a}:${label}`)); },
  };
}

export function randomSeedText() {
  const words = ['ash', 'birch', 'cinder', 'drift', 'ember', 'frost', 'gale', 'hail',
    'iron', 'juniper', 'keel', 'larch', 'mist', 'north', 'onyx', 'pine', 'quartz',
    'ridge', 'sleet', 'talus', 'umbra', 'vale', 'wolfram', 'yew', 'zephyr'];
  const r = makeRng((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
  return `${r.pick(words)}-${r.pick(words)}-${r.range(10, 99)}`;
}
