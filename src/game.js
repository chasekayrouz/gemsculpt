// Pure puzzle state. No rendering here.
//
// Every gem lives in a location: a sculpture slot ({kind:'s', i}) or a tray
// cell ({kind:'t', i}). Gems are interchangeable within a color, so state is
// just "which color sits where". A slot locks once it holds its target color.

export const SLOT = 's';
export const TRAY = 't';

export const sameLoc = (a, b) => !!a && !!b && a.kind === b.kind && a.i === b.i;
export const locKey = (l) => l.kind + l.i;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export class Puzzle {
  constructor(analysis, { count = 36, trayCapacity = 20, seed = 1, exclude = new Set() } = {}) {
    this.analysis = analysis;
    this.exclude = exclude; // slots that never get scrambled
    this.n = analysis.surface.length;
    this.target = Int8Array.from(analysis.surface, (s) => s.c);
    this.trayCapacity = trayCapacity;
    this.reset(count, seed);
  }

  reset(count, seed) {
    const rng = mulberry32(seed);
    this.seed = seed;
    this.slot = Int8Array.from(this.target);
    this.locked = new Uint8Array(this.n).fill(1);
    this.tray = new Int8Array(this.trayCapacity).fill(-1);
    this.moves = 0;
    this.hintsUsed = 0;

    const picked = this.#pickSlots(count, rng);
    this.puzzleSlots = picked;
    const N = picked.length;
    if (N < 2) return;

    // Color derangement: sort by target color and shift by the largest color
    // frequency, so no slot receives its own color (valid while every color is
    // at most half of the set, which #pickSlots enforces). Then shuffle with
    // swaps that keep every gem wrong.
    const order = picked.slice().sort((a, b) => this.target[a] - this.target[b]);
    const want = order.map((i) => this.target[i]);
    const freq = new Map();
    for (const c of want) freq.set(c, (freq.get(c) || 0) + 1);
    const maxF = Math.max(...freq.values());
    const give = want.map((_, k) => want[(k + maxF) % N]);
    for (let it = 0; it < N * 12; it++) {
      const a = Math.floor(rng() * N), b = Math.floor(rng() * N);
      if (a === b) continue;
      if (give[b] !== want[a] && give[a] !== want[b]) [give[a], give[b]] = [give[b], give[a]];
    }
    order.forEach((slotIdx, k) => {
      this.slot[slotIdx] = give[k];
      this.locked[slotIdx] = give[k] === want[k] ? 1 : 0;
    });

    // Pop some of the scrambled gems off into the tray, leaving holes. Keep
    // spare tray cells free as working room.
    const trayCount = Math.max(0, Math.min(Math.round(N * 0.4), this.trayCapacity - 6));
    const toTray = shuffle(picked.filter((i) => !this.locked[i]), rng).slice(0, trayCount);
    toTray.forEach((slotIdx, k) => {
      this.tray[k] = this.slot[slotIdx];
      this.slot[slotIdx] = -1;
    });
  }

  // Choose which slots get scrambled: visible ones, a healthy mix of colors
  // (small features like eyes and tongue get over-represented, since they are
  // the fun ones), and spread out so holes don't clump.
  #pickSlots(count, rng) {
    const S = this.analysis.surface;
    const bottom = this.analysis.min[1] + 0.5;
    const byColor = new Map();
    S.forEach((s, i) => {
      if (this.exclude.has(i)) return;
      if (s.exposure < 0.3 || s.pos[1] < bottom || s.normal[1] < -0.6) return;
      if (!byColor.has(s.c)) byColor.set(s.c, []);
      byColor.get(s.c).push(i);
    });
    const colors = [...byColor.keys()];
    if (!colors.length) return [];
    const sizes = colors.map((c) => byColor.get(c).length);
    const totalCands = sizes.reduce((a, b) => a + b, 0);
    count = Math.max(2, Math.min(count, Math.floor(totalCands * 0.5)));

    const w = sizes.map((n) => Math.sqrt(n));
    const wsum = w.reduce((a, b) => a + b, 0);
    const cap = Math.max(1, Math.floor(count * 0.4));
    const quota = colors.map((_, k) => Math.min(sizes[k], cap, Math.max(1, Math.round((count * w[k]) / wsum))));
    let sum = quota.reduce((a, b) => a + b, 0);
    while (sum < count) {
      let best = -1, bestScore = -1;
      quota.forEach((q, k) => {
        if (q >= sizes[k] || q >= cap) return;
        const score = w[k] / (q + 1);
        if (score > bestScore) { bestScore = score; best = k; }
      });
      if (best < 0) break;
      quota[best]++; sum++;
    }
    while (sum > count) {
      const k = quota.indexOf(Math.max(...quota));
      quota[k]--; sum--;
    }

    const chosen = [];
    const taken = new Set();
    const keyOf = (s) => `${s.x},${s.y},${s.z}`;
    const nearTaken = (s) => {
      for (let dz = -1; dz <= 1; dz++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++)
            if (taken.has(`${s.x + dx},${s.y + dy},${s.z + dz}`)) return true;
      return false;
    };
    colors.forEach((c, k) => {
      const list = shuffle(byColor.get(c).slice(), rng);
      let got = 0;
      // First pass keeps holes apart; second pass fills any shortfall.
      for (const pass of [0, 1]) {
        for (const i of list) {
          if (got >= quota[k]) break;
          const s = S[i];
          if (taken.has(keyOf(s))) continue;
          if (pass === 0 && nearTaken(s)) continue;
          taken.add(keyOf(s));
          chosen.push(i);
          got++;
        }
      }
    });
    return chosen;
  }

  colorAt(l) { return l.kind === SLOT ? this.slot[l.i] : this.tray[l.i]; }
  #setAt(l, c) { if (l.kind === SLOT) this.slot[l.i] = c; else this.tray[l.i] = c; }
  isLocked(l) { return l.kind === SLOT && this.locked[l.i] === 1; }
  canPick(l) { return this.colorAt(l) >= 0 && !this.isLocked(l); }

  // Move the gem at `from` to `to`, swapping if `to` holds a loose gem.
  // Returns the flights to animate and any slots that just locked, or null.
  move(from, to) {
    if (sameLoc(from, to) || !this.canPick(from) || this.isLocked(to)) return null;
    const a = this.colorAt(from);
    const b = this.colorAt(to);
    this.#setAt(to, a);
    this.#setAt(from, b);
    const flights = [{ from, to, color: a }];
    if (b >= 0) flights.push({ from: to, to: from, color: b });
    const locked = [];
    for (const l of [to, from]) {
      if (l.kind === SLOT && this.slot[l.i] >= 0 && this.slot[l.i] === this.target[l.i]) {
        this.locked[l.i] = 1;
        locked.push(l.i);
      }
    }
    this.moves++;
    return { flights, locked };
  }

  // Unlocked slots that want `color`.
  targetsFor(color) {
    return this.puzzleSlots.filter((i) => !this.locked[i] && this.target[i] === color);
  }

  looseSlots() {
    return this.puzzleSlots.filter((i) => !this.locked[i] && this.slot[i] >= 0);
  }

  get total() { return this.puzzleSlots.length; }
  get remaining() {
    let r = 0;
    for (const i of this.puzzleSlots) if (!this.locked[i]) r++;
    return r;
  }
  get solved() { return this.remaining === 0; }

  // A helpful next move. `score(slotIndex)` (0..1) lets the view prefer
  // destinations that are already facing the player.
  findHint(score = () => 0) {
    const open = this.puzzleSlots.filter((i) => !this.locked[i]);
    let best = null, bestScore = -Infinity;
    const consider = (from, to, pri) => {
      const s = pri + score(to.i) * 0.9;
      if (s > bestScore) { bestScore = s; best = { from, to }; }
    };
    for (const i of open) {
      const want = this.target[i];
      const have = this.slot[i];
      const to = { kind: SLOT, i };
      this.tray.forEach((c, j) => {
        if (c === want) consider({ kind: TRAY, i: j }, to, have < 0 ? 3 : 1);
      });
      for (const k of open) {
        if (k === i || this.slot[k] !== want) continue;
        // Swapping two wrong gems that fix each other is the most satisfying.
        const pri = have < 0 ? 2 : have === this.target[k] ? 2.5 : 1;
        consider({ kind: SLOT, i: k }, to, pri);
      }
    }
    return best;
  }
}
