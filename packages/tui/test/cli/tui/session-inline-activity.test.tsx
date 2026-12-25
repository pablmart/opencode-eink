import { expect, test } from "bun:test"
import { createTestRenderer } from "@opentui/core/testing"
import { asciiMode } from "../../../src/ui/glyphs"
import { Effect, FileSystem } from "effect"
import { Global } from "@opencode/util/global"
import type { SessionMessageInfo } from "@opencode/client"
import { createEventStream, createFetch, directory, json } from "../../fixture/tui-client"
import { tmpdir } from "../../fixture/fixture"

type Setup = Awaited<ReturnType<typeof createTestRenderer>>

const session = {
  id: "ses_inline_activity",
  title: "Inline activity",
  projectID: "proj_test",
  location: { directory },
  cost: 0,
  tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
  time: { created: 0, updated: 0 },
}
const model = { providerID: "rits", id: "Amazon-FMR/Ergo" }

const history: SessionMessageInfo[] = [
  { type: "user", id: "user", text: "Check the ticket", time: { created: 0 } },
  {
    type: "assistant",
    id: "assistant",
    agent: "build",
    model,
    finish: "stop",
    time: { created: 1, completed: 3 },
    content: [
      { type: "text", text: "One more lookup — NHE-2564 context:" },
      { type: "reasoning", text: "Checking the ticket", time: { created: 1, completed: 2 } },
      {
        type: "tool",
        id: "read-1",
        name: "read",
        time: { created: 2, completed: 3 },
        state: {
          status: "completed",
          input: { path: "NHE-2564.md" },
          content: [{ type: "text", text: "ticket details" }],
          metadata: {},
        },
      },
      {
        type: "tool",
        id: "custom-1",
        name: "custom.check",
        time: { created: 3, completed: 4 },
        state: {
          status: "completed",
          input: {},
          content: [{ type: "text", text: "custom result" }],
          metadata: {},
        },
      },
    ],
  },
]

const initialThought: SessionMessageInfo[] = [
  { type: "user", id: "user-initial", text: "Choose something sensible\n\n", time: { created: 0 } },
  {
    type: "assistant",
    id: "assistant-initial",
    agent: "build",
    model,
    finish: "stop",
    time: { created: 1, completed: 3 },
    content: [
      { type: "reasoning", text: "Choosing a separator", time: { created: 1, completed: 2 } },
      { type: "text", text: "I'll use one compact separator." },
    ],
  },
]

const compaction: SessionMessageInfo[] = [
  {
    type: "compaction",
    id: "compaction",
    status: "completed",
    reason: "auto",
    summary: "Earlier work\n\n- Checked paths\n- No debug paths remain.",
    time: { created: 0 },
  },
  {
    type: "assistant",
    id: "assistant-after-compaction",
    agent: "build",
    model,
    finish: "stop",
    time: { created: 1, completed: 3 },
    content: [
      { type: "reasoning", text: "Resuming after compaction", time: { created: 1, completed: 2 } },
      { type: "text", text: "Continuing from the summary." },
    ],
  },
]

const activeInitial: SessionMessageInfo[] = [
  { type: "user", id: "user-active-initial", text: "Choose something sensible", time: { created: 0 } },
  {
    type: "assistant",
    id: "assistant-active-initial",
    agent: "build",
    model,
    time: { created: 1 },
    content: [{ type: "reasoning", text: "Choosing a separator", time: { created: 1 } }],
  },
]

const sectioned: SessionMessageInfo[] = [
  { type: "user", id: "user-sectioned", text: "Work", time: { created: 0 } },
  {
    type: "assistant",
    id: "assistant-sectioned",
    agent: "build",
    model,
    finish: "stop",
    time: { created: 1, completed: 2 },
    content: [{ type: "text", text: "# Heading\n\nFirst paragraph.\n\n- item one\n- item two" }],
  },
]

const active: SessionMessageInfo[] = [
  { type: "user", id: "user-active", text: "Work", time: { created: 0 } },
  {
    type: "assistant",
    id: "assistant-active",
    agent: "build",
    model,
    time: { created: 1 },
    content: [
      { type: "text", text: "Working on the current step:" },
      {
        type: "tool",
        id: "shell-active",
        name: "shell",
        time: { created: 2 },
        state: { status: "running", input: { command: "sleep 1" }, metadata: {} },
      },
    ],
  },
]

