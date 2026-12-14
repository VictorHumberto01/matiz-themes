-- Compares the Lua port (lua/matiz) with the JavaScript code on the cases
-- written by test/nvim-parity.js. Run test/nvim-parity.sh
local root = vim.fn.fnamemodify(debug.getinfo(1, "S").source:sub(2), ":p:h:h")
package.path = root .. "/lua/?.lua;" .. root .. "/lua/?/init.lua;" .. package.path

local scheme = require("matiz.scheme")
local color = require("matiz.color")

local cases = vim.json.decode(io.read("*a"))

-- Largest per-channel difference between two hex colors
local function diff(a, b)
  local ca, cb = color.rgb255(a), color.rgb255(b)
  return math.max(math.abs(ca[1] - cb[1]), math.abs(ca[2] - cb[2]), math.abs(ca[3] - cb[3]))
end

local worst, mismatches, compared = 0, 0, 0
for i, case in ipairs(cases) do
  local s = scheme.build(case.palette, case.options)
  local function check(label, expected, actual)
    compared = compared + 1
    local d = diff(expected, actual)
    worst = math.max(worst, d)
    if d > 0 then
      mismatches = mismatches + 1
      if mismatches <= 10 then
        print(string.format("case %d %s: js %s lua %s", i, label, expected, actual))
      end
    end
  end
  for k, name in ipairs(scheme.ANSI_NAMES) do
    check("code." .. name, case.expected.code[k], s.code[name])
  end
  for role, c in pairs(case.expected.syntax) do
    check("syntax." .. role, c, s.syntax[role].color)
  end
  for key, c in pairs(case.expected.surface) do
    check("surface." .. key, c, s.surface[key])
  end
  for key, c in pairs(case.expected.text) do
    check("text." .. key, c, s.text[key])
  end
  check("border", case.expected.border, s.border)
  check("accent", case.expected.accent, s.accent)
end

print(string.format("%d cases, %d colors compared, largest channel difference %d, %d different", #cases, compared, worst, mismatches))
os.exit(mismatches == 0 and 0 or 1)
