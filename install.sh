#!/bin/sh
# Sets up matiz and the matiz-themes integrations on a Mac: installs matiz,
# then the iTerm2, VS Code / VSCodium / Cursor, Zed and Xcode integrations
# for the apps found on this Mac, and prints the Neovim plugin spec.
#
# From a clone:
#   ./install.sh                  everything that applies to this Mac
#   ./install.sh iterm zed        only these parts: matiz iterm vscode zed xcode nvim
#   ./install.sh matiz            install or update matiz, even if present
#   ./install.sh -y               do not ask before downloading anything
#   ./install.sh --uninstall      remove the iTerm2, editor, Zed and Xcode parts
#   ./install.sh --uninstall matiz   also remove the matiz binary
#
# Without a clone (clones to ~/.local/share/matiz-themes, or $MATIZ_THEMES_DIR):
#   /bin/sh -c "$(curl -fsSL https://raw.githubusercontent.com/VictorHumberto01/matiz-themes/main/install.sh)"
set -eu

REPO=VictorHumberto01/matiz-themes
MATIZ_REPO=VictorHumberto01/matiz
EXTENSION_ID=matiz.matiz-wallpaper-theme
# Every integration also looks for matiz here, since editors and iTerm2
# scripts do not get the shell's PATH
MATIZ_BIN_DIR="$HOME/go/bin"
ORIG_PATH="$PATH"
PATH="$PATH:$MATIZ_BIN_DIR:/opt/homebrew/bin:/usr/local/bin"

YES=0
UNINSTALL=0
PARTS=""
for arg in "$@"; do
  case "$arg" in
    -y|--yes) YES=1 ;;
    --uninstall) UNINSTALL=1 ;;
    -h|--help) sed -n '2,15s/^# \{0,1\}//p' "$0"; exit 0 ;;
    matiz|iterm|vscode|zed|xcode|nvim) PARTS="$PARTS $arg" ;;
    *) echo "Unknown argument: $arg (see --help)" >&2; exit 2 ;;
  esac
done

if [ -t 1 ]; then
  BOLD=$(printf '\033[1m'); DIM=$(printf '\033[2m'); RED=$(printf '\033[31m'); RESET=$(printf '\033[0m')
else
  BOLD=""; DIM=""; RED=""; RESET=""
fi
step() { printf '\n%s==> %s%s\n' "$BOLD" "$1" "$RESET"; }
info() { printf '    %s\n' "$1"; }
skip() { printf '    %s%s%s\n' "$DIM" "$1" "$RESET"; }
warn() { printf '    %s%s%s\n' "$RED" "$1" "$RESET" >&2; }
die() { printf '%sError: %s%s\n' "$RED" "$1" "$RESET" >&2; exit 1; }

NEXT_STEPS=""
next() { NEXT_STEPS="$NEXT_STEPS
$1"; }

# Asks a yes/no question, defaulting to yes. Reads from the terminal, so it
# also works when the script itself comes from a pipe
ask() {
  [ "$YES" = 1 ] && return 0
  if ! [ -r /dev/tty ] || ! { : </dev/tty; } 2>/dev/null; then
    return 0
  fi
  printf '    %s [Y/n] ' "$1"
  read -r answer </dev/tty || answer=""
  case "$answer" in [nN]*) return 1 ;; *) return 0 ;; esac
}

# A part runs when it was named, or when no part was named and `detected`
wants() {
  if [ -n "$PARTS" ]; then
    case " $PARTS " in *" $1 "*) return 0 ;; *) return 1 ;; esac
  fi
  [ "${2:-1}" = 1 ]
}
named() { case " $PARTS " in *" $1 "*) return 0 ;; *) return 1 ;; esac; }

# Path of an app bundle, by bundle id, or nothing
find_app() {
  for dir in /Applications "$HOME/Applications"; do
    [ -d "$dir/$2.app" ] && { echo "$dir/$2.app"; return; }
  done
  mdfind "kMDItemCFBundleIdentifier == '$1'" 2>/dev/null | head -n 1
}

has_clt() { xcode-select -p >/dev/null 2>&1; }

node_ok() {
  command -v node >/dev/null 2>&1 &&
    node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 18 ? 0 : 1)' 2>/dev/null
}

[ "$(uname -s)" = Darwin ] || die "matiz-themes only works on macOS."

TMP=$(mktemp -d)
trap 'chmod -R u+w "$TMP" 2>/dev/null; rm -rf "$TMP"' EXIT

# --- Source --------------------------------------------------------------

# Use the clone this script is in; when it was piped from curl, keep a clone
# in a fixed place, since Zed's settings point to files in it
here=$(cd "$(dirname "$0")" 2>/dev/null && pwd || true)
if [ -n "$here" ] && [ -f "$here/iterm/matiz_sync.py" ] && [ -f "$here/zed/matiz-zed.js" ]; then
  ROOT="$here"
