#!/usr/bin/env python3
"""Keeps an iTerm2 profile in sync with the macOS wallpaper, using img2iterm.

The colors are written as an iTerm2 Dynamic Profile. iTerm2 reloads dynamic
profiles as soon as their file changes, so sessions using the profile update
in place, with no escape sequences or shell startup logic.

Installed as an iTerm2 AutoLaunch script, it starts with iTerm2 and exits when
iTerm2 quits. While it runs, it waits on kqueue for two things: a change in
the folder where macOS records the wallpaper, and iTerm2 exiting. Waiting uses
no CPU; when the wallpaper changes, img2iterm runs once (about 30 ms).

Only the Python standard library is used. Run with --once to write the
profile and exit.
"""

import json
import os
import re
import select
import subprocess
import sys
import time

PROFILE_NAME = "img2iterm Wallpaper"
PROFILE_GUID = "33E22518-7C49-4E7A-96AC-BBD681743413"

# Everything except the colors (font, keys, window...) comes from this
# profile. If no profile has this name, iTerm2 uses the default profile
PARENT_PROFILE = "Default"

# Extra img2iterm flags, such as ["-d", "30"]. Use the same ones everywhere
# img2iterm runs, so they share its cache and palette
IMG2ITERM_ARGS = []

HOME = os.path.expanduser("~")
PROFILE_PATH = os.path.join(HOME, "Library", "Application Support", "iTerm2", "DynamicProfiles", "img2iterm.json")
WALLPAPER_STORE = os.path.join(HOME, "Library", "Application Support", "com.apple.wallpaper", "Store")
WALLPAPER_INDEX = os.path.join(WALLPAPER_STORE, "Index.plist")
# Temporary files go outside DynamicProfiles: iTerm2 reloads every file in
# that folder, and a partially written one would block all updates
STAGING_DIR = os.path.join(HOME, ".config", "img2iterm")

DEBOUNCE_SECONDS = 1.5
O_EVTONLY = 0x8000  # Open for event notifications only (macOS)


def log(message):
    # AutoLaunch output appears in iTerm2's Script Console
    print(f"img2iterm_sync: {message}", file=sys.stderr, flush=True)


def find_img2iterm():
    # iTerm2 starts scripts with a minimal PATH, so check the usual locations
    candidates = [os.environ.get("IMG2ITERM")]
    candidates += [os.path.join(d, "img2iterm") for d in os.environ.get("PATH", "").split(os.pathsep) if d]
    candidates += [os.path.join(HOME, "go", "bin", "img2iterm"), "/opt/homebrew/bin/img2iterm", "/usr/local/bin/img2iterm"]
    for path in candidates:
        if path and os.path.isfile(path) and os.access(path, os.X_OK):
            return path
    raise RuntimeError("img2iterm not found; install it with `go install github.com/VictorHumberto01/img2iterm@latest`")


def get_palette():
    """Runs img2iterm on the current wallpaper and parses the colors from the
    escape sequences it prints: 4;<index> for the ANSI palette, 10, 11 and 12
    for foreground, background and cursor"""
    result = subprocess.run([find_img2iterm(), *IMG2ITERM_ARGS], capture_output=True, timeout=60)
    if result.returncode != 0:
        raise RuntimeError(f"img2iterm failed: {(result.stdout + result.stderr).decode(errors='replace').strip()}")

    ansi, special = {}, {}
    for code, index, color in re.findall(rb"\x1b\](\d+);(?:(\d+);)?(#[0-9a-fA-F]{6})", result.stdout):
        color = color.decode().lower()
        if code == b"4" and index:
            ansi[int(index)] = color
        else:
            special[code.decode()] = color

    missing = [f"ansi {i}" for i in range(16) if i not in ansi]
    missing += [name for code, name in (("10", "foreground"), ("11", "background")) if code not in special]
    if missing:
        raise RuntimeError(f"unexpected img2iterm output, missing {', '.join(missing)}")
    return {
        "ansi": [ansi[i] for i in range(16)],
        "foreground": special["10"],
        "background": special["11"],
        "cursor": special.get("12", special["10"]),
    }


def rgb(hex_color):
    return [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]


def mix(a, b, t):
    return [x + (y - x) * t for x, y in zip(rgb(a), rgb(b))]


def color(value):
    r, g, b = rgb(value) if isinstance(value, str) else value
    return {
        "Red Component": round(r, 6),
        "Green Component": round(g, 6),
        "Blue Component": round(b, 6),
        "Alpha Component": 1,
        "Color Space": "sRGB",
    }


