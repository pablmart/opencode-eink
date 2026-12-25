import { createSignal, Show } from "solid-js"
import { useTheme } from "../context/theme"
import { useConfig } from "../config"
import { onAnimationTick, type JSX } from "@opentui/solid"
import type { RGBA } from "@opentui/core"
import "./spinner-renderable"
import { ASCII_SPINNER_FRAMES, SPINNER_FRAMES } from "./spinner-frames"
import { asciiMode, glyph } from "../ui/glyphs"
import { ShimmerText } from "./shimmer-text"

export { SPINNER_FRAMES } from "./spinner-frames"

export function Spinner(props: { children?: JSX.Element; color?: RGBA; shimmer?: RGBA }) {
  const theme = useTheme()
  const config = useConfig().data
  const color = () => props.color ?? theme.text.muted
  const frames = () => (asciiMode() ? ASCII_SPINNER_FRAMES : SPINNER_FRAMES)
  const content = () => (typeof props.children === "string" ? glyph(props.children) : props.children)
  const [frame, setFrame] = createSignal(0)
  // The Solid hook is not bound to a node's draw: hidden with visible={false} it keeps ticking. Mount under <Show>.
  onAnimationTick(
    () => ((config.animations ?? true) && props.shimmer ? 1000 / 80 : undefined),
    (_deltaTime, ticks) => setFrame((value) => (value + ticks) % frames().length),
  )
  // A bare spinner beside a long sibling shrinks to a fractional width that rounds to 0, so the
  // glyph paints on top of the row gap. Only a labeled spinner may shrink (to wrap its text).
  return (
    <Show
      when={config.animations ?? true}
      fallback={<text fg={color()}>{content() ? <>{glyph("⋯")} {content()}</> : glyph("⋯")}</text>}
    >
      <Show
        when={props.shimmer}
        fallback={
          <box flexDirection="row" gap={1} flexShrink={props.children ? 1 : 0}>
            <box flexShrink={0}>
              <spinner frames={frames()} interval={80} color={color()} />
            </box>
            <Show when={props.children}>
              <text fg={color()}>{content()}</text>
            </Show>
          </box>
        }
      >
        {(shimmer) => (
          <ShimmerText fg={color()} shimmer={shimmer()}>
            {frames()[frame()]} {content()}
          </ShimmerText>
        )}
      </Show>
    </Show>
  )
}
