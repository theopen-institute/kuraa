---
status: done
area: process
---
# 0335 · The review's small fixes

> Follows the second review of the core (3 December 2026, kept outside the repository): its section 9's first step,
> "small and safe", and three of its section 7 findings. No contract changes.

**Status: built.** The owner, section 4 done: *"okay, keep going"*.

## What is built

- **The server's proxy lets go when the browser does** (finding 2). A clone or a download through a server, cancelled
  in the browser, kept the seat's request running until it finished. The server now handles a browser gone, and a
  seat's answer cut off, as the hub's own proxy has since it was fixed: the request to the seat is destroyed, and so is
  the browser's answer. `packages/server/test/web-proxy.test.ts` tries `pass` with a stand-in for the seat's hub,
  with the hub's three tests.
- **Downloads named by the `content-disposition` library** (finding 3). By hand, a name went in as
  `filename*=UTF-8''<encodeURIComponent>`, which leaves `'` as it is, RFC 8187's delimiter: a document called
  *Peter's draft* came down under a name no browser could read. The library (jshttp's, no dependencies, so the phone's
  host takes it too) writes a plain `filename=` where the name allows one, else `filename*` with a plain fallback. The
  three places that wrote it (a render's output, its made-from zip, a feature's or format's file) use it.
- **The server sizes folders through `p-limit`**. Two at a time, as 0121 says; by hand, a third waited for the last
  one begun rather than the first to finish, so the two slots were often one.
- **A render's state, and its output, written whole or not at all** (finding 4) with the host's `writeAtomic`
  (synced, then renamed). A torn `<format>.json` made `saved()` say there was nothing, and the output was forgotten.
  And a render is kept before it stops being live: between the two it had been neither, and a question in that
  moment (what it was made from, as a page asks just as it finishes) was told there was nothing; the slower, synced
  write made the moment long enough for a test to land in it.

## Kept

- **The renders' `Slots`**: it is a queue as p-limit is, but it gives a waiting render back when the host closes and
  says that one waits, which p-limit does not; it stays.
- **The cookie library, and `writeAtomic` everywhere** (the review's other step-1 items) are not in this change: the
  cookies are few and correct, and moving every hand-made write onto `writeAtomic`, then `JsonStore` (0249), is a
  change of its own.
