import { afterEach, expect, test } from "bun:test"
import { BorderCharArrays, BorderChars } from "@opentui/core"
import { asciiMode, glyph } from "../src/ui/glyphs"
import { BoxBorder, SplitBorder } from "../src/ui/border"
import { ASCII_SPINNER_FRAMES, SPINNER_FRAMES, spinnerFrames } from "../src/component/spinner-frames"

const original = process.env.OPENCODE_ASCII

afterEach(() => {
  if (original === undefined) delete process.env.OPENCODE_ASCII
  else process.env.OPENCODE_ASCII = original
  asciiMode()
})

test("glyph maps interface symbols to ASCII without touching unknown text", () => {
  process.env.OPENCODE_ASCII = "1"
  expect(glyph("↑↓←→")).toBe("^v<-->")
  expect(glyph("┆⌘✎✻▤⚙§")).toBe(":CETRGG")
  expect(glyph("◌±≡§¶")).toBe("?~=Gi")
  expect(glyph("Loading…")).toBe("Loading...")
  expect(glyph("a · b")).toBe("a - b")
  expect(glyph("café 漢字")).toBe("café 漢字")
})

test("glyph leaves strings unchanged when ASCII mode is off", () => {
  delete process.env.OPENCODE_ASCII
  expect(glyph("↑↓←→ · …")).toBe("↑↓←→ · …")
})

test("ASCII mode supplies ASCII borders and spinner frames", () => {
  process.env.OPENCODE_ASCII = "1"
  expect(BoxBorder.customBorderChars.topLeft).toBe("+")
  expect(BoxBorder.customBorderChars.horizontal).toBe("-")
  expect(SplitBorder.customBorderChars.vertical).toBe("|")
  expect(spinnerFrames()).toEqual(ASCII_SPINNER_FRAMES)
  expect(BorderChars.rounded.topLeft).toBe("+")
  expect(String.fromCodePoint(BorderCharArrays.rounded[0]!)).toBe("+")
})

test("normal mode restores the original borders and spinner", () => {
  delete process.env.OPENCODE_ASCII
  expect(BoxBorder.customBorderChars.topLeft).toBe("┌")
  expect(SplitBorder.customBorderChars.vertical).toBe("┃")
  expect(spinnerFrames()).toEqual(SPINNER_FRAMES)
  expect(BorderChars.rounded.topLeft).toBe("╭")
  expect(String.fromCodePoint(BorderCharArrays.rounded[0]!)).toBe("╭")
})