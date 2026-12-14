#!/bin/sh
# Installs the iTerm2 AutoLaunch script that keeps the "Matiz Wallpaper"
# dynamic profile in sync with the wallpaper, and writes the profile now.
#   iterm/install.sh
#   iterm/install.sh --uninstall
set -eu

SUPPORT="$HOME/Library/Application Support/iTerm2"
AUTOLAUNCH="$SUPPORT/Scripts/AutoLaunch"
SCRIPT="$(cd "$(dirname "$0")" && pwd)/matiz_sync.py"
INSTALLED="$AUTOLAUNCH/matiz_sync.py"
PROFILE="$SUPPORT/DynamicProfiles/matiz.json"

if [ "${1:-}" = "--uninstall" ]; then
  pkill -f "$INSTALLED" 2>/dev/null || true
  rm -f "$INSTALLED" "$PROFILE"
  echo "Removed the AutoLaunch script and the dynamic profile."
  echo "If \"Matiz Wallpaper\" was your default profile, iTerm2 falls back to another one."
  exit 0
fi

mkdir -p "$AUTOLAUNCH"
cp "$SCRIPT" "$INSTALLED"
echo "Installed $INSTALLED"

# Write the profile now, so it can be selected before iTerm2 restarts.
# /usr/bin/python3 needs the Command Line Tools; without them, it would open
# an install dialog, so leave the profile to the script's first run
if xcode-select -p >/dev/null 2>&1 && /usr/bin/python3 "$SCRIPT" --once; then
  echo "Profile: $PROFILE"
else
  echo "The profile will be written when the script starts in iTerm2."
fi

cat <<'EOF'

Next steps:
  1. iTerm2 > Settings > Profiles: select "Matiz Wallpaper", then
     Other Actions... > Set as Default.
  2. Remove any img2iterm or matiz line from your shell startup file.
  3. The script runs with iTerm2's Python runtime. If it is not installed,
     iTerm2 offers to download it; you can also use
     Scripts > Manage > Install Python Runtime.
  4. Start it now with Scripts > AutoLaunch > matiz_sync.py,
     or restart iTerm2.
EOF
