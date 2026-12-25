# OpenCode E-Ink / Foot UI Fork

This fork carries a monochrome, low-redraw TUI layout intended for a Foot terminal on an e-ink display. The changes are deliberately opt-in: the normal OpenCode appearance and behavior must remain unchanged unless the box layout is selected.

## Activation

The layout is active only when the TUI config has:

```json
{
  "prompt": { "border": "box" },
  "tabs": { "border": "box" }
}
```

The `opencode-eink` launcher sets `OPENCODE_EINK_ROOT` and delegates to `opencode` from `PATH`. In the EnMaaS setup, the personal `.local/bin/opencode` wrapper supplies the XDG defaults, reads `eink/tui.json`, and loads the explicit black-on-white theme from `eink/themes/eink.json` through `OPENCODE_TUI_THEME_FILE`. If `opencode` is vanilla, it ignores the marker and runs normally.

`opencode-eink` does not inspect `TERM`. The chain is `opencode-eink -> opencode`; the personal EnMaaS wrapper is intentionally not part of this repository. The launcher preserves the caller's working directory and connects to the official background service so official sessions remain visible.

## Repository-provided runtime assets

| Path                     | Purpose                                                            |
| ------------------------ | ------------------------------------------------------------------ |
| `eink/bin/opencode-eink` | Explicit e-ink launcher; resolves the checkout through its symlink |
| `eink/tui.json`          | TUI config formerly kept as `foot.json`                            |
| `eink/themes/eink.json`  | Strict monochrome theme; no gray shades                            |

Install `eink/bin/opencode-eink` on `PATH`, normally as a symlink. It resolves the checkout from its own path and delegates to `opencode`. The EnMaaS `opencode` wrapper reads the config and theme directly from the checkout; the theme is not copied into the user's config directory.

## What changed

### 1. Configuration surface

`packages/tui/src/config/index.tsx`

- Added `prompt.border: "none" | "box"`.
- Added `tabs.border: "none" | "box"`.
- Added both fields to `Resolved` and `resolve()` with `"none"` defaults.
- Added `useConfigOptional()` for leaf renderers that are also mounted without a `ConfigProvider` (notably standalone `InlineToolRow` tests). It returns the context value or `undefined`; normal `useConfig()` still throws when the provider is missing.

`packages/tui/test/config-v2.test.tsx` covers the new schema values.

### Explicit theme file

`packages/tui/src/theme/discovery.ts`

- `discoverThemes()` accepts explicit theme files in addition to config directories. Explicit files are loaded last, so they override a directory theme with the same name.

`packages/tui/src/context/theme.tsx`

- Reads `OPENCODE_TUI_THEME_FILE` and passes it to theme discovery. The EnMaaS `opencode` wrapper uses this to load `eink/themes/eink.json` directly from the checkout without copying it into user config.

`packages/tui/test/theme.test.ts` covers explicit-file precedence.

### 2. Boxed prompt input

`packages/tui/src/component/prompt/index.tsx`

- `PromptProps` gained `borderTop` and `borderRight` slots for content embedded in the border.
- In box mode the prompt uses `borderStyle="rounded"` and no square `customBorderChars`; non-box mode keeps the original left-only prompt border.
- The old standalone metadata row is removed in box mode. `PromptMetadataRow` is rendered into the bottom border, centered between the rounded corners.
- The background-tool hint is rendered into the top border instead of consuming transcript rows.
- `Jump to latest` is rendered into the bottom-right border instead of a dedicated row.
- Border overlays are children of the bordered box with `position="absolute"`, `left={0}`, `right={0}`, and `top={-1}` or `bottom={-1}`. The negative offset places them on the border line itself.
- Overlay backgrounds use `theme.background.base` so the border rule is masked behind text, not drawn through it.

`packages/tui/src/component/prompt/metadata.tsx`

- Added `grow?: boolean` so the border-embedded row can hug its content.
- Added `fitContent?: boolean` so the row sizes from the terminal width instead of its own shrink-to-fit measurement. Without this, the model name truncated to `rits/Ama…`.

### 3. One-line session tabs

`packages/tui/src/component/session-tabs.tsx`

- Box mode is now one row, not three.
- `tabBorder()` keeps only `left`/`right` sides: the first tab has both, subsequent tabs have the right separator.
- Removed the top/bottom border T-junctions and the now-unused `BoxBorder.withoutLeft`.
- Tab strip and tab heights are always `1`.
- `tabAttributes()` adds `TextAttributes.UNDERLINE` to tab numbers/titles in box mode, separating the strip from the transcript without a bottom rule.
- The trailing `+` is underlined in box mode and remains on the same row.

### 4. Dense transcript and Markdown

