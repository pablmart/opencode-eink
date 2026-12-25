import { createEffect, createMemo, createSignal, Match, Show, Switch, onCleanup, untrack } from "solid-js"
import {
  RGBA,
  TextAttributes,
  type MarkdownRenderable,
  type MarkdownInlineSpan,
  type MouseEvent,
  type Renderable,
} from "@opentui/core"
import { Gutter } from "@opentui/core/yoga"
import { useRenderer, type JSX } from "@opentui/solid"
import type {
  SessionMessageAssistant,
  SessionMessageAssistantReasoning,
  SessionMessageAssistantText,
} from "@opencode/client"
import { viewerMedia, type MediaItem } from "../../component/media/model"
import { MediaStrip } from "../../component/media/strip"
import { useTranscriptMedia } from "../../config/flag"
import { useConfigOptional } from "../../config"
import { Spinner } from "../../component/spinner"
import { useMedia } from "../../context/media"
import { createSyntaxStyleMemo, useTheme, useThemes } from "../../context/theme"
import { reasoningSummary } from "../../context/thinking"
import { usePlugin } from "../../plugin/context"
import { SplitBorder } from "../../ui/border"
import { Locale } from "../../util/locale"
import { inPart } from "./gallery"
import { use } from "./render-context"
import { generateThinkingSyntax } from "./thinking-syntax"
import { hyphenateProse } from "../../util/prose-hyphenation"
import { canonicalToolName } from "../../util/tool-display"
import { useSessionLinks } from "../../ui/session-link"
import { useInlineMath } from "../../ui/inline-math"
import { plainClick } from "../../ui/link"
import { asciiMode, asciiTableOptions, glyph } from "../../ui/glyphs"
import { useFindHighlight } from "./find-view"

export const INLINE_TOOL_ICON_WIDTH = 2

export type InlineSuffix =
  | { kind: "activity"; id: string; label: string }
  | { kind: "footer"; id: string; label: string }

type Margin = NonNullable<Renderable["marginLeft"]>

const toolDisplays = new Set([
  "shell",
  "glob",
  "read",
  "grep",
  "webfetch",
  "websearch",
  "write",
  "edit",
  "subagent",
  "execute",
  "patch",
  "todowrite",
  "question",
  "skill",
])

export function toolDisplay(tool: string) {
  const normalized = canonicalToolName(tool)
  return toolDisplays.has(normalized) ? normalized : "generic"
}

export function ReasoningPart(props: {
  last: boolean
  part: SessionMessageAssistantReasoning
  message: SessionMessageAssistant
}) {
  const theme = useTheme()
  const ctx = use()
  // Collapsed by default in hide mode: a single line throughout, so the
  // layout never shifts. Click to open the full markdown block, click to close.
  const [expanded, setExpanded] = createSignal(false)

  const content = createMemo(() => reasoningContent(props.part))
  const isDone = createMemo(
    () => props.part.time?.completed !== undefined || props.message.time.completed !== undefined,
  )
  const inMinimal = createMemo(() => ctx.thinkingMode() === "hide")
  const duration = createMemo(() => {
    const end = props.part.time?.completed ?? props.message.time.completed
    const start = props.part.time?.created ?? props.message.time.created
    return end === undefined ? 0 : Math.max(0, end - start)
  })
  const summary = createMemo(() => reasoningSummary(content()))
  const toggle = () => {
    if (!inMinimal()) return
    setExpanded((prev) => !prev)
  }

  return (
    <Show when={content()}>
      <box paddingLeft={3} flexDirection="column" flexShrink={0}>
        <box
          border={!inMinimal() || expanded() ? ["left"] : undefined}
          customBorderChars={SplitBorder.customBorderChars}
          borderColor={theme.decrease(theme.background.base)}
          paddingLeft={!inMinimal() || expanded() ? 1 : 0}
        >
          <box onMouseUp={toggle}>
            <ReasoningHeader
              toggleable={inMinimal()}
              open={!inMinimal() || expanded()}
              done={isDone()}
              title={inMinimal() && !expanded() ? summary().title : null}
              duration={isDone() ? Locale.duration(duration()) : undefined}
            />
          </box>
        </box>
        <Show when={!inMinimal() || expanded()}>
          <box marginTop={1}>
            <box
              border={["left"]}
              customBorderChars={SplitBorder.customBorderChars}
              borderColor={theme.decrease(theme.background.base)}
              paddingLeft={inMinimal() ? 3 : 1}
            >
              <ReasoningBody content={content()} streaming={!isDone()} sourceStreaming={true} />
            </box>
          </box>
        </Show>
      </box>
    </Show>
  )
}

