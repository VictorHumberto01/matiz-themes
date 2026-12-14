-- Color helpers: hex/sRGB, OKLab/OKLCH (Björn Ottosson) and WCAG contrast.
-- A port of src/oklch.js and the mixing helpers in src/scheme.js; keep them
-- in sync (test/nvim-parity.sh compares both)
local M = {}

local function round(x)
  return math.floor(x + 0.5)
end

local function clamp(x, lo, hi)
  return math.max(lo, math.min(hi, x))
end

local function cbrt(x)
  return x < 0 and -((-x) ^ (1 / 3)) or x ^ (1 / 3)
end

-- "#rrggbb" -> { r, g, b } in 0..255
function M.rgb255(hex)
  return {
    tonumber(hex:sub(2, 3), 16),
    tonumber(hex:sub(4, 5), 16),
    tonumber(hex:sub(6, 7), 16),
  }
end

function M.hex255(c)
  return string.format("#%02x%02x%02x", clamp(round(c[1]), 0, 255), clamp(round(c[2]), 0, 255), clamp(round(c[3]), 0, 255))
end

-- Linear mix in sRGB: t = 0 gives a, t = 1 gives b
function M.mix(a, b, t)
  local ca, cb = M.rgb255(a), M.rgb255(b)
  return M.hex255({
    ca[1] + (cb[1] - ca[1]) * t,
    ca[2] + (cb[2] - ca[2]) * t,
    ca[3] + (cb[3] - ca[3]) * t,
  })
end

-- Neovim has no transparency, so translucent colors are blended over a
-- background instead
function M.blend(color, alpha, background)
  return M.mix(background, color, alpha)
end

local function to_linear(v)
  return v <= 0.04045 and v / 12.92 or ((v + 0.055) / 1.055) ^ 2.4
end

local function from_linear(v)
  return v <= 0.0031308 and 12.92 * v or 1.055 * v ^ (1 / 2.4) - 0.055
end

local function linear_to_oklab(r, g, b)
  local l = cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  local m = cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  local s = cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
end

local function oklab_to_linear(L, a, b)
  local l = (L + 0.3963377774 * a + 0.2158037573 * b) ^ 3
  local m = (L - 0.1055613458 * a - 0.0638541728 * b) ^ 3
  local s = (L - 0.0894841775 * a - 1.291485548 * b) ^ 3
  return 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
end

-- Returns L, C, h (degrees)
function M.to_oklch(hex)
  local c = M.rgb255(hex)
  local L, a, b = linear_to_oklab(to_linear(c[1] / 255), to_linear(c[2] / 255), to_linear(c[3] / 255))
  local h = (math.deg((math.atan2 or math.atan)(b, a)) + 360) % 360
  return L, math.sqrt(a * a + b * b), h
end

local function oklch_to_linear(L, C, h)
  local rad = math.rad(h)
  return oklab_to_linear(L, C * math.cos(rad), C * math.sin(rad))
end

local function in_gamut(r, g, b)
  local e = 1e-4
  return r >= -e and r <= 1 + e and g >= -e and g <= 1 + e and b >= -e and b <= 1 + e
end

-- Highest chroma that fits in sRGB at the given lightness and hue
function M.max_chroma(L, h)
  local lo, hi = 0, 0.4
  for _ = 1, 20 do
    local mid = (lo + hi) / 2
    if in_gamut(oklch_to_linear(L, mid, h)) then
      lo = mid
    else
      hi = mid
    end
  end
  return lo
end

-- Builds an OKLCH color, reducing chroma until it fits in sRGB
function M.from_oklch(L, C, h)
  local r, g, b = oklch_to_linear(L, math.min(C, M.max_chroma(L, h)), h)
  local function channel(v)
    return round(clamp(from_linear(clamp(v, 0, 1)), 0, 1) * 255)
  end
  return string.format("#%02x%02x%02x", channel(r), channel(g), channel(b))
end

local function luminance(hex)
  local c = M.rgb255(hex)
  return 0.2126 * to_linear(c[1] / 255) + 0.7152 * to_linear(c[2] / 255) + 0.0722 * to_linear(c[3] / 255)
end

function M.contrast(a, b)
  local la, lb = luminance(a), luminance(b)
  if la < lb then
    la, lb = lb, la
  end
  return (la + 0.05) / (lb + 0.05)
end

return M
