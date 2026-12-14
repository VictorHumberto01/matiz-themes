-- Turns the 16-color terminal palette into the editor roles shared with the
-- VS Code and Zed themes. A port of src/syntax-colors.js and src/scheme.js;
-- keep them in sync (test/nvim-parity.sh compares both)
local color = require("matiz.color")

local M = {}

local MIN_CONTRAST = 4.5

M.ANSI_NAMES = {
  "black", "red", "green", "yellow", "blue", "magenta", "cyan", "white",
  "brightBlack", "brightRed", "brightGreen", "brightYellow", "brightBlue", "brightMagenta", "brightCyan", "brightWhite",
}

-- Syntax roles, by ANSI index (0-15) or "fg" / "punctuation", taken from the
-- vivid version of the palette
M.SYNTAX = {
  comment = { color = 8, italic = true },
  keyword = { color = 5 },
  ["function"] = { color = 4 },
  functionBuiltin = { color = 12 },
  type = { color = 3 },
  typeBuiltin = { color = 11 },
  namespace = { color = 11 },
  string = { color = 2 },
  stringEscape = { color = 13 },
  regex = { color = 14 },
  constant = { color = 1 },
  property = { color = 6 },
  operator = { color = 14 },
  punctuation = { color = "punctuation" },
  variable = { color = "fg" },
  parameter = { color = 7, italic = true },
  variableSpecial = { color = 1, italic = true },
  tag = { color = 1 },
  attribute = { color = 3, italic = true },
  macro = { color = 13 },
  label = { color = 13 },
  heading = { color = 4, bold = true },
  link = { color = 6, underline = true },
  literal = { color = 2 },
  emphasis = { color = "fg", italic = true },
  strong = { color = "fg", bold = true },
}

-- Signed shortest distance from hue a to hue b, in degrees
local function hue_diff(a, b)
  return ((b - a + 540) % 360 + 360) % 360 - 180
end

-- Least-squares non-decreasing fit (pool adjacent violators)
local function non_decreasing_fit(y)
  local blocks = {}
  for _, v in ipairs(y) do
    blocks[#blocks + 1] = { mean = v, size = 1 }
    while #blocks > 1 and blocks[#blocks - 1].mean > blocks[#blocks].mean do
      local b = table.remove(blocks)
      local a = table.remove(blocks)
      local size = a.size + b.size
      blocks[#blocks + 1] = { mean = (a.mean * a.size + b.mean * b.size) / size, size = size }
    end
  end
  local out = {}
  for _, b in ipairs(blocks) do
    for _ = 1, b.size do
      out[#out + 1] = b.mean
    end
  end
  return out
end

-- Moves the hues as little as possible (least squares) so that, in their
-- current order around the circle, neighbors are at least min_gap apart
function M.spread_hues(hues, min_gap)
  local n = #hues
  if min_gap <= 0 or n < 2 then
    return vim.deepcopy(hues)
  end
  min_gap = math.min(min_gap, 360 / n)

  local order = {}
  for i, h in ipairs(hues) do
    order[i] = { (h % 360 + 360) % 360, i }
  end
  -- Stable, like Array.prototype.sort in JS
  table.sort(order, function(a, b)
    if a[1] ~= b[1] then
      return a[1] < b[1]
    end
    return a[2] < b[2]
  end)

  local best, best_cost = nil, math.huge
  for start = 0, n - 1 do
    local y = {}
    for k = 0, n - 1 do
      local h = order[(start + k) % n + 1][1]
      y[k + 1] = h + (start + k >= n and 360 or 0) - k * min_gap
    end
    local z = non_decreasing_fit(y)
    local x, cost = {}, 0
    for k = 1, n do
      x[k] = z[k] + (k - 1) * min_gap
      cost = cost + (z[k] - y[k]) ^ 2
    end
    if not (x[n] - x[1] > 360 - min_gap + 1e-9 or cost >= best_cost) then
      best_cost = cost
      best = {}
      for k = 0, n - 1 do
        best[order[(start + k) % n + 1][2]] = (x[k + 1] % 360 + 360) % 360
      end
    end
  end
  return best or vim.deepcopy(hues)
end

-- Raises lightness until the color reaches the contrast against bg
local function with_contrast(L, C, h, bg)
  local c = color.from_oklch(L, C, h)
  while color.contrast(c, bg) < MIN_CONTRAST and L < 0.98 do
    L = L + 0.01
    c = color.from_oklch(L, C, h)
  end
  return c
end

-- Copy of the 16 ANSI colors (1-based list) where 1-6 and 9-14 are more vivid
-- and further apart, for syntax highlighting
function M.vivid_palette(ansi, background, saturation, spacing)
  local normal, hues = {}, {}
  for k = 1, 6 do
    local L, C, h = color.to_oklch(ansi[k + 1])
    normal[k] = { L, C, h }
    hues[k] = h
  end
  hues = M.spread_hues(hues, spacing)

  local out = vim.deepcopy(ansi)
  for k = 1, 6 do
    for _, index in ipairs({ k, k + 8 }) do
      local L, C, h0 = color.to_oklch(ansi[index + 1])
      -- Bright colors follow their normal color's hue shift
      local h = h0 + hue_diff(normal[k][3], hues[k])
      out[index + 1] = with_contrast(L, C * saturation, h, background)
    end
  end
  return out
end

-- palette: { background, foreground, cursor?, ansi = 16 hex colors, 1-based }
function M.build(palette, opts)
  opts = opts or {}
  local saturation = opts.saturation or 1.6
  local spacing = opts.spacing or 45
  local ansi, bg, fg = palette.ansi, palette.background, palette.foreground
  local mix, blend = color.mix, color.blend

  local named, code = {}, {}
  local vivid = M.vivid_palette(ansi, bg, saturation, spacing)
  for i, name in ipairs(M.ANSI_NAMES) do
    named[name] = ansi[i]
    code[name] = vivid[i]
  end
  local accent = named[opts.accent or "blue"] or ansi[5]
  local punctuation = mix(fg, bg, 0.3)

  local syntax = {}
  for role, style in pairs(M.SYNTAX) do
    local c = style.color
    local resolved = c == "fg" and fg or c == "punctuation" and punctuation or vivid[c + 1]
    syntax[role] = vim.tbl_extend("force", style, { color = resolved })
  end

  return {
    ansi = ansi,
    named = named,
    code = code,
    accent = accent,
    cursor = palette.cursor or fg,
    syntax = syntax,
    surface = {
      deep = mix(bg, "#000000", 0.3),
      mantle = mix(bg, "#000000", 0.15),
      base = bg,
      raised = mix(bg, fg, 0.05),
      overlay = mix(bg, fg, 0.1),
      highlight = mix(bg, fg, 0.16),
    },
    border = mix(bg, fg, 0.13),
    border_subtle = mix(bg, fg, 0.07),
    text = {
      primary = fg,
      secondary = ansi[8],
      muted = ansi[9],
      disabled = mix(fg, bg, 0.6),
      punctuation = punctuation,
    },
    status = {
      error = ansi[2],
      warning = ansi[4],
      info = ansi[5],
      success = ansi[3],
      hint = ansi[7],
      added = ansi[3],
      modified = ansi[4],
      deleted = ansi[2],
    },
    -- Translucent in VS Code and Zed; blended over the background here
    selection = blend(accent, 0.25, bg),
    selection_inactive = blend(accent, 0.14, bg),
    line_highlight = mix(bg, fg, 0.04),
  }
end

return M