const open: SessionMessageInfo[] = [
  { type: "user", id: "user-open", text: "Work", time: { created: 0 } },
  {
    type: "assistant",
    id: "assistant-open",
    agent: "build",
    model,
    finish: "tool-calls",
    time: { created: 1, completed: 3 },
    content: [
      { type: "text", text: "Finished the current step:" },
      {
        type: "tool",
        id: "read-open",
        name: "read",
        time: { created: 2, completed: 3 },
        state: {
          status: "completed",
          input: { path: "NHE-2564.md" },
          content: [{ type: "text", text: "ticket details" }],
          metadata: {},
        },
      },
    ],
  },
]

const settling: SessionMessageInfo[] = [
  { type: "user", id: "user-settling", text: "Work", time: { created: 0 } },
  {
    type: "assistant",
    id: "assistant-settling",
    agent: "build",
    model,
    time: { created: 1 },
    content: [
      { type: "reasoning", text: "Planning", time: { created: 1, completed: 2 } },
      {
        type: "tool",
        id: "read-settling",
        name: "read",
        time: { created: 2, completed: 3 },
        state: {
          status: "completed",
          input: { path: "a.txt" },
          content: [{ type: "text", text: "contents" }],
          metadata: {},
        },
      },
    ],
  },
]

const hyphenation: SessionMessageInfo[] = [
  { type: "user", id: "user-hyphenation", text: "Wrap", time: { created: 0 } },
  {
    type: "assistant",
    id: "assistant-hyphenation",
    agent: "build",
    model,
    finish: "stop",
    time: { created: 1, completed: 2 },
    content: [{ type: "text", text: "A certain king had a beautiful garden" }],
  },
]

const footer: SessionMessageInfo[] = [
  { type: "user", id: "user-footer", text: "Work", time: { created: 0 } },
  {
    type: "assistant",
    id: "assistant-footer",
    agent: "build",
    model,
    finish: "stop",
    time: { created: 1000, streamed: 2000, completed: 5000 },
    tokens: { input: 0, output: 40, reasoning: 0, cache: { read: 0, write: 0 } },
    content: [{ type: "text", text: "Done" }],
  },
]

async function withSession(
  config: Record<string, unknown>,
  history: SessionMessageInfo[],
  run: (setup: Setup) => Promise<void>,
  width = 80,
) {
  await using state = await tmpdir()
  const setup = await createTestRenderer({ width, height: 24, kittyKeyboard: true, targetFps: 240, maxFps: 1000 })
  await setup.renderer.setupTerminal()
  setup.renderer.start()
  const calls = createFetch((url) => {
    if (url.pathname === "/api/session") return json({ data: [session], cursor: {} })
    if (url.pathname === `/api/session/${session.id}`) return json({ data: session })
    if (url.pathname === `/api/session/${session.id}/message`) return json({ data: history.toReversed(), cursor: {} })
    if (url.pathname === `/api/session/${session.id}/inbox` || url.pathname === `/api/session/${session.id}/permission`)
      return json({ data: [] })
  }, createEventStream())
  const server = Bun.serve({ port: 0, idleTimeout: 0, fetch: (request) => calls.fetch(request) })
  const { run: runApp } = await import("../../../src/app")
  const ready = Promise.withResolvers<void>()
  const task = Effect.runPromise(
    runApp({
      app: { name: "test", version: "test", channel: "test" },
      server: { endpoint: { url: server.url.toString() } },
      config: {
        get: async () => ({
          animations: false,
          tabs: { enabled: false },
          session: { verbosity: "low" },
          ...config,
        }),
        update: async () => ({}),
      },
      packages: { prepare: async () => ({ directory: "" }) },
      args: { sessionID: session.id },
      terminalHandoff: async () => ({ renderer: setup.renderer, mode: "dark", complete: ready.resolve }),
      log: () => {},
    }).pipe(Effect.provide(Global.layerWith({ state: state.path })), Effect.provide(FileSystem.layerNoop({}))),
  )
  try {
    await Promise.race([ready.promise, task])
    await run(setup)
  } finally {
    setup.renderer.destroy()
    await task
    await server.stop()
  }
}

