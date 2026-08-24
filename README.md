# 🎮 Games

A small arcade of browser games — no installs, no build step, no dependencies.
Each game lives in its own subfolder and is plain HTML/CSS/JS (works from `file://` too).

## Layout

```
games/
├── index.html          ← main page with the game selector
├── about.html          ← about the maker (Abhay!)
├── serve.js            ← tiny local web server for the whole folder
├── tetris/             🧱 Tetris
├── flappydragon/       🐉 Flapping Dragon
└── cedarwooddefence/   🏫 Cedarwood Defense (has its own tests + plan docs)
```

## Run locally

```bash
node serve.js          # starts on port 4242
node serve.js 8080     # or any other free port
```

Then open the printed URL. `/` shows the selector; each game is at its subfolder path
(e.g. `http://localhost:4242/cedarwooddefence/`).

Or skip the server entirely: just open a game's `index.html` in a browser.

## Adding a new game

1. Put the game in its own subfolder here (e.g. `games/mysnake/`) with an `index.html`.
2. Add one line to the `GAMES` array in `index.html`:
   ```js
   { folder: 'mysnake', emoji: '🐍', title: 'My Snake', desc: 'One-line pitch here!' }
   ```

That's it — the selector card appears automatically.