elif [ "$UNINSTALL" = 1 ]; then
  ROOT="${MATIZ_THEMES_DIR:-$HOME/.local/share/matiz-themes}"
  [ -f "$ROOT/iterm/matiz_sync.py" ] || die "No matiz-themes clone at $ROOT. Run the uninstaller from your clone."
else
  ROOT="${MATIZ_THEMES_DIR:-$HOME/.local/share/matiz-themes}"
  step "Getting matiz-themes"
  if [ -d "$ROOT/.git" ] && has_clt; then
    git -C "$ROOT" pull --ff-only --quiet && info "Updated $ROOT"
  elif [ -e "$ROOT" ] && ! [ -f "$ROOT/iterm/matiz_sync.py" ]; then
    die "$ROOT exists and is not a matiz-themes clone. Set MATIZ_THEMES_DIR to another folder."
  elif has_clt; then
    rm -rf "$ROOT"
    mkdir -p "$(dirname "$ROOT")"
    git clone --quiet "https://github.com/$REPO.git" "$ROOT" && info "Cloned to $ROOT"
  else
    # /usr/bin/git needs the Command Line Tools; download a snapshot instead
    curl -fsSL "https://codeload.github.com/$REPO/tar.gz/refs/heads/main" -o "$TMP/src.tar.gz"
    mkdir "$TMP/src"
    tar -xzf "$TMP/src.tar.gz" -C "$TMP/src" --strip-components 1
    rm -rf "$ROOT"
    mkdir -p "$(dirname "$ROOT")"
    mv "$TMP/src" "$ROOT"
    info "Downloaded to $ROOT"
  fi
fi

# --- matiz ---------------------------------------------------------------

# Downloads the latest Go into $TMP, checking its checksum, and prints the
# path of its go binary. It is removed when the script exits
temporary_go() {
  case "$(uname -m)" in arm64) arch=arm64 ;; *) arch=amd64 ;; esac
  curl -fsSL 'https://go.dev/dl/?mode=json' -o "$TMP/go.json"
  i=0
  while file=$(plutil -extract "0.files.$i.filename" raw -o - "$TMP/go.json" 2>/dev/null); do
    case "$file" in *.darwin-$arch.tar.gz)
      sum=$(plutil -extract "0.files.$i.sha256" raw -o - "$TMP/go.json")
      info "Downloading $file" >&2
      curl -fsSL "https://go.dev/dl/$file" -o "$TMP/go.tar.gz"
      echo "$sum  $TMP/go.tar.gz" | shasum -a 256 -c - >/dev/null || die "Checksum mismatch for $file"
      tar -xzf "$TMP/go.tar.gz" -C "$TMP"
      echo "$TMP/go/bin/go"
      return
    esac
    i=$((i + 1))
  done
  die "Could not find a Go download for darwin-$arch"
}

install_matiz() {
  step "matiz"
  if command -v matiz >/dev/null 2>&1 && ! named matiz; then
    skip "Already installed: $(command -v matiz). Run ./install.sh matiz to update it."
    return
  fi

  if command -v go >/dev/null 2>&1; then
    go_bin=$(command -v go)
  elif ask "Go is needed to build matiz. Download it temporarily (about 70 MB, removed afterwards)?"; then
    go_bin=$(temporary_go)
    # Keep the module cache and build cache inside $TMP too
    export GOPATH="$TMP/gopath" GOCACHE="$TMP/gocache" GOFLAGS=-modcacherw
  else
    warn "Skipped. Install Go (https://go.dev/dl) or Homebrew's go, then run: ./install.sh matiz"
    return
  fi

  # The Go module proxy caches @latest for a while after a push; asking for
  # the newest commit by hash makes it fetch that commit right away
  version=$(curl -fsSL -H 'Accept: application/vnd.github.sha' \
    "https://api.github.com/repos/$MATIZ_REPO/commits/main" 2>/dev/null | head -c 12) || true
  case "$version" in *[!0-9a-f]* | "") version=latest ;; esac
  module="github.com/$MATIZ_REPO@$version"

  info "Building $module"
  mkdir -p "$MATIZ_BIN_DIR"
  GOBIN="$MATIZ_BIN_DIR" GOTOOLCHAIN=auto "$go_bin" install "$module"
  info "Installed $MATIZ_BIN_DIR/matiz"
  case ":$ORIG_PATH:" in
    *":$MATIZ_BIN_DIR:"*) ;;
    *) next "To run matiz from your shell, add $MATIZ_BIN_DIR to PATH:
     echo 'export PATH=\"\$PATH:\$HOME/go/bin\"' >> ~/.zshrc" ;;
  esac
}

