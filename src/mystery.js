// A faceted stone holds the sculpture's actual surface gems until the reveal.
// Its outline depends only on how many gems it must hold.
import { analyzeModel } from './voxels.js';
import { mulberry32 } from './game.js';

function cutStone(radius) {
  const height = Math.round(radius * 1.35);
  const widths = Array.from({ length: height }, (_, y) => {
    const t = y / (height - 1);
    return Math.round(radius * Math.min(0.68 + 0.76 * t, 1, 1.54 - 0.88 * t));
  });
  const fits = (x, z, r) => Math.abs(x) <= r && Math.abs(z) <= r && Math.abs(x) + Math.abs(z) <= Math.floor(r * 1.44);
  const voxels = [];
  let surfaceCount = 0;
  for (let y = 0; y < height; y++) {
    const r = widths[y];
    for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) {
      if (!fits(x, z, r)) continue;
      voxels.push([x + radius, y, z + radius, 0]);
      if (y === 0 || y === height - 1 || Math.abs(x) === r || Math.abs(z) === r || Math.abs(x) + Math.abs(z) === Math.floor(r * 1.44) ||
          !fits(x, z, widths[y - 1]) || !fits(x, z, widths[y + 1])) surfaceCount++;
    }
  }
  return { voxels, size: [2 * radius + 1, height, 2 * radius + 1], surfaceCount };
}

export function buildMystery(level) {
  const sculpture = analyzeModel(level.build());
  const n = sculpture.surface.length;
  let radius = Math.max(1, Math.floor(Math.sqrt(n / 15)));
  let cut = cutStone(radius);
  while (cut.surfaceCount < n) cut = cutStone(++radius);
  const stone = analyzeModel(cut);

  // Use exactly one socket per final gem. Any surplus cells lie on the
  // underside, where the solid interior backs the base of the stone.
  const excess = stone.surface.length - n;
  const bottom = stone.surface.filter((s) => s.y === 0)
    .sort((a, b) => Math.hypot(a.pos[0], a.pos[2]) - Math.hypot(b.pos[0], b.pos[2]));
  if (excess < 0 || excess > bottom.length) throw new Error('Stone does not fit the sculpture');
  const trim = new Set(bottom.slice(0, excess));
  stone.surface = stone.surface.filter((s) => !trim.has(s));

  // Deal colors in small tiles around the facets. A matching patch is
  // connected on the surface the player actually sees and taps.
  const tiles = new Map();
  for (const s of stone.surface) {
    const key = [s.x, s.y, s.z].map((v) => Math.floor(v / 6)).join(',');
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push(s);
  }
  const rng = mulberry32(n);
  const ordered = [...tiles.values()].map((tile) => ({ tile, order: rng() }))
    .sort((a, b) => a.order - b.order).flatMap(({ tile }) => tile);
  const reachable = (s) => s.clearView && s.exposure >= 0.3 && s.normal[1] >= -0.5 && s.pos[1] > stone.min[1];
  const accessible = ordered.filter(reachable);
  stone.surface = accessible.concat(ordered.filter((s) => !reachable(s)));

  // Preserve the playable color inventory (including all the hidden letter
  // gems). The rest still travel to the finished sculpture on the last move.
  const playable = (s) => level.patchColors
    ? level.patchColors.includes(s.c) && s.clearView && s.normal[1] >= -0.5 && s.pos[1] > sculpture.min[1]
    : level.secret?.(s) || (s.exposure >= 0.3 && s.normal[1] >= -0.6 && s.pos[1] >= sculpture.min[1] + 0.5);
  const active = sculpture.surface.filter(playable).sort((a, b) => a.c - b.c);
  const fixed = sculpture.surface.filter((s) => !playable(s)).sort((a, b) => a.c - b.c);
  if (active.length > accessible.length) throw new Error('Too few reachable sockets');
  sculpture.surface = active.concat(fixed);
  const exclude = new Set(), secret = [];
  stone.surface.forEach((s, i) => {
    const final = sculpture.surface[i];
    s.c = final.c;
    if (i >= active.length) exclude.add(i);
    if (level.secret?.(final)) secret.push(i);
  });
  return { stone, sculpture, exclude, secret };
}
