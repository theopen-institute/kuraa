---
status: done
area: apps
changes: [0934, 1079, 1083]
---
# 1085 · A connection that dies without a word, on the phone's host

**Status: done (2026-12-29).** Shown by a test under Bare on a Mac, which failed first. Untried on an iPhone.

The owner's iPhone logged `Cannot read properties of null (reading 'byteLength')` a dozen times in four days, mostly as
the app came back or was woken. [0934](0934-device-data-signed-again-after-a-key-change.md) had found the cause, and patched
`ws`: as a socket closes, `ws` asks how much it still holds (`_readableState.length`), which the streams of Bare, the
phone's runtime, do not say; so it reads with nothing there, and the `null` it writes on is thrown.

The patch never reached the rooms, which carry each open document. They are served by `crossws`, whose build has a copy
of `ws` of its own inside it. So every document whose connection died without a goodbye, as one does while the app is
suspended, threw in the host.

What came of it: on the phone the error is caught at the last, so the host went on (1079 and 1083 say it ended the host:
it did not), but the closing stopped half way, and a page that was gone was kept in its document's room. More than twenty
in a minute would stop the host. A host under Bare without that last catch ends at once, as the test's did.

## What it decides

1. **Bare's streams say how much they hold, as Node's do** (`length`, set once for the whole bundle: `build.mjs`), in
   place of a patch for each copy of `ws`. None is held once a stream is over, as nothing can be read of it then.
   *Built.*
2. **The patch to `ws` goes.** *Built.*
