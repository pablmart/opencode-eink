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

The `opencode-eink` launcher sets `OPENCODE_EINK_ROOT` and delegates to `opencode` from `PATH`. In the EnMaaS setup, the personal `.local/bin/opencode` wrapper supplies the XDG defaults, reads `eink/tui.json`, and loads the explicit monochrome theme from `eink/themes/eink.json` through `OPENCODE_TUI_THEME_FILE`. If `opencode` is vanilla, it ignores the marker and runs normally.

`opencode-eink` does not inspect `TERM`. The chain is `opencode-eink -> opencode`; the personal EnMaaS wrapper is intentionally not part of this repository. The launcher preserves the caller's working directory and connects to the official background service so official sessions remain visible.

The personal wrapper also loads a local OpenTUI checkout when `OPENCODE_OPENTUI_ROOT` points at one. It renders `eink/tsconfig.opentui.json` with that path and the checkout path, passes it through Bun's `--tsconfig-override`, and preloads the local `@opentui/solid`. This is needed because Bun's runtime plugin API does not alias imports made by the entry module. The template also pins `solid-js` and `solid-js/store` to this checkout's copy so OpenTUI and OpenCode share one Solid instance. Without a local OpenTUI checkout, the wrapper falls back to the installed Bun-store packages; the soft-hyphen rendering behavior below requires the patched checkout.

## Repository-provided runtime assets

| Path                     | Purpose                                                            |
| ------------------------ | ------------------------------------------------------------------ |
| `eink/bin/opencode-eink` | Explicit e-ink launcher; resolves the checkout through its symlink |
| `eink/tui.json`          | TUI config formerly kept as `foot.json`                            |
| `eink/themes/eink.json`  | Strict monochrome light/dark theme; no gray shades                 |
| `eink/tsconfig.opentui.json` | Runtime path-alias template for a local OpenTUI checkout       |
| `eink/bin/opencode-eink-tsconfig` | Renders the path-alias template for a given checkout      |
| `eink/verify-opentui.ts` | Prints resolved OpenTUI package and native-library paths         |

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
- Box mode removes the prompt's inner horizontal padding, so the input text spans from border to border (`│text│`). Non-box mode keeps the responsive one/two-column inner padding.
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
- Box mode uses a one-column transcript gutter: the session container drops its left padding, non-user rows keep a one-column row margin, and the prompt puts its `╭` border in the first terminal column. `TextPart` and `CompactionBody` drop their extra left padding in box mode, so paragraph text and summary list items start after exactly one space, immediately beside the input border. Non-box mode keeps the original container and content padding.
- `CompactionBody` also drops its top padding and uses a zero Markdown row gap in box mode, so summary headings have no blank rows above or below them. Non-box mode keeps the original gap and padding.
- `UserMessage` drops its vertical padding in box mode and replaces the left `┃` border with an email-style `> ` prefix on every row, including wrapped lines. Non-box mode keeps the original border and padding.
- Assistant footer metadata is indented to the tool gutter.
- Tool/system rows use a compact three-column inner gutter in box mode (four columns total including the row margin):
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
- Box mode leaves top-level Markdown paragraphs flush at the transcript margin; no pilcrow or wrapper gutter is added.
- Box mode sets the Markdown renderable's row gap to `0`; non-box mode restores `1`. `MarkdownRenderable` hard-codes `this.setGap(Gutter.Row, 1)` in its constructor, so the code calls the protected method through a typed runtime assertion:

  ```ts
  ;(node as unknown as { setGap(gutter: Gutter, gap: number): void }).setGap(Gutter.Row, gap)
  ```

- `renderBlock` composes `plugins.markdown()` first, then falls back to the paragraph wrapper only for top-level paragraphs. Non-box mode returns the plugin/default render path unchanged.
- `indentSections()` keeps lists at a one-column inset after a Markdown heading while other body blocks stay flush. It tracks original margins in a `WeakMap` so custom/plugin margins are restored when box mode turns off.
- Section indentation is reapplied from a chained `onLifecyclePass`, because Markdown blocks are created and rebuilt while streaming. The hook is installed once per renderable with a `WeakSet`.
- `InlineToolRow` uses `paddingLeft={3}` in box mode and `3` otherwise; the dotted rail carries the hierarchy, so expanded content no longer needs the deeper five-column inset.

### 5. Inline activity counters

`packages/tui/src/routes/session/activity-summary.ts`

