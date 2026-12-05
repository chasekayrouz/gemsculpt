# GemSculpt

A relaxing 3D gem-art puzzle. A sculpture made of sparkly gems is almost finished, but some gems are loose or missing. Spin it around, put every gem back where it belongs, and reveal the surprise.

**How to play**
- **Drag** to spin the sculpture (pinch or scroll to zoom).
- **Tap** a wiggly gem on the sculpture, or a gem in the tray.
- **Tap** a glowing spot that matches its color. Gems swap if the spot holds another loose gem.
- Stuck? The 💡 button shows you a move.

The demo scrambles 250 gems. Add `?gems=80` to the URL for a quicker round (or `?gems=400` for a marathon), or `?seed=123` to replay a specific scramble.

## Development

```sh
npm install
npm run dev     # live-reloading dev server on http://localhost:5173
npm run build   # single self-contained dist/index.html
node tools/test/smoke.mjs /tmp/shots phone   # headless Chrome play-through
```

- `src/game.js`: puzzle rules (scramble, moves, locking, hints)
- `src/scene.js`: Three.js rendering (instanced gems, tray, flights, sparkles)
- `src/voxels.js`: surface extraction and visibility scoring for voxel models
- `src/model/`: the level's voxel sculpture (procedural, deterministic)
- `src/levels.js`: level config