/**
 * Reasoning in the reasoning colors. Rendered mode draws it with OpenTUI's native Markdown, as answers are drawn, so
 * none of it goes to the highlighter; source mode keeps the highlighted Markdown source.
 */
export function ReasoningBody(props: { content: string; streaming: boolean; sourceStreaming: boolean }) {
  const ctx = use()
  const theme = useTheme()
  const { currentSyntax: syntax } = useThemes()
  const renderer = useRenderer()
  const thinkingSyntax = createSyntaxStyleMemo(() =>
    generateThinkingSyntax(syntax(), theme.text.muted, renderer.nativeScene),
  )
  return (
    <Show
      when={ctx.markdownMode() === "rendered"}
      fallback={
        <code
          filetype="markdown"
          drawUnstyledText={false}
          streaming={props.sourceStreaming}
          syntaxStyle={thinkingSyntax()}
          content={props.content}
          conceal={false}
          fg={theme.text.muted}
        />
      }
    >
      <markdown
        streaming={props.streaming}
        syntaxStyle={thinkingSyntax()}
        content={props.content}
        tableOptions={asciiMode() ? asciiTableOptions : { style: "grid", cellPaddingX: 1, borderColor: theme.border.base }}
        conceal={true}
        fg={theme.text.muted}
      />
    </Show>
  )
}

export function reasoningContent(part: SessionMessageAssistantReasoning) {
  // OpenRouter encrypts some reasoning blocks; drop the placeholder.
  return part.text.replace("[REDACTED]", "").trim()
}

function ReasoningHeader(props: {
  toggleable: boolean
  open: boolean
  done: boolean
  title: string | null
  duration?: string
}) {
  const theme = useTheme()
  const fg = () =>
    props.open
      ? RGBA.fromValues(
          theme.text.feedback.warning.base.r,
          theme.text.feedback.warning.base.g,
          theme.text.feedback.warning.base.b,
          0.6,
        )
      : theme.text.feedback.warning.base

  return (
    <Switch>
      <Match when={!props.done}>
        <box flexDirection="row">
          <Spinner color={fg()}>{props.title ? "Thinking: " + props.title : "Thinking"}</Spinner>
        </box>
      </Match>
      <Match when={true}>
        <text fg={fg()} wrapMode="none">
          <Show when={props.toggleable}>
            <span>{props.open ? "- " : "+ "}</span>
          </Show>
          <span>Thought</span>
          <Show when={props.title || props.duration}>
            <span>: </span>
          </Show>
          <Show when={props.title}>
            <span>{props.title}</span>
          </Show>
          <Show when={props.duration}>
            <span>
              {props.title ? glyph(" · ") : ""}
              {props.duration}
            </span>
          </Show>
        </text>
      </Match>
    </Switch>
  )
}

