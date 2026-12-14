#!/bin/sh
# Checks that the Neovim port (lua/matiz) builds the same colors as the
# JavaScript code used by VS Code and Zed. Needs node and nvim
set -eu
cd "$(dirname "$0")"
node nvim-parity.js | nvim -l nvim-parity.lua
