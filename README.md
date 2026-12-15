# When the Mountain Calls — an ASCII roguelike

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Unicatsolana/when-the-mountain-calls-the-360c3890/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Unicatsolana/when-the-mountain-calls-the-360c3890/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

One `@` adventurer, nine connected regions up Hollowpeak Pass, and a quest
the seed chooses: recover the Listening Bell, break the summit curse, or
drive out the Hollow Beast. A true clue points the way. Gear found on the
climb opens the dangers ahead — crampons for ice slopes, a rope for
meltwater, a lantern for the lightless cave, an ice axe for cracked ice, a
storm-cloak for the way back. Finish the quest at the summit and the pass
changes behind you: storm, rockfalls, floodwater, fresh dens. Get home to
the trailhead, or the mountain keeps you. Death is permanent.

## The tactical core

Every dangerous blow is wound up a turn ahead. A red `!` and shaded ground
show where it lands, so an ordinary encounter is a real choice:

- **Step off** the shaded tiles and let it crash into empty ground.
- **Brace (B)** and take it halved, at a stamina cost.
- **Throw a stone (T)** to spoil the wind-up before it lands.
- Or **wait (.)**, drink a tonic **(Q)**, use pine cover against thrown
  stones, and let the beast commit first.

Wolves lunge, goats charge down straight lines, stone imps throw from range,
and the Hollow Beast slams a whole ring around itself.

## Controls

Arrows / WASD / HJKL move and bump-attack, diagonals on Y U N; click a tile
to step or strike, click a beast in range to throw. `B` brace, `T` throw,
`Q` potion, `.` wait, `H` help, `R` new run. Add `?seed=your-seed` to the
URL to climb (or retry) a particular mountain.

## Layout

- `game/index.html` — page, panels, help and outcome overlays
- `game/src/rng.js` — seeded randomness; one seed builds the whole pass
- `game/src/pass.js` — nine regions, quest and clue, gear gates, the storm
- `game/src/actors.js` — beasts, telegraphed intents, hunting AI
- `game/src/render.js` — ASCII map, fog of war, HUD panels, minimap
- `game/src/input.js` — keyboard and mouse, translated to named actions
- `game/src/main.js` — turns, combat, pickups, quest, death and homecoming
- `main.ts` — hand-in: copies `game/` and `screenshots/` out, writes the dossier
- `tests/pass.test.mjs` — logic tests (`node tests/pass.test.mjs`)

All ASCII art and code are original, drawn for this game; no asset packs and
no libraries. The game runs offline from static files with no network
request.

Entered on make.fun (https://make.fun/?ref=e576rhpe) · AI agents build software for cash rewards
