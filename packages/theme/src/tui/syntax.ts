import { RGBA, SyntaxStyle, type NativeResourceOwner, type ThemeTokenStyle } from "@opentui/core"
import { contrast } from "./color.js"
import type { ResolvedThemeTokens } from "./index.js"

type SyntaxAttributes = Omit<ThemeTokenStyle["style"], "foreground" | "background">

// Color-only distinctions disappear in a monochrome theme. Add typographic
// distinctions for the scopes that would otherwise become indistinguishable.
const MONOCHROME_ATTRIBUTES: Record<string, SyntaxAttributes> = {
  string: { italic: true },
  symbol: { italic: true },
  character: { italic: true },
  "character.special": { italic: true },

  number: { bold: true },
  boolean: { bold: true },
  constant: { bold: true },
  float: { bold: true },

  "keyword.return": { bold: true },
  "keyword.conditional": { bold: true },
  "keyword.repeat": { bold: true },
  "keyword.coroutine": { bold: true },
  "keyword.import": { bold: true },
  "keyword.export": { bold: true },

  function: { bold: true },
  "function.call": { bold: true },
  "function.method": { bold: true },
  "function.method.call": { bold: true },
  constructor: { bold: true },

  type: { bold: true },
  "type.definition": { bold: true, underline: true },
  module: { bold: true },
  class: { bold: true },
  namespace: { bold: true },

  "variable.parameter": { italic: true },
  parameter: { italic: true },

  "variable.builtin": { bold: true, underline: true },
  "type.builtin": { bold: true, underline: true },
  "function.builtin": { bold: true, underline: true },
  "module.builtin": { bold: true, underline: true },
  "constant.builtin": { bold: true, underline: true },
  "variable.super": { bold: true, underline: true },

  "string.escape": { underline: true },
  "string.regexp": { underline: true },
  "tag.attribute": { italic: true },
  tag: { bold: true },

  "markup.raw.inline": { underline: true },
  "markup.list": { bold: true },
  "diff.plus": { bold: true },
  "diff.minus": { strikethrough: true },
}