test("box mode appends finished activity counters to the paragraph and expands on click", async () => {
  await withSession({ prompt: { border: "box" } }, history, async (setup) => {
    await setup.waitForFrame((frame) => frame.includes("One more lookup") && frame.includes("1◌1≡"))
    const lines = setup.captureCharFrame().split("\n")
    const row = lines.findIndex((line) => line.includes("One more lookup"))
    expect(row).toBeGreaterThanOrEqual(0)
    expect(lines[row]).toContain(" +1◌1≡1§")
    expect(lines.some((line) => line.includes("+ 1 thought, 1 read"))).toBe(false)
    expect(lines[row]).not.toContain("B·Ergo")
    expect(lines.some((line) => line.includes("B·Ergo"))).toBe(true)

    for (const token of ["1◌", "1≡", "1§"]) {
      const current = setup.captureCharFrame().split("\n")
      const line = current.findIndex((line) => line.includes("One more lookup"))
      const column = current[line]!.indexOf(token) + 1
      if (column <= 0) throw new Error(`Missing ${token} in: ${current[line]}`)
      expect(column).toBeGreaterThan(0)
      setup.renderer.clearSelection()
      await setup.mockMouse.click(column, line)
      await setup.waitForFrame((frame) => frame.includes("− 1 thought, 1 read, 1 tool"))
      const expanded = setup.captureCharFrame().split("\n")
      expect(expanded[line]).toContain(" −1◌1≡1§")
      setup.renderer.clearSelection()
      await setup.mockMouse.click(column, line)
      await setup.waitForFrame((frame) => !frame.includes("− 1 thought, 1 read, 1 tool"))
      const collapsed = setup.captureCharFrame().split("\n")
      expect(collapsed[line]).toContain(" +1◌1≡1§")
    }
  })
}, 20000)

test("an active turn keeps the current status line instead of compacting", async () => {
  await withSession({ prompt: { border: "box" } }, active, async (setup) => {
    await setup.waitForFrame(
      (frame) => frame.includes("Working on the current step:") && frame.includes("Running command"),
    )
    const lines = setup.captureCharFrame().split("\n")
    const row = lines.findIndex((line) => line.includes("Working on the current step:"))
    expect(row).toBeGreaterThanOrEqual(0)
    expect(lines[row]).not.toContain("$")
    expect(lines.some((line) => line.includes("Running command"))).toBe(true)
  })
}, 20000)

test("a post-prompt group stays visible while it is still open", async () => {
  await withSession({ prompt: { border: "box" } }, settling, async (setup) => {
    await setup.waitForFrame((frame) => frame.includes("Work") && frame.includes("+ 1 thought, 1 read"))
    const lines = setup.captureCharFrame().split("\n")
    const prompt = lines.findIndex((line) => line.includes("Work"))
    expect(prompt).toBeGreaterThanOrEqual(0)
    expect(lines[prompt]).not.toContain("◌")
    expect(lines.some((line) => line.includes("+ 1 thought, 1 read"))).toBe(true)
  })
}, 20000)

test("an open activity group keeps its status row until a later row closes it", async () => {
  await withSession({ prompt: { border: "box" } }, open, async (setup) => {
    await setup.waitForFrame((frame) => frame.includes("Finished the current step:") && frame.includes("+ 1 read"))
    const lines = setup.captureCharFrame().split("\n")
    const row = lines.findIndex((line) => line.includes("Finished the current step:"))
    expect(row).toBeGreaterThanOrEqual(0)
    expect(lines[row]).not.toContain("≡")
    expect(lines.some((line) => line.includes("+ 1 read"))).toBe(true)
  })
}, 20000)

test("box mode appends an initial activity group to the user's last line", async () => {
  await withSession({ prompt: { border: "box" } }, initialThought, async (setup) => {
    await setup.waitForFrame(
      (frame) => frame.includes("Choose something sensible +1◌") && frame.includes("I'll use one compact separator"),
    )
    const lines = setup.captureCharFrame().split("\n")
    const row = lines.findIndex((line) => line.includes("Choose something sensible"))
    expect(row).toBeGreaterThanOrEqual(0)
    expect(lines[row]).toContain("Choose something sensible +1◌")
    expect(lines[row]!.startsWith("> Choose")).toBe(true)
    expect(lines.some((line) => line.includes("+ 1 thought"))).toBe(false)
    const assistant = lines.findIndex((line) => line.includes("I'll use one compact separator"))
    expect(assistant).toBeGreaterThanOrEqual(0)
    expect(lines[assistant]!.startsWith(" I'll use one compact separator")).toBe(true)

    const column = lines[row]!.indexOf("1◌") + 1
    expect(column).toBeGreaterThan(0)
    setup.renderer.clearSelection()
    await setup.mockMouse.click(column, row)
    await setup.waitForFrame((frame) => frame.includes("− 1 thought"))
    const expanded = setup.captureCharFrame().split("\n")
    const expandedRow = expanded.findIndex((line) => line.includes("Choose something sensible"))
    expect(expanded[expandedRow]).toContain("Choose something sensible −1◌")

    setup.renderer.clearSelection()
    await setup.mockMouse.click(column, expandedRow)
    await setup.waitForFrame((frame) => !frame.includes("− 1 thought"))
    const collapsed = setup.captureCharFrame().split("\n")
    const collapsedRow = collapsed.findIndex((line) => line.includes("Choose something sensible"))
    expect(collapsed[collapsedRow]).toContain("Choose something sensible +1◌")
  })
}, 20000)