export function TextPart(props: {
  last: boolean
  part: SessionMessageAssistantText
  partID: string
  message: SessionMessageAssistant
  suffix?: InlineSuffix
}) {
  const ctx = use()
  const theme = useTheme()
  const { currentSyntax: syntax } = useThemes()
  const plugins = usePlugin()
  const config = useConfigOptional()?.data
  const compact = () => config?.prompt?.border === "box"
  const hyphenate = () => config?.session?.hyphenation === true
  const renderer = useRenderer()
  const links = useSessionLinks()
  const math = useInlineMath()
  const find = useFindHighlight(() => ({
    messageID: props.message.id,
    partID: props.partID,
    text: props.part.text.trim(),
  }))
  let markdown: MarkdownRenderable | undefined
  const suffixMarker = `⁣${props.partID}⁣`
  const [inline, setInline] = createSignal(false)
  let registered: { id: string; kind: "activity" | "footer" } | undefined
  // Keep bold headings at the left margin and indent their section body, replacing the blank rows.
  const margins = new WeakMap<Renderable, { original: Margin; applied: Margin }>()
  const hooked = new WeakSet<MarkdownRenderable>()
  const applyGap = (node: MarkdownRenderable | undefined, gap: number) => {
    if (!node) return
    ;(node as unknown as { setGap(gutter: Gutter, gap: number): void }).setGap(Gutter.Row, gap)
  }
  const indentSections = (node: MarkdownRenderable | undefined) => {
    if (!node || node.isDestroyed) return
    const enabled = compact()
    let section = false
    for (const block of node.blocks) {
      const renderable = block.renderable
      if (!renderable || renderable.parent !== node) continue
      if (block.kind === "heading") section = true
      const state = margins.get(renderable)
      if (!state) {
        const original: Margin = renderable.marginLeft ?? 0
        if (!enabled || !section || block.kind === "heading" || typeof original !== "number") continue
        const inset = block.kind === "list" ? 1 : 0
        margins.set(renderable, { original, applied: original + inset })
        renderable.marginLeft = original + inset
        continue
      }
      // Lists keep their established section inset; other body blocks lose it.
      const target =
        enabled && section && block.kind !== "heading" && typeof state.original === "number"
          ? state.original + (block.kind === "list" ? 1 : 0)
          : state.original
      if (state.applied === target) continue
      state.applied = target
      renderable.marginLeft = target
    }
  }
  const canInline = () => {
    if (!markdown || markdown.isDestroyed) return false
    const blocks = markdown.blocks
    const top = blocks.filter((block) => block.renderable?.parent === markdown)
    const last = top.at(-1)?.kind
    if (last === "paragraph") return true
    // A list's final item can end in a paragraph; don't attach the marker to a trailing code block.
    return last === "list" && blocks.at(-1)?.kind === "paragraph"
  }
  const clearRegistration = () => {
    if (!registered) return
    if (registered.kind === "activity") ctx.setActivityInline?.(registered.id, false)
    else ctx.setFooterInline?.(registered.id, false)
    registered = undefined
  }
  const updateInline = () => {
    const suffix = props.suffix
    if (registered && (registered.id !== suffix?.id || registered.kind !== suffix?.kind)) clearRegistration()
    const next = Boolean(suffix && canInline())
    if (next !== untrack(inline)) setInline(next)
    if (!suffix) return
    registered = { id: suffix.id, kind: suffix.kind }
    if (suffix.kind === "activity") ctx.setActivityInline?.(suffix.id, next)
    else ctx.setFooterInline?.(suffix.id, next)
  }
  onCleanup(clearRegistration)
  const content = createMemo(() => {
    const text = props.part.text.trim()
    if (!props.suffix || !inline()) return text
    return `${text}${suffixMarker}`
  })
  createEffect(() => {
    props.part.text
    props.suffix
    const gap = compact() ? 0 : 1
    applyGap(markdown, gap)
    indentSections(markdown)
    untrack(updateInline)
  })
  createEffect(() => {
    const suffix = props.suffix
    if (!suffix || !inline() || !markdown || markdown.isDestroyed) return
    suffix.label
    if (suffix.kind === "activity") ctx.groupExpanded(suffix.id, "activity")
    markdown.rerunInlineHook((source) => source.includes(suffixMarker))
  })
  createEffect(() => {
    hyphenate()
    if (!markdown || markdown.isDestroyed) return
    markdown.rerunInlineHook(() => true)
  })
  const renderBlock = createMemo(() => plugins.markdown())
  const hyphenateSpan = (span: MarkdownInlineSpan): MarkdownInlineSpan => {
    if (span.code || span.link || span.math || !span.text) return span
    const marker = span.text.indexOf(suffixMarker)
    if (marker === -1) return { ...span, text: hyphenateProse(span.text) }
    return {
      ...span,
      text: hyphenateProse(span.text.slice(0, marker)) + span.text.slice(marker),
    }
  }
  return (
    <Show when={props.part.text.trim()}>
      <box paddingLeft={compact() ? 0 : 3} flexShrink={0}>
        {/* Configure custom nodes before parsing; apply content before streaming so completion keeps the final tokens. */}
        <markdown
          ref={(renderable) => {
            markdown = renderable
            if (!hooked.has(renderable)) {
              hooked.add(renderable)
              // Blocks are built and rebuilt while streaming, so section indentation follows the lifecycle pass.
              const lifecycle = renderable.onLifecyclePass
              renderable.onLifecyclePass = () => {
                lifecycle?.call(renderable)
                indentSections(renderable)
                updateInline()
              }
            }
            indentSections(renderable)
            links(renderable)
            math(renderable)
            const filter = renderable.inlineHookFilter
            if (filter) renderable.inlineHookFilter = [...filter, suffixMarker]
            find(renderable)
            const hook = renderable.inlineHook
            renderable.inlineHook = (spans, context) => {
              const output = hook ? hook(spans, context) : spans
              const prose = hyphenate() && !context.tableCell ? output.map(hyphenateSpan) : output
              const suffix = props.suffix
              if (!suffix || !inline() || context.tableCell) return prose
              const expanded = suffix.kind === "activity" && ctx.groupExpanded(suffix.id, "activity")
              const prefix = suffix.kind === "activity" ? (expanded ? glyph("−") : "+") : ""
              const label = suffix.kind === "footer" ? `${glyph("·")}${suffix.label}` : `${prefix}${suffix.label}`
              return prose.flatMap((span) => {
                const at = span.text.indexOf(suffixMarker)
                if (at === -1) return [span]
                const before = span.text.slice(0, at)
                const after = span.text.slice(at + suffixMarker.length)
                return [
                  ...(before ? [{ ...span, text: before }] : []),
                  {
                    text: label,
                    fg: theme.text.muted,
                    code: false,
                    target: suffix.kind === "activity" ? `activity:${suffix.id}` : undefined,
                  },
                  ...(after ? [{ ...span, text: after }] : []),
                ]
              })
            }
            const mouse = renderable.onMouseUp
            renderable.onMouseUp = (event) => {
              mouse?.(event)
              if (event.propagationStopped) return
              const suffix = props.suffix
              if (!suffix || suffix.kind !== "activity" || !inline()) return
              if (!plainClick(renderer, event)) return
              if (renderable.targetAt(event.x, event.y) !== `activity:${suffix.id}`) return
              event.stopPropagation()
              ctx.setGroupExpanded(suffix.id, !ctx.groupExpanded(suffix.id, "activity"), markdown)
            }
          }}
          syntaxStyle={syntax()}
          renderBlock={renderBlock()}
          content={content()}
          streaming={props.message.time.completed === undefined}
          tableOptions={asciiMode() ? asciiTableOptions : { style: "grid", cellPaddingX: 1, borderColor: theme.border.base }}
          conceal={ctx.markdownMode() === "rendered"}
          fg={theme.markdown.text}
          bg={theme.background.base}
        />
      </box>
      <SessionMedia match={inPart(props.message.id, props.partID)} />
    </Show>
  )
}

