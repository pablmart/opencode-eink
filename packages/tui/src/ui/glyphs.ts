import { BorderCharArrays, BorderChars, BoxRenderable, borderCharsToArray, type BorderCharacters } from "@opentui/core"

// Interface glyphs can be forced to ASCII for terminals without UTF-8 support.
// This is intentionally limited to UI chrome; message, tool, and code content must
// keep its original text.
const replacements: Record<string, string> = {
  "…": "...",
  "·": "-",
  "•": "*",
  "▪": "*",
  "●": "*",
  "○": "o",
  "◉": "*",
  "◎": "o",
  "⊙": "o",
  "◍": "o",
  "◔": "o",
  "◈": "*",
  "⦿": "o",
  "⋯": "...",
  "◜": "|",
  "◝": "/",
  "◞": "-",
  "◟": "\\",
  "◴": "|",
  "◷": "/",
  "◶": "-",
  "◵": "\\",
  "◇": "*",
  "◆": "*",
  "⬥": "*",
  "⬩": "*",
  "⬪": "*",
  "■": "#",
  "⬝": "-",
  "⬖": "#",
  "✱": "*",
  "✻": "T",
  "✎": "E",
  "▤": "R",
  "⚙": "G",
  "§": "G",
  "¶": "i",
  "◌": "?",
  "±": "~",
  "≡": "=",
  "⌘": "C",
  "→": "->",
  "←": "<-",
  "↑": "^",
  "↓": "v",
  "↳": ">",
  "›": ">",
  "‹": "<",
  "▸": ">",
  "▾": "v",
  "▶": ">",
  "▼": "v",
  "△": "!",
  "⚠": "!",
  "✓": "x",
  "✔": "x",
  "✗": "!",
  "✖": "!",
  "✕": "x",
  "×": "x",
  "−": "-",
  "–": "-",
  "—": "--",
  "━": "-",
  "─": "-",
  "│": "|",
  "┃": "|",
  "┆": ":",
  "╹": "+",
  "▀": "#",
  "▄": "#",
  "█": "#",
  "▌": "|",
  "├": "+",
  "└": "+",
  "┌": "+",
  "┐": "+",
  "┘": "+",
  "⌕": "/",
  "⎇": "Y",
  "↻": "@",
  "⟳": "@",
  "⤢": "#",
  "⠿": "#",
  "♪": "?",
  "⏸": "||",
  "⇆": "Tab",
  "↵": "Enter",
  "⇧": "Shift",
  "“": '"',
  "”": '"',
  "‘": "'",
  "’": "'",
}

const asciiBorder: BorderCharacters = {
  topLeft: "+",
  topRight: "+",
  bottomLeft: "+",
  bottomRight: "+",
  horizontal: "-",
  vertical: "|",
  topT: "+",
  bottomT: "+",
  leftT: "+",
  rightT: "+",
  cross: "+",
}

const borderStyles = Object.keys(BorderChars) as (keyof typeof BorderChars)[]
const originalBorders = borderStyles.map((style) => ({ ...BorderChars[style] }))
const originalArrays = borderStyles.map((style) => BorderCharArrays[style].slice())
let borderState: boolean | undefined

function syncBorders(ascii: boolean) {
  borderStyles.forEach((style, index) => {
    Object.assign(BorderChars[style], ascii ? asciiBorder : originalBorders[index])
    BorderCharArrays[style].set(ascii ? borderCharsToArray(asciiBorder) : originalArrays[index]!)
  })
}

let boxPatched = false

function mapBorder(chars: BorderCharacters): BorderCharacters {
  return {
    topLeft: glyph(chars.topLeft),
    topRight: glyph(chars.topRight),
    bottomLeft: glyph(chars.bottomLeft),
    bottomRight: glyph(chars.bottomRight),
    horizontal: glyph(chars.horizontal),
    vertical: glyph(chars.vertical),
    topT: glyph(chars.topT),
    bottomT: glyph(chars.bottomT),
    leftT: glyph(chars.leftT),
    rightT: glyph(chars.rightT),
    cross: glyph(chars.cross),
  }
}

function patchBoxBorders() {
  if (boxPatched) return
  boxPatched = true
  const proto = BoxRenderable.prototype as any
  const apply = (box: any) => {
    if (!asciiMode()) return
    const border = box._border
    const hasBorder = border === true || (Array.isArray(border) && border.length > 0)
    if (!hasBorder) return
    const chars = box._customBorderCharsObj ? mapBorder(box._customBorderCharsObj) : asciiBorder
    box.setNativeBoxDetails({ customBorderChars: borderCharsToArray(chars) })
  }
  const paint = proto.setNativeScenePaint
  proto.setNativeScenePaint = function (value?: unknown) {
    paint.call(this, value)
    apply(this)
  }
  const border = Object.getOwnPropertyDescriptor(proto, "border")
  if (border?.get && border.set) {
    Object.defineProperty(proto, "border", {
      configurable: true,
      get: border.get,
      set(value) {
        border.set!.call(this, value)
        apply(this)
      },
    })
  }
  const style = Object.getOwnPropertyDescriptor(proto, "borderStyle")
  if (style?.get && style.set) {
    Object.defineProperty(proto, "borderStyle", {
      configurable: true,
      get: style.get,
      set(value) {
        style.set!.call(this, value)
        apply(this)
      },
    })
  }
  const custom = Object.getOwnPropertyDescriptor(proto, "customBorderChars")
  if (custom?.get && custom.set) {
    Object.defineProperty(proto, "customBorderChars", {
      configurable: true,
      get: custom.get,
      set(value) {
        custom.set!.call(this, value)
        apply(this)
      },
    })
  }
}

export function asciiMode() {
  const value = process.env.OPENCODE_ASCII?.toLowerCase()
  const enabled = value === "1" || value === "true" || value === "yes" || value === "on"
  if (borderState !== enabled) {
    borderState = enabled
    syncBorders(enabled)
  }
  if (enabled) patchBoxBorders()
  return enabled
}

/** Replace known interface glyphs in a UI-owned string. Unknown characters are preserved. */
export function glyph(value: string): string {
  if (!asciiMode()) return value
  let result = ""
  for (const char of value) {
    const replacement = replacements[char]
    if (replacement !== undefined) {
      result += replacement
      continue
    }
    const point = char.codePointAt(0)!
    if (point >= 0x2580 && point <= 0x259f) result += "#"
    else if (point >= 0x2800 && point <= 0x28ff) result += "*"
    else if (point >= 0x25a0 && point <= 0x25ff) result += "#"
    else result += char
  }
  return result
}

/** Borderless Markdown table layout for ASCII-only terminals. */
export const asciiTableOptions = { style: "columns" as const, widthMode: "content" as const, borders: false }