- Counts six categories: commands, edits, thoughts, reads, generic tools, and instruction files.
- Keeps the verbose `label` for standalone rows and adds a `compact` form for inline use:

  | Category    | Symbol |
  | ----------- | ------ |
  | command     | `$`    |
  | edit        | `±`    |
  | thought     | `◌`    |
  | read        | `≡`    |
  | tool        | `§`    |
  | instruction | `¶`    |

`packages/tui/src/routes/session/index.tsx` and `group-view.tsx`

- In box mode, a finished activity group immediately after a text part passes its compact summary to that `TextPart`. A group at the very start of an assistant turn instead attaches to the preceding user prompt or expanded compaction summary, so the initial thought/tool row does not consume a line of its own. Non-box mode keeps the original standalone activity row.
- Compaction is limited to past paragraphs: the text's assistant message must have `time.completed`, and the activity group must be closed by a later row. While the current message or activity group is still open, the status row stays in place, so new LLM output cannot make the paragraph jump between compact and expanded layouts.
- Inline counters are prefixed with `+` (or `−` while expanded) so they read as an expandable control. The whole counter span is one click target.
- `ActivityGroup` hides its own summary row only when the group is closed, collapsed, and the text part or user prompt confirms it can render the counters inline. Expanding brings back the verbose summary (`2 commands, 1 thought, …`) as the first row above the details. Active or still-open groups, empty summaries, non-paragraph endings, and expanded details keep the normal row, so a post-prompt summary cannot flicker while commands are still arriving.
- The optional `activityInline` / `setActivityInline` render-context flags coordinate assistant text and activity rows so a failed inline attempt cannot make the summary disappear. A user prompt always renders its suffix inline, so its group uses the direct handoff without a render-time registration round trip.
- User prompts trim trailing blank lines only when an inline suffix is present, so the counters land on the last visible line rather than after the prompt's trailing newlines. The raw prompt is unchanged in non-box mode or while the active status row is shown.
- Compaction summaries use the same suffix machinery in `CompactionBody`. Paragraph, heading, list, and quote endings can host the counters; folded summaries keep the standalone activity row until opened. This covers summaries that end in a bullet list, as the generated handoff summaries do.
- In box mode, expanded activity details get a dotted `┆` left rail with no corner glyph and no extra blank row above the details. The rail sits one column left of the summary, and clicking anywhere on it collapses the group, so a long tool/thought expansion does not require scrolling back to its summary. With the rail carrying the hierarchy, the tool/thought gutter is reduced from five to three columns, while nested reasoning/tool indentation keeps its meaning. Shell command blocks drop their extra border and padding in box mode so the command starts immediately after the rail (`┆$ command`); borderless blocks use `border={[]}` rather than `undefined`, which OpenTUI would render as a full box. Non-box mode keeps the original expanded layout.

`packages/tui/src/routes/session/message-parts.tsx`

- `TextPart` appends an invisible marker to the final paragraph and replaces it through `inlineHook` with the muted compact counters. Because the counters are spans in the paragraph, they wrap naturally with the text. Counter groups have one leading space and no spaces between individual counters (for example, ` +2$1±1◌`).
- The marker is added to the inline-hook filter before Find/session-link composition, and the suffix hook wraps the existing hooks.
- `FindText` renders user-prompt suffixes as a final muted span. Its click handler resolves the hit with `renderer.nativeScene.textByteAt()` and compares UTF-8 byte ranges, so counters remain clickable after wrapping and with non-ASCII prompts. Clicks stop before the prompt's message-dialog handler.
- Clicking the counters toggles the same activity group disclosure. `packages/tui/src/ui/session-link.ts` now ignores non-session targets so these clicks are not treated as session links.

### 6. Dialogs

`packages/tui/src/ui/dialog.tsx`

- In box mode the full-screen backdrop has no background fill, removing the gray dimming and its e-ink redraw cost.
- The dialog panel gets `border`, `borderStyle="rounded"`, and `borderColor={theme.border.base}`.
- Non-box mode keeps the original `RGBA.fromInts(0, 0, 0, 150)` backdrop and no border.

### 7. Compact footer

`packages/tui/src/routes/session/index.tsx` (`AssistantFooter`)

- In box mode the footer is abbreviated and prefixed by a single `·` separator: agent initial, last model-path segment, duration without spaces, and `t/s` (for example `·B·Ergo·3m15s·265.3t/s`). There is no space, opening bracket, or closing bracket.
- When the final text paragraph directly precedes the footer row, the compact footer is appended to that paragraph through the same inline-suffix machinery as activity counters, and the separate footer row is suppressed. A list whose final item ends in a paragraph can also host the suffix; a list ending in code cannot. If the suffix does not fit on the last line, it wraps with the paragraph rather than creating a footer row.
- If a tool/activity row intervenes, or the final block cannot host the suffix, the compact footer stays right-aligned on its own row. Non-box mode keeps the original left-aligned `Build · provider/model · 3m 15s · 265.3 tok/s` footer.

