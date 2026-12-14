// Generates the "img2iterm Wallpaper" theme from the macOS wallpaper on demand.
// Nothing runs in the background: colors change only when a command is run.
//
// VS Code only reads an extension's theme file when the theme loads, so the
// generated colors are written as customizations scoped to this theme
// ("[img2iterm Wallpaper]" in the user settings). They apply instantly and do
// not affect any other theme
'use strict';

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

let log;

const config = () => vscode.workspace.getConfiguration('img2iterm');
const themeActive = () => vscode.workspace.getConfiguration('workbench').get('colorTheme') === THEME;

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
  log.appendLine(
    `${new Date().toISOString()} ${changed ? 'updated' : 'unchanged'}: bg ${palette.background}, fg ${palette.foreground}`,
  );
  return changed;
}

async function regenerate() {
  try {
    return await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Window, title: 'img2iterm: generating theme' },
      generate,
    );
  } catch (err) {
    log.appendLine(`${new Date().toISOString()} error: ${err.message}`);
    vscode.window.showErrorMessage(`img2iterm: ${err.message}`, 'Open Settings').then((choice) => {
      if (choice) vscode.commands.executeCommand('workbench.action.openSettings', 'img2iterm');
    });
    throw err;
  }
}

function activate(context) {
  log = vscode.window.createOutputChannel('img2iterm');
  context.subscriptions.push(log);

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
      vscode.window.showInformationMessage('img2iterm: generated colors removed from settings.');
    }),

    // Changing the accent or img2iterm flags applies right away
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('img2iterm') && themeActive()) regenerate().catch(() => {});
    }),
  );
}

function deactivate() {}

module.exports = { activate, deactivate };
