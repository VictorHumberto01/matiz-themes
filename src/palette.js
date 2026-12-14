// Runs img2iterm and reads the palette it generates from the current wallpaper
'use strict';

const { execFile } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Where img2iterm is usually installed. Editors and launchd start with a
// minimal PATH, so the usual locations are checked explicitly
function candidatePaths(explicit) {
  const home = os.homedir();
  const fromPath = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  return [
    explicit,
    process.env.IMG2ITERM,
    ...fromPath.map((dir) => path.join(dir, 'img2iterm')),
    path.join(home, 'go', 'bin', 'img2iterm'),
    '/opt/homebrew/bin/img2iterm',
    '/usr/local/bin/img2iterm',
  ].filter(Boolean);
}

function findImg2iterm(explicit) {
  for (const candidate of candidatePaths(explicit)) {
    const resolved = candidate.startsWith('~') ? path.join(os.homedir(), candidate.slice(1)) : candidate;
    try {
      fs.accessSync(resolved, fs.constants.X_OK);
      if (fs.statSync(resolved).isFile()) return resolved;
    } catch {
      // Try the next location
    }
  }
  throw new Error(
    'img2iterm not found. Install it with `go install github.com/VictorHumberto01/img2iterm@latest` ' +
      'or set its path in the settings.',
  );
}

// img2iterm prints OSC escape sequences: 4;<index>;<color> for the ANSI
// palette, and 10, 11 and 12 for foreground, background and cursor
function parseSequences(text) {
  const ansi = [];
  const special = {};
  const re = /\x1b\](\d+);(?:(\d+);)?(#[0-9a-fA-F]{6})/g;
  for (const [, code, index, color] of text.matchAll(re)) {
    if (code === '4' && index !== undefined) ansi[Number(index)] = color.toLowerCase();
    else special[code] = color.toLowerCase();
  }

  const missing = [];
  for (let i = 0; i < 16; i++) if (!ansi[i]) missing.push(`ansi ${i}`);
  if (!special['10']) missing.push('foreground');
  if (!special['11']) missing.push('background');
  if (missing.length) {
    throw new Error(`Unexpected img2iterm output, missing ${missing.join(', ')}: ${JSON.stringify(text.slice(0, 200))}`);
  }

  return {
    ansi,
    foreground: special['10'],
    background: special['11'],
    cursor: special['12'] || special['10'],
  };
}

// Without -i, img2iterm uses the current wallpaper and reuses a cached palette
// until it changes, so calling it often is cheap (about 30 ms)
function getPalette({ binary, args = [] } = {}) {
  const bin = findImg2iterm(binary);
  return new Promise((resolve, reject) => {
    execFile(bin, args, { timeout: 60_000, maxBuffer: 1 << 20 }, (err, stdout, stderr) => {
      if (err) {
        reject(new Error(`img2iterm failed: ${(stdout + stderr).trim() || err.message}`));
        return;
      }
      try {
        resolve(parseSequences(stdout));
      } catch (e) {
        reject(e);
      }
    });
  });
}

module.exports = { getPalette, parseSequences, findImg2iterm };
