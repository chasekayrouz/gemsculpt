# GemSculpt

A relaxing 3D gem puzzle. Spin the sculpture, sort the loose gems, and reveal who’s hiding in each level.

[Play GemSculpt](https://chasekayrouz.github.io/gemsculpt/) · [Start level 2](https://chasekayrouz.github.io/gemsculpt/?level=2)

Choose a level on the start screen or continue to level 2 after finishing level 1. Drag to rotate, pinch or scroll to zoom, and tap the light bulb for a hint.

- **Level 1** — Tap a loose gem, then a matching spot. Gems swap when the spot is occupied. The dark lettering on the cushion fills in as you play.
- **Level 2** — Tap one loose gem to lift every face-connected loose gem of that color. Tap a glowing spot and the patch fills matching neighbors, starting where you tapped. Displaced gems and any extras fly into the tray. Each tray well holds a whole stack of one color. Tap a stack to place it, or tap an empty or matching well to park a patch.

Level 1 starts with 250 scrambled gems. Level 2 starts with 740 and is tuned for about 15 minutes of relaxed play. Add `gems=250` to the level 2 URL for the original shorter round, or `seed=123` to repeat a scramble. For example, `?level=2&gems=250&seed=123`.

## Development

```sh
npm install
npm run dev     # live-reloading dev server on http://localhost:5173
npm run build   # standalone dist/index.html
node tools/test/patches.mjs                  # group, stack and solvability checks
node tools/test/smoke.mjs /tmp/shots phone 2 # Chrome play-through, level 1 or 2
```

The level definitions live in `src/levels.js` and the procedural sculptures in `src/model/`. The puzzle rules are in `src/game.js` and `src/patches.js`. The renderer is in `src/scene.js`.