uninstall_matiz() {
  step "matiz"
  if [ -x "$MATIZ_BIN_DIR/matiz" ]; then
    rm -f "$MATIZ_BIN_DIR/matiz"
    info "Removed $MATIZ_BIN_DIR/matiz"
  else
    skip "Not in $MATIZ_BIN_DIR"
  fi
  rm -rf "$HOME/.config/matiz"
  info "Removed ~/.config/matiz"
  next "Remove any matiz line from your shell startup file (~/.zshrc)."
}

# --- iTerm2 --------------------------------------------------------------

# Shell startup lines that set colors with escape sequences, which would
# override the iTerm2 profile
startup_lines() {
  for f in "$HOME/.zshrc" "$HOME/.zprofile" "$HOME/.bashrc" "$HOME/.bash_profile"; do
    [ -f "$f" ] && grep -nE '(^|[^[:alnum:]_.-])(matiz|img2iterm)([[:space:]]|$|;)|\.config/(matiz|img2iterm)/colors' "$f" |
      grep -vE '^[0-9]+:[[:space:]]*#' | sed "s|^|$f:|"
  done
  return 0
}

install_iterm() {
  step "iTerm2"
  sh "$ROOT/iterm/install.sh" 2>&1 | sed -n '/^Next steps/q;/./s/^/    /p'
  next "iTerm2: Settings > Profiles > \"Matiz Wallpaper\" > Other Actions... > Set as Default.
   Then start the sync with Scripts > AutoLaunch > matiz_sync.py, or restart iTerm2.
   If iTerm2 asks to download its Python runtime, accept."
  lines=$(startup_lines)
  if [ -n "$lines" ]; then
    next "Remove these lines from your shell startup files; they would override the iTerm2 profile:
$(echo "$lines" | sed 's/^/     /')"
  fi
}

# --- VS Code and its forks ------------------------------------------------

