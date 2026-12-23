// Picking still photos out of a phone clip: the frames are read in the browser, and these pure helpers say how
// sharp each one is, what it looks like (a tiny grid), and which ones are worth offering to the office.

/** One candidate frame: its time in the clip, how sharp it is, and an 8×8 grey grid of what it shows. */
export interface Still { t: number; sharp: number; sig: number[] }

/** Sharpness: the variance of the Laplacian over a grey picture (0 = flat or fully blurred). */
export function sharpness(gray: ArrayLike<number>, w: number, h: number): number {
  let n = 0, sum = 0, sq = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
      n++; sum += lap; sq += lap * lap;
    }
  }
  if (!n) return 0;
  const mean = sum / n;
  return sq / n - mean * mean;
}

/** What a picture looks like, coarsely: its grey levels averaged into an 8×8 grid (64 values, 0–255). */
export function signature(gray: ArrayLike<number>, w: number, h: number, g = 8): number[] {
  const out: number[] = [];
  for (let gy = 0; gy < g; gy++) {
    for (let gx = 0; gx < g; gx++) {
      const x0 = Math.floor((gx * w) / g), x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * w) / g));
      const y0 = Math.floor((gy * h) / g), y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * h) / g));
      let s = 0, c = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { s += gray[y * w + x]; c++; }
      out.push(c ? s / c : 0);
    }
  }
  return out;
}

/** Mean difference between two signatures, 0–255. */
const apart = (a: number[], b: number[]) => a.reduce((s, v, i) => s + Math.abs(v - (b[i] ?? 0)), 0) / Math.max(1, a.length);

/** Frames this close (mean grey difference) count as the same view. */
const SAME = 8;
/** A frame this much softer than the clip's middle frame counts as shaken or blurred. */
const SOFT = 0.45;

/**
 * Which frames to offer, by index, in clip order: shaken frames dropped (well below the clip's median sharpness),
 * of frames that follow each other and look alike only the sharper one kept, and at most `max`, the sharpest.
 */
export function pickStills(frames: Still[], max = 12): number[] {
  if (!frames.length) return [];
  const sorted = frames.map((f) => f.sharp).sort((a, b) => a - b);
  const m = sorted.length;
  const median = m % 2 ? sorted[(m - 1) / 2] : (sorted[m / 2 - 1] + sorted[m / 2]) / 2;
  const order = frames.map((_, i) => i).sort((a, b) => frames[a].t - frames[b].t);
  const kept: number[] = [];
  for (const i of order) {
    if (frames[i].sharp < median * SOFT) continue;
    const last = kept[kept.length - 1];
    if (last !== undefined && apart(frames[i].sig, frames[last].sig) < SAME) {
      if (frames[i].sharp > frames[last].sharp) kept[kept.length - 1] = i;
      continue;
    }
    kept.push(i);
  }
  const best = [...kept].sort((a, b) => frames[b].sharp - frames[a].sharp).slice(0, max);
  return best.sort((a, b) => frames[a].t - frames[b].t);
}
