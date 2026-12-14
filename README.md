# img2iterm editor themes

VS Code and Zed themes generated from your current macOS wallpaper by [img2iterm](https://github.com/VictorHumberto01/img2iterm), so your editors match your terminal.

After changing the wallpaper, run **img2iterm: Regenerate Theme from Wallpaper** from the command palette of either editor. Nothing runs in the background.

- **VS Code / VSCodium**: an extension that adds the theme **img2iterm Wallpaper** and commands to regenerate it.
- **Zed**: a generator that writes `~/.config/zed/themes/img2iterm.json`, run from Zed as a task. Zed reloads the theme file as soon as it changes.

## Table of Contents

- [Requirements](#requirements)
- [Quick start](#quick-start)
- [How it works](#how-it-works)
- [VS Code / VSCodium](#vs-code--vscodium)
- [Zed](#zed)
- [Notes](#notes)
- [Development](#development)
- [License](#license)

## Requirements

- macOS (img2iterm detects the wallpaper through macOS APIs).
- [img2iterm](https://github.com/VictorHumberto01/img2iterm):

  ```sh
  go install github.com/VictorHumberto01/img2iterm@latest
  ```

- Node.js 18 or later, for Zed and for the Zed task installer. The VS Code extension uses the editor's own runtime.
- `zip`, to build the extension package (included in macOS).

## Quick start

```sh
git clone https://github.com/VictorHumberto01/img2iterm-extensions.git
cd img2iterm-extensions

# VS Code / VSCodium
./build-vsix.sh
codium --install-extension img2iterm-wallpaper-theme-*.vsix   # or: code --install-extension ...

# Zed
zed/install-task.js
```

Then:

- **VS Code / VSCodium**: run **img2iterm: Use Wallpaper Theme** from the command palette (`cmd-shift-p`).
- **Zed**: run the task with **task: spawn** (`alt-shift-t`) and choose **img2iterm: Regenerate Theme from Wallpaper**. The first time, select **img2iterm Wallpaper** in the theme selector (`cmd-k cmd-t`).

The Zed task stores the path of this clone. If you move the clone, run `zed/install-task.js` again.

## How it works

Both editors run `img2iterm` without `-i`. It picks up the current wallpaper and reuses its cached palette until the wallpaper changes, so each run takes about 30 ms. Its output contains the 16 ANSI colors plus the background and foreground, and the shared code in `src/` maps them to editor roles:

| Role | Color |
|------|-------|
| Editor background, terminal | img2iterm background |
| Side bars and panels / title and status bars | background, 15% / 30% darker |
| Text | img2iterm foreground |
| Comments, placeholders | bright black (8), which img2iterm keeps at 3:1 contrast |
| Keywords | from magenta (5) |
| Functions | from blue (4) |
| Types | from yellow (3) |
| Strings | from green (2) |
| Numbers, constants, tags | from red (1) |
| Properties | from cyan (6) |
| Operators, regular expressions | from bright cyan (14) |
| Macros, decorators, escapes | from bright magenta (13) |
| Accent (focus, active tab, buttons, selection) | blue (4), configurable |
| Errors / warnings / info / success | red / yellow / blue / green |

Since img2iterm only generates dark palettes, the theme is always dark.

### Code colors

A terminal palette favors the wallpaper's look. With a wallpaper of one or two hues, img2iterm may place all six colors within a narrow range, for example every hue between 60° and 190°, all yellows and greens. In code, telling token kinds apart matters more, so code colors are derived from the palette in OKLCH:

1. **Saturation**: chroma is multiplied by the saturation setting (1.6 by default), limited to what fits in sRGB.
2. **Hue spacing**: hues are moved as little as possible (least squares, the same method img2iterm uses) so that neighbors are at least the spacing setting apart (45° by default). Colors keep their order around the wheel and their lightness, so they still start from the wallpaper's tones.
3. **Contrast**: each color keeps at least 4.5:1 contrast against the background.

With the defaults, on a green and yellow wallpaper, the smallest perceptual (OKLab) distance between code colors went from 0.058 to 0.103. Because hues move, a role's color can differ from its source ANSI color: "red" may become orange, for example.

Only syntax highlighting and bracket pair colors use these colors. The UI, error and warning colors, and the integrated terminal keep the exact img2iterm palette, so the integrated terminal matches your terminal.

## VS Code / VSCodium

### Commands

| Command | Description |
|---------|-------------|
| **img2iterm: Regenerate Theme from Wallpaper** | Run after changing the wallpaper. If the theme is not active, offers to switch to it. |
| **img2iterm: Use Wallpaper Theme** | Regenerates the colors and switches to the theme. |
| **img2iterm: Remove Generated Colors from Settings** | Removes everything the extension wrote to your settings. |

The extension loads only when one of its commands runs. Changing an `img2iterm.*` setting while the theme is active regenerates the colors right away. Errors and each update are logged to the **img2iterm** output channel.

### Settings

| Setting | Default | Description |
|---------|---------|-------------|
| `img2iterm.path` | `""` | Path to `img2iterm`. When empty, `PATH`, `~/go/bin`, `/opt/homebrew/bin` and `/usr/local/bin` are searched. |
| `img2iterm.args` | `[]` | Extra img2iterm flags, such as `["-d", "30"]`. See [Notes](#notes). |
| `img2iterm.accent` | `"blue"` | Palette color used as the accent. |
| `img2iterm.syntaxSaturation` | `1.6` | Code color saturation multiplier, from 1 (terminal saturation) to 3. |
| `img2iterm.syntaxHueSpacing` | `45` | Minimum hue gap between code colors, from 0 (img2iterm hues) to 60 (evenly spread). |

### How the colors are applied

VS Code reads an extension's theme file only when the theme loads, so updating that file would require reloading the window. Instead, the extension writes the generated colors to your user settings, scoped to this theme:

```jsonc
"workbench.colorCustomizations": {
  "[img2iterm Wallpaper]": { "editor.background": "#0b151c", ... }
},
"editor.tokenColorCustomizations": { "[img2iterm Wallpaper]": { ... } },
"editor.semanticTokenColorCustomizations": { "[img2iterm Wallpaper]": { ... } }
```

Customizations apply instantly and only affect this theme. Your other entries in these settings are kept, and the settings are only rewritten when the colors change.

## Zed

Zed extensions are static, so an extension cannot generate a theme. Zed does, however, load themes from `~/.config/zed/themes` and reload them when the files change, so the generator runs outside Zed, as a task.

### The task

`zed/install-task.js` adds the task **img2iterm: Regenerate Theme from Wallpaper** to `~/.config/zed/tasks.json`, keeping any other tasks there. The task runs without opening a terminal and stays hidden when it succeeds.

Zed's `tasks.json` may contain comments, which the installer cannot keep. When the file has any, the installer saves a copy as `tasks.json.bak` first.

Arguments to `install-task.js` are passed to the generator every time the task runs:

```sh
zed/install-task.js --accent cyan -- -d 30        # cyan accent, img2iterm -d 30
zed/install-task.js --saturation 2 --spacing 55   # code colors further apart
zed/install-task.js --opacity 0.85                # translucent window, blurred wallpaper behind it
zed/install-task.js --uninstall
```

To use the theme only in dark mode, set it in Zed's `settings.json`:

```jsonc
"theme": {
  "mode": "system",
  "light": "Ayu Light",
  "dark": "img2iterm Wallpaper"
}
```

To run the task from a key, add to `~/.config/zed/keymap.json`:

```jsonc
[
  {
    "bindings": {
      "cmd-alt-t": ["task::Spawn", { "task_name": "img2iterm: Regenerate Theme from Wallpaper" }]
    }
  }
]
```

### Running the generator directly

```sh
zed/img2zed.js [options] [-- <img2iterm flags>]
```

| Option | Default | Description |
|--------|---------|-------------|
| `-o, --out` | `~/.config/zed/themes/img2iterm.json` | Theme file. |
| `-n, --name` | `img2iterm Wallpaper` | Theme name. |
| `-a, --accent` | `blue` | Accent color: `red`, `cyan`, `brightMagenta` and so on. |
| `-s, --saturation` | `1.6` | Code color saturation multiplier, from 1 to 3. |
| `--spacing` | `45` | Minimum hue gap between code colors, in degrees, from 0 to 60. |
| `--opacity` | `1` | Below 1, the window is translucent and the wallpaper shows through, blurred. |
| `--img2iterm` | (search) | Path to the img2iterm binary. |

The file is only rewritten when its contents change.

## Notes

- Running img2iterm without `-i` also updates `~/.config/img2iterm/colors`, the file your shell replays on startup, so new terminals pick up the same palette. If you pass img2iterm flags such as `-d`, use the same ones in your shell, in `img2iterm.args` and in the Zed task. Otherwise each tool overwrites the others' palette and img2iterm's cache is never reused.
- The wallpaper of the main display is used.

## Development

```
src/palette.js        runs img2iterm and parses its output
src/oklch.js          OKLCH conversions and contrast
src/syntax-colors.js  more saturated, spaced-out colors for code
src/scheme.js         palette → editor roles, shared by both editors
src/vscode-theme.js   roles → VS Code colors and token rules
src/zed-theme.js      roles → Zed theme (schema v0.2.0)
vscode/extension.js   VS Code extension
themes/               VS Code base theme (the colors come from settings)
zed/img2zed.js        Zed theme generator
zed/install-task.js   adds the Zed task
build-vsix.sh         packages the extension
```

There are no dependencies. `build-vsix.sh` builds the `.vsix` with `zip`, without `vsce` or network access. After changing the extension, bump `version` in `package.json`, rebuild, and reinstall with `--force`.

## License

GNU General Public License v2.0, the same as img2iterm. See [LICENSE](LICENSE).
