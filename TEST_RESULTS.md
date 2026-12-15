# Test results

Run 2026-12-15, Node v24.22.1, headless Chromium (Playwright build) for renders.

## Logic tests — `node tests/pass.test.mjs`

27 tests passed, across five seeds (`frost-larch-42`, `ash-ember-7`,
`zephyr-yew-99`, `mist-onyx-13`, `gale-pine-55`):

- Nine connected regions per seed; each region's passes join its neighbours.
- Exactly one quest per seed (relic, curse or beast), clue naming region 9.
- Every gear piece (crampons, rope, lantern, ice axe, storm-cloak) is placed
  in its region and reachable with no gear carried.
- Gate bands seal their region without the matching gear (ice in region 3,
  meltwater in region 5, cracked ice in region 6) and open with it, checked
  by BFS distance to the onward pass.
- The storm changes every region's grid yet never seals the route between a
  region's two passes (route re-checked after every rockfall/flood tile).
- Same seed builds the identical mountain; a different seed does not.
- A wolf winds up a telegraphed lunge on the player's tile, strikes if the
  player stays, and misses entirely if the player leaves the shaded tile.

One failure was caught and fixed during development: denser pine scatter let
a pine seal the carved trail in region 1 after the storm; the trail now
clears pines on its centre line, and the suite passes again.

## Hand-in — `node main.ts`

- `MAKEFUN_OUTPUT_DIR=/tmp/mtn-out1 node main.ts` writes `dossier.json`
  (814,250 bytes, under the 1.5 MiB cap) plus `game/` and `screenshots/`.
- A second run to a different directory is byte-identical (`diff -r` clean),
  so the program is deterministic across its two grader runs.
- `grep` over `game/` finds no `http://`, `https://`, `fetch(` or
  `XMLHttpRequest` references: the game makes no network request.

## Browser renders

Four screenshots taken from the real game in headless Chromium at 1280×875
(seed `frost-larch-42`, staging via `?stage=`), each a JPEG under 256 KiB,
inspected visually:

1. `1-cover.jpg` (150,497 B) — region 4, wolf lunge and goat charge wound up
   on red ground, quest/clue/gear panels, YOUR MOVE choice line, log.
2. `2-gear-gate.jpg` (143,773 B) — region 5 meltwater band crossed on the
   rope, lantern beyond the water, stone imp winding up a throw.
3. `3-changed-pass.jpg` (167,539 B) — return phase: changed-pass banner,
   rockfalls, floodwater, storm streaks, full gear list.
4. `4-outcome.jpg` (99,518 B) — victory outcome card with quest, regions,
   kills, turns, gear and score over the trailhead.

A DOM smoke check on a beast-quest seed (`mist-onyx-13`) confirms region 1
renders with the "Drive Out the Hollow Beast" quest. Layout was revised over
several render-inspect cycles (panel compaction, minimap, banner width,
target ring under `@`) with logic tests re-run between revisions.