`packages/tui/src/routes/session/index.tsx`

- In box mode, `SessionRowView` uses `marginTop={0}` for all rows, removing blank rows between assistant text, tool summaries, and the Build footer.
- `UserMessage` drops its vertical padding in box mode.
- Assistant footer metadata is indented to the tool gutter.
- Tool/system rows use a two-column deeper gutter in box mode:
  - `InlineToolRow`
  - `SessionNoticeMessageV2` (`↳ Shell finished`)
  - `SessionSwitchMessageV2` (`↳ Moved to`, agent/model switches)
  - `GenericTool` expanded details
  - `Read` loaded-file lines
  - `Execute` output
  - `BlockTool` (expanded shell/edit/write blocks)
- `BackgroundToolHint` moved out of the transcript and into the prompt's top border in box mode. In non-box mode it keeps its original transcript placement.
- The old `Jump to latest` row is removed in box mode and rendered through `Prompt`'s `borderRight` slot. When the prompt is not the active surface, a zero-height-if-empty fallback row preserves the behavior without wasting a line.
- `promptActive`, `jumpInPrompt`, and `hintInPrompt` decide whether the prompt can host these border accessories.

`packages/tui/src/routes/session/message-parts.tsx`

- `TextPart` uses `useConfigOptional()` so standalone rendering does not require a config provider.
- Box mode prefixes top-level Markdown paragraphs with a non-selectable `¶ ` gutter. The paragraph body is wrapped in a horizontal `BoxRenderable` so wrapped lines align after the marker.
- Box mode sets the Markdown renderable's row gap to `0`; non-box mode restores `1`. `MarkdownRenderable` hard-codes `this.setGap(Gutter.Row, 1)` in its constructor, so the code calls the protected method through a typed runtime assertion:

  ```ts
  ;(node as unknown as { setGap(gutter: Gutter, gap: number): void }).setGap(Gutter.Row, gap)
  ```

- `renderBlock` composes `plugins.markdown()` first, then falls back to the paragraph wrapper only for top-level paragraphs. Non-box mode returns the plugin/default render path unchanged.
- `indentSections()` adds two columns to top-level blocks following a Markdown heading. It tracks original margins in a `WeakMap` so custom/plugin margins are restored when box mode turns off.
- Section indentation is reapplied from a chained `onLifecyclePass`, because Markdown blocks are created and rebuilt while streaming. The hook is installed once per renderable with a `WeakSet`.
- `InlineToolRow` uses `paddingLeft={5}` in box mode and `3` otherwise.

### 5. Dialogs

`packages/tui/src/ui/dialog.tsx`

- In box mode the full-screen backdrop has no background fill, removing the gray dimming and its e-ink redraw cost.
- The dialog panel gets `border`, `borderStyle="rounded"`, and `borderColor={theme.border.base}`.
- Non-box mode keeps the original `RGBA.fromInts(0, 0, 0, 150)` backdrop and no border.

## File map for conflict resolution

| File                                                | What to preserve                                                                  |
| --------------------------------------------------- | --------------------------------------------------------------------------------- |
| `packages/tui/src/config/index.tsx`                 | `prompt.border`, `tabs.border`, `useConfigOptional`                               |
| `packages/tui/src/theme/discovery.ts`               | Explicit theme-file loading after directory discovery                             |
| `packages/tui/src/context/theme.tsx`                | `OPENCODE_TUI_THEME_FILE` support                                                 |
| `packages/tui/src/ui/border.ts`                     | `BoxBorder` custom chars; `withoutLeft` was removed                               |
| `packages/tui/src/component/prompt/index.tsx`       | Rounded box, `borderTop`/`borderRight`, border overlays, metadata placement       |
| `packages/tui/src/component/prompt/metadata.tsx`    | `grow`, `fitContent`                                                              |
| `packages/tui/src/component/session-tabs.tsx`       | One-line vertical-only tabs, underline attributes, plus on same row               |
| `packages/tui/src/routes/session/index.tsx`         | Compact rows, tool/notice indentation, border accessories, conditional jump row   |
| `packages/tui/src/routes/session/message-parts.tsx` | Pilcrow paragraphs, zero row gap, section indent, lifecycle hook, tool-row indent |
| `packages/tui/src/ui/dialog.tsx`                    | Transparent backdrop and rounded border in box mode                               |
| `packages/tui/test/config-v2.test.tsx`              | Schema coverage                                                                   |
| `packages/tui/test/theme.test.ts`                   | Explicit theme-file precedence                                                    |
| `eink/bin/opencode-eink`                            | Explicit repository-relative e-ink launcher                                       |
| `eink/tui.json`                                     | Boxed prompt/tabs and monochrome theme selection                                  |
| `eink/themes/eink.json`                             | Strict monochrome theme                                                           |

