# Flapping Dragon

A tiny Flappy-Bird-style game built with vanilla HTML, CSS and JavaScript (Canvas 2D).
No dependencies, no build step, no image assets — everything is drawn in code.

## Run

Just open `index.html` in a browser, or serve the folder:

```bash
npx serve .
# or
python3 -m http.server 8000
```

open http://10.10.2.21:8000

## Controls

| Action | Input |
| --- | --- |
| Flap | Click / tap / `Space` / `↑` / `W` |
| Start | Start button, or any flap input on the start screen |
| Restart | Play Again button, or tap/click the game-over screen |

## Features

- Canvas rendering: volcanic sky with ember sun, volcano silhouettes, drifting smoke and rising embers, pulsing molten-lava ground
- Dragon with flapping bat-wing animation, horns, back spikes and a spade-tipped tail; velocity-based tilt
- Circle-vs-rectangle collision detection against lava spikes and the lava floor
- Score HUD + persistent best score (`localStorage`)
- Start / game-over menus with "New Best!" badge
- Sound effects synthesized with WebAudio (no audio files)
- Responsive frame that fits desktop and mobile screens

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure, canvas, HUD and menu overlays |
| `style.css` | Layout, responsive game frame, menus, animations |
| `game.js` | Game loop, physics, collision, rendering, audio, input |
