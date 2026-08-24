# Cedarwood Defense: Backrooms Invasion — Build Plan

> **⚠️ FOR FUTURE AGENTS — READ THIS FIRST**
> This folder is the single source of truth for this project. The original chat context may be gone; everything you need is in `plan/` and `../game.md`.
>
> **Workflow:**
> 1. Read this file (plan.md) top to bottom.
> 2. Find the first task marked ⬜ NOT STARTED in the Task List (§7).
> 3. Open that task file (`<n>.md`) and implement exactly what it says — nothing more, nothing less.
> 4. When done: mark ✅ DONE in the task file header AND in the §7 table here, and append a one-line `Done:` note at the bottom of the task file (what was built + any deviations).
> 5. Stop there. Do not start the next task in the same session unless it is trivially small — context windows are limited (~39k) and half-finished tasks cause rework.
>
> If you must deviate from a task spec, update the task file to record what changed so the next agent isn't confused.

## 1. What we're building
A kid-friendly tower defense game for **Abhay (age 9)**: backrooms creatures are breaking into **CedarWood Elementary** and Abhay builds a defense line using towers based on his interests (badminton, cricket, tennis, bay blades, chess). The full concept is in `../game.md` — read it for flavor; this plan is the executable version.

## 2. Personalization reference (keep these facts alive)
| Fact | Value | Use in game |
|---|---|---|
| Player name | Abhay Nandan Kotcharlakota (age 9) | title screen, victory messages |
| School | CedarWood Elementary, Seattle | the base being defended; level theme |
| Hometown | Hyderabad, India | lore flavor (e.g., cricket tower "from home") |
| Sister | Aihika Kotcharlakota (age 15) | "Sister's Surprise" power card (once per level) |
| Mom | Sarala Sree Kotcharlakota | between-wave heal/buff (heal 2 lives, once per level) |
| Dad | Nagaraju Kotcharlakota | workshop NPC selling upgrades ("Dad says: add more gears!") |
| Interests | backrooms, chess, badminton, cricket, tennis, bay blades, Xbox, DIY/3D printer | enemies, towers, currency, workshop |
| Subjects | math, science, reading (Kindle), ELA, art, STEM | economy math, science-named upgrades, between-level lore, unlockable skins |
| Favorite color | black | dark UI theme with neon yellow accents |
| Favorite animal | penguin | signature unlockable tower skin (black penguin 🐧) |
| Currency | Bayblades ⚙️ | earned from kills, spent on towers/upgrades |

**Naming rule:** in-game UI uses **first names only** (Abhay, Aihika, Mom Sarala Sree, Dad Nagaraju) — "Kotcharlakota" is too long for buttons and toasts. The full name appears exactly twice: the title screen (*"Made for Abhay Nandan Kotcharlakota"*) and the credits/README.

## 3. Tech decisions (fixed — don't change without strong reason + a note here)
1. **Vanilla HTML/CSS/JS. No framework, no npm, no build step.**
2. **Must run by opening `index.html` directly via `file://` on iPad Safari** → therefore:
   - NO ES modules (`<script type="module">`) — use plain `<script src>` tags in the fixed order (§5) and one global namespace `window.CD`.
   - NO `fetch()`, no external images/fonts/audio. All graphics = canvas 2D drawing + emoji. All audio = WebAudio synthesis (task 12).
3. **Canvas**: fixed logical size 960×540 (grid 16 cols × 9 rows, 60px cells), scaled to fit the window; handle devicePixelRatio for crispness on iPad + external monitor.
4. **Input**: Pointer Events (`pointerdown`) for unified touch+mouse; big targets ≥56px; keyboard shortcuts as backup (task 14). Prevent double-tap zoom: `touch-action: manipulation` + viewport meta `user-scalable=no`.
5. **Persistence**: `localStorage`, key `cedarwood_save_v1` (task 13).
6. **Orientation**: landscape only; show a "rotate your iPad" overlay in portrait.
7. Keep each JS file under ~400 lines so any agent can hold a whole file in context.
8. **Hosting**: may be deployed at `games.kotcharlakota.com` (domain kotcharlakota.com; not decided yet). The game must work BOTH opened directly via `file://` AND served over HTTP(S) — the no-modules/no-external-assets decisions above already satisfy both, so nothing else changes when it goes live.