### 8. ASCII-only terminal mode

`packages/tui/src/ui/glyphs.ts`

- `OPENCODE_ASCII=1` (also `true`, `yes`, or `on`) replaces interface chrome with ASCII while leaving user messages, assistant prose, tool output, and code content untouched.
- Arrows become `^ v < >` (or `<-`/`->` inside labels), `…` becomes `...`, `·` becomes `-`, the activity symbols `$ ± ◌ ≡ § ¶` become `$ ~ ? = G i`, and the dotted `┆` rail becomes `:`. Spinners use `| / - \`, and box borders use `+`, `-`, and `|`.
- Border conversion covers OpenTUI's native box styles as well as custom border characters, so prompts, dialogs, tabs, and tables stay ASCII. The logo and Go artwork use ASCII fallbacks or are hidden. Mini's existing `mini.mono` path is also enabled by the environment variable.
- The setting is read at startup; normal UTF-8 rendering is unchanged when the variable is unset.

### 8. Strict monochrome rendering

`packages/tui/src/context/theme.tsx`

- `useEinkTheme()` / `isEinkTheme()` identify the active `eink` theme without changing the normal themes.
- Thought headers and grouped thought summaries keep their warning color opaque in e-ink mode. Other themes keep the original 60% alpha fade.
- `TextAttributes.DIM` is removed from the session footer, tabs, sidebar, diff viewer, and debug token rows in e-ink mode. The attribute is a terminal-level fade and renders gray even when the theme foreground is black.
- E-ink tint paths keep the base color instead of blending black and white. Prompt metadata fades and spinner trails are opaque, as are reconnect/sidebar overlays. Session-tab and diff-tree tint helpers preserve foreground/background colors without gray blends.
- `eink/tui.json` disables animations, which also prevents shader-based tab/title pulses from producing intermediate gray frames.
- `eink/themes/eink.json` defines light (black on white) and dark (white on black) variants. `eink/tui.json` uses `theme.mode: "system"`, so the terminal's light/dark mode selects the variant.

`packages/tui/test/cli/tui/session-inline-activity.test.tsx` verifies that direct and grouped `Thought` spans are black with no DIM attribute.

### 9. Hyphenation

`packages/tui/src/util/prose-hyphenation.ts`, `packages/tui/src/routes/session/message-parts.tsx`

- `session.hyphenation` is opt-in and defaults to `false`; `eink/tui.json` enables it for the e-ink setup.
- `hyphen/en` inserts soft hyphens into rendered assistant-prose spans. The source text (`part.text`), Markdown parsing, exports, and model context are not modified.
- Hyphenation runs after Find/link hooks and before suffix replacement. Code spans, links, math, table cells, and the invisible suffix marker are skipped.
- The OpenTUI patch makes U+00AD zero-width in normal text. A virtual line that actually ends at a soft hyphen reserves one cell only when that cell fits, and the renderer draws `-` there. Lines that do not wrap at a soft hyphen are not narrowed, including other lines in the same buffer. Selection/copy still sees the original text.
- `packages/tui/src/clipboard.ts` strips soft hyphens from copied text so clipboard contents match the original words.
- A bounded cache avoids re-hyphenating repeated spans during streaming and redraws.

## File map for conflict resolution

| File                                                         | What to preserve                                                                   |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `packages/tui/src/config/index.tsx`                          | `prompt.border`, `tabs.border`, `session.hyphenation`, `useConfigOptional`         |
| `packages/tui/src/theme/discovery.ts`                        | Explicit theme-file loading after directory discovery                              |
| `packages/tui/src/context/theme.tsx`                         | `OPENCODE_TUI_THEME_FILE` support, e-ink theme detection for monochrome rendering  |
| `packages/tui/src/ui/border.ts`                              | `BoxBorder` custom chars; `withoutLeft` was removed                                |
| `packages/tui/src/ui/glyphs.ts`                              | `OPENCODE_ASCII` detection, glyph mapping, ASCII borders and spinner frames        |
| `packages/tui/src/component/prompt/index.tsx`                | Rounded box, `borderTop`/`borderRight`, border overlays, metadata placement        |
| `packages/tui/src/component/prompt/metadata.tsx`             | `grow`, `fitContent`                                                               |
| `packages/tui/src/component/session-tabs.tsx`                | One-line vertical-only tabs, underline attributes, plus on same row                |
| `packages/tui/src/routes/session/index.tsx`                  | Compact rows, inline activity/footer handoff (including compaction summaries), compact footer, border accessories |
| `packages/tui/src/routes/session/activity-summary.ts`        | Six counter categories and compact symbol labels                                   |
| `packages/tui/src/routes/session/group-view.tsx`             | Inline activity summary suppression, shared disclosure, dotted collapse rail, opaque e-ink thought summaries |
| `packages/tui/src/routes/session/message-parts.tsx`          | Flush paragraphs, zero row gap, list section inset, inline counters, tool-row indent, prose hyphenation, opaque e-ink thought headers |
| `packages/tui/src/util/prose-hyphenation.ts`                  | Cached English soft-hyphen insertion for rendered prose                            |
| `packages/tui/src/clipboard.ts`                               | Strips soft hyphens from copied text                                               |
| `packages/tui/src/routes/session/find-view.tsx`               | User-prompt inline suffix rendering and UTF-8-safe counter click targets            |
| `packages/tui/src/routes/session/render-context.tsx`         | Optional `activityInline` coordination flags                                       |
| `packages/tui/src/ui/session-link.ts`                        | Ignore non-session inline targets                                                  |
| `packages/tui/src/ui/dialog.tsx`                             | Transparent backdrop and rounded border in box mode                                |
| `packages/tui/test/config-v2.test.tsx`                       | Schema coverage                                                                    |
| `packages/tui/test/theme.test.ts`                            | Explicit theme-file precedence                                                     |
| `packages/tui/test/cli/tui/session-verbosity.test.ts`        | Activity category and compact-symbol coverage                                      |
| `packages/tui/test/cli/tui/session-inline-activity.test.tsx` | Inline placement, active-state gating, compact footer, click-to-expand coverage    |
| `eink/bin/opencode-eink`                                     | Explicit repository-relative e-ink launcher                                        |
| `eink/tsconfig.opentui.json`                                 | Local OpenTUI and shared Solid path aliases for the personal launcher              |
| `eink/bin/opencode-eink-tsconfig`                            | Renders the local OpenTUI path-alias template                                      |
| `eink/verify-opentui.ts`                                     | Runtime package/native path verification                                           |
| `eink/tui.json`                                              | Boxed prompt/tabs, light/dark monochrome theme, no animations, hyphenation       |
| `eink/themes/eink.json`                                      | Strict monochrome light/dark theme                                                 |

## Rebase procedure

1. Sync the fork with upstream `dev` and rebase this branch onto it. The default branch is `dev`; upstream is `anomalyco/opencode`.
2. Resolve conflicts by behavior, not by blindly taking either side. Use the file map above and the current source as the reference implementation.
3. Pay special attention to:
   - `MarkdownRenderable` internals. If OpenTUI changes its constructor gap or `renderBlock` API, re-establish zero row gap and the paragraph wrapper.
   - Inline hook composition. The activity suffix wraps the existing hook chain, and its marker must be in the filter before Find captures it. Keep `session-link` from treating non-session targets as session IDs. Hyphenation runs after Find/links and before suffix replacement; preserve that order so markers and URLs are not hyphenated.
   - Activity compaction gating. Only compact when the text message is complete and the activity group is closed; otherwise the current paragraph jumps between compact and status layouts as new LLM output arrives.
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
  test/glyphs.test.ts \
  test/clipboard.test.ts \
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
  test/cli/tui/session-verbosity.test.ts \
  test/cli/tui/group-view.test.tsx \
  test/session-activity-anchor.test.tsx \
  test/cli/tui/session-inline-activity.test.tsx \
  test/component/dialog-*.test.tsx
```

