import { asciiMode } from "./glyphs"

export const EmptyBorder = {
  topLeft: "",
  bottomLeft: "",
  vertical: "",
  topRight: "",
  bottomRight: "",
  horizontal: " ",
  bottomT: "",
  topT: "",
  cross: "",
  leftT: "",
  rightT: "",
}

const split = {
  unicode: { vertical: "┃" },
  ascii: { vertical: "|" },
}

const box = {
  unicode: {
    topLeft: "┌",
    topRight: "┐",
    bottomLeft: "└",
    bottomRight: "┘",
    vertical: "│",
    horizontal: "─",
  },
  ascii: {
    topLeft: "+",
    topRight: "+",
    bottomLeft: "+",
    bottomRight: "+",
    vertical: "|",
    horizontal: "-",
  },
}

export const SplitBorder = {
  border: ["left" as const, "right" as const],
  get customBorderChars() {
    return { ...EmptyBorder, ...(asciiMode() ? split.ascii : split.unicode) }
  },
}

export const BoxBorder = {
  border: ["top" as const, "bottom" as const, "left" as const, "right" as const],
  get customBorderChars() {
    return { ...EmptyBorder, ...(asciiMode() ? box.ascii : box.unicode) }
  },
}