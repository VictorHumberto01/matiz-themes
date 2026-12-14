// Turns the 16-color terminal palette into editor roles shared by the VS Code
// and Zed themes, so both editors look the same
'use strict';

const { vividPalette } = require('./syntax-colors');

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c) =>
  '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');

// Linear mix in sRGB: t = 0 gives a, t = 1 gives b
function mix(a, b, t) {
  const ca = rgb(a);
  const cb = rgb(b);
  return hex(ca.map((v, i) => v + (cb[i] - v) * t));
}

// Appends an alpha channel (#rrggbbaa)
function alpha(color, a) {
  return color.slice(0, 7) + Math.round(a * 255).toString(16).padStart(2, '0');
}

const ANSI_NAMES = [
  'black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white',
  'brightBlack', 'brightRed', 'brightGreen', 'brightYellow', 'brightBlue', 'brightMagenta', 'brightCyan', 'brightWhite',
];

// Syntax roles, by ANSI index (or 'fg' / 'punctuation'), taken from the vivid
// version of the palette. The most common roles get one of the six chromatic
// colors each and the bright variants cover the secondary ones
const SYNTAX = {
  comment: { color: 8, italic: true },
  keyword: { color: 5 },
  function: { color: 4 },
  functionBuiltin: { color: 12 },
  type: { color: 3 },
  typeBuiltin: { color: 11 },
  namespace: { color: 11 },
  string: { color: 2 },
  stringEscape: { color: 13 },
  regex: { color: 14 },
  constant: { color: 1 },
  property: { color: 6 },
  operator: { color: 14 },
  punctuation: { color: 'punctuation' },
  variable: { color: 'fg' },
  parameter: { color: 7, italic: true },
  variableSpecial: { color: 1, italic: true },
  tag: { color: 1 },
  attribute: { color: 3, italic: true },
  macro: { color: 13 },
  label: { color: 13 },
  heading: { color: 4, bold: true },
  link: { color: 6, underline: true },
  literal: { color: 2 },
  emphasis: { color: 'fg', italic: true },
  strong: { color: 'fg', bold: true },
};

// saturation and spacing only affect code colors (see syntax-colors.js); the
// UI, status colors and terminal keep the exact img2iterm palette
function buildScheme(palette, { accent = 'blue', saturation = 1.6, spacing = 45 } = {}) {
  const { ansi, background: bg, foreground: fg } = palette;
  const named = Object.fromEntries(ANSI_NAMES.map((name, i) => [name, ansi[i]]));
  const accentColor = named[accent] || ansi[4];
  const punctuation = mix(fg, bg, 0.3);

  const vivid = vividPalette(ansi, bg, { saturation, spacing });
  const code = Object.fromEntries(ANSI_NAMES.map((name, i) => [name, vivid[i]]));
  const resolve = (c) => (c === 'fg' ? fg : c === 'punctuation' ? punctuation : vivid[c]);
  const syntax = Object.fromEntries(
    Object.entries(SYNTAX).map(([role, style]) => [role, { ...style, color: resolve(style.color) }]),
  );

  return {
    ansi,
    named,
    code, // vivid colors used for syntax
    accent: accentColor,
    cursor: palette.cursor,
    syntax,

    // Surfaces, darkest to lightest. The editor uses the terminal background
    surface: {
      deep: mix(bg, '#000000', 0.3), // title bar, status bar, activity bar
      mantle: mix(bg, '#000000', 0.15), // sidebars and panels
      base: bg, // editor
      raised: mix(bg, fg, 0.05), // widgets, hover
      overlay: mix(bg, fg, 0.1), // active and selected elements
      highlight: mix(bg, fg, 0.16),
    },
    border: mix(bg, fg, 0.13),
    borderSubtle: mix(bg, fg, 0.07),

    text: {
      primary: fg,
      secondary: ansi[7],
      muted: ansi[8], // img2iterm gives it 3:1 contrast against the background
      disabled: mix(fg, bg, 0.6),
      punctuation,
    },

    status: {
      error: ansi[1],
      warning: ansi[3],
      info: ansi[4],
      success: ansi[2],
      hint: ansi[6],
      added: ansi[2],
      modified: ansi[3],
      deleted: ansi[1],
      renamed: ansi[4],
      conflict: ansi[5],
    },

    selection: alpha(accentColor, 0.25),
    selectionInactive: alpha(accentColor, 0.14),
    lineHighlight: mix(bg, fg, 0.04),
  };
}

module.exports = { buildScheme, mix, alpha, ANSI_NAMES };
