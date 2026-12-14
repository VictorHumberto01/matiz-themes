# matiz-themes

iTerm2, VS Code, Zed, Xcode and Neovim themes generated from your current macOS wallpaper by [matiz](https://github.com/VictorHumberto01/matiz), so your editors and terminal match.

The project was previously called img2iterm-extensions; see [Migrating from img2iterm](#migrating-from-img2iterm).

Nothing runs when the apps are closed:

- **iTerm2**: a dynamic profile, kept in sync by an iTerm2 AutoLaunch script, only while iTerm2 is open. No shell startup logic needed.
- **VS Code / VSCodium**: an extension that adds the theme **Matiz Wallpaper** and updates it when the wallpaper changes, only while the editor is open.
- **Zed**: a generator that writes `~/.config/zed/themes/matiz.json` when the wallpaper changes, only while Zed is open. Zed reloads the theme file as soon as it changes.
- **Neovim**: the colorscheme **matiz**, which follows the wallpaper while Neovim runs.
- **Xcode**: the theme **Matiz Wallpaper**, generated on demand. Xcode does not reload themes, so it does not follow the wallpaper on its own.

## Table of Contents

- [Requirements](#requirements)
- [Quick start](#quick-start)
- [How it works](#how-it-works)
- [iTerm2](#iterm2)
- [VS Code / VSCodium](#vs-code--vscodium)
- [Zed](#zed)
- [Neovim](#neovim)
- [Xcode](#xcode)
- [Notes](#notes)
- [Migrating from img2iterm](#migrating-from-img2iterm)
- [Development](#development)
- [License](#license)

## Requirements

- macOS (matiz detects the wallpaper through macOS APIs).
- [matiz](https://github.com/VictorHumberto01/matiz):

  ```sh
  go install github.com/VictorHumberto01/matiz@latest
  ```

- Node.js 18 or later, for Zed. The VS Code extension uses the editor's own runtime.
- `zip` and `plutil`, to build the extension package (included in macOS).

`install.sh` takes care of matiz; see [Quick start](#quick-start).

## Quick start

On a new Mac, one command installs matiz and sets up every app it finds (iTerm2, VS Code, VSCodium, Cursor, Zed and Xcode), then prints what is left to click:

```sh
/bin/sh -c "$(curl -fsSL https://raw.githubusercontent.com/VictorHumberto01/matiz-themes/main/install.sh)"
```

This keeps a clone in `~/.local/share/matiz-themes` (or `$MATIZ_THEMES_DIR`), since Zed's settings point to files in it; running the command again updates it. From a clone of your own, run `./install.sh` instead:

```sh
./install.sh                  # everything that applies to this Mac
./install.sh iterm zed        # only these parts: matiz, iterm, vscode, zed, xcode, nvim
./install.sh matiz            # install or update matiz, even if it is already installed
./install.sh -y               # do not ask before downloading anything
./install.sh --uninstall      # remove the iTerm2, editor, Zed and Xcode parts
./install.sh --uninstall matiz   # also remove matiz and ~/.config/matiz
```

The installer:

- Installs matiz to `~/go/bin`, where every integration looks for it. Without Go, it downloads the latest release from go.dev into a temporary folder, checks its checksum, builds matiz and deletes it. Neither Homebrew nor the Command Line Tools are needed.
- Runs `iterm/install.sh` and warns about shell startup lines that would override the iTerm2 profile.
- Builds the `.vsix` and installs it with each editor's CLI, found in `PATH` or inside the app.
- Registers the Zed context server with `zed/install-server.js`, which edits `settings.json` as text, so comments are kept (a copy is saved as `settings.json.bak`), and writes the theme right away. Zed needs Node.js 18 or later; if it is missing and Homebrew is present, the installer offers to install it.
- Writes the Xcode theme with `xcode/matiz-xcode.js`, which also needs Node.js.
- Prints the lazy.nvim spec for Neovim.

To set things up by hand instead:

```sh
git clone https://github.com/VictorHumberto01/matiz-themes.git
cd matiz-themes

# iTerm2
iterm/install.sh

# VS Code / VSCodium
./build-vsix.sh
codium --install-extension matiz-wallpaper-theme-*.vsix   # or: code --install-extension ...

# Zed: zed/install-server.js, or add the server below to ~/.config/zed/settings.json (see "Zed")
# Neovim: add the plugin to your plugin manager (see "Neovim")
```

Then:

- **iTerm2**: follow the steps the installer prints: set **Matiz Wallpaper** as the default profile and remove `matiz` from your shell startup file.
- **VS Code / VSCodium**: run **Matiz: Use Wallpaper Theme** from the command palette (`cmd-shift-p`). From then on the theme follows the wallpaper.
- **Zed**: add the `context_servers` entry from [Automatic updates](#automatic-updates-in-zed) to your settings, then select **Matiz Wallpaper** in the theme selector (`cmd-k cmd-t`). From then on the theme follows the wallpaper.
- **Neovim**: run `:colorscheme matiz`.

## How it works

Both editors run `matiz` without `-i`. It picks up the current wallpaper and reuses its cached palette until the wallpaper changes, so each run takes about 30 ms. Its output contains the 16 ANSI colors plus the background and foreground, and the shared code in `src/` maps them to editor roles:

| Role | Color |
|------|-------|
| Editor background, terminal | matiz background |
| Side bars and panels / title and status bars | background, 15% / 30% darker |
| Text | matiz foreground |
| Comments, placeholders | bright black (8), which matiz keeps at 3:1 contrast |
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

Since matiz only generates dark palettes, the theme is always dark.

### Code colors

A terminal palette favors the wallpaper's look. With a wallpaper of one or two hues, matiz may place all six colors within a narrow range, for example every hue between 60° and 190°, all yellows and greens. In code, telling token kinds apart matters more, so code colors are derived from the palette in OKLCH:

1. **Saturation**: chroma is multiplied by the saturation setting (1.6 by default), limited to what fits in sRGB.
2. **Hue spacing**: hues are moved as little as possible (least squares, the same method matiz uses) so that neighbors are at least the spacing setting apart (45° by default). Colors keep their order around the wheel and their lightness, so they still start from the wallpaper's tones.
3. **Contrast**: each color keeps at least 4.5:1 contrast against the background.

With the defaults, on a green and yellow wallpaper, the smallest perceptual (OKLab) distance between code colors went from 0.058 to 0.103. Because hues move, a role's color can differ from its source ANSI color: "red" may become orange, for example.

Only syntax highlighting and bracket pair colors use these colors. The UI, error and warning colors, and the integrated terminal keep the exact matiz palette, so the integrated terminal matches your terminal.

## iTerm2

Instead of applying colors with escape sequences from your shell startup file, the colors live in an iTerm2 profile:

- **Dynamic profile**: `~/Library/Application Support/iTerm2/DynamicProfiles/matiz.json` defines the profile **Matiz Wallpaper**. It only sets colors and inherits everything else (font, keys, window) from the profile named `Default`. iTerm2 reloads dynamic profiles as soon as their file changes, so open sessions using the profile change colors in place.
- **AutoLaunch script**: `iterm/matiz_sync.py`, installed in `~/Library/Application Support/iTerm2/Scripts/AutoLaunch`, starts with iTerm2. It regenerates the profile right away, then waits on kqueue for the folder where macOS records the wallpaper to change, and for iTerm2 to exit. Waiting uses no CPU; when the wallpaper changes, matiz runs once (about 30 ms). When iTerm2 quits, the script exits.

### Install

```sh
iterm/install.sh
```

The installer copies the script to the AutoLaunch folder and writes the profile right away. Then:

1. In **iTerm2 → Settings → Profiles**, select **Matiz Wallpaper**, then **Other Actions… → Set as Default**.
2. Remove the `matiz` line from your shell startup file. Escape sequences set colors per session and would override the profile.
3. The script uses only the Python standard library, but iTerm2 runs AutoLaunch scripts with its own Python runtime. If it is not installed, iTerm2 offers to download it, or use **Scripts → Manage → Install Python Runtime**.
4. Start the script with **Scripts → AutoLaunch → matiz_sync.py**, or restart iTerm2.

The installed script is a copy: after changing `iterm/matiz_sync.py`, run the installer again. To remove both the script and the profile, run `iterm/install.sh --uninstall`.

### Options

Constants at the top of `iterm/matiz_sync.py`:

| Constant | Default | Description |
|----------|---------|-------------|
| `PARENT_PROFILE` | `"Default"` | Profile to inherit everything but the colors from. |
| `MATIZ_ARGS` | `[]` | Extra matiz flags, such as `["-d", "30"]`. |

The profile turns off **Use separate colors for light and dark mode**, which the parent may have on, since its light and dark colors would take precedence over the generated ones.

Errors and updates appear in iTerm2's Script Console (**Scripts → Manage → Console**). To regenerate the profile by hand, run `python3 iterm/matiz_sync.py --once`.

## VS Code / VSCodium

### Automatic updates

The extension runs inside the editor's extension host, so it stops when the editor closes. While the editor is open and the theme is active:

- It watches the folder where macOS records the wallpaper (`~/Library/Application Support/com.apple.wallpaper/Store`). The watch uses no CPU while idle; when the wallpaper changes, matiz runs once (about 30 ms).
- When the window gains focus, it checks the modification time of that folder's index, which takes microseconds, and only runs matiz if it changed or 5 minutes have passed. This catches wallpapers that rotate on a schedule.
- When you switch to the theme, it generates the colors right away.

Set `matiz.autoUpdate` to `false` to update only with the commands below.

### Commands

| Command | Description |
|---------|-------------|
| **Matiz: Regenerate Theme from Wallpaper** | Run after changing the wallpaper. If the theme is not active, offers to switch to it. |
| **Matiz: Use Wallpaper Theme** | Regenerates the colors and switches to the theme. |
| **Matiz: Remove Generated Colors from Settings** | Removes everything the extension wrote to your settings. |

Changing a `matiz.*` setting while the theme is active regenerates the colors right away. Errors and each update are logged to the **Matiz** output channel.

### Settings

| Setting | Default | Description |
|---------|---------|-------------|
| `matiz.autoUpdate` | `true` | Regenerate the theme when the wallpaper changes, while the editor is open. |
| `matiz.path` | `""` | Path to `matiz`. When empty, `PATH`, `~/go/bin`, `/opt/homebrew/bin` and `/usr/local/bin` are searched. |
| `matiz.args` | `[]` | Extra matiz flags, such as `["-d", "30"]`. See [Notes](#notes). |
| `matiz.accent` | `"blue"` | Palette color used as the accent. |
| `matiz.syntaxSaturation` | `1.6` | Code color saturation multiplier, from 1 (terminal saturation) to 3. |
| `matiz.syntaxHueSpacing` | `45` | Minimum hue gap between code colors, from 0 (matiz hues) to 60 (evenly spread). |

### How the colors are applied

VS Code reads an extension's theme file only when the theme loads, so updating that file would require reloading the window. Instead, the extension writes the generated colors to your user settings, scoped to this theme:

```jsonc
"workbench.colorCustomizations": {
  "[Matiz Wallpaper]": { "editor.background": "#0b151c", ... }
},
"editor.tokenColorCustomizations": { "[Matiz Wallpaper]": { ... } },
"editor.semanticTokenColorCustomizations": { "[Matiz Wallpaper]": { ... } }
```

Customizations apply instantly and only affect this theme. Your other entries in these settings are kept, and the settings are only rewritten when the colors change.

## Zed

Zed extensions are static: they cannot generate a theme, and Zed offers no API to run code while it is open. Zed does, however, load themes from `~/.config/zed/themes` and reload them when the files change, so the generator runs outside Zed.

### Automatic updates in Zed

Zed starts every MCP server configured under `context_servers` as soon as it opens a project, and kills it when the project closes or Zed quits. `zed/matiz-zed.js --watch` uses this: it answers the MCP handshake, offers no tools, and while it runs, regenerates the theme when the wallpaper changes. Add to `~/.config/zed/settings.json`, with the paths of your Node.js and of this clone:

```jsonc
"context_servers": {
  "matiz-theme": {
    "command": "/opt/homebrew/bin/node",
    "args": ["/path/to/matiz-themes/zed/matiz-zed.js", "--watch"],
    "env": {}
  }
}
```

`zed/install-server.js` adds this entry for you, with the paths of the current Node.js and clone, keeping the rest of the file and its comments. Options after it are passed to the generator, as with `install-task.js` below; `--uninstall` removes the entry.

While Zed is open:

- The server watches the folder where macOS records the wallpaper. The watch uses no CPU while idle; when the wallpaper changes, matiz runs once (about 30 ms).
- The theme is also regenerated when the server starts, so a wallpaper changed while Zed was closed is picked up when Zed opens.
- Zed starts one server per open project window. Only one of them regenerates the theme, the one holding a lock (a Unix socket at `~/.config/matiz/zed-watch.sock`); if it exits, another takes over at the next change.
- If Zed crashes instead of stopping the server, the server exits when its standard input closes.

Other options go after `--watch`, for example `["…/matiz-zed.js", "--watch", "--accent", "cyan", "--", "-d", "30"]`. For wallpapers that rotate on a schedule, which may not touch the watched folder, add `"--recheck", "5"` to also run matiz every 5 minutes.

Things to know:

- The server appears under **Settings → AI → MCP Servers** with a green indicator and no tools. It adds nothing to the agent's context.
- Zed does not start MCP servers when AI features are disabled (`"disable_ai": true`). In that case, use the task below.
- Its log lines go to Zed's log (**zed: open log**).

### Manual task

To regenerate only on demand instead, run `zed/install-task.js`. It adds the task **Matiz: Regenerate Theme from Wallpaper** to `~/.config/zed/tasks.json`, keeping any other tasks there. Run it with **task: spawn** (`alt-shift-t`). It runs without opening a terminal and stays hidden when it succeeds.

Zed's `tasks.json` may contain comments, which the installer cannot keep. When the file has any, the installer saves a copy as `tasks.json.bak` first. The task stores the path of this clone; if you move the clone, run the installer again.

Arguments to `install-task.js` are passed to the generator every time the task runs:

```sh
zed/install-task.js --accent cyan -- -d 30        # cyan accent, matiz -d 30
zed/install-task.js --saturation 2 --spacing 55   # code colors further apart
zed/install-task.js --opacity 0.85                # translucent window, blurred wallpaper behind it
zed/install-task.js --uninstall
```

### Theme selection

To use the theme only in dark mode, set it in Zed's `settings.json`:

```jsonc
"theme": {
  "mode": "system",
  "light": "Ayu Light",
  "dark": "Matiz Wallpaper"
}
```

### Running the generator directly

```sh
zed/matiz-zed.js [options] [-- <matiz flags>]
```

| Option | Default | Description |
|--------|---------|-------------|
| `-o, --out` | `~/.config/zed/themes/matiz.json` | Theme file. |
| `-n, --name` | `Matiz Wallpaper` | Theme name. |
| `-a, --accent` | `blue` | Accent color: `red`, `cyan`, `brightMagenta` and so on. |
| `-s, --saturation` | `1.6` | Code color saturation multiplier, from 1 to 3. |
| `--spacing` | `45` | Minimum hue gap between code colors, in degrees, from 0 to 60. |
| `--opacity` | `1` | Below 1, the window is translucent and the wallpaper shows through, blurred. |
| `--matiz` | (search) | Path to the matiz binary. |
| `-w, --watch` | off | Run as an MCP server for Zed, regenerating the theme until Zed stops it. |
| `--recheck` | `0` | With `--watch`, also run matiz every N minutes. |

The file is only rewritten when its contents change.

## Neovim

The repository is also a Neovim plugin: `colors/matiz.lua` and `lua/matiz/`. It renders the palette with the same roles and code colors as the VS Code and Zed themes, covering the editor UI, Tree-sitter captures, LSP semantic tokens, diagnostics and common plugins (Telescope, Snacks, blink.cmp, which-key, gitsigns, Neo-tree, flash, render-markdown). The integrated terminal gets the exact matiz palette.

It is written in Lua, so Neovim does not need Node.js. `test/nvim-parity.sh` checks that it builds exactly the same colors as the JavaScript code.

### Install

With [lazy.nvim](https://github.com/folke/lazy.nvim):

```lua
{
  "VictorHumberto01/matiz-themes",
  main = "matiz",
  lazy = false,
  priority = 1000,
  opts = {},
  config = function(_, opts)
    require("matiz").setup(opts)
    vim.cmd.colorscheme("matiz")
  end,
}
```

Neovim 0.10 or later is required.

### Automatic updates in Neovim

While the colorscheme is active, it follows the wallpaper:

- A file system watch on the folder where macOS records the wallpaper. It uses no CPU while idle; when the wallpaper changes, matiz runs once (about 30 ms).
- When Neovim gains focus, it checks the folder's modification time, which is nearly free, and runs matiz only if it changed or 5 minutes have passed.
- When the palette changes, the colorscheme is reloaded with `:colorscheme matiz`, so plugins that derive their colors from it, such as lualine, update too.

The last palette is cached in `stdpath("cache")/matiz/palette.json`, so starting Neovim applies it right away; matiz then runs in the background in case the wallpaper changed while Neovim was closed. All of this lives in the Neovim process. `:MatizRefresh` regenerates the colors by hand.

### Options

| Option | Default | Description |
|--------|---------|-------------|
| `bin` | `nil` | Path to `matiz`. When `nil`, `PATH`, `~/go/bin`, `/opt/homebrew/bin` and `/usr/local/bin` are searched. |
| `args` | `{}` | Extra matiz flags, such as `{ "-d", "30" }`. |
| `accent` | `"blue"` | Palette color used as the accent. |
| `saturation` | `1.6` | Code color saturation multiplier, from 1 (terminal saturation) to 3. |
| `spacing` | `45` | Minimum hue gap between code colors, from 0 (matiz hues) to 60 (evenly spread). |
| `auto` | `true` | Follow wallpaper changes while the colorscheme is active. |

### Rendering your own palette

`require("matiz").apply(palette, opts)` renders any palette, such as one from an image or adjusted by your own code, with the same roles. `palette` is `{ background = "#rrggbb", foreground = "#rrggbb", ansi = { 16 colors } }`; `opts` takes the options above, plus `name`, the value to set in `g:colors_name`. Call it from your own `colors/<name>.lua` file.

## Xcode

```sh
xcode/matiz-xcode.js
```

writes `~/Library/Developer/Xcode/UserData/FontAndColorThemes/Matiz Wallpaper.xccolortheme`. Select it in **Xcode → Settings → Themes**. It uses the same roles and code colors as the other editors, for the source editor, the console and rendered documentation.

Xcode reads themes when it starts and offers no way to run code while it is open, so the theme does not follow the wallpaper. After changing the wallpaper, run the generator again and restart Xcode. The file is only rewritten when its contents change.

| Option | Default | Description |
|--------|---------|-------------|
| `-n, --name` | `Matiz Wallpaper` | Theme name, also the file name. |
| `-o, --out` | (see above) | Theme file. |
| `-a, --accent` | `blue` | Accent color, used for the selection and the debugger prompt. |
| `-s, --saturation` | `1.6` | Code color saturation multiplier, from 1 to 3. |
| `--spacing` | `45` | Minimum hue gap between code colors, in degrees, from 0 to 60. |
| `--font-size` | `13` | Editor font size. The font is SF Mono, which comes with Xcode. |
| `--matiz` | (search) | Path to the matiz binary. |
| `--uninstall` | | Delete the theme file. |

Flags after `--` go to matiz, as with the Zed generator.

## Notes

- Running matiz without `-i` also updates `~/.config/matiz/colors`, the file your shell replays on startup, so new terminals pick up the same palette. If you pass matiz flags such as `-d`, use the same ones in your shell, in `matiz.args`, in `MATIZ_ARGS` for iTerm2, in the Zed settings or task, in the Xcode generator, and in the Neovim `args` option. Otherwise each tool overwrites the others' palette and matiz's cache is never reused.
- The wallpaper of the main display is used.

## Migrating from img2iterm

Everything was renamed from img2iterm to matiz: the CLI (`go install github.com/VictorHumberto01/matiz@latest`), the themes (**Matiz Wallpaper**), the VS Code extension and its `matiz.*` settings, and the Zed and iTerm2 files. To move an existing setup:

- **CLI**: install matiz and remove `~/go/bin/img2iterm`. Its configuration moved from `~/.config/img2iterm` to `~/.config/matiz`.
- **VS Code**: uninstall the img2iterm extension, install the new `.vsix`, rename your `img2iterm.*` settings to `matiz.*`, and remove the `[img2iterm Wallpaper]` entries from `workbench.colorCustomizations`, `editor.tokenColorCustomizations` and `editor.semanticTokenColorCustomizations`.
- **Zed**: in `settings.json`, point `context_servers` to `zed/matiz-zed.js` and select **Matiz Wallpaper**. Delete `~/.config/zed/themes/img2iterm.json`, and run `zed/install-task.js` again if you use the task.
- **iTerm2**: stop `img2iterm_sync.py`, delete it from the AutoLaunch folder together with `DynamicProfiles/img2iterm.json`, then run `iterm/install.sh`. The profile keeps its GUID, so it stays the default profile.

## Development

```
iterm/matiz_sync.py  iTerm2 AutoLaunch script and dynamic profile writer
iterm/install.sh      installs it
install.sh            sets up matiz and every integration on a new Mac
src/palette.js        runs matiz and parses its output
src/oklch.js          OKLCH conversions and contrast
src/syntax-colors.js  more saturated, spaced-out colors for code
src/scheme.js         palette → editor roles, shared by every editor
src/vscode-theme.js   roles → VS Code colors and token rules
src/zed-theme.js      roles → Zed theme (schema v0.2.0)
src/xcode-theme.js    roles → Xcode theme (.xccolortheme)
vscode/extension.js   VS Code extension
themes/               VS Code base theme (the colors come from settings)
zed/matiz-zed.js      Zed theme generator (--watch: runs while Zed is open)
zed/mcp-stub.js       minimal MCP server that keeps the watcher tied to Zed
zed/install-server.js registers the watcher in Zed's settings.json
zed/install-task.js   adds the manual Zed task
xcode/matiz-xcode.js  Xcode theme generator
lua/matiz/            Neovim plugin: Lua port of src/oklch.js, syntax-colors.js
                      and scheme.js, plus highlight groups and wallpaper watch
colors/matiz.lua      Neovim colorscheme entry point
test/nvim-parity.sh   checks that the Lua port builds the same colors as the JS
build-vsix.sh         packages the extension
```

There are no dependencies. `build-vsix.sh` builds the `.vsix` with `zip`, without `vsce` or network access. After changing `src/oklch.js`, `src/syntax-colors.js` or `src/scheme.js`, update the Lua port in `lua/matiz/` and run `test/nvim-parity.sh`. After changing the extension, bump `version` in `package.json`, rebuild, and reinstall with `--force`.

## License

GNU General Public License v2.0, the same as matiz. See [LICENSE](LICENSE).
