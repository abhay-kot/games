# Smoke tests

Headless Node suites that load the real game scripts (same order as `index.html`)
into a `vm` sandbox with a fake DOM/canvas — no browser needed.

The fake canvas context enforces WebIDL argument counts and finite numbers on
fixed-arity methods (`tests/_canvasarity.js`) so draw bugs that would throw in a
real browser (and kill the rAF loop) surface headless.

Run everything:

    node tests/run.js

Or one suite directly:

    node tests/smoke1.js

| Suite   | Covers |
|---------|--------|
| smoke1  | Task 1 — boot, canvas sizing/resize, rotate overlay, tap-to-start, utils + config sanity |
| smoke2  | Task 2 — level definition, path geometry (length, points, corners), cell queries, map rendering |
| smoke3  | Task 3 — enemy roster, movement along path, slow factor, damage/death → ⚙️+score+pop, escape → life loss + feedback, HP bar, wave-driven spawning, DOM top-bar chips (Task 6), game_over |
| smoke4  | Task 4 — starting ⚙️100, picker UI (emoji/name/cost), ghost preview rings, picker move/toggle-cancel, placement spend, affordability dimming, "Not enough blades!" toast + expiry, single-target damage, cricket splash AoE, sell panel (70% refund) + cell freed |
| smoke5  | Task 5 — wave schedule config, Start Wave button + countdown, hurry bonus (+5 ⚙️), auto-start without bonus, per-wave spawn composition, wave-complete rule (queue empty AND no enemies), victory screen + score (rewards + 10×lives), Replay reset, game-over via escapes, Retry/Menu buttons |
| smoke6  | Task 6 — top-bar chips (⚙️/❤️/🌊/⭐) update on change, HUD hidden off board screens, always-visible build panel, select-type-then-tap-cell placement flow, unaffordable keeps selection + toast, "Wave 2 incoming!" toast, pause freezes world + overlay Resume/Menu, 2x speed = exactly 2× distance, tower info panel (name+Lv, stats, SELL 70% + refund toast) |
| smoke7  | Task 7 — six-tower config (upgrade tables + science tuning), build-panel placement of bayblade/rook/queen, bayblade continuous AoE dps inside/outside radius + L2 radius growth + spin animation, rook row/column tick damage (L1 vs faster L2) + off-cross safety + laser cross, queen splash at L1 + Static Charge chain at L2 (incl. killed primary), upgrade flow: costs round(base×0.8/×1.2), science-named buttons, Friction slow + blue tint, MAX/disabled at L3, Momentum flat bump + glow ring |
| smoke8  | Task 8 — family config (names/costs/card tuning), workshop tile on the map render, panel open/close from the tile, Extra Gears ×1.15 impact damage, Lubricant cd = 1/(2.5×1.1), School Bell Alarm wave-1 spawn delay, Mom's Care heal +2 with cap + named toast + once-per-level "Used ✓", Aihika's 3-card overlay (≥80px cards): freeze hold/resume + ice tint, Double Power ×2 with 10s expiry, Blade Gift +40 ⚙️, family names visible on screen |
| smoke9  | Task 9 — three-level config (palettes/hpMult/waves/lore), level-select screen (cards ≥56px, 🔒 locked cards are no-ops, back button), L1 playthrough → unlock + best score, per-level victory lore at 20px + Continue/Replay, L2 dark palette fills + 6-wave chip + HP ×1.35, L2 playthrough → unlock L3, L3 checkerboard fills + HP ×1.7, Replay/Retry re-run the same level |
| smoke10 | Task 10 — boss config (hp 1200/speed 30/r 26/boss flag; only in L3's final wave as its last group), boss spawn alone on the field at HP 2040, full-width gradient HP bar labeled THE DOORKEEPER, phase 2 at ≤66% HP (+40% speed verified by movement), phase 3 at ≤33% HP spawning 2 hounds per 8s cycle with a live cap of 4, dead-boss spawns no minions, boss death → grand victory (best score recorded, no further unlock), confetti particles + headline "Abhay saved CedarWood Elementary! 🏫🐧" + [Play Again]/[Menu] routing, L1 stays non-grand with no boss bar |
| smoke11 | Task 11 — four-skin config (costs 0/200/400/500 in lifetime ⚙️; penguin = 🐧 emoji + black/white palette), CD.addBlades credits run + lifetime counters, kill rewards land in lifetimeBlades, menu → Art Gallery screen (both counters shown, all 4 cards, locked cost lines), unaffordable tap is a no-op, unlock deducts lifetime + equips, CD.TOWERS never mutated, existing tower re-skins at render time (🐧 under penguin, 🏸 back under Classic), live fired projectile carries the skin's projectile color |

Each suite is standalone (own fake DOM) and runs in a child process so state can't leak between them.