test("box mode appends activity after a compaction summary to its last line", async () => {
  await withSession({ prompt: { border: "box" } }, compaction, async (setup) => {
    await setup.waitForFrame(
      (frame) => frame.includes("No debug paths remain. +1◌") && frame.includes("Continuing from the summary"),
    )
    const lines = setup.captureCharFrame().split("\n")
    const row = lines.findIndex((line) => line.includes("No debug paths remain."))
    expect(row).toBeGreaterThanOrEqual(0)
    expect(lines[row]).toContain("No debug paths remain. +1◌")
    expect(lines[row]!.startsWith(" - No debug paths remain.")).toBe(true)
    expect(lines.some((line) => line.includes("+ 1 thought"))).toBe(false)

    const column = lines[row]!.indexOf("1◌") + 1
    expect(column).toBeGreaterThan(0)
    setup.renderer.clearSelection()
    await setup.mockMouse.click(column, row)
    await setup.waitForFrame((frame) => frame.includes("− 1 thought"))
    const expanded = setup.captureCharFrame().split("\n")
    const expandedRow = expanded.findIndex((line) => line.includes("No debug paths remain."))
    expect(expanded[expandedRow]).toContain("No debug paths remain. −1◌")
  })
}, 20000)

test("expanded activity has a dotted rail that collapses it", async () => {
  await withSession({ prompt: { border: "box" } }, history, async (setup) => {
    await setup.waitForFrame((frame) => frame.includes("One more lookup") && frame.includes(" +1◌1≡1§"))
    const initial = setup.captureCharFrame().split("\n")
    const paragraph = initial.findIndex((line) => line.includes("One more lookup"))
    expect(paragraph).toBeGreaterThanOrEqual(0)
    setup.renderer.clearSelection()
    await setup.mockMouse.click(initial[paragraph]!.indexOf("1◌") + 1, paragraph)
    await setup.waitForFrame((frame) => frame.includes("− 1 thought, 1 read, 1 tool"))

    const expanded = setup.captureCharFrame().split("\n")
    const summary = expanded.findIndex((line) => line.includes("− 1 thought, 1 read, 1 tool"))
    expect(summary).toBeGreaterThanOrEqual(0)
    expect(expanded[summary]!.startsWith("    −")).toBe(true)
    const rail = expanded.findIndex((line, index) => index > summary && line.includes("┆"))
    expect(rail).toBeGreaterThan(summary)
    expect(expanded[rail]!.startsWith("  ┆")).toBe(true)

    const content = expanded.findIndex((line) => line.includes("custom.check"))
    expect(content).toBeGreaterThan(summary)
    setup.renderer.clearSelection()
    await setup.mockMouse.click(expanded[content]!.indexOf("custom.check") + 1, content)
    await setup.waitForFrame((frame) => frame.includes("custom.check"))
    expect(setup.captureCharFrame()).toContain("− 1 thought, 1 read, 1 tool")

    const thought = expanded.findIndex((line) => line.includes("Thought"))
    expect(thought).toBeGreaterThan(summary)
    setup.renderer.clearSelection()
    await setup.mockMouse.click(expanded[thought]!.indexOf("Thought") + 1, thought)
    await setup.waitForFrame((frame) => frame.includes("Checking the ticket"))
    const detail = setup.captureCharFrame().split("\n")
    const checking = detail.findIndex((line) => line.includes("Checking the ticket"))
    expect(detail[checking]!.startsWith("  ┆┃ Checking the ticket")).toBe(true)

    const currentRail = detail.findIndex((line) => line.includes("┆"))
    expect(currentRail).toBeGreaterThanOrEqual(0)
    setup.renderer.clearSelection()
    await setup.mockMouse.click(detail[currentRail]!.indexOf("┆"), currentRail)
    await setup.waitForFrame(
      (frame) => !frame.includes("− 1 thought, 1 read, 1 tool") && frame.includes(" +1◌1≡1§"),
    )
  })
}, 20000)

