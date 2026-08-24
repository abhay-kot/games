# Cedarwood Defense 🏫👾

A tower-defense game about saving **CedarWood Elementary** from a Backrooms invasion — built so it runs entirely in a browser tab on an iPad, with no installs, no servers, and no internet needed.

Abhay (age 9) is the hero. His family helps: **Dad Nagaraju** runs the Workshop on the map, where Abhay can buy one-time upgrades with blades (+15% damage gears, +10% fire-rate lube, a wave-1 breather bell); **Mom Sarala Sree** gives one Care per level (+2 lives); and his sister **Aihika** deals a Surprise card each level (❄️ Freeze / ⚡ Double Power / ⚙️ Blade Gift).

## How to open it on iPad

1. Copy this `cedarwooddefence` folder to the iPad (AirDrop, iCloud Drive, or the Files app).
2. Open the **Files** app on the iPad.
3. Navigate into the folder and **tap `index.html`**.
4. Safari opens the game. Tap **TAP TO START**, pick a level, and defend the school!

> Tip: if an old version is cached, copy the folder under a new name and open it from there — iPad Safari caches `file://` pages aggressively.

## Controls

### Touch (iPad)
- **Tap a tower button** in the bottom-left panel, then **tap a cell** to build.
- **Tap a placed tower** to see its stats, upgrade it, or sell it (70% refund).
- **Start Wave** — press early for a +5 ⚙️ hurry bonus!
- **Pause / 2× speed** buttons in the top bar; pause freezes everything.
- Family helpers: tap the **Dad's Workshop** tile on the map to buy upgrades, plus the **Mom's Care** and **Aihika's Surprise** buttons in the top bar (each usable once per level).

### Keyboard (iPad keyboard)
| Key | Action |
| --- | --- |
| `1`–`6` | Select tower type (shuttlecock → queen) |
| `U` | Upgrade selected tower |
| `S` | Sell selected tower |
| `Space` | Start wave / Resume from pause |
| `P` | Pause |
| `M` | Mute / unmute |
| `?` | Show this shortcut list in-game |

## Levels

1. **The Hallway** — 5 waves, learn the ropes.
2. **The Gym** — 7 waves, tougher packs (HP ×1.35).
3. **The Rooftop** — 8 waves + **THE DOORKEEPER** boss (HP ×1.7). Beat it for the grand victory.

Progress, best scores, and penguin skins are saved on the iPad automatically (localStorage) — close Safari and pick up where you left off via **Continue**.

## Penguin skins 🐧

Earn blades over your lifetime to unlock art in the **Art Gallery** (from the menu):
- Classic — free
- Neon Glow — 200 lifetime ⚙️
- Gold Champion — 400 lifetime ⚙️
- Black Penguin — 500 lifetime ⚙️ (the signature!)

## Development notes

- Pure HTML/CSS/JS, no build step, no dependencies, no ES modules — works from `file://`.
- All sound is synthesized with WebAudio (no audio files); the AudioContext only starts after your first tap (iOS rule).
- Headless test suite: `node tests/run.js` (14 smoke suites covering map, economy, waves, towers, family crew, boss, skins, audio, saves, and iPad polish).

Made for Abhay Nandan Kotcharlakota by Dad 🐧
