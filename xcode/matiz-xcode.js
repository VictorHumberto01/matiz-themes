#!/usr/bin/env node
// Writes an Xcode color theme generated from the current wallpaper. Xcode
// reads themes when it starts, so run this again after changing the
// wallpaper and restart Xcode (or switch themes and back) to see the change
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseArgs } = require('node:util');

const { getPalette } = require('../src/palette');
const { buildScheme } = require('../src/scheme');
const { xcodeThemePlist } = require('../src/xcode-theme');

const THEMES = path.join(os.homedir(), 'Library', 'Developer', 'Xcode', 'UserData', 'FontAndColorThemes');

const USAGE = `Usage: matiz-xcode [options] [-- <matiz flags>]

Options:
  -n, --name <name>       Theme name, also its file name (default: "Matiz Wallpaper")
  -o, --out <file>        Theme file (default: ${THEMES.replace(os.homedir(), '~')}/<name>.xccolortheme)
  -a, --accent <color>    ANSI color used as accent: blue, cyan, magenta... (default: blue)
  -s, --saturation <n>    Code color saturation multiplier, 1 to 3 (default: 1.6)
      --spacing <deg>     Minimum hue gap between code colors, 0 to 60 (default: 45)
      --font-size <pt>    Editor font size (default: 13)
      --matiz <path>      Path to the matiz binary
      --uninstall         Delete the theme file
  -h, --help              Show this help

Flags after "--" go to matiz, for example: matiz-xcode -- -d 30`;

function parseOptions() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      name: { type: 'string', short: 'n', default: 'Matiz Wallpaper' },
      out: { type: 'string', short: 'o' },
      accent: { type: 'string', short: 'a', default: 'blue' },
      saturation: { type: 'string', short: 's', default: '1.6' },
      spacing: { type: 'string', default: '45' },
      'font-size': { type: 'string', default: '13' },
      matiz: { type: 'string' },
      uninstall: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });

  const opts = {
    out: values.out || path.join(THEMES, `${values.name}.xccolortheme`),
    accent: values.accent,
    saturation: Number(values.saturation),
    spacing: Number(values.spacing),
    fontSize: Number(values['font-size']),
    binary: values.matiz,
    args: positionals,
    uninstall: values.uninstall,
    help: values.help,
  };

  const errors = [];
  if (/[/:]/.test(values.name)) errors.push('--name cannot contain "/" or ":"');
  if (!(opts.saturation >= 1 && opts.saturation <= 3)) errors.push('--saturation must be between 1 and 3');
  if (!(opts.spacing >= 0 && opts.spacing <= 60)) errors.push('--spacing must be between 0 and 60');
  if (!(opts.fontSize >= 6 && opts.fontSize <= 72)) errors.push('--font-size must be between 6 and 72');
  return { opts, errors };
}

async function writeTheme(opts) {
  const palette = await getPalette({ binary: opts.binary, args: opts.args });
  const scheme = buildScheme(palette, { accent: opts.accent, saturation: opts.saturation, spacing: opts.spacing });
  const xml = xcodeThemePlist(scheme, { fontSize: opts.fontSize });

  let current = null;
  try {
    current = fs.readFileSync(opts.out, 'utf8');
  } catch {
    // First run
  }
  if (current === xml) return `${opts.out} is up to date`;

  fs.mkdirSync(path.dirname(opts.out), { recursive: true });
  const tmp = `${opts.out}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, xml);
  fs.renameSync(tmp, opts.out);
  return `wrote ${opts.out} (bg ${palette.background}, fg ${palette.foreground})`;
}

function main() {
  const { opts, errors } = parseOptions();
  if (opts.help) {
    console.log(USAGE);
    return;
  }
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(2);
  }

  if (opts.uninstall) {
    fs.rmSync(opts.out, { force: true });
    console.log(`Removed ${opts.out}`);
    return;
  }

  writeTheme(opts)
    .then((status) => console.log(status))
    .catch((err) => {
      console.error(err.message);
      process.exit(1);
    });
}

main();