test("a folded compaction keeps the activity row until its summary opens", async () => {
  await withSession(
    { prompt: { border: "box" }, experimental: { compaction_fold: true } },
    compaction,
    async (setup) => {
      await setup.waitForFrame((frame) => frame.includes("Compaction") && frame.includes("+ 1 thought"))
      expect(setup.captureCharFrame()).not.toContain("No debug paths remain.")

      const lines = setup.captureCharFrame().split("\n")
      const row = lines.findIndex((line) => line.includes("Compaction"))
      expect(row).toBeGreaterThanOrEqual(0)
      setup.renderer.clearSelection()
      await setup.mockMouse.click(lines[row]!.indexOf("Compaction") + 1, row)
      await setup.waitForFrame((frame) => frame.includes("No debug paths remain. +1◌"))
      const expanded = setup.captureCharFrame().split("\n")
      expect(expanded.some((line) => line.includes("+ 1 thought"))).toBe(false)
    },
  )
}, 20000)

test("an initial active thought keeps its status row", async () => {
  await withSession({ prompt: { border: "box" } }, activeInitial, async (setup) => {
    await setup.waitForFrame(
      (frame) => frame.includes("Choose something sensible") && frame.includes("Thinking"),
    )
    const lines = setup.captureCharFrame().split("\n")
    const row = lines.findIndex((line) => line.includes("Choose something sensible"))
    expect(row).toBeGreaterThanOrEqual(0)
    expect(lines[row]).not.toContain("◌")
    expect(lines.some((line) => line.includes("Thinking"))).toBe(true)
  })
}, 20000)

test("non-box mode leaves an initial activity group on its own row", async () => {
  await withSession({}, initialThought, async (setup) => {
    await setup.waitForFrame(
      (frame) => frame.includes("Choose something sensible") && frame.includes("+ 1 thought"),
    )
    const lines = setup.captureCharFrame().split("\n")
    const row = lines.findIndex((line) => line.includes("Choose something sensible"))
    expect(row).toBeGreaterThanOrEqual(0)
    expect(lines[row]!.startsWith("  ┃")).toBe(true)
    expect(lines[row]).not.toContain("◌")
    expect(lines.some((line) => line.includes("+ 1 thought"))).toBe(true)
  })
}, 20000)

test("box mode appends the compact footer to the final paragraph", async () => {
  await withSession({ prompt: { border: "box" }, session: { verbosity: "low", tps: true } }, footer, async (setup) => {
    await setup.waitForFrame((frame) => frame.includes("Done·B·Ergo·5.0s·40.0t/s"))
    const lines = setup.captureCharFrame().split("\n")
    const line = lines.find((line) => line.includes("Done·B·Ergo·5.0s·40.0t/s"))
    expect(line).toBeDefined()
    expect(lines.filter((line) => line.includes("B·Ergo")).length).toBe(1)
  })
}, 20000)

test("non-box mode keeps the standalone activity row", async () => {
  await withSession({}, history, async (setup) => {
    await setup.waitForFrame((frame) => frame.includes("One more lookup") && frame.includes("+ 1 thought, 1 read"))
    const lines = setup.captureCharFrame().split("\n")
    const row = lines.findIndex((line) => line.includes("One more lookup"))
    expect(row).toBeGreaterThanOrEqual(0)
    expect(lines[row]).not.toContain("◌")
    expect(lines.some((line) => line.includes("+ 1 thought, 1 read"))).toBe(true)
  })
}, 20000)

const shellHistory: SessionMessageInfo[] = [
  { type: "user", id: "user-shell", text: "Run it", time: { created: 0 } },
  {
    type: "assistant",
    id: "assistant-shell",
    agent: "build",
    model,
    finish: "stop",
    time: { created: 1, completed: 4 },
    content: [
      { type: "reasoning", text: "Planning the command", time: { created: 1, completed: 2 } },
      {
        type: "tool",
        id: "shell-done",
        name: "shell",
        time: { created: 2, completed: 3 },
        state: {
          status: "completed",
          input: { command: "cd /tmp && ls" },
          content: [{ type: "text", text: "file" }],
          metadata: {},
        },
      },
      { type: "text", text: "Done." },
    ],
  },
]

