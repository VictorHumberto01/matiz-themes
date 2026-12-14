// Builds a Zed theme family (schema v0.2.0) from the shared scheme
'use strict';

const { alpha, mix } = require('./scheme');

const ZED_ANSI = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];

function syntaxStyle(style) {
  return {
    color: style.color,
    font_style: style.italic ? 'italic' : null,
    font_weight: style.bold ? 700 : null,
  };
}

// Zed syntax capture names and the shared role each one uses
const ZED_SYNTAX = {
  attribute: 'attribute',
  boolean: 'constant',
  comment: 'comment',
  'comment.doc': 'comment',
  constant: 'constant',
  constructor: 'type',
  embedded: 'variable',
  emphasis: 'emphasis',
  'emphasis.strong': 'strong',
  enum: 'type',
  function: 'function',
  'function.builtin': 'functionBuiltin',
  'function.method': 'function',
  hint: 'comment',
  keyword: 'keyword',
  label: 'label',
  link_text: 'link',
  link_uri: 'link',
  namespace: 'namespace',
  number: 'constant',
  operator: 'operator',
  predictive: 'comment',
  preproc: 'macro',
  primary: 'variable',
  property: 'property',
  punctuation: 'punctuation',
  'punctuation.bracket': 'punctuation',
  'punctuation.delimiter': 'punctuation',
  'punctuation.list_marker': 'keyword',
  'punctuation.special': 'stringEscape',
  string: 'string',
  'string.escape': 'stringEscape',
  'string.regex': 'regex',
  'string.special': 'stringEscape',
  'string.special.symbol': 'constant',
  tag: 'tag',
  'text.literal': 'literal',
  title: 'heading',
  type: 'type',
  'type.builtin': 'typeBuiltin',
  variable: 'variable',
  'variable.parameter': 'parameter',
  'variable.special': 'variableSpecial',
  variant: 'constant',
};

function statusColors(s) {
  const out = {};
  const kinds = {
    conflict: s.status.conflict,
    created: s.status.added,
    deleted: s.status.deleted,
    error: s.status.error,
    hidden: s.text.disabled,
    hint: s.status.hint,
    ignored: s.text.disabled,
    info: s.status.info,
    modified: s.status.modified,
    predictive: s.text.muted,
    renamed: s.status.renamed,
    success: s.status.success,
    unreachable: s.text.muted,
    warning: s.status.warning,
  };
  for (const [kind, color] of Object.entries(kinds)) {
    out[kind] = color;
    out[`${kind}.background`] = alpha(color, 0.12);
    out[`${kind}.border`] = alpha(color, 0.5);
  }
  return out;
}

