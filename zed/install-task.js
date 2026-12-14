#!/usr/bin/env node
// Adds a global Zed task that regenerates the theme, so it can be run from the
// command palette ("task: spawn"). Arguments are passed to matiz-zed:
//   zed/install-task.js --accent cyan -- -d 30
//   zed/install-task.js --uninstall
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const LABEL = 'Matiz: Regenerate Theme from Wallpaper';
const TASKS = path.join(os.homedir(), '.config', 'zed', 'tasks.json');
const SCRIPT = path.join(__dirname, 'matiz-zed.js');

function readTasks() {
  let text;
  try {
    text = fs.readFileSync(TASKS, 'utf8');
  } catch {
    return [];
  }
  // Zed accepts comments and trailing commas, which JSON.parse does not.
  // Strip them (outside strings) and refuse to touch the file if it still
  // does not parse, rather than lose anything in it
  const stripped = text
    .replace(/"(?:\\.|[^"\\])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m) => (m.startsWith('"') ? m : ''))
    .replace(/,(\s*[\]}])/g, '$1');
  try {
    const tasks = JSON.parse(stripped || '[]');
    if (!Array.isArray(tasks)) throw new Error('not an array');
    if (text !== stripped && text.trim()) {
      fs.copyFileSync(TASKS, `${TASKS}.bak`);
      console.log(`${TASKS} had comments, which are not kept; backup saved to ${TASKS}.bak`);
    }
    return tasks;
  } catch (err) {
    console.error(`Could not parse ${TASKS} (${err.message}). Add this task to it by hand:`);
    return null;
  }
}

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

const args = process.argv.slice(2);
const uninstall = args[0] === '--uninstall';

const task = {
  label: LABEL,
  command: nodePath(),
  args: [SCRIPT, ...args],
  reveal: 'never',
  hide: 'on_success',
  allow_concurrent_runs: false,
  use_new_terminal: false,
};

const tasks = readTasks();
if (tasks === null) {
  console.log(JSON.stringify(task, null, 2));
  process.exit(1);
}

const others = tasks.filter((t) => t && t.label !== LABEL);
const next = uninstall ? others : [...others, task];
fs.mkdirSync(path.dirname(TASKS), { recursive: true });
fs.writeFileSync(TASKS, JSON.stringify(next, null, 2) + '\n');

console.log(uninstall ? `Removed the task from ${TASKS}` : `Added "${LABEL}" to ${TASKS}`);
