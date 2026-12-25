const root = process.env.OPENCODE_OPENTUI_ROOT
if (!root) {
  console.error("OPENCODE_OPENTUI_ROOT is required")
  process.exit(1)
}

const { resolveNativeLibraryPath } = await import(`${root}/packages/core/src/platform/runtime-assets.bun.ts`)

console.log("core  ", import.meta.resolve("@opentui/core"))
console.log("solid ", import.meta.resolve("@opentui/solid"))
console.log("keymap", import.meta.resolve("@opentui/keymap/solid"))
console.log("native", await resolveNativeLibraryPath())
