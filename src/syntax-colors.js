// Makes the palette's chromatic colors easier to tell apart for syntax
// highlighting. Terminal palettes favor the wallpaper's look, so with a
// one- or two-hue wallpaper all six colors can end up within a narrow hue
// range. In code, telling token kinds apart matters more, so this raises the
// chroma and spreads the hues to a minimum spacing, moving each as little as
// possible and keeping img2iterm's lightness and color order
'use strict';

const { hexToOklch, oklchToHex, contrastRatio } = require('./oklch');

const MIN_CONTRAST = 4.5;

// Signed shortest distance from hue a to hue b, in degrees
const hueDiff = (a, b) => ((((b - a + 540) % 360) + 360) % 360) - 180;

// Least-squares non-decreasing fit (pool adjacent violators)
function nonDecreasingFit(y) {
  const blocks = [];
  for (const v of y) {
    blocks.push({ mean: v, size: 1 });
    while (blocks.length > 1 && blocks.at(-2).mean > blocks.at(-1).mean) {
      const b = blocks.pop();
      const a = blocks.pop();
      const size = a.size + b.size;
      blocks.push({ mean: (a.mean * a.size + b.mean * b.size) / size, size });
    }
  }
  return blocks.flatMap((b) => Array(b.size).fill(b.mean));
}

// Moves the hues as little as possible (least squares) so that, in their
// current order around the circle, neighbors are at least minGap apart.
// Same approach as img2iterm's separateHues
function spreadHues(hues, minGap) {
  const n = hues.length;
  if (minGap <= 0 || n < 2) return hues.slice();
  minGap = Math.min(minGap, 360 / n);

  // Circular order of the colors, starting anywhere
  const order = hues.map((h, i) => [((h % 360) + 360) % 360, i]).sort((a, b) => a[0] - b[0]);

  let best = null;
  let bestCost = Infinity;
  for (let start = 0; start < n; start++) {
    // Unwrap so the sequence increases once around the circle, then subtract
    // the gaps so the constraint becomes a plain non-decreasing order
    const y = [];
    for (let k = 0; k < n; k++) {
      const [h] = order[(start + k) % n];
      y.push(h + (start + k >= n ? 360 : 0) - k * minGap);
    }
    const z = nonDecreasingFit(y);
    const x = z.map((v, k) => v + k * minGap);
    const cost = z.reduce((sum, v, k) => sum + (v - y[k]) ** 2, 0);
    if (x[n - 1] - x[0] > 360 - minGap + 1e-9 || cost >= bestCost) continue;
    bestCost = cost;
    best = [];
    for (let k = 0; k < n; k++) best[order[(start + k) % n][1]] = ((x[k] % 360) + 360) % 360;
  }
  return best || hues.slice();
}

// Raises lightness until the color reaches the contrast against bg
function withContrast(L, C, h, bg) {
  let color = oklchToHex(L, C, h);
  while (contrastRatio(color, bg) < MIN_CONTRAST && L < 0.98) {
    L += 0.01;
    color = oklchToHex(L, C, h);
  }
  return color;
}

// Returns a copy of the 16 ANSI colors where 1-6 and 9-14 are more vivid and
// further apart. saturation multiplies chroma; spacing is the minimum hue gap
// in degrees between the six colors (0 keeps img2iterm's hues)
function vividPalette(ansi, background, { saturation = 1.6, spacing = 45 } = {}) {
  const normal = [1, 2, 3, 4, 5, 6].map((i) => hexToOklch(ansi[i]));
  const hues = spreadHues(
    normal.map(([, , h]) => h),
    spacing,
  );

  const out = ansi.slice();
  [1, 2, 3, 4, 5, 6].forEach((i, k) => {
    for (const index of [i, i + 8]) {
      const [L, C, h0] = hexToOklch(ansi[index]);
      // Bright colors follow their normal color's hue shift
      const h = h0 + hueDiff(normal[k][2], hues[k]);
      out[index] = withContrast(L, C * saturation, h, background);
    }
  });
  return out;
}

module.exports = { vividPalette, spreadHues };
