// Builds an Xcode color theme (.xccolortheme, a property list) from the
// shared scheme
'use strict';

const { mix } = require('./scheme');

// Xcode syntax categories and the shared role each one uses. The ".system"
// variants are names from the SDK, the others names from the project
const XCODE_SYNTAX = {
  'xcode.syntax.plain': 'variable',
  'xcode.syntax.comment': 'comment',
  'xcode.syntax.comment.doc': 'comment',
  'xcode.syntax.comment.doc.keyword': { role: 'comment', bold: true },
  'xcode.syntax.mark': { role: 'heading', bold: true },
  'xcode.syntax.keyword': 'keyword',
  'xcode.syntax.string': 'string',
  'xcode.syntax.character': 'stringEscape',
  'xcode.syntax.number': 'constant',
  'xcode.syntax.regex': 'regex',
  'xcode.syntax.regex.capturename': 'variableSpecial',
  'xcode.syntax.regex.charname': 'stringEscape',
  'xcode.syntax.regex.number': 'constant',
  'xcode.syntax.regex.other': 'operator',
  'xcode.syntax.url': 'link',
  'xcode.syntax.attribute': 'attribute',
  'xcode.syntax.preprocessor': 'macro',
  'xcode.syntax.markup.code': 'literal',
  'xcode.syntax.declaration.type': 'type',
  'xcode.syntax.declaration.other': 'function',
  'xcode.syntax.identifier.class': 'type',
  'xcode.syntax.identifier.class.system': 'typeBuiltin',
  'xcode.syntax.identifier.type': 'type',
  'xcode.syntax.identifier.type.system': 'typeBuiltin',
  'xcode.syntax.identifier.function': 'function',
  'xcode.syntax.identifier.function.system': 'functionBuiltin',
  'xcode.syntax.identifier.constant': 'constant',
  'xcode.syntax.identifier.constant.system': 'constant',
  'xcode.syntax.identifier.variable': 'property',
  'xcode.syntax.identifier.variable.system': 'property',
  'xcode.syntax.identifier.macro': 'macro',
  'xcode.syntax.identifier.macro.system': 'macro',
};

// Xcode colors are "r g b a", each from 0 to 1. Accepts #rrggbb and #rrggbbaa
function color(hex, alpha) {
  const parts = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const a = alpha ?? (hex.length === 9 ? parseInt(hex.slice(7, 9), 16) / 255 : 1);
  return [...parts, a].map((v) => Number(v.toFixed(6))).join(' ');
}

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function plist(value, indent = '') {
  const inner = indent + '\t';
  if (typeof value === 'number') {
    return Number.isInteger(value) ? `<integer>${value}</integer>` : `<real>${value}</real>`;
  }
  if (typeof value === 'string') return `<string>${escape(value)}</string>`;
  const entries = Object.keys(value)
    .sort()
    .map((key) => `${inner}<key>${escape(key)}</key>\n${inner}${plist(value[key], inner)}`);
  return `<dict>\n${entries.join('\n')}\n${indent}</dict>`;
}