`bun typecheck` may fail with the installed Bun because it lacks `bun check`; `bun run typecheck:tsc` is the reliable check.

For the local OpenTUI checkout, from its `packages/core` directory:

```sh
# Use a release build for the interactive launcher. A debug native library can
# leave the TUI on a blank frame for a long time.
PATH=/tmp/opencode/zig:$PATH bun run build:native
PATH=/tmp/opencode/zig:$PATH bun run test:native
bun test src/renderables/Text.test.ts --max-concurrency=1 -t "soft hyphen"
bun test src/tests/text-corpus.test.ts --max-concurrency=1 -t "soft-hyphen"
bun test src/tests/renderer.native-scene-split.test.ts --max-concurrency=1 -t "soft hyphen"
```

To confirm the runtime paths used by the launcher configuration:

```sh
OPENCODE_EINK_ROOT=/path/to/opencode-eink
OPENCODE_OPENTUI_ROOT=/path/to/opentui
"$OPENCODE_EINK_ROOT/eink/bin/opencode-eink-tsconfig" "$OPENCODE_OPENTUI_ROOT" > /tmp/opencode-eink-tsconfig.json
OPENCODE_OPENTUI_ROOT="$OPENCODE_OPENTUI_ROOT" bun --tsconfig-override /tmp/opencode-eink-tsconfig.json "$OPENCODE_EINK_ROOT/eink/verify-opentui.ts"
```

