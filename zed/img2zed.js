#!/usr/bin/env node
// Writes a Zed theme generated from the current wallpaper. Zed reloads files
// in ~/.config/zed/themes automatically, so the editor updates in place
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseArgs } = require('node:util');

const { getPalette } = require('../src/palette');
const { buildScheme } = require('../src/scheme');
const { zedThemeFamily } = require('../src/zed-theme');

const USAGE = `Usage: img2zed [options] [-- <img2iterm flags>]

Options:
  -o, --out <file>        Theme file (default: ~/.config/zed/themes/img2iterm.json)
  -n, --name <name>       Theme name (default: "img2iterm Wallpaper")
  -a, --accent <color>    ANSI color used as accent: blue, cyan, magenta... (default: blue)
  -s, --saturation <n>    Code color saturation multiplier, 1 to 3 (default: 1.6)
      --spacing <deg>     Minimum hue gap between code colors, 0 to 60 (default: 45)
      --opacity <0-1>     Window opacity; below 1 the wallpaper shows through, blurred (default: 1)
      --img2iterm <path>  Path to the img2iterm binary
  -h, --help              Show this help

Flags after "--" go to img2iterm, for example: img2zed -- -d 30`;

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string', short: 'o' },
      name: { type: 'string', short: 'n', default: 'img2iterm Wallpaper' },
      accent: { type: 'string', short: 'a', default: 'blue' },
      saturation: { type: 'string', short: 's', default: '1.6' },
      spacing: { type: 'string', default: '45' },
      opacity: { type: 'string', default: '1' },
      img2iterm: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(USAGE);
    return;
  }

  const opacity = Number(values.opacity);
  if (!(opacity > 0 && opacity <= 1)) {
    console.error('--opacity must be greater than 0 and at most 1');
    process.exit(2);
  }

  const saturation = Number(values.saturation);
  const spacing = Number(values.spacing);
  if (!(saturation >= 1 && saturation <= 3) || !(spacing >= 0 && spacing <= 60)) {
    console.error('--saturation must be between 1 and 3 and --spacing between 0 and 60');
    process.exit(2);
  }

  const out = values.out || path.join(os.homedir(), '.config', 'zed', 'themes', 'img2iterm.json');

  getPalette({ binary: values.img2iterm, args: positionals })
    .then((palette) => {
      const scheme = buildScheme(palette, { accent: values.accent, saturation, spacing });
      const json = JSON.stringify(zedThemeFamily(scheme, { name: values.name, opacity }), null, 2) + '\n';

      // Rewriting an identical file would still make Zed reload the theme
      let current = null;
      try {
        current = fs.readFileSync(out, 'utf8');
      } catch {
        // First run
      }
      if (current === json) {
        console.log(`${out} is up to date`);
        return;
      }

      fs.mkdirSync(path.dirname(out), { recursive: true });
      const tmp = `${out}.tmp-${process.pid}`;
      fs.writeFileSync(tmp, json);
      fs.renameSync(tmp, out);
      console.log(`${new Date().toISOString()} wrote ${out} (bg ${palette.background}, fg ${palette.foreground})`);
    })
    .catch((err) => {
      console.error(err.message);
      process.exit(1);
    });
}

main();