// The gallery items `match` selects. A tile opens the viewer over the whole session's gallery at that item, while the
// transcript shows media.
export function SessionMedia(props: { match: (item: MediaItem) => boolean; paddingLeft?: number }) {
  const ctx = use()
  const media = useMedia()
  const gallery = () => ctx.media?.() ?? []
  const transcriptMedia = useTranscriptMedia()
  const items = createMemo(() => (transcriptMedia() ? gallery().filter(props.match) : []))
  const paddingLeft = () => props.paddingLeft ?? 3

  return (
    <Show when={items().length > 0}>
      <box flexShrink={0} paddingTop={1} paddingLeft={paddingLeft()} paddingRight={2} paddingBottom={1}>
        <MediaStrip
          items={items()}
          // The left border of a user message takes one more cell.
          width={ctx.width - paddingLeft() - 3}
          height={Math.max(4, Math.min(8, Math.floor(ctx.terminal.height / 4)))}
          onOpen={(index) => {
            const view = viewerMedia(gallery(), items()[index])
            media.openViewer(view.items, view.index)
          }}
        />
      </box>
    </Show>
  )
}

export function InlineToolRow(props: {
  icon: string
  iconColor?: RGBA
  color?: RGBA
  errorColor?: RGBA
  failed?: boolean
  denied?: boolean
  error?: string
  errorExpanded?: boolean
  complete: unknown
  pending: string
  failure?: string
  spinner?: boolean
  status?: JSX.Element
  children: JSX.Element
  onMouseOver?: () => void
  onMouseOut?: () => void
  onMouseUp?: (event: MouseEvent) => void
}) {
  return (
    <box
      paddingLeft={3}
      onMouseOver={props.onMouseOver}
      onMouseOut={props.onMouseOut}
      onMouseUp={props.onMouseUp}
    >
      <Switch>
        <Match when={props.spinner}>
          <Show when={props.status} fallback={<Spinner color={props.color} children={props.children} />}>
            {(status) => (
              <box flexDirection="row" gap={1}>
                <Spinner color={props.color} />
                <InlineToolLabel color={props.color} status={status()}>
                  {props.children}
                </InlineToolLabel>
              </box>
            )}
          </Show>
        </Match>
        <Match when={true}>
          <Show fallback={<Spinner color={props.color}>{props.pending}</Spinner>} when={props.complete || props.failed}>
            <box flexDirection="row">
              <text
                width={INLINE_TOOL_ICON_WIDTH}
                fg={props.failed ? props.errorColor : (props.iconColor ?? props.color)}
                attributes={props.denied ? TextAttributes.STRIKETHROUGH : undefined}
              >
                {glyph(props.icon)}
              </text>
              <Show
                when={props.status}
                fallback={
                  <text
                    flexGrow={1}
                    fg={props.failed ? props.errorColor : props.color}
                    attributes={props.denied ? TextAttributes.STRIKETHROUGH : undefined}
                  >
                    {props.failed && !props.complete ? (props.failure ?? props.children) : props.children}
                  </text>
                }
              >
                {(status) => (
                  <InlineToolLabel
                    color={props.failed ? props.errorColor : props.color}
                    denied={props.denied}
                    status={status()}
                  >
                    {props.failed && !props.complete ? (props.failure ?? props.children) : props.children}
                  </InlineToolLabel>
                )}
              </Show>
            </box>
          </Show>
        </Match>
      </Switch>
      <Show when={props.failed && props.errorExpanded}>
        <box paddingLeft={INLINE_TOOL_ICON_WIDTH}>
          <text fg={props.errorColor}>{props.error}</text>
        </box>
      </Show>
    </box>
  )
}

function InlineToolLabel(props: { color?: RGBA; denied?: boolean; status: JSX.Element; children: JSX.Element }) {
  return (
    <box flexDirection="row" flexWrap="wrap" columnGap={1} flexGrow={1}>
      <text
        maxWidth="100%"
        flexShrink={0}
        fg={props.color}
        attributes={props.denied ? TextAttributes.STRIKETHROUGH : undefined}
      >
        {props.children}
      </text>
      {props.status}
    </box>
  )
}