The resolved `@opentui/core`, `@opentui/solid`, and `@opentui/keymap/solid` paths must point into the local checkout, and the native path must end in `packages/core/node_modules/@opentui/core-linux-x64/libopentui.so`.

Visual smoke test:

```sh
opencode-eink -s <session-id>
```

Check:

- Tabs are one line with `│` separators and underlined titles; `+` is on that row.
- Prompt has rounded corners; metadata is in the bottom border; the background hint is in the top border; `Jump to latest ↓` appears in the bottom-right border when scrolled up. Input text touches the vertical borders with no inner horizontal padding.
- No blank row appears between the transcript and prompt when the jump control is absent.
- Markdown paragraphs have no pilcrow and no blank rows; paragraph text starts one space from the left. Lists keep a one-column inset under bold headings, and compaction-summary headings have no blank rows around them. Every user-prompt row, including wraps, starts with `> `; the prompt border starts in column one.
- With `session.hyphenation` on, long words break with a visible hyphen only at the wrap point; code, links, math, and table cells stay untouched, and copied text has no soft hyphens. This requires the locally patched OpenTUI from `OPENCODE_OPENTUI_ROOT`, which renders soft hyphens only at line breaks.
- In box mode, finished activity counters follow the preceding paragraph as ` +1$1±1◌1≡1§1¶` (one leading space, no spaces between counters) and wrap with it; an initial thought/tool group follows the user's last line or expanded compaction summary instead of taking its own row. Clicking any counter expands the activity and reveals the verbose summary above the details. Expanded details have a dotted `┆` rail with no corner or extra blank row; clicking it collapses the group.
- The compact footer (`·B·Ergo·3m15s·265.3t/s`) follows the final paragraph, including one inside a list item, when possible, wrapping with it if needed; otherwise it stays right-aligned on its own row.
- Tool/command rows are indented relative to prose.
- Ctrl+P / `/models` dialogs have rounded borders and no dimmed backdrop.
- With `OPENCODE_ASCII=1`, interface chrome uses only ASCII: `+ - | : >` borders/rails, `$ ~ ? = G i` activity counters, and ASCII spinners. User/model/tool/code text keeps its original characters.

## Installation outside the repository

Put `eink/bin/opencode-eink` on `PATH`, normally with a symlink. It resolves the checkout through that symlink and delegates to `opencode`.

The `opencode` command is intentionally external to this repository. In the EnMaaS setup it is a personal `.local/bin/opencode` wrapper that:

- Preserves `XDG_CONFIG_HOME` and `XDG_DATA_HOME` from the parent environment, supplying the EnMaaS roots only when they are unset.
- Recognizes `OPENCODE_EINK_ROOT` and runs the fork with the repository's config and theme.
- Otherwise executes the installed OpenCode binary.

On other systems, `opencode` can be vanilla; it ignores `OPENCODE_EINK_ROOT`. No user-specific absolute paths are stored in the repository.

The EnMaaS wrapper uses the official OpenCode background service and existing runtime config/data roots. Those roots contain user state, not source files. It exports `OPENCODE_TUI_CHANNEL=latest` and runs the checkout with Bun 1.4.4; Bun 1.3.13 buffered gzipped SSE until heartbeat, causing reconnects. Set `OPENCODE_OPENTUI_ROOT` to the patched OpenTUI checkout before invoking `opencode-eink` (the personal wrapper may supply its own default). The wrapper resolves `@opentui/core`, `@opentui/solid`, and `@opentui/keymap` from that checkout and uses its native `libopentui.so`. Build that library with `bun run build:native` (release); the debug build is too slow for the interactive TUI.

Keep explicit backgrounds in the theme (white in light mode, black in dark mode); transparent backgrounds render as black in this setup. The launcher must not `cd` or print debug banners: preserving the caller's cwd is required for project/session resolution.

## Porting baseline

The initial port was applied to upstream `a5b37ce002` from a separate working tree at `ad33a19edc`. The affected files were identical between those commits, so the patch applied without conflicts. Future rebases should use the file map above rather than assuming the patch will apply cleanly.
