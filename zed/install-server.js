#!/usr/bin/env node
// Registers zed/matiz-zed.js --watch as a context server in Zed's
// settings.json, so Zed keeps the theme in sync while it is open. The file is
// edited as text, so its comments and formatting are kept:
//   zed/install-server.js [matiz-zed options] [-- <matiz flags>]
//   zed/install-server.js --uninstall
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const NAME = 'matiz-theme';
const SETTINGS = path.join(os.homedir(), '.config', 'zed', 'settings.json');
const SCRIPT = path.join(__dirname, 'matiz-zed.js');

// The node in PATH (such as /opt/homebrew/bin/node) survives upgrades, while
// process.execPath points into a versioned directory
function nodePath() {
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    const candidate = path.join(dir, 'node');
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      // Keep looking
    }
  }
  return process.execPath;
}

// Minimal JSONC scanner. Returns the members of the object starting at `open`
// (the index of its "{"), as { key, keyStart, valueStart, valueEnd }, and the
// index of its closing "}"
function members(text, open) {
  let i = open + 1;
  const list = [];

  const skip = () => {
    for (;;) {
      while (i < text.length && /\s/.test(text[i])) i++;
      if (text.startsWith('//', i)) {
        const end = text.indexOf('\n', i);
        i = end === -1 ? text.length : end + 1;
      } else if (text.startsWith('/*', i)) {
        const end = text.indexOf('*/', i + 2);
        if (end === -1) throw new Error('unterminated comment');
        i = end + 2;
      } else {
        return;
      }
    }
  };
  const string = () => {
    const start = i++;
    while (i < text.length && text[i] !== '"') i += text[i] === '\\' ? 2 : 1;
    if (i >= text.length) throw new Error('unterminated string');
    i++;
    return JSON.parse(text.slice(start, i));
  };
  // Skips any value, tracking nesting
  const value = () => {
    if (text[i] === '"') return string();
    if (text[i] === '{' || text[i] === '[') {
      let depth = 0;
      do {
        skip();
        const c = text[i];
        if (c === '"') { string(); continue; }
        if (c === '{' || c === '[') depth++;
        else if (c === '}' || c === ']') depth--;
        i++;
      } while (depth > 0 && i < text.length);
      if (depth > 0) throw new Error('unbalanced brackets');
      return;
    }
    while (i < text.length && !/[\s,}\]/]/.test(text[i])) i++;
  };

  for (;;) {
    skip();
    if (text[i] === '}') return { list, close: i };
    if (text[i] === ',') { i++; continue; }
    if (text[i] !== '"') throw new Error(`unexpected "${text[i] || 'end of file'}" at offset ${i}`);
    const keyStart = i;
    const key = string();
    skip();
    if (text[i] !== ':') throw new Error(`expected ":" at offset ${i}`);
    i++;
    skip();
    const valueStart = i;
    value();
    list.push({ key, keyStart, valueStart, valueEnd: i });
  }
}

function rootObject(text) {
  // Skip leading comments and whitespace
  const stripped = text.replace(/^(?:\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)*/, '');
  const open = text.length - stripped.length;
  if (text[open] !== '{') throw new Error('settings are not an object');
  return open;
}

// Indentation of the line holding `index`
function indentAt(text, index) {
  const lineStart = text.lastIndexOf('\n', index) + 1;
  return text.slice(lineStart).match(/^[ \t]*/)[0];
}

function serverText(indent) {
  const args = [SCRIPT, '--watch', ...process.argv.slice(2)];
  const lines = [
    '{',
    `  "command": ${JSON.stringify(nodePath())},`,
    `  "args": [${args.map((a) => JSON.stringify(a)).join(', ')}],`,
    '  "env": {}',
    '}',
  ];
  return lines.join(`\n${indent}`);
}

function install(text) {
  const root = rootObject(text);
  const top = members(text, root);
  const servers = top.list.find((m) => m.key === 'context_servers');

  if (!servers) {
    const indent = indentAt(text, top.list[0] ? top.list[0].keyStart : root) || '  ';
    const block =
      `\n${indent}// Keeps the "Matiz Wallpaper" theme in sync with the wallpaper while\n` +
      `${indent}// Zed is open (an MCP server with no tools; Zed stops it when it closes)\n` +
      `${indent}"context_servers": {\n${indent}  "${NAME}": ${serverText(indent + '  ')}\n${indent}}` +
      (top.list.length ? ',' : '');
    return text.slice(0, root + 1) + block + text.slice(root + 1);
  }

  if (text[servers.valueStart] !== '{') throw new Error('"context_servers" is not an object');
  const inner = members(text, servers.valueStart);
  const existing = inner.list.find((m) => m.key === NAME);
  if (existing) {
    const indent = indentAt(text, existing.keyStart);
    return text.slice(0, existing.valueStart) + serverText(indent) + text.slice(existing.valueEnd);
  }
  const indent = inner.list[0] ? indentAt(text, inner.list[0].keyStart) : indentAt(text, servers.keyStart) + '  ';
  const block = `\n${indent}"${NAME}": ${serverText(indent)}` + (inner.list.length ? ',' : '');
  return text.slice(0, servers.valueStart + 1) + block + text.slice(servers.valueStart + 1);
}

// Removes the member with the whitespace before it and the comma after it
function cut(text, member) {
  let start = member.keyStart;
  while (start > 0 && /\s/.test(text[start - 1])) start--;
  let end = member.valueEnd;
  const after = text.slice(end).match(/^\s*,/);
  if (after) end += after[0].length;
  return text.slice(0, start) + text.slice(end);
}

const COMMENT = /\n[ \t]*\/\/ Keeps the "Matiz Wallpaper" theme[^\n]*\n[ \t]*\/\/ Zed is open[^\n]*$/;

function uninstall(text) {
  const top = members(text, rootObject(text));
  const servers = top.list.find((m) => m.key === 'context_servers');
  if (!servers || text[servers.valueStart] !== '{') return text;
  const inner = members(text, servers.valueStart).list;
  const existing = inner.find((m) => m.key === NAME);
  if (!existing) return text;
  if (inner.length > 1) return cut(text, existing);

  // It was the only server: remove "context_servers" and the comment the
  // installer added above it
  const next = cut(text, servers);
  let start = servers.keyStart;
  while (start > 0 && /\s/.test(text[start - 1])) start--;
  const before = next.slice(0, start).replace(COMMENT, '');
  return before + next.slice(start);
}

const removing = process.argv[2] === '--uninstall';
let text;
let existed = true;
try {
  text = fs.readFileSync(SETTINGS, 'utf8');
} catch {
  text = '{\n}\n';
  existed = false;
}

let next;
try {
  next = removing ? uninstall(text) : install(text);
} catch (err) {
  console.error(`Could not edit ${SETTINGS} (${err.message}).`);
  if (!removing) {
    console.error('Add this to it by hand:\n');
    console.error(`"context_servers": {\n  "${NAME}": ${serverText('  ')}\n}`);
  }
  process.exit(1);
}

if (next === text) {
  console.log(removing ? `No "${NAME}" server in ${SETTINGS}` : `${SETTINGS} is up to date`);
} else {
  fs.mkdirSync(path.dirname(SETTINGS), { recursive: true });
  if (existed) fs.copyFileSync(SETTINGS, `${SETTINGS}.bak`);
  fs.writeFileSync(SETTINGS, next);
  console.log(removing ? `Removed the "${NAME}" server from ${SETTINGS}` : `Registered the "${NAME}" server in ${SETTINGS}`);
}