## Rebase procedure

1. Sync the fork with upstream `dev` and rebase this branch onto it. The default branch is `dev`; upstream is `anomalyco/opencode`.
2. Resolve conflicts by behavior, not by blindly taking either side. Use the file map above and the current source as the reference implementation.
3. Pay special attention to:
   - `MarkdownRenderable` internals. If OpenTUI changes its constructor gap or `renderBlock` API, re-establish zero row gap and the paragraph wrapper.
   - Prompt/dialog structure. Border overlays depend on being inside the bordered box and on the `top={-1}` / `bottom={-1}` offsets.
   - Config schema shape. Keep `prompt.border` and `tabs.border` as `"none" | "box"` with `"none"` defaults.
   - Theme discovery. Keep explicit `OPENCODE_TUI_THEME_FILE` loading after directory discovery so the checkout's monochrome theme wins without a user-config copy.
   - `InlineToolRow` and other tool rows being rendered outside a `ConfigProvider` in tests; keep `useConfigOptional()` or an equivalent fallback.
   - Session row margin logic. Box mode should not reintroduce blank rows between assistant parts, tool groups, the Build footer, or the prompt.
4. Re-run the checks below and visually inspect a Foot session.

## Verification

From `packages/tui`:

```sh
bun run typecheck:tsc
bun test test/config-v2.test.tsx \
  test/component/session-tabs-status.test.tsx \
  test/component/session-tabs-rail.test.tsx \
  test/component/session-tabs-mouse.test.tsx \
  test/component/session-tabs-marquee.test.tsx \
  test/component/session-tabs-fade.test.ts \
  test/prompt-*.tsx \
  test/startup-prompt.test.tsx \
  test/session-home.test.tsx \
  test/session-timeline.test.tsx \
  test/session-group-navigation.test.tsx \
  test/session-history-reveal.test.tsx \
  test/session-history-interactions.test.tsx \
  test/session-find.test.tsx \
  test/cli/tui/inline-tool-wrap-snapshot.test.tsx \
  test/completion-notices.test.tsx \
  test/session-shell-output.test.tsx \
  test/session-shell-stopped.test.tsx \
  test/plugin-markdown.test.tsx \
  test/cli/tui/markdown-table-border.test.tsx \
  test/cli/tui/reasoning-body.test.tsx \
  test/app-lifecycle.test.tsx \
  test/theme.test.ts \
  test/component/dialog-*.test.tsx
```

`bun typecheck` may fail with the installed Bun because it lacks `bun check`; `bun run typecheck:tsc` is the reliable check.

Visual smoke test:

```sh
opencode-eink -s <session-id>
```

Check:

- Tabs are one line with `│` separators and underlined titles; `+` is on that row.
- Prompt has rounded corners; metadata is in the bottom border; the background hint is in the top border; `Jump to latest ↓` appears in the bottom-right border when scrolled up.
- No blank row appears between the transcript and prompt when the jump control is absent.
- Markdown paragraphs use `¶` and no blank rows; section bodies are indented under bold headings.
- Tool/command rows are indented relative to prose.
- Ctrl+P / `/models` dialogs have rounded borders and no dimmed backdrop.

## Installation outside the repository

Put `eink/bin/opencode-eink` on `PATH`, normally with a symlink. It resolves the checkout through that symlink and delegates to `opencode`.

The `opencode` command is intentionally external to this repository. In the EnMaaS setup it is a personal `.local/bin/opencode` wrapper that:

- Preserves `XDG_CONFIG_HOME` and `XDG_DATA_HOME` from the parent environment, supplying the EnMaaS roots only when they are unset.
- Recognizes `OPENCODE_EINK_ROOT` and runs the fork with the repository's config and theme.
- Otherwise executes the installed OpenCode binary.

On other systems, `opencode` can be vanilla; it ignores `OPENCODE_EINK_ROOT`. No user-specific absolute paths are stored in the repository.

The EnMaaS wrapper uses the official OpenCode background service and existing runtime config/data roots. Those roots contain user state, not source files. It exports `OPENCODE_TUI_CHANNEL=latest` and runs the checkout with Bun 1.4.4; Bun 1.3.13 buffered gzipped SSE until heartbeat, causing reconnects.

Keep an explicit white background in the theme; transparent backgrounds render as black in this setup. The launcher must not `cd` or print debug banners: preserving the caller's cwd is required for project/session resolution.

## Porting baseline

The initial port was applied to upstream `a5b37ce002` from a separate working tree at `ad33a19edc`. The affected files were identical between those commits, so the patch applied without conflicts. Future rebases should use the file map above rather than assuming the patch will apply cleanly.