test("an expanded shell command starts next to the dotted rail", async () => {
  await withSession({ prompt: { border: "box" } }, shellHistory, async (setup) => {
    await setup.waitForFrame((frame) => frame.includes("Run it +") && frame.includes("1◌"))
    const initial = setup.captureCharFrame().split("\n")
    const row = initial.findIndex((line) => line.includes("Run it +"))
    setup.renderer.clearSelection()
    await setup.mockMouse.click(initial[row]!.indexOf("1◌") + 1, row)
    await setup.waitForFrame((frame) => frame.includes("1 command") && frame.includes("1 thought"))
    const lines = setup.captureCharFrame().split("\n")
    const command = lines.findIndex((line) => line.includes("$ cd /tmp && ls"))
    expect(command).toBeGreaterThanOrEqual(0)
    expect(lines[command]!.startsWith("  ┆$ cd /tmp && ls")).toBe(true)
    expect(lines[command]).not.toContain("┌")
    expect(lines[command]).not.toContain("┃")
  })
}, 20000)

test("hyphenation draws a hyphen only at the rendered wrap point", async () => {
  const original = hyphenation[1]!.type === "assistant" ? hyphenation[1]!.content[0] : undefined
  const text = original?.type === "text" ? original.text : ""
  await withSession(
    { prompt: { border: "box" }, session: { hyphenation: true } },
    hyphenation,
    async (setup) => {
      await setup.waitForFrame((frame) => frame.includes("gar-") || frame.includes("garden"))
      const frame = setup.captureCharFrame()
      expect(frame).toMatch(/gar-\s*\n\s*den/)
      expect(frame).not.toContain("\u00ad")
      expect(text).toBe("A certain king had a beautiful garden")
    },
    18,
  )
}, 20000)

test("hyphenation is opt-in", async () => {
  await withSession(
    { prompt: { border: "box" } },
    hyphenation,
    async (setup) => {
      await setup.waitForFrame((frame) => frame.includes("beautiful") || frame.includes("beauti"))
      const frame = setup.captureCharFrame()
      expect(frame).not.toContain("\u00ad")
      expect(frame).not.toContain("gar-")
    },
    18,
  )
}, 20000)

test("box prompt text touches the vertical borders", async () => {
  await withSession({ prompt: { border: "box" } }, history, async (setup) => {
    await setup.waitForFrame((frame) => frame.includes("One more lookup"))
    const initial = setup.captureCharFrame().split("\n")
    const top = initial.findIndex((line) => line.includes("╭"))
    expect(top).toBeGreaterThanOrEqual(0)
    await setup.mockMouse.click(2, top + 1)
    setup.mockInput.typeText("FLUSH")
    await setup.waitForFrame((frame) => frame.includes("FLUSH"))
    const lines = setup.captureCharFrame().split("\n")
    const row = lines.findIndex((line) => line.includes("FLUSH"))
    expect(row).toBeGreaterThanOrEqual(0)
    expect(lines[row]!.startsWith("│FLUSH")).toBe(true)
  })
}, 20000)

test("paragraphs drop the pilcrow and section inset while lists keep their position", async () => {
  await withSession({ prompt: { border: "box" } }, sectioned, async (setup) => {
    await setup.waitForFrame((frame) => frame.includes("Heading") && frame.includes("item one"))
    const lines = setup.captureCharFrame().split("\n")
    const heading = lines.findIndex((line) => line.includes("Heading"))
    const paragraph = lines.findIndex((line) => line.includes("First paragraph."))
    const list = lines.findIndex((line) => line.includes("- item one"))
    expect(heading).toBeGreaterThanOrEqual(0)
    expect(paragraph).toBeGreaterThanOrEqual(0)
    expect(list).toBeGreaterThanOrEqual(0)
    expect(lines[heading]!.startsWith(" Heading")).toBe(true)
    expect(lines[paragraph]!.startsWith(" First paragraph.")).toBe(true)
    expect(lines[list]!.startsWith("  - item one")).toBe(true)
  })
}, 20000)

const longUser: SessionMessageInfo[] = [
  {
    type: "user",
    id: "user-long",
    text: "Wrap this prompt across several lines so every row shows the quote marker.",
    time: { created: 0 },
  },
  {
    type: "assistant",
    id: "assistant-long",
    agent: "build",
    model,
    finish: "stop",
    time: { created: 1, completed: 2 },
    content: [{ type: "text", text: "Done." }],
  },
]