## 4. File structure
```
towerdefence/
├── game.md            # original concept (flavor) — do not edit
├── plan/              # THIS planning folder — update as you go
│   ├── plan.md        # master plan + task status (you are here)
│   └── 1.md … 14.md   # one file per task
├── index.html         # canvas + HUD DOM, loads scripts in §5 order
├── css/style.css      # dark theme, neon yellow accents, big touch targets
├── js/
│   ├── config.js      # ALL balance data: towers, enemies, waves, levels, costs
│   ├── utils.js       # math helpers, path distance, easing
│   ├── map.js         # grid, path waypoints, build spots, level rendering
│   ├── enemy.js       # Enemy class, spawning, movement, HP bars
│   ├── tower.js       # Tower class, targeting, firing, upgrades
│   ├── projectile.js  # projectiles + beams + AoE effects
│   ├── waves.js       # wave manager, spawn scheduling
│   ├── family.js      # Dad's Workshop, Mom's heal, Aihika's power card
│   ├── ui.js          # HUD, build menu, panels, menus (DOM-based)
│   ├── audio.js       # WebAudio synth SFX + mute
│   ├── save.js        # localStorage save/load
│   └── game.js        # state machine (MENU/PLAYING/WAVE_BREAK/VICTORY/GAME_OVER), main loop
└── README.md          # how to run on iPad, controls (task 14)
```

## 5. Script load order (fixed — respect it)
`config → utils → map → enemy → tower → projectile → waves → family → audio → save → ui → game`, then an inline bootstrap at the end of index.html calls `CD.boot()`. `config.js` creates `window.CD = window.CD || {}`; every other file attaches to it.

## 6. Design principles for a 9-year-old
- **Generous difficulty**: he should beat level 1 on his first try most of the time. Tune in `config.js` only — never in logic files.
- **Instant feedback**: every action (place, kill, wave) gets visual + audio feedback.
- **No walls of text**: short labels; lore is a short opt-in moment between levels.
- **Black background, neon yellow (#ffe94a) accents**, secondary accent cyan. Emoji for tower/enemy icons — big and friendly.
- **Names matter**: family members are always named on screen (it's his game).

## 7. Task list
Status legend: ⬜ NOT STARTED · 🔄 IN PROGRESS · ✅ DONE

| # | Task | File | Status | Notes |
|---|------|------|--------|-------|
| 1 | Scaffolding + game loop skeleton | 1.md | ✅ | verified headless (no browser in env) |
| 2 | Map, path & level rendering | 2.md | ✅ | verified headless (no browser in env) |
| 3 | Enemies, movement & lives | 3.md | ✅ | verified headless (no browser in env) |
| 4 | Towers, placement & blade economy | 4.md | ✅ | verified headless (tests/smoke4.js) |
| 5 | Waves, win/lose & score | 5.md | ✅ | verified headless (tests/smoke5.js) |
| 6 | HUD & UX polish | 6.md | ✅ | verified headless (tests/smoke6.js) |
| 7 | Chess + spinner towers, science upgrades | 7.md | ✅ | verified headless (tests/smoke7.js) |
| 8 | Family crew (Dad/Mom/Aihika) | 8.md | ✅ | verified headless (tests/smoke8.js) |
| 9 | Levels 2–3 + lore screens | 9.md | ✅ | verified headless (tests/smoke9.js) |
| 10 | Final boss & victory | 10.md | ✅ | verified headless (tests/smoke10.js) |
| 11 | Penguin skins & art unlocks | 11.md | ✅ | verified headless (tests/smoke11.js) |
| 12 | Sound effects & music | 12.md | ✅ | verified headless (tests/smoke12.js) |
| 13 | Save & progress persistence | 13.md | ✅ | verified headless (tests/smoke13.js) |
| 14 | iPad polish, difficulty pass, README | 14.md | ✅ | verified headless (tests/smoke14.js) |

**Suggested order**: 1→2→3→4→5→6→7→8→9→10→11→12→13→14. Tasks 7/8 can swap; 11/12 can swap. Never skip a prerequisite.

## 8. Progress protocol
- Status lives in TWO places: the task file header (`Status:` line) and the §7 table. Update both together, always.
- When done, append to the task file: `Done: YYYY-MM-DD — <one line on what was built>. Deviations: <none | what changed>`.
- If a task turns out bigger than expected, split it: mark the current one 🔄 IN PROGRESS with a note, and add a new task file (15.md…) + row in §7.

## 9. Global definition of done (per task)
A task is DONE when:
1. Its Acceptance criteria (in the task file) all pass.
2. Opening `index.html` in desktop Chrome shows **zero console errors/warnings**.
3. Nothing previously working is broken (regression check: play 1 wave of level 1).
4. Status updated in both places per §8.

## 10. Known pitfalls
- `file://` + iPad Safari: no modules, no fetch, no cross-origin anything. If you're tempted to add a library or an asset file — don't.
- Emoji on canvas: set font like `40px "Apple Color Emoji", sans-serif`, use `textAlign='center'` + `textBaseline='middle'`.
- Pointer events on iPad: listen for `pointerdown`, call `e.preventDefault()` on the canvas to stop scroll/zoom; test with Chrome DevTools touch emulation.
- Don't scatter game state in module-level vars — keep it in one `CD.state` object so save/load (task 13) is easy.
- Balance numbers live ONLY in `config.js`.
