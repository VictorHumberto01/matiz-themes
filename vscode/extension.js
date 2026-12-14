// Keeps the "img2iterm Wallpaper" theme in sync with the macOS wallpaper.
//
// Everything runs inside the editor's extension host, so nothing is left
// running when the editor is closed. While it is open, the cost is a file
// system watch (no CPU while idle) and one img2iterm run (about 30 ms) when
// the wallpaper changes.
//
// VS Code only reads an extension's theme file when the theme loads, so the
// generated colors are written as customizations scoped to this theme
// ("[img2iterm Wallpaper]" in the user settings). They apply instantly and do
// not affect any other theme
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vscode = require('vscode');

const { getPalette } = require('../src/palette');
const { buildScheme } = require('../src/scheme');
const { workbenchColors, tokenColors, semanticRules } = require('../src/vscode-theme');

const THEME = 'img2iterm Wallpaper';
const SCOPE = `[${THEME}]`;
const SECTIONS = [
  'workbench.colorCustomizations',
  'editor.tokenColorCustomizations',
  'editor.semanticTokenColorCustomizations',
];

// macOS rewrites this store when the wallpaper changes
const WALLPAPER_STORE = path.join(os.homedir(), 'Library', 'Application Support', 'com.apple.wallpaper', 'Store');
const WALLPAPER_INDEX = path.join(WALLPAPER_STORE, 'Index.plist');

// Wallpapers that rotate on a schedule may not touch the store, so a focus
// change also regenerates when this long has passed since the last run
const RECHECK_MS = 5 * 60 * 1000;

let log;
let running = null;
let pending = false;
let lastStamp = null;
let lastRun = 0;
let lastError = null;

const config = () => vscode.workspace.getConfiguration('img2iterm');
const autoUpdate = () => config().get('autoUpdate') !== false;
const themeActive = () => vscode.workspace.getConfiguration('workbench').get('colorTheme') === THEME;

// Modification time of the wallpaper store; a stat costs microseconds, much
// less than running img2iterm
function wallpaperStamp() {
  try {
    return fs.statSync(WALLPAPER_INDEX).mtimeMs;
  } catch {
    return null;
  }
}

// Replaces this theme's entry in a user setting, leaving everything else as
// is. Returns whether anything changed
async function setScoped(section, value) {
  const conf = vscode.workspace.getConfiguration();
  const current = conf.inspect(section)?.globalValue ?? {};
  if (value === undefined ? !(SCOPE in current) : JSON.stringify(current[SCOPE]) === JSON.stringify(value)) {
    return false;
  }
  const next = { ...current };
  if (value === undefined) delete next[SCOPE];
  else next[SCOPE] = value;
  await conf.update(section, Object.keys(next).length ? next : undefined, vscode.ConfigurationTarget.Global);
  return true;
}

async function generate() {
  const cfg = config();
  const stamp = wallpaperStamp();
  const palette = await getPalette({ binary: cfg.get('path') || undefined, args: cfg.get('args') || [] });
  const scheme = buildScheme(palette, {
    accent: cfg.get('accent'),
    saturation: cfg.get('syntaxSaturation'),
    spacing: cfg.get('syntaxHueSpacing'),
  });

  const values = [
    workbenchColors(scheme),
    { textMateRules: tokenColors(scheme) },
    { enabled: true, rules: semanticRules(scheme) },
  ];
  let changed = false;
  for (let i = 0; i < SECTIONS.length; i++) {
    changed = (await setScoped(SECTIONS[i], values[i])) || changed;
  }
  lastStamp = stamp;
  lastRun = Date.now();
  log.appendLine(
    `${new Date().toISOString()} ${changed ? 'updated' : 'unchanged'}: bg ${palette.background}, fg ${palette.foreground}`,
  );
  return changed;
}