test("box user messages prefix every wrapped line", async () => {
  await withSession(
    { prompt: { border: "box" } },
    longUser,
    async (setup) => {
      await setup.waitForFrame((frame) => frame.includes("Done."))
      const lines = setup.captureCharFrame().split("\n")
      const quoted = lines.filter((line) => line.startsWith(">"))
      expect(quoted.length).toBeGreaterThan(1)
      for (const line of quoted) expect(line.startsWith("> ")).toBe(true)
    },
    40,
  )
}, 20000)

const footerList: SessionMessageInfo[] = [
  { type: "user", id: "user-footer-list", text: "Work", time: { created: 0 } },
  {
    type: "assistant",
    id: "assistant-footer-list",
    agent: "build",
    model,
    finish: "stop",
    time: { created: 1000, streamed: 2000, completed: 5000 },
    tokens: { input: 0, output: 40, reasoning: 0, cache: { read: 0, write: 0 } },
    content: [{ type: "text", text: "- Nothing pushed. Restart opencode-eink to load it." }],
  },
]

test("box mode appends the compact footer to the final list item paragraph", async () => {
  await withSession({ prompt: { border: "box" }, session: { verbosity: "low", tps: true } }, footerList, async (setup) => {
    await setup.waitForFrame((frame) => frame.includes("load it.·B·Ergo·5.0s·40.0t/s"))
    const lines = setup.captureCharFrame().split("\n")
    const line = lines.find((line) => line.includes("load it.·B·Ergo·5.0s·40.0t/s"))
    expect(line).toBeDefined()
    expect(line!.startsWith(" - Nothing pushed.")).toBe(true)
    expect(lines.filter((line) => line.includes("B·Ergo")).length).toBe(1)
  })
}, 20000)

const footerListCode: SessionMessageInfo[] = [
  { type: "user", id: "user-footer-list-code", text: "Work", time: { created: 0 } },
  {
    type: "assistant",
    id: "assistant-footer-list-code",
    agent: "build",
    model,
    finish: "stop",
    time: { created: 1000, streamed: 2000, completed: 5000 },
    tokens: { input: 0, output: 40, reasoning: 0, cache: { read: 0, write: 0 } },
    content: [{ type: "text", text: "- item\n\n  ```sh\n  echo hi\n  ```" }],
  },
]

test("a list ending in a code block keeps the compact footer on its own row", async () => {
  await withSession({ prompt: { border: "box" }, session: { verbosity: "low", tps: true } }, footerListCode, async (setup) => {
    await setup.waitForFrame((frame) => frame.includes("echo hi") && frame.includes("B·Ergo"))
    const lines = setup.captureCharFrame().split("\n")
    const footer = lines.find((line) => line.includes("B·Ergo"))
    expect(footer).toBeDefined()
    expect(footer).not.toContain("item")
    expect(footer).not.toContain("echo hi")
  })
}, 20000)

const compactionSections: SessionMessageInfo[] = [
  {
    type: "compaction",
    id: "compaction-sections",
    status: "completed",
    reason: "auto",
    summary: "Earlier work\n\n## Important Context\n\n- Current committed history\n- Nothing has been pushed",
    time: { created: 0 },
  },
  {
    type: "assistant",
    id: "assistant-after-compaction-sections",
    agent: "build",
    model,
    finish: "stop",
    time: { created: 1, completed: 3 },
    content: [{ type: "text", text: "Continuing." }],
  },
]

test("box compaction summaries drop blank rows around headings", async () => {
  await withSession({ prompt: { border: "box" } }, compactionSections, async (setup) => {
    await setup.waitForFrame((frame) => frame.includes("Important Context") && frame.includes("Nothing has been pushed"))
    const lines = setup.captureCharFrame().split("\n")
    const heading = lines.findIndex((line) => line.includes("Important Context"))
    expect(heading).toBeGreaterThan(0)
    expect(lines[heading - 1]).toContain("Earlier work")
    expect(lines[heading + 1]).toContain("- Current committed history")
  })
}, 20000)

