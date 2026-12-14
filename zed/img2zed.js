#!/usr/bin/env node
// Writes a Zed theme generated from the current wallpaper. Zed reloads files
// in ~/.config/zed/themes automatically, so the editor updates in place.
//
// With --watch, it keeps the theme in sync with the wallpaper while Zed is
// open: it is registered in Zed as an MCP server, which Zed starts when it
// opens a project and kills when the project closes (see mcp-stub.js)
'use strict';

const fs = require('node:fs');
const net = require('node:net');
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
  -w, --watch             Run as an MCP server for Zed and regenerate the theme
                          when the wallpaper changes, until Zed closes it
      --recheck <min>     With --watch, also run img2iterm every N minutes, for
                          wallpapers that rotate on a schedule (default: 0, off)
  -h, --help              Show this help

Flags after "--" go to img2iterm, for example: img2zed -- -d 30`;

// macOS rewrites this store when the wallpaper changes
const WALLPAPER_STORE = path.join(os.homedir(), 'Library', 'Application Support', 'com.apple.wallpaper', 'Store');

function parseOptions() {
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
      watch: { type: 'boolean', short: 'w' },
      recheck: { type: 'string', default: '0' },
      help: { type: 'boolean', short: 'h' },
    },
  });

  const opts = {
    out: values.out || path.join(os.homedir(), '.config', 'zed', 'themes', 'img2iterm.json'),
    name: values.name,
    accent: values.accent,
    saturation: Number(values.saturation),
    spacing: Number(values.spacing),
    opacity: Number(values.opacity),
    binary: values.img2iterm,
    args: positionals,
    watch: values.watch,
    recheck: Number(values.recheck),
    help: values.help,
  };

  const errors = [];
  if (!(opts.opacity > 0 && opts.opacity <= 1)) errors.push('--opacity must be greater than 0 and at most 1');
  if (!(opts.saturation >= 1 && opts.saturation <= 3)) errors.push('--saturation must be between 1 and 3');
  if (!(opts.spacing >= 0 && opts.spacing <= 60)) errors.push('--spacing must be between 0 and 60');
  if (!(opts.recheck >= 0)) errors.push('--recheck must be 0 or more');
  return { opts, errors };
}

// Generates the theme and writes it if it changed. Returns a status line
async function writeTheme(opts) {
  const palette = await getPalette({ binary: opts.binary, args: opts.args });
  const scheme = buildScheme(palette, { accent: opts.accent, saturation: opts.saturation, spacing: opts.spacing });
  const json = JSON.stringify(zedThemeFamily(scheme, { name: opts.name, opacity: opts.opacity }), null, 2) + '\n';

  // Rewriting an identical file would still make Zed reload the theme
  let current = null;
  try {
    current = fs.readFileSync(opts.out, 'utf8');
  } catch {
    // First run
  }
  if (current === json) return `${opts.out} is up to date`;

  fs.mkdirSync(path.dirname(opts.out), { recursive: true });
  const tmp = `${opts.out}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, json);
  fs.renameSync(tmp, opts.out);
  return `${new Date().toISOString()} wrote ${opts.out} (bg ${palette.background}, fg ${palette.foreground})`;
}

// Zed starts one server per open project. Only the instance listening on
// this socket regenerates; when it exits, the next instance to see a change
// takes over. A socket, unlike a PID file, cannot be mistaken for a live owner
// after the owner is killed: connecting to a stale one fails
const LOCK = path.join(os.homedir(), '.config', 'img2iterm', 'zed-watch.sock');
let lockServer = null;

function acquireLock(retry = true) {
  if (lockServer) return Promise.resolve(true);
  return new Promise((resolve) => {
    const server = net.createServer((socket) => socket.destroy());
    server.once('error', (err) => {
      if (err.code !== 'EADDRINUSE') {
        resolve(false);
        return;
      }
      const probe = net.connect(LOCK);
      probe.once('connect', () => {
        probe.destroy();
        resolve(false);
      });
      probe.once('error', () => {
        // The owner died without cleaning up
        try {
          fs.unlinkSync(LOCK);
        } catch {
          // Another instance removed it first
        }
        resolve(retry ? acquireLock(false) : false);
      });
    });
    fs.mkdirSync(path.dirname(LOCK), { recursive: true });
    server.listen(LOCK, () => {
      lockServer = server.unref();
      resolve(true);
    });
  });
}

function releaseLock() {
  // Closing the server also removes the socket file
  lockServer?.close();
  lockServer = null;
}

function watch(opts) {
  // stdout carries the MCP protocol, so logs go to stderr (Zed's log)
  const log = (line) => process.stderr.write(`img2zed: ${line}\n`);
  const { serve } = require('./mcp-stub');

  let running = false;
  let pending = false;
  const regenerate = async () => {
    if (!(await acquireLock())) return;
    if (running) {
      pending = true;
      return;
    }
    running = true;
    try {
      log(await writeTheme(opts));
    } catch (err) {
      log(`error: ${err.message}`);
    } finally {
      running = false;
      if (pending) {
        pending = false;
        regenerate();
      }
    }
  };

  let timer;
  const debounced = () => {
    clearTimeout(timer);
    timer = setTimeout(regenerate, 1500);
  };

  let watcher = null;
  let interval = null;
  const shutdown = () => {
    watcher?.close();
    clearInterval(interval);
    clearTimeout(timer);
    releaseLock();
    // Let the socket close before exiting
    setImmediate(() => process.exit(0));
  };

  // Ends when Zed closes the project or quits: Zed kills the process, or, if
  // Zed crashed, standard input reaches its end
  serve({ name: 'img2iterm-theme', version: '1.0.0', onClose: shutdown });
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  // The store's files are replaced rather than modified, so the directory is
  // watched. The watch uses no CPU while idle
  try {
    watcher = fs.watch(WALLPAPER_STORE, debounced);
    watcher.on('error', (err) => log(`watch error: ${err.message}`));
  } catch (err) {
    log(`not watching ${WALLPAPER_STORE}: ${err.message}`);
  }
  if (opts.recheck > 0) interval = setInterval(regenerate, opts.recheck * 60_000);

  regenerate();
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

  if (opts.watch) {
    watch(opts);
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
