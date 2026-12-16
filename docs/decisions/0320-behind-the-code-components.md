---
status: done
area: run
---
# 0320 · Whether a chunk is behind, the code component's

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0322](0322-a-chunks-run-controls-the-code-components.md) and [0840](0840-a-sessions-state-named-and-kept.md).
<!-- /made -->

> Follows [0319](0319-device-data.md): the second review of the core (3 December 2026, kept outside the repository),
> its section 2 ("code chunks' behind logic … to `@kuraa/code`"). Interprets [0092](0092-running-code-is-a-component.md)
> (running code is a component).

**Status: built; amended by [0322](0322-a-chunks-run-controls-the-code-components.md)**, which gives the code component
the whole of a chunk's run controls (`CodeService.drawChunks`) in place of `adviseChunks`. The owner: *"then do the
behind marker"*.

## Why

Whether a chunk's output, or running it now, misses the code above as it now reads was the client's: `upstream.ts`
(matching a session's steps to the chunks above), its words in the client's strings (`chunk “table” changed since`,
Rebuild above and its reasons), and the chunk view asking the runner for both. What a session's steps mean for the
chunks above is the code component's business; the chunk view, its Run button and its outputs stay the core's for
now (the review's "later").

## What the contract gains (unreleased)

- **`CodeService.adviseChunks(advise)`** (feature 4.3): a component says what is shown with each code chunk. It is
  asked as each chunk is drawn, with a `CodeChunkState`: the chunk (`CodeChunkKey` and its engine), the chunks above
  it that its engine runs as they now read, what its output's session had run before it (`outputAfter`, null where
  there is no output or it is from before that was kept), and what its engine's session here will have run, runs queued
  counted (`session`, null where it is another engine's). It answers a `ChunkAdvice`: a `marker` beside the output
  (its text and title) and `runFirst` beside Run (a label, a title, and the chunks above to run, by index). The first
  advisor's answer is taken; one that throws says nothing.

The core draws them as it drew its own (`.chunk-stale.upstream`, the `rebuild` button), and runs the chunks named.
Its own marker for a chunk whose code changed since its output (`code changed since`) stays: that is the run's.

## The code component's

`@kuraa/code`'s client half (`behind.ts`, moved from the client's `upstream.ts`, with its words) advises on every
chunk while it is in use: the first chunk above an output ran without as it now reads, said beside it; and the chunks
above the session lacks as they read, from the first of them down, offered as **Run above** (nothing has run) or
**Rebuild above**.

## What stays

The run keys' lines on the Markdown and shortcuts sheet (**Code chunks**: Run the chunk, Run the line) stay the
client's, beside the chunk view that binds them; they move with the run controls.

## What it costs

With the code component off, no output is marked as behind and nothing is offered above Run.