test("non-box compaction summaries keep their markdown block gaps", async () => {
  await withSession({}, compactionSections, async (setup) => {
    await setup.waitForFrame((frame) => frame.includes("Important Context") && frame.includes("Nothing has been pushed"))
    const lines = setup.captureCharFrame().split("\n")
    const heading = lines.findIndex((line) => line.includes("Important Context"))
    expect(heading).toBeGreaterThan(0)
    expect(lines[heading - 1]!.trim()).toBe("")
    expect(lines[heading + 1]!.trim()).toBe("")
  })
}, 20000)

const asciiContent: SessionMessageInfo[] = [
  { type: "user", id: "user-ascii", text: "café → 漢字", time: { created: 0 } },
  {
    type: "assistant",
    id: "assistant-ascii",
    agent: "build",
    model,
    finish: "stop",
    time: { created: 1, completed: 2 },
    content: [{ type: "text", text: "“quoted” …" }],
  },
]

test("ASCII mode changes interface chrome but preserves message text", async () => {
  const previous = process.env.OPENCODE_ASCII
  process.env.OPENCODE_ASCII = "1"
  try {
    await withSession({ prompt: { border: "box" } }, asciiContent, async (setup) => {
      await setup.waitForFrame((frame) => frame.includes("café") && frame.includes("quoted"))
      const frame = setup.captureCharFrame()
      expect(frame).toContain("café → 漢字")
      expect(frame).toContain("“quoted” …")
      expect(frame).toContain("-B-Ergo-2ms")
      const chrome = frame
        .split("\n")
        .filter((line) => !line.includes("café") && !line.includes("quoted"))
        .join("\n")
      expect(chrome).not.toMatch(/[^\x00-\x7F]/)
      const prompt = frame.split("\n").find((line) => line.startsWith("+") && line.includes("---"))
      expect(prompt).toBeDefined()
    })
  } finally {
    if (previous === undefined) delete process.env.OPENCODE_ASCII
    else process.env.OPENCODE_ASCII = previous
    asciiMode()
  }
}, 20000)

async function withEinkTheme(run: () => Promise<void>) {
  const previous = process.env.OPENCODE_TUI_THEME_FILE
  process.env.OPENCODE_TUI_THEME_FILE = new URL("../../../../../eink/themes/eink.json", import.meta.url).pathname
  try {
    await run()
  } finally {
    if (previous === undefined) delete process.env.OPENCODE_TUI_THEME_FILE
    else process.env.OPENCODE_TUI_THEME_FILE = previous
  }
}

function expectOpaqueThoughts(setup: Setup, color: [number, number, number, number] = [0, 0, 0, 255]) {
  const spans = setup
    .captureSpans()
    .lines.flatMap((line) => line.spans)
    .filter((span) => span.text.includes("Thought"))
  expect(spans.length).toBeGreaterThan(0)
  for (const span of spans) {
    expect(span.fg.toInts()).toEqual(color)
    expect(span.attributes).toBe(0)
  }
}

test("e-ink thought headers are opaque", async () => {
  await withEinkTheme(() =>
    withSession(
      { prompt: { border: "box" }, theme: { name: "eink", mode: "light" }, session: { verbosity: "high" } },
      initialThought,
      async (setup) => {
        await setup.waitForFrame((frame) => frame.includes("Thought"))
        expectOpaqueThoughts(setup)
      },
      70,
    ),
  )
}, 20000)

test("e-ink dark thought headers are white", async () => {
  await withEinkTheme(() =>
    withSession(
      { prompt: { border: "box" }, theme: { name: "eink", mode: "system" }, session: { verbosity: "high" } },
      initialThought,
      async (setup) => {
        await setup.waitForFrame((frame) => frame.includes("Thought"))
        expectOpaqueThoughts(setup, [255, 255, 255, 255])
      },
      70,
    ),
  )
}, 20000)

test("e-ink grouped thought summaries are opaque", async () => {
  await withEinkTheme(() =>
    withSession(
      { prompt: { border: "box" }, theme: { name: "eink", mode: "light" }, session: { verbosity: "low" } },
      initialThought,
      async (setup) => {
        await setup.waitForFrame((frame) => frame.includes("Choose something sensible +1◌"))
        const lines = setup.captureCharFrame().split("\n")
        const row = lines.findIndex((line) => line.includes("Choose something sensible"))
        const column = lines[row]!.indexOf("1◌") + 1
        setup.renderer.clearSelection()
        await setup.mockMouse.click(column, row)
        await setup.waitForFrame((frame) => frame.includes("Thought"))
        expectOpaqueThoughts(setup)
      },
      70,
    ),
  )
}, 20000)