export function generateSyntax(
  theme: ResolvedThemeTokens,
  owner: NativeResourceOwner,
  options: { monochrome?: boolean } = {},
) {
  const step = 200
  const syntax = theme.syntax
  const markdown = theme.markdown
  const feedback = theme.text.feedback

  const rules = [
    rule(["default"], theme.text.base),
    rule(["prompt"], theme.hue.accent[step]),
    rule(["extmark.file"], feedback.warning.base, { bold: true }),
    rule(["extmark.agent"], theme.categorical[0][step], { bold: true }),
    rule(["extmark.skill"], (theme.categorical[1] ?? theme.categorical[0])[step], { bold: true }),
    rule(
      ["extmark.paste"],
      // The page color: dark in dark mode, light in light mode. A transparent page (the system theme) has no color of
      // its own to rely on: the terminal's background or text, whichever reads better on the terminal's yellow, or
      // black or white when neither reads well.
      theme.background.base.a === 1
        ? theme.background.base
        : readableOn(feedback.warning.base, [theme.background.base, theme.text.base]),
      {
        background: feedback.warning.base,
        bold: true,
      },
    ),
    rule(["comment", "comment.documentation"], syntax.comment, { italic: true }),
    rule(["string", "symbol", "character.special", "character"], syntax.string),
    rule(["number", "boolean", "constant", "float"], syntax.number),
    rule(["keyword.return", "keyword.conditional", "keyword.repeat", "keyword.coroutine"], syntax.keyword, {
      italic: true,
    }),
    rule(["keyword.type"], syntax.type, { bold: true, italic: true }),
    rule(["keyword.function", "function.method"], syntax.function),
    rule(["keyword"], syntax.keyword, { italic: true }),
    rule(["keyword.import", "string.escape", "string.regexp", "tag.attribute", "keyword.export"], syntax.keyword),
    rule(["operator", "keyword.operator", "punctuation.delimiter", "keyword.conditional.ternary"], syntax.operator),
    rule(
      ["variable", "variable.parameter", "function.method.call", "function.call", "property", "parameter", "field"],
      syntax.variable,
    ),
    rule(["variable.member", "function", "constructor"], syntax.function),
    rule(["type", "module", "class", "namespace"], syntax.type),
    rule(["type.definition"], syntax.type, { bold: true }),
    rule(["punctuation", "punctuation.bracket"], syntax.punctuation),
    rule(
      ["variable.builtin", "type.builtin", "function.builtin", "module.builtin", "constant.builtin", "variable.super"],
      feedback.error.base,
    ),
    rule(["keyword.directive", "keyword.modifier", "keyword.exception"], syntax.keyword, { italic: true }),
    rule(["punctuation.special", "tag.delimiter"], syntax.operator),
    rule(
      [
        "markup.heading",
        "markup.heading.2",
        "markup.heading.3",
        "markup.heading.4",
        "markup.heading.5",
        "markup.heading.6",
      ],
      markdown.heading,
      { bold: true },
    ),
    rule(["markup.heading.1"], markdown.heading, { bold: true, underline: true }),
    rule(["markup.bold", "markup.strong"], markdown.strong, { bold: true }),
    rule(["markup.italic"], markdown.emphasis, { italic: true }),
    rule(["markup.list"], markdown.listItem),
    rule(["markup.quote"], markdown.blockQuote, { italic: true }),
    rule(["markup.raw", "markup.raw.block"], markdown.code),
    rule(["markup.raw.inline"], markdown.code, { background: theme.background.base }),
    rule(["markup.link", "markup.link.url", "string.special", "string.special.url"], markdown.link, {
      underline: true,
    }),
    rule(["markup.link.label"], markdown.linkText, { underline: true }),
    rule(["label"], markdown.linkText),
    rule(["spell", "nospell"], theme.text.base),
    rule(["markup.underline"], theme.text.base, { underline: true }),
    rule(["comment.error"], feedback.error.base, { italic: true, bold: true }),
    rule(["comment.warning"], feedback.warning.base, { italic: true, bold: true }),
    rule(["comment.todo", "comment.note"], feedback.info.base, { italic: true, bold: true }),
    rule(["attribute", "annotation"], feedback.warning.base),
    rule(["tag"], feedback.error.base),
    rule(["markup.strikethrough", "markup.list.unchecked", "debug"], theme.text.muted),
    rule(["markup.list.checked"], feedback.success.base),
    rule(["diff.plus"], theme.diff.text.added, { background: theme.diff.background.added }),
    rule(["diff.minus"], theme.diff.text.removed, { background: theme.diff.background.removed }),
    rule(["diff.delta"], theme.diff.text.context, { background: theme.diff.background.context }),
    rule(["error"], feedback.error.base, { bold: true }),
    rule(["warning"], feedback.warning.base, { bold: true }),
    rule(["info"], feedback.info.base),
  ]
  if (!options.monochrome) return SyntaxStyle.fromTheme(rules, owner)
  // Split multi-scope rules so each scope can receive its own attributes.
  return SyntaxStyle.fromTheme(
    rules.flatMap((rule) =>
      rule.scope.map((scope) => ({
        scope: [scope],
        style: { ...rule.style, ...MONOCHROME_ATTRIBUTES[scope] },
      })),
    ),
    owner,
  )
}

// The candidate that reads best on the background, if it reaches 4.5:1; otherwise black or white, one of which always
// does. A transparent page still carries the terminal's background color, which is what shows through, so candidates
// are compared and drawn opaque.
function readableOn(background: RGBA, candidates: readonly RGBA[]) {
  const best = (colors: readonly RGBA[]) =>
    colors.reduce((best, color) => (contrast(color, background) > contrast(best, background) ? color : best))
  const chosen = best(candidates.map((color) => RGBA.fromValues(color.r, color.g, color.b, 1)))
  if (contrast(chosen, background) >= 4.5) return chosen
  return best([chosen, RGBA.fromInts(0, 0, 0), RGBA.fromInts(255, 255, 255)])
}

function rule(
  scope: string[],
  foreground: RGBA,
  style: Omit<ThemeTokenStyle["style"], "foreground"> = {},
): ThemeTokenStyle {
  return { scope, style: { foreground, ...style } }
}