# Prints one CLI per installed editor: from PATH, or inside the app bundle
editor_clis() {
  for entry in \
    "code:com.microsoft.VSCode:Visual Studio Code" \
    "codium:com.vscodium:VSCodium" \
    "cursor:com.todesktop.230313mzl4w4u92:Cursor" \
    "windsurf:com.exafunction.windsurf:Windsurf"; do
    cli=${entry%%:*}; rest=${entry#*:}; id=${rest%%:*}; name=${rest#*:}
    if command -v "$cli" >/dev/null 2>&1; then
      command -v "$cli"
    else
      app=$(find_app "$id" "$name")
      [ -n "$app" ] && [ -x "$app/Contents/Resources/app/bin/$cli" ] && echo "$app/Contents/Resources/app/bin/$cli"
    fi
  done
  return 0
}

install_vscode() {
  step "VS Code / VSCodium / Cursor"
  clis=$(editor_clis)
  if [ -z "$clis" ]; then
    skip "No editor found."
    return
  fi
  sh "$ROOT/build-vsix.sh" >/dev/null
  vsix=$(ls -t "$ROOT"/*.vsix | head -n 1)
  echo "$clis" | while IFS= read -r cli; do
    if "$cli" --install-extension "$vsix" --force >/dev/null 2>&1; then
      info "Installed $(basename "$vsix") in $(basename "$cli")"
    else
      warn "Could not install the extension with $cli"
    fi
  done
  next "VS Code / VSCodium / Cursor: run \"Matiz: Use Wallpaper Theme\" from the command palette (cmd-shift-p)."
}

uninstall_vscode() {
  step "VS Code / VSCodium / Cursor"
  clis=$(editor_clis)
  [ -z "$clis" ] && { skip "No editor found."; return; }
  echo "$clis" | while IFS= read -r cli; do
    if "$cli" --list-extensions 2>/dev/null | grep -qx "$EXTENSION_ID"; then
      "$cli" --uninstall-extension "$EXTENSION_ID" >/dev/null 2>&1 && info "Removed the extension from $(basename "$cli")"
    fi
  done
  next "VS Code / VSCodium / Cursor: if you did not run \"Matiz: Remove Generated Colors from Settings\" before,
   remove the [Matiz Wallpaper] entries from workbench.colorCustomizations, editor.tokenColorCustomizations
   and editor.semanticTokenColorCustomizations in your settings."
}

# --- Zed -----------------------------------------------------------------

# Makes sure Node.js 18 or later is available, offering Homebrew's
ensure_node() {
  node_ok && return 0
  if command -v brew >/dev/null 2>&1 && ask "The $1 theme generator needs Node.js 18 or later. Install it with Homebrew?"; then
    brew install node && return 0
  fi
  warn "Skipped: Node.js 18 or later is needed. Install it, then run: ./install.sh $2"
  return 1
}

install_zed() {
  step "Zed"
  ensure_node Zed zed || return 0
  node "$ROOT/zed/install-server.js" | sed 's/^/    /'
  if node "$ROOT/zed/matiz-zed.js" >/dev/null 2>&1; then
    info "Wrote ~/.config/zed/themes/matiz.json"
  else
    skip "The theme will be generated when Zed opens."
  fi
  next "Zed: select \"Matiz Wallpaper\" in the theme selector (cmd-k cmd-t).
   The context server needs AI features enabled; otherwise run zed/install-task.js for a manual task."
}

uninstall_zed() {
  step "Zed"
  if node_ok; then
    node "$ROOT/zed/install-server.js" --uninstall | sed 's/^/    /'
    if grep -q 'Matiz: Regenerate Theme' "$HOME/.config/zed/tasks.json" 2>/dev/null; then
      node "$ROOT/zed/install-task.js" --uninstall | sed 's/^/    /'
    fi
  else
    warn "Node.js not found: remove \"matiz-theme\" from context_servers in ~/.config/zed/settings.json by hand."
  fi
  rm -f "$HOME/.config/zed/themes/matiz.json"
  info "Removed ~/.config/zed/themes/matiz.json"
  next "Zed: choose another theme if \"Matiz Wallpaper\" was selected."
}

# --- Xcode ---------------------------------------------------------------

XCODE_THEME="$HOME/Library/Developer/Xcode/UserData/FontAndColorThemes/Matiz Wallpaper.xccolortheme"

install_xcode() {
  step "Xcode"
  ensure_node Xcode xcode || return 0
  if node "$ROOT/xcode/matiz-xcode.js" >/dev/null; then
    info "Wrote $XCODE_THEME"
  else
    warn "Could not generate the theme; run: node \"$ROOT/xcode/matiz-xcode.js\""
    return 0
  fi
  next "Xcode: Settings > Themes > \"Matiz Wallpaper\". Xcode does not follow the wallpaper:
   after changing it, run node \"$ROOT/xcode/matiz-xcode.js\" and restart Xcode."
}

uninstall_xcode() {
  step "Xcode"
  rm -f "$XCODE_THEME"
  info "Removed $XCODE_THEME"
  next "Xcode: choose another theme if \"Matiz Wallpaper\" was selected."
}

# --- Neovim --------------------------------------------------------------

install_nvim() {
  step "Neovim"
  next "Neovim: add to your lazy.nvim plugins, then restart Neovim:
     {
       \"$REPO\",
       main = \"matiz\",
       lazy = false,
       priority = 1000,
       opts = {},
       config = function(_, opts)
         require(\"matiz\").setup(opts)
         vim.cmd.colorscheme(\"matiz\")
       end,
     }"
  info "Nothing to install: lazy.nvim fetches the plugin (see the steps below)."
}

# --- Run -----------------------------------------------------------------

ITERM_APP=$(find_app com.googlecode.iterm2 iTerm)
ZED_APP=$(find_app dev.zed.Zed Zed)
XCODE_APP=$(find_app com.apple.dt.Xcode Xcode)
detected() { [ -n "$1" ] && echo 1 || echo 0; }
has_iterm=$(detected "$ITERM_APP")
has_zed=$(detected "$ZED_APP$( [ -d "$HOME/.config/zed" ] && echo x)")
has_editor=$(detected "$(editor_clis)")
has_xcode=$(detected "$XCODE_APP")
has_nvim=$(detected "$(command -v nvim || true)")

if [ "$UNINSTALL" = 1 ]; then
  wants iterm "$has_iterm" && { step "iTerm2"; sh "$ROOT/iterm/install.sh" --uninstall | sed 's/^/    /'; }
  wants vscode "$has_editor" && uninstall_vscode
  wants zed "$has_zed" && uninstall_zed
  wants xcode "$has_xcode" && uninstall_xcode
  # matiz itself is only removed when asked for
  named matiz && uninstall_matiz
  [ "$ROOT" = "${MATIZ_THEMES_DIR:-$HOME/.local/share/matiz-themes}" ] &&
    next "The clone in $ROOT can be deleted: rm -rf \"$ROOT\""
else
  echo "${BOLD}matiz-themes${RESET} from $ROOT"
  wants matiz && install_matiz
  if ! command -v matiz >/dev/null 2>&1; then
    warn "matiz is not installed; the themes stay empty until it is."
  fi
  wants iterm "$has_iterm" && install_iterm
  wants vscode "$has_editor" && install_vscode
  wants zed "$has_zed" && install_zed
  wants xcode "$has_xcode" && install_xcode
  wants nvim "$has_nvim" && install_nvim
fi

if [ -n "$NEXT_STEPS" ]; then
  step "Next steps"
  echo "$NEXT_STEPS" | sed '1d;s/^\([A-Za-z]\)/  - \1/;s/^   /    /'
fi
echo