def build_profile(palette):
    bg, fg, ansi = palette["background"], palette["foreground"], palette["ansi"]
    profile = {
        "Name": PROFILE_NAME,
        "Guid": PROFILE_GUID,
        "Dynamic Profile Parent Name": PARENT_PROFILE,
        # The parent may define separate light and dark colors, which would
        # take precedence over the ones below
        "Use Separate Colors for Light and Dark Mode": False,
        "Background Color": color(bg),
        "Foreground Color": color(fg),
        "Bold Color": color(fg),
        "Cursor Color": color(palette["cursor"]),
        "Cursor Text Color": color(bg),
        "Selection Color": color(mix(bg, ansi[4], 0.35)),
        "Selected Text Color": color(fg),
        "Link Color": color(ansi[4]),
    }
    for i, value in enumerate(ansi):
        profile[f"Ansi {i} Color"] = color(value)
    return {"Profiles": [profile]}


def regenerate():
    """Writes the profile if the colors changed. Rewriting an identical file
    would still make iTerm2 reload every dynamic profile"""
    try:
        palette = get_palette()
        content = json.dumps(build_profile(palette), indent=2) + "\n"
        try:
            with open(PROFILE_PATH) as f:
                if f.read() == content:
                    return
        except FileNotFoundError:
            pass

        os.makedirs(os.path.dirname(PROFILE_PATH), exist_ok=True)
        os.makedirs(STAGING_DIR, exist_ok=True)
        staging = os.path.join(STAGING_DIR, f"iterm-profile.{os.getpid()}.tmp")
        with open(staging, "w") as f:
            f.write(content)
        os.replace(staging, PROFILE_PATH)
        log(f"updated {PROFILE_PATH} (bg {palette['background']}, fg {palette['foreground']})")
    except Exception as err:  # Keep watching after a failed run
        log(f"error: {err}")


def iterm_pid():
    """The iTerm2 process this script belongs to: the closest ancestor named
    iTerm2, or any running iTerm2"""
    pid = os.getppid()
    for _ in range(10):
        if pid <= 1:
            break
        out = subprocess.run(["ps", "-o", "ppid=,comm=", "-p", str(pid)], capture_output=True, text=True).stdout.strip()
        if not out:
            break
        ppid, comm = out.split(None, 1)
        if os.path.basename(comm) == "iTerm2":
            return pid
        pid = int(ppid)
    out = subprocess.run(["pgrep", "-nx", "iTerm2"], capture_output=True, text=True).stdout.split()
    return int(out[0]) if out else None


def vnode_event(fd):
    notes = select.KQ_NOTE_WRITE | select.KQ_NOTE_DELETE | select.KQ_NOTE_RENAME | select.KQ_NOTE_EXTEND
    return select.kevent(fd, select.KQ_FILTER_VNODE, select.KQ_EV_ADD | select.KQ_EV_CLEAR, notes)


def open_watch(path):
    try:
        return os.open(path, O_EVTONLY)
    except OSError:
        return None


def watch():
    parent = iterm_pid()
    if parent is None:
        log("iTerm2 is not running")
        return

    kq = select.kqueue()
    # Exits with iTerm2, even if iTerm2 does not stop the script itself
    kq.control([select.kevent(parent, select.KQ_FILTER_PROC, select.KQ_EV_ADD, select.KQ_NOTE_EXIT)], 0)

    # The folder changes when macOS replaces the index; the index itself
    # changes when it is rewritten in place. Watch both
    store_fd = open_watch(WALLPAPER_STORE)
    if store_fd is None:
        log(f"not watching {WALLPAPER_STORE}")
    else:
        kq.control([vnode_event(store_fd)], 0)
    index_fd = None

    def watch_index():
        nonlocal index_fd
        if index_fd is not None:
            os.close(index_fd)  # Closing also removes its kqueue event
        index_fd = open_watch(WALLPAPER_INDEX)
        if index_fd is not None:
            kq.control([vnode_event(index_fd)], 0)

    watch_index()
    regenerate()  # The wallpaper may have changed while iTerm2 was closed

    deadline = None
    while True:
        timeout = None if deadline is None else max(0, deadline - time.monotonic())
        events = kq.control(None, 8, timeout)
        if any(e.filter == select.KQ_FILTER_PROC for e in events):
            log("iTerm2 exited")
            return
        if events:
            # Wait for macOS to finish writing before reading the wallpaper
            deadline = time.monotonic() + DEBOUNCE_SECONDS
            continue
        deadline = None
        watch_index()  # The index may have been replaced
        regenerate()


if __name__ == "__main__":
    if "--once" in sys.argv[1:]:
        regenerate()
    else:
        watch()