// Runs generate, merging calls made while a run is in progress into a single
// follow-up run. Automatic runs show each distinct error only once
async function regenerate({ automatic = false } = {}) {
  if (running) {
    pending = true;
    return running;
  }
  running = (async () => {
    try {
      const changed = await generate();
      lastError = null;
      return changed;
    } catch (err) {
      log.appendLine(`${new Date().toISOString()} error: ${err.message}`);
      if (!automatic || err.message !== lastError) {
        lastError = err.message;
        vscode.window.showErrorMessage(`img2iterm: ${err.message}`, 'Open Settings').then((choice) => {
          if (choice) vscode.commands.executeCommand('workbench.action.openSettings', 'img2iterm');
        });
      }
      if (!automatic) throw err;
      return false;
    } finally {
      running = null;
      if (pending) {
        pending = false;
        regenerate({ automatic: true });
      }
    }
  })();
  return running;
}

// Regenerates only when the theme is in use and the wallpaper may have changed
function autoRefresh({ force = false } = {}) {
  if (!autoUpdate() || !themeActive()) return;
  const stale = wallpaperStamp() !== lastStamp || Date.now() - lastRun > RECHECK_MS;
  if (force || stale) regenerate({ automatic: true });
}

function debounce(fn, ms) {
  let timer;
  const debounced = () => {
    clearTimeout(timer);
    timer = setTimeout(fn, ms);
  };
  debounced.cancel = () => clearTimeout(timer);
  return debounced;
}

// Watches the wallpaper store while automatic updates are on. The store's
// files are replaced rather than modified, so the directory is watched
function createWatcher() {
  let watcher = null;
  const onChange = debounce(() => autoRefresh({ force: true }), 1500);
  const update = () => {
    const wanted = autoUpdate();
    if (wanted && !watcher) {
      try {
        watcher = fs.watch(WALLPAPER_STORE, onChange);
        watcher.on('error', (err) => log.appendLine(`watch error: ${err.message}`));
      } catch (err) {
        log.appendLine(`Not watching ${WALLPAPER_STORE}: ${err.message}`);
      }
    } else if (!wanted && watcher) {
      watcher.close();
      watcher = null;
      onChange.cancel();
    }
  };
  return {
    update,
    dispose: () => {
      watcher?.close();
      onChange.cancel();
    },
  };
}

function activate(context) {
  log = vscode.window.createOutputChannel('img2iterm');
  const watcher = createWatcher();
  context.subscriptions.push(log, watcher);

  context.subscriptions.push(
    vscode.commands.registerCommand('img2iterm.refresh', async () => {
      const changed = await regenerate();
      if (!themeActive()) {
        const choice = await vscode.window.showInformationMessage(
          `img2iterm: colors generated. Switch to the "${THEME}" theme?`,
          'Switch',
        );
        if (choice) await vscode.commands.executeCommand('img2iterm.useTheme');
      } else if (!changed) {
        vscode.window.setStatusBarMessage('img2iterm: theme already matches the wallpaper', 3000);
      }
    }),
    vscode.commands.registerCommand('img2iterm.useTheme', async () => {
      await regenerate();
      await vscode.workspace.getConfiguration('workbench').update('colorTheme', THEME, vscode.ConfigurationTarget.Global);
    }),
    vscode.commands.registerCommand('img2iterm.removeCustomizations', async () => {
      for (const section of SECTIONS) await setScoped(section, undefined);
      lastStamp = null;
      vscode.window.showInformationMessage('img2iterm: generated colors removed from settings.');
    }),

    vscode.window.onDidChangeWindowState((state) => state.focused && autoRefresh()),
    vscode.window.onDidChangeActiveColorTheme(() => autoRefresh()),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (!e.affectsConfiguration('img2iterm')) return;
      watcher.update();
      // Changing the accent or img2iterm flags applies right away
      if (themeActive()) regenerate({ automatic: true });
    }),
  );

  watcher.update();
  autoRefresh({ force: true });
}

function deactivate() {}

module.exports = { activate, deactivate };
