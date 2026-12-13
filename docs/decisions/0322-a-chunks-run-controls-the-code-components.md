---
status: done
area: run
changes: [0320]
---
# 0322 · A chunk's run controls, the code component's

> Follows [0320](0320-behind-the-code-components.md), which it amends: the second review of the core (3 December 2026,
> kept outside the repository), its section 2 ("code chunks' behind logic … the run controls later"). Interprets
> [0092](0092-running-code-is-a-component.md) (running code is a component).

**Status: built.**

## Why

0320 moved what is said of a chunk that is behind into `@kuraa/code`, and left the rest of a chunk's run controls with
the core's chunk view: how a run waiting or under way stands, Stop, Run, the output's line (who ran it, where, when,
for how long, whether its code changed since) and its outputs, drawn by `nodeviews.ts` and `runs.ts`. Running code is
the code component's (0092); with it off, a document's chunks still showed Run, and ran.

## What the contract gains (unreleased, feature 4.3)

- **`CodeService.drawChunks(draw)`**: a component draws each runnable chunk's run controls and output. The core gives
  it a `CodeChunkView` as each chunk is shown: two elements (`actions`, in its header before Copy; `output`, below its
  code), `state()` (a `CodeChunkRun`: the chunk as 0320 described it, its latest finished run and one waiting or under
  way as `CodeRun`s, whether its code changed since, why code cannot run here now, and what stopped the latest thing
  asked of it here), `onChange`, and `run`, `runFirst(chunks)`, `interrupt` and `clear`. Those return nothing: what
  stops one is in `state().error` until the next. `draw` returns how to stop. The first component to draw takes every
  chunk, as with 0320's advisors.
- **`CODE_RUN_KEYS`**: the keys that run a chunk (⇧⌘↩) and its line or selection (⌘↩), as key bindings write them.
- **`CodeRun`** and **`CodeOutput`**: a run and its outputs, as the contract's own types (the contract names no
  run-kit); run-kit's `RunRecord` is one.
- **Gone: `CodeService.adviseChunks` and `ChunkAdvice`** (0320's, never released). The code component draws the chunk,
  so it says what is behind itself; `ChunkAdvice` is its own (`behind.ts`). `CodeChunkState` stays, as `state().chunk`.

## What moves

`@kuraa/code`'s client half draws every chunk while it is in use (`chunks.ts`): the status and its ticker, Stop (for a
run of this device's), Run (disabled, saying why, where code cannot run here), 0320's Run above and Rebuild above,
the output's line with `code changed since` or 0320's marker and its ×, and the outputs (text, messages, plots, tables).
`renderOutputs` and `describeRun` moved from the client's `runs.ts`, their words from the client's strings, and their
styles from its stylesheet into one the component puts in the page. The run keys' lines on the shortcuts sheet
(**Code chunks**) are the component's `help` now, beside R Markdown's own there.

## What stays the core's

The chunk view and its code, the header's Copy, which chunk a run is (`runs.ts`), and the run keys: they act on the
code being typed (the line, the selection, the cursor moved to the next line), so the core handles them, and only where
a component draws the chunk.

## What it costs

With the code component off, a chunk has no run controls and no output, and its run keys do nothing (⌘↩ leaves the
block, as it does in a chunk that cannot run).
