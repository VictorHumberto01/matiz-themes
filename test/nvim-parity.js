// Writes palettes and the scheme the JavaScript code builds for each, for
// test/nvim-parity.lua to compare against the Lua port. Run test/nvim-parity.sh
'use strict';

const { buildScheme } = require('../src/scheme');
const { oklchToHex } = require('../src/oklch');

// Deterministic pseudo-random numbers (mulberry32), so failures reproduce
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Palettes shaped like matiz output: dark background, light foreground,
// chromatic colors with similar lightness, sometimes within a narrow hue range
function randomPalette(random) {
  const bg = oklchToHex(0.13 + random() * 0.07, random() * 0.03, random() * 360);
  const fg = oklchToHex(0.93, random() * 0.03, random() * 360);
  const base = random() * 360;
  const width = 20 + random() * 340;
  const ansi = [oklchToHex(0.22, 0.02, base)];
  for (let i = 0; i < 6; i++) {
    ansi.push(oklchToHex(0.69 + random() * 0.06, 0.08 + random() * 0.1, (base + (i * width) / 6) % 360));
  }
  ansi.push(oklchToHex(0.82, 0.02, base), oklchToHex(0.45, 0.03, base));
  for (let i = 1; i <= 6; i++) ansi.push(oklchToHex(0.8, 0.09, (base + ((i - 1) * width) / 6) % 360));
  ansi.push(fg);
  return { background: bg, foreground: fg, cursor: fg, ansi };
}

const random = rng(42);
const cases = [];
for (let i = 0; i < 200; i++) {
  const palette = randomPalette(random);
  const options = [
    {},
    { saturation: 1, spacing: 0 },
    { saturation: 2.5, spacing: 60, accent: 'cyan' },
  ][i % 3];
  const s = buildScheme(palette, options);
  cases.push({
    palette,
    options,
    expected: {
      code: Object.values(s.code),
      syntax: Object.fromEntries(Object.entries(s.syntax).map(([k, v]) => [k, v.color])),
      surface: s.surface,
      border: s.border,
      text: s.text,
      accent: s.accent,
    },
  });
}
process.stdout.write(JSON.stringify(cases));
