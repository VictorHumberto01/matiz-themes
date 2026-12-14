// Runs matiz and reads the palette it generates from the current wallpaper
'use strict';

const { execFile } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Where matiz is usually installed. Editors and launchd start with a
// minimal PATH, so the usual locations are checked explicitly
function candidatePaths(explicit) {
  const home = os.homedir();
  const fromPath = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  return [
    explicit,
    process.env.MATIZ,
    ...fromPath.map((dir) => path.join(dir, 'matiz')),
    path.join(home, 'go', 'bin', 'matiz'),
    '/opt/homebrew/bin/matiz',
    '/usr/local/bin/matiz',
  ].filter(Boolean);
}

function findMatiz(explicit) {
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
    'matiz not found. Install it with `go install github.com/VictorHumberto01/matiz@latest` ' +
      'or set its path in the settings.',
  );
}

// matiz prints OSC escape sequences: 4;<index>;<color> for the ANSI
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
    throw new Error(`Unexpected matiz output, missing ${missing.join(', ')}: ${JSON.stringify(text.slice(0, 200))}`);
  }

  return {
    ansi,
    foreground: special['10'],
    background: special['11'],
    cursor: special['12'] || special['10'],
  };
}

// Without -i, matiz uses the current wallpaper and reuses a cached palette
// until it changes, so calling it often is cheap (about 30 ms)
function getPalette({ binary, args = [] } = {}) {
  const bin = findMatiz(binary);
  return new Promise((resolve, reject) => {
    execFile(bin, args, { timeout: 60_000, maxBuffer: 1 << 20 }, (err, stdout, stderr) => {
      if (err) {
        reject(new Error(`matiz failed: ${(stdout + stderr).trim() || err.message}`));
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

module.exports = { getPalette, parseSequences, findMatiz };
