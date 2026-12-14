#!/bin/sh
# Installs the iTerm2 AutoLaunch script that keeps the "img2iterm Wallpaper"
# dynamic profile in sync with the wallpaper, and writes the profile now.
#   iterm/install.sh
#   iterm/install.sh --uninstall
set -eu

SUPPORT="$HOME/Library/Application Support/iTerm2"
AUTOLAUNCH="$SUPPORT/Scripts/AutoLaunch"
SCRIPT="$(cd "$(dirname "$0")" && pwd)/img2iterm_sync.py"
INSTALLED="$AUTOLAUNCH/img2iterm_sync.py"
PROFILE="$SUPPORT/DynamicProfiles/img2iterm.json"

if [ "${1:-}" = "--uninstall" ]; then
  pkill -f "$INSTALLED" 2>/dev/null || true
  rm -f "$INSTALLED" "$PROFILE"
  echo "Removed the AutoLaunch script and the dynamic profile."
  echo "If \"img2iterm Wallpaper\" was your default profile, iTerm2 falls back to another one."
  exit 0
fi

mkdir -p "$AUTOLAUNCH"
cp "$SCRIPT" "$INSTALLED"
echo "Installed $INSTALLED"

# Write the profile now, so it can be selected before iTerm2 restarts
/usr/bin/python3 "$SCRIPT" --once
[ -f "$PROFILE" ] && echo "Profile: $PROFILE"

cat <<'EOF'

Next steps:
  1. iTerm2 > Settings > Profiles: select "img2iterm Wallpaper", then
     Other Actions... > Set as Default.
  2. Remove the img2iterm line from your shell startup file, if any.
  3. The script runs with iTerm2's Python runtime. If it is not installed,
     iTerm2 offers to download it; you can also use
     Scripts > Manage > Install Python Runtime.
  4. Start it now with Scripts > AutoLaunch > img2iterm_sync.py,
     or restart iTerm2.
EOF