function xcodeTheme(scheme, { fontSize = 13 } = {}) {
  const { syntax, surface, text, status } = scheme;
  const bg = surface.base;
  const fg = text.primary;

  // Xcode blends translucent colors poorly in some places, so selections and
  // highlights are opaque mixes
  const selection = mix(bg, scheme.accent, 0.3);
  const mono = (style = {}) =>
    `SFMono-${style.bold ? 'Bold' : 'Regular'}${style.italic && !style.bold ? 'Italic' : ''} - ${fontSize.toFixed(1)}`;
  const ui = (weight, size) => `.SFNS-${weight} - ${size.toFixed(1)}`;

  const syntaxColors = {};
  const syntaxFonts = {};
  for (const [key, entry] of Object.entries(XCODE_SYNTAX)) {
    const { role, ...override } = typeof entry === 'string' ? { role: entry } : entry;
    const style = { ...syntax[role], ...override };
    syntaxColors[key] = color(style.color);
    syntaxFonts[key] = mono(style);
  }

  return {
    DVTFontAndColorVersion: 1,
    DVTLineSpacing: 1.1,

    // Editor
    DVTSourceTextBackground: color(bg),
    DVTSourceTextSelectionColor: color(selection),
    DVTSourceTextCurrentLineHighlightColor: color(scheme.lineHighlight),
    DVTSourceTextInsertionPointColor: color(scheme.cursor || fg),
    DVTSourceTextInvisiblesColor: color(text.disabled),
    DVTSourceTextBlockDimBackgroundColor: color(surface.mantle),
    DVTSourceTextSyntaxColors: syntaxColors,
    DVTSourceTextSyntaxFonts: syntaxFonts,

    // Markers next to the scroll bar
    DVTScrollbarMarkerAnalyzerColor: color(status.info),
    DVTScrollbarMarkerBreakpointColor: color(status.info),
    DVTScrollbarMarkerDiffColor: color(status.modified),
    DVTScrollbarMarkerDiffConflictColor: color(status.conflict),
    DVTScrollbarMarkerErrorColor: color(status.error),
    DVTScrollbarMarkerRuntimeIssueColor: color(status.conflict),
    DVTScrollbarMarkerWarningColor: color(status.warning),
    DVTDebuggerInstructionPointerColor: color(status.success),

    // Console. "Exectuable" is how Xcode spells it
    DVTConsoleTextBackgroundColor: color(bg),
    DVTConsoleTextSelectionColor: color(selection),
    DVTConsoleTextInsertionPointColor: color(scheme.cursor || fg),
    DVTConsoleDebuggerInputTextColor: color(fg),
    DVTConsoleDebuggerInputTextFont: mono({ bold: true }),
    DVTConsoleDebuggerOutputTextColor: color(text.secondary),
    DVTConsoleDebuggerOutputTextFont: mono(),
    DVTConsoleDebuggerPromptTextColor: color(scheme.accent),
    DVTConsoleDebuggerPromptTextFont: mono({ bold: true }),
    DVTConsoleExectuableInputTextColor: color(fg),
    DVTConsoleExectuableInputTextFont: mono({ bold: true }),
    DVTConsoleExectuableOutputTextColor: color(fg),
    DVTConsoleExectuableOutputTextFont: mono(),

    // Rendered documentation comments
    DVTMarkupTextBackgroundColor: color(surface.raised),
    DVTMarkupTextBorderColor: color(scheme.border),
    DVTMarkupTextNormalColor: color(fg),
    DVTMarkupTextNormalFont: ui('Regular', 10),
    DVTMarkupTextEmphasisColor: color(fg),
    DVTMarkupTextEmphasisFont: ui('RegularItalic', 10),
    DVTMarkupTextStrongColor: color(fg),
    DVTMarkupTextStrongFont: ui('Bold', 10),
    DVTMarkupTextLinkColor: color(syntax.link.color),
    DVTMarkupTextLinkFont: ui('Regular', 10),
    DVTMarkupTextInlineCodeColor: color(syntax.literal.color),
    DVTMarkupTextCodeFont: mono(),
    DVTMarkupTextPrimaryHeadingColor: color(fg),
    DVTMarkupTextPrimaryHeadingFont: ui('Regular', 24),
    DVTMarkupTextSecondaryHeadingColor: color(fg),
    DVTMarkupTextSecondaryHeadingFont: ui('Regular', 18),
    DVTMarkupTextOtherHeadingColor: color(text.secondary),
    DVTMarkupTextOtherHeadingFont: ui('Regular', 14),
  };
}

function xcodeThemePlist(scheme, opts) {
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n' +
    '<plist version="1.0">\n' +
    plist(xcodeTheme(scheme, opts)) +
    '\n</plist>\n'
  );
}

module.exports = { xcodeTheme, xcodeThemePlist, XCODE_SYNTAX };
