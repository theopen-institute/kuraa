---
status: done
area: components
changes: [0417, 0423]
---
# 0907 · Part of a document replaced, and replies streamed

**Status: asked for by a tester writing an assistant component, approved by the owner (2026-12-18); built.** The
tester's component reads the open document, sends part of it to a model, and puts the model's answer back as it is
written. Two things in the component API made that hard. The open document could only be replaced whole, so a
component that read the text, waited for the answer and then replaced the text undid whatever someone else wrote in the
meantime. A route answered once, at its end, so an answer written over many seconds could only be shown when it was
done. Both are minor additions: nothing a component does now changes.

## Decided

1. **An open document's text replaced in part: `OpenDocument.replaceRange(from, to, text)`** (`shell.document-surface`
   1.1, which changes [0423](0423-the-editor-a-component-its-contract-apart.md) §3). `from` and `to` are positions in
   the document's source text, the same UTF-16 positions `selection()` gives and `text()` counts. The change is the
   person's edit and can be undone, as `replaceText`'s is. It returns `false` where the document is not ready, and
   throws a `RangeError` for positions that are not whole numbers within the text with `from` at or before `to`: a
   mistake in the component, said plainly instead of being clamped. The editor reads its text, splices it and dispatches
   the smallest change (`replaceWithText`), all in one synchronous step, so an edit that arrives from the room
   meanwhile is kept. *Built* (Editor.vue).
2. **Optional for surfaces, always there for readers.** `OpenDocument` is what surfaces give, and a surface built
   against 1.0 gives no `replaceRange`, so the member is optional (`pnpm compat`: a new member a provider must give is
   optional, or it is a major). Readers call page-kit's `replaceInDocument(doc, from, to, text)`. It asks the surface's
   `replaceRange` and, where a surface has none, reads `text()` and gives `replaceText()` in the same step, which is just
   as safe because both are synchronous. `splicedText` is the one check of the positions, shared by the editor and the
   helper. The component fakes' `fakeOpenDocument` gives it too. *Built.*
3. **A route's reply may stream: `reply: streamOf(schema)`** (`kuraa.host` 6.5 serves it, `kuraa.page` 6.1 reads it;
   changes [0417](0417-feature-5-shell-and-surfaces.md) §8). A stream is a third kind of reply beside a schema and
   `BYTES`, declared as both are, with a schema for each chunk. The handler gives an `AsyncIterable` of chunks (an
   `async function*`), and the host checks each chunk against the schema as it sends it, as it checks a JSON reply.
   The page gets the chunks from `ctx.route` as an `AsyncIterable` (`for await (const c of await ctx.route(ASK, …))`),
   as it gets a `Response` for bytes. This needs no new member of the context: `route` answers by what the definition
   says, as it already did for bytes. `streamOf` gives a Standard Schema of the whole reply, an `AsyncIterable` whose
   chunks it checks as they come, carrying the chunk's schema beside it (`stream`). So a definition takes it where it
   takes any reply's schema, and what a handler gives and what the page has follow from its types as for any other
   reply. The types of every route, and of `ctx.route` and `route()`, are as they were (`pnpm compat` finds nothing
   changed for an old component). A third kind of shape beside a schema and `BYTES` was tried first, and it changed
   those types for every route. *Built.*
4. **On the wire, a line of JSON for each chunk** (`application/x-ndjson`, `StreamLine`): `{ chunk }` for each,
   `{ end: true }` after the last, or `{ error: { code, message } }`, the one error shape, where it fails on the way. A
   stream that stops with neither was cut short, and the page says so (`failed`). The host waits for the first chunk
   before it sends anything, so a stream that fails at once fails as any route does, with its status, and `ctx.route`
   rejects. A failure after that is thrown from the page's loop as a `RouteError`. The host says `x-accel-buffering: no`,
   so nginx in front of a server passes each line on as it comes. *Built* (feature-routes.ts, hostApi.ts).
5. **Stopping it.** The page stops a stream by aborting the input's `signal` or by leaving its loop, which cancels the
   response. The host then aborts the handler's `signal`, as for any route, and ends the handler's iterator
   (`return()`), so that its `finally` runs. A chunk that does not match the schema ends the stream with a `failed`
   line and ends the handler too. `callRoute`, the host-kit helper for a component's own tests, does the same without a
   server: each chunk is checked, and the first is awaited before it answers. *Built.*
6. **On every device.** The page reaches its host by fetch everywhere: the desktop app's and a browser's over HTTP, and
   the phone's on loopback to the host Bare runs, whose HTTP (bare-http1) sends a reply of unknown length in chunks. So
   a stream comes chunk by chunk on a phone too, with no fallback needed. Where an engine cannot read a response body
   as it arrives, the page reads it whole and gives the chunks at the end. No engine Kuraa runs in lacks it today.
   *Built.*

## Not decided

- Whether a body may stream too (a recording sent as it is made). Nothing has asked for it, so `defineRoute` refuses a
  stream as a body for now. *Known limit.*

## Later

- An outside surface (not Kuraa's editor) that gives `replaceRange` of its own: none exists yet; `replaceInDocument`
  covers those that don't. *Known limit.*
