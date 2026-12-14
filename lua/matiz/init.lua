-- The "matiz" colorscheme: colors from the current macOS wallpaper, generated
-- by matiz, with the same roles as the VS Code and Zed themes.
--
-- While the colorscheme is active, it follows the wallpaper: a file system
-- watch on the folder where macOS records the wallpaper (no CPU while idle)
-- and a check when Neovim gains focus. All of it lives in the Neovim
-- process, so nothing keeps running after Neovim exits.
local scheme = require("matiz.scheme")
local highlights = require("matiz.highlights")

local M = {}

local defaults = {
  -- Path to the matiz binary; searched in PATH and the usual install
  -- locations when nil
  bin = nil,
  -- Extra matiz flags, such as { "-d", "30" }. Use the same flags everywhere
  -- matiz runs, so tools share its cache and palette
  args = {},
  -- Palette color used as the accent: focus, selection, matches
  accent = "blue",
  -- Code color saturation multiplier (1 keeps the terminal's saturation)
  saturation = 1.6,
  -- Minimum hue gap between code colors, in degrees (0 keeps matiz's hues)
  spacing = 45,
  -- Follow wallpaper changes while the colorscheme is active
  auto = true,
}

M.config = vim.deepcopy(defaults)

function M.setup(opts)
  M.config = vim.tbl_deep_extend("force", vim.deepcopy(defaults), opts or {})
end

local WALLPAPER_STORE = vim.fn.expand("~/Library/Application Support/com.apple.wallpaper/Store")
local RECHECK_MS = 5 * 60 * 1000

local function cache_file()
  return vim.fn.stdpath("cache") .. "/matiz/palette.json"
end

function M.find_bin()
  local candidates = {
    M.config.bin and vim.fn.expand(M.config.bin),
    vim.fn.exepath("matiz"),
    vim.fn.expand("~/go/bin/matiz"),
    "/opt/homebrew/bin/matiz",
    "/usr/local/bin/matiz",
  }
  for _, bin in pairs(candidates) do
    if bin and bin ~= "" and vim.fn.executable(bin) == 1 then
      return bin
    end
  end
end

-- matiz prints OSC escape sequences: 4;<index>;<color> for the ANSI palette,
-- and 10, 11 and 12 for foreground, background and cursor
function M.parse(output)
  local ansi = {}
  for index, hex in output:gmatch("\27%]4;(%d+);(#%x%x%x%x%x%x)") do
    ansi[tonumber(index) + 1] = hex:lower()
  end
  local fg = output:match("\27%]10;(#%x%x%x%x%x%x)")
  local bg = output:match("\27%]11;(#%x%x%x%x%x%x)")
  if not (fg and bg) then
    return nil
  end
  for i = 1, 16 do
    if not ansi[i] then
      return nil
    end
  end
  return {
    ansi = ansi,
    foreground = fg:lower(),
    background = bg:lower(),
    cursor = (output:match("\27%]12;(#%x%x%x%x%x%x)") or fg):lower(),
  }
end

-- Runs matiz on the current wallpaper. Without -i, matiz reuses its cached
-- palette until the wallpaper changes, so this takes about 30 ms. Calls
-- callback(palette, err) on the main loop; synchronous without a callback
function M.fetch(callback)
  local bin = M.find_bin()
  if not bin then
    local err = "matiz not found (go install github.com/VictorHumberto01/matiz@latest)"
    if callback then
      return callback(nil, err)
    end
    return nil, err
  end

  local cmd = vim.list_extend({ bin }, vim.deepcopy(M.config.args))
  local function done(res)
    if res.code ~= 0 then
      return nil, "matiz failed: " .. vim.trim((res.stdout or "") .. (res.stderr or ""))
    end
    local palette = M.parse(res.stdout or "")
    if not palette then
      return nil, "unexpected matiz output"
    end
    return palette
  end

  if not callback then
    return done(vim.system(cmd, { text = true }):wait())
  end
  vim.system(cmd, { text = true }, function(res)
    local palette, err = done(res)
    vim.schedule(function()
      callback(palette, err)
    end)
  end)
end

local function read_cache()
  local f = io.open(cache_file(), "r")
  if not f then
    return nil
  end
  local ok, data = pcall(vim.json.decode, f:read("*a"))
  f:close()
  if ok and type(data) == "table" and vim.deep_equal(data.args, M.config.args) then
    return data.palette
  end
end

local function write_cache(palette)
  vim.fn.mkdir(vim.fn.fnamemodify(cache_file(), ":h"), "p")
  local f = io.open(cache_file(), "w")
  if f then
    f:write(vim.json.encode({ args = M.config.args, palette = palette }))
    f:close()
  end
end

-- Applies a palette ({ background, foreground, cursor?, ansi = 16 colors }).
-- opts may override accent, saturation and spacing, and set name, the value
-- of g:colors_name (other colorschemes can use this to render their palette)
function M.apply(palette, opts)
  opts = vim.tbl_extend("force", M.config, opts or {})
  local s = scheme.build(palette, opts)

  if vim.g.colors_name then
    vim.cmd("highlight clear")
  end
  vim.o.termguicolors = true
  vim.o.background = "dark"
  for name, value in pairs(highlights.groups(s)) do
    vim.api.nvim_set_hl(0, name, value)
  end
  highlights.terminal(s)
  vim.g.colors_name = opts.name or "matiz"
  return s
end

local last_stamp, last_run = nil, 0

local function wallpaper_stamp()
  local stat = vim.uv.fs_stat(WALLPAPER_STORE .. "/Index.plist")
  return stat and (stat.mtime.sec .. "." .. stat.mtime.nsec) or nil
end

-- Regenerates the palette and, if it changed while the colorscheme is
-- active, reloads it through :colorscheme so plugins that derive colors from
-- it (such as lualine) update too
function M.refresh(opts)
  opts = opts or {}
  last_stamp, last_run = wallpaper_stamp(), vim.uv.now()
  M.fetch(function(palette, err)
    if not palette then
      if opts.notify ~= false then
        vim.notify("matiz: " .. err, vim.log.levels.ERROR)
      end
      return
    end
    local changed = not vim.deep_equal(palette, read_cache())
    if changed then
      write_cache(palette)
    end
    if (changed or opts.force) and vim.g.colors_name == "matiz" then
      vim.cmd.colorscheme("matiz")
    end
  end)
end

local started = false

local function start_auto()
  if started or not M.config.auto then
    return
  end
  started = true

  local timer = vim.uv.new_timer()
  local function on_change()
    -- Wait for macOS to finish writing before reading the wallpaper
    timer:stop()
    timer:start(1500, 0, vim.schedule_wrap(function()
      if vim.g.colors_name == "matiz" then
        M.refresh({ notify = false })
      end
    end))
  end

  if vim.uv.fs_stat(WALLPAPER_STORE) then
    local watcher = vim.uv.new_fs_event()
    watcher:start(WALLPAPER_STORE, {}, on_change)
  end

  -- Catches changes the watch missed, such as wallpapers that rotate on a
  -- schedule. Checking the store's modification time is nearly free
  vim.api.nvim_create_autocmd("FocusGained", {
    group = vim.api.nvim_create_augroup("MatizFollowWallpaper", { clear = true }),
    callback = function()
      if vim.g.colors_name ~= "matiz" then
        return
      end
      if wallpaper_stamp() ~= last_stamp or vim.uv.now() - last_run > RECHECK_MS then
        M.refresh({ notify = false })
      end
    end,
  })
end

-- Entry point of colors/matiz.lua
function M.load()
  local palette = read_cache()
  local fresh = false
  if not palette then
    -- First run: generate synchronously so the colorscheme applies right away
    local err
    palette, err = M.fetch()
    if not palette then
      vim.notify("matiz: " .. err, vim.log.levels.ERROR)
      return
    end
    write_cache(palette)
    fresh = true
  end

  M.apply(palette)
  start_auto()

  -- The wallpaper may have changed while Neovim was closed
  if not fresh and vim.uv.now() - last_run > 2000 then
    M.refresh({ notify = false })
  end
end

vim.api.nvim_create_user_command("MatizRefresh", function()
  M.refresh({ force = true })
end, { desc = "Regenerate the matiz colorscheme from the current wallpaper" })

return M