function zedStyle(s, { opacity = 1 } = {}) {
  const { surface: sf, text, accent } = s;
  // Translucent surfaces let a blurred wallpaper show through the window
  const bgAlpha = (c) => (opacity < 1 ? alpha(c, opacity) : c);

  const style = {
    'background.appearance': opacity < 1 ? 'blurred' : 'opaque',
    accents: [s.named.blue, s.named.magenta, s.named.cyan, s.named.yellow, s.named.green, s.named.red],

    border: s.border,
    'border.variant': s.borderSubtle,
    'border.focused': alpha(accent, 0.6),
    'border.selected': alpha(accent, 0.6),
    'border.transparent': '#00000000',
    'border.disabled': s.borderSubtle,

    background: bgAlpha(sf.mantle),
    'elevated_surface.background': sf.mantle,
    'surface.background': bgAlpha(sf.mantle),
    'element.background': sf.raised,
    'element.hover': sf.raised,
    'element.active': sf.overlay,
    'element.selected': sf.overlay,
    'element.disabled': sf.raised,
    'drop_target.background': alpha(accent, 0.15),
    'ghost_element.background': '#00000000',
    'ghost_element.hover': alpha(text.primary, 0.06),
    'ghost_element.active': alpha(text.primary, 0.1),
    'ghost_element.selected': alpha(text.primary, 0.1),
    'ghost_element.disabled': '#00000000',

    text: text.primary,
    'text.muted': text.secondary,
    'text.placeholder': text.muted,
    'text.disabled': text.disabled,
    'text.accent': accent,
    icon: text.secondary,
    'icon.muted': text.muted,
    'icon.disabled': text.disabled,
    'icon.placeholder': text.muted,
    'icon.accent': accent,

    'status_bar.background': bgAlpha(sf.deep),
    'title_bar.background': bgAlpha(sf.deep),
    'title_bar.inactive_background': bgAlpha(sf.deep),
    'toolbar.background': bgAlpha(sf.base),
    'tab_bar.background': bgAlpha(sf.mantle),
    'tab.inactive_background': bgAlpha(sf.mantle),
    'tab.active_background': bgAlpha(sf.base),
    'search.match_background': alpha(s.status.warning, 0.3),
    'panel.background': bgAlpha(sf.mantle),
    'panel.focused_border': alpha(accent, 0.6),
    'panel.indent_guide': s.borderSubtle,
    'panel.indent_guide_active': s.border,
    'panel.indent_guide_hover': s.border,
    'pane.focused_border': null,
    'pane_group.border': s.borderSubtle,
    'scrollbar.thumb.background': alpha(text.primary, 0.1),
    'scrollbar.thumb.hover_background': alpha(text.primary, 0.18),
    'scrollbar.thumb.border': '#00000000',
    'scrollbar.track.background': '#00000000',
    'scrollbar.track.border': '#00000000',
    'minimap.thumb.background': alpha(text.primary, 0.08),
    'minimap.thumb.hover_background': alpha(text.primary, 0.12),
    'minimap.thumb.active_background': alpha(text.primary, 0.16),

    'editor.foreground': text.primary,
    'editor.background': bgAlpha(sf.base),
    'editor.gutter.background': bgAlpha(sf.base),
    'editor.subheader.background': sf.mantle,
    'editor.active_line.background': alpha(text.primary, 0.04),
    'editor.highlighted_line.background': alpha(text.primary, 0.06),
    'editor.line_number': text.disabled,
    'editor.active_line_number': text.secondary,
    'editor.hover_line_number': text.secondary,
    'editor.invisible': alpha(text.muted, 0.5),
    'editor.wrap_guide': s.borderSubtle,
    'editor.active_wrap_guide': s.border,
    'editor.indent_guide': s.borderSubtle,
    'editor.indent_guide_active': s.border,
    'editor.document_highlight.read_background': alpha(text.primary, 0.08),
    'editor.document_highlight.write_background': alpha(text.primary, 0.12),
    'editor.document_highlight.bracket_background': alpha(accent, 0.18),
    'link_text.hover': accent,

    'terminal.background': bgAlpha(sf.base),
    'terminal.foreground': text.primary,
    'terminal.bright_foreground': s.ansi[15],
    'terminal.dim_foreground': text.muted,
    'terminal.ansi.background': bgAlpha(sf.base),

    'version_control.added': s.status.added,
    'version_control.modified': s.status.modified,
    'version_control.deleted': s.status.deleted,
    'version_control.conflict_marker.ours': alpha(s.status.added, 0.3),
    'version_control.conflict_marker.theirs': alpha(s.status.info, 0.3),

    ...statusColors(s),

    players: [accent, s.named.magenta, s.named.green, s.named.yellow, s.named.cyan, s.named.red].map((c, i) => ({
      cursor: i === 0 ? s.cursor : c,
      background: c,
      selection: i === 0 ? s.selection : alpha(c, 0.2),
    })),

    syntax: Object.fromEntries(Object.entries(ZED_SYNTAX).map(([name, role]) => [name, syntaxStyle(s.syntax[role])])),
  };

  // Terminal palette: the exact colors img2iterm applies to the terminal
  ZED_ANSI.forEach((name, i) => {
    style[`terminal.ansi.${name}`] = s.ansi[i];
    style[`terminal.ansi.bright_${name}`] = s.ansi[i + 8];
    style[`terminal.ansi.dim_${name}`] = mix(s.ansi[i], s.surface.base, 0.35);
  });

  return style;
}

function zedThemeFamily(s, { name = 'img2iterm Wallpaper', opacity = 1 } = {}) {
  return {
    $schema: 'https://zed.dev/schema/themes/v0.2.0.json',
    name,
    author: 'img2iterm',
    themes: [{ name, appearance: 'dark', style: zedStyle(s, { opacity }) }],
  };
}

module.exports = { zedThemeFamily };
