# 0370 · Bare made quicker where it was slower

[0358](0358-where-bares-time-goes.md) measured where the host under Bare is slower than under Node once the runtime's
fixed start is set aside, and the owner chose Bare for phones (2026-12-04). Four of its findings, taken in turn at the
owner's asking, each merged on its own and added here as it is:

1. **Calls to libgit2's thread**: every message copied in JavaScript (bare-structured-clone).
2. **The first commit of many files**: thousands of Node-API calls, each a layer more under Bare.
3. **A folder's listing**: bare-fs reads 32 names a request, with a path made for each.
4. **Node's globals at the start**: fetch, web crypto, workers and WebSocket loaded before the host runs.

Measured on this Mac (Apple silicon), Bare 1.39, Node 24.20, the computer's load given with each.

## 3 · A folder's listing read 1,024 names a request

**Status: built.** bare-fs's `readdir` opens the folder and reads it 32 names a request, and for each entry joins a
path and makes it relative again, which a listing that is not recursive needs neither of. host-bare's
[readdir.ts](../../packages/host-bare/src/readdir.ts), put in for Node's names by the build (`fs.readdir` with a
callback or promised, `fs.readdirSync`, `fs.promises.readdir`, and `readdir` of `fs/promises`, which the host and
chokidar use), opens it with bare-fs's own `opendir` asking 1,024 names a request and takes each entry's name as it
comes; a recursive listing, or one of a path given as a URL or bytes, is left to bare-fs's own. Names and entries as
Node gives them (text in the encoding asked for, bytes for `'buffer'`), its errors opendir's, as bare-fs's own are.

`profile.ts micro`'s listings (500 of a folder of 100, load 4.5–5.3), Bare against Bare: **waited for 82 ms → 64 ms
(−22%), promised 126 ms → 86 ms (−32%)**; Node took 31–34 and 38–62. What is left is in bare-fs's `Dir` itself, each
name copied into a `Buffer` and then made a string, an entry made for it: taking a request's names at once, not one
promise each, gained nothing (tried). Level with Node would need the whole folder read in one native call (libuv's
`scandir`, as Node does), bare-fs's to give.

Tried: [readdir.test.ts](../../packages/host-bare/test/readdir.test.ts), the same functions made of Node's own `opendir`,
against Node's `readdir` in each of its forms (1,502 names, more than one request's worth; a folder among them; a name
not in ASCII; bytes; recursive; a folder not there, promised and told to a callback); and bare.test.ts, the host under
Bare on it.

## 4 · Node's globals loaded when first asked for

**Status: built.** host-bare's build (build.mjs) gives each entry Node's globals as bare-node-runtime/global sets them,
but fetch (`Request`, `Response`, `Headers`), web crypto, `MessageChannel` (and `MessagePort`, `BroadcastChannel`) and
`WebSocket` each made a getter that loads its module when first asked for, as 0358 measured it (`--lazy-globals`, now
the default; `--eager-globals` for the old way, which profile.ts takes to compare). The Node version they report is
read from bare-node-runtime's own, not written again.

What it gains is small: **the entry running 9 ms sooner** (214 ms against 223, opening a workspace, seven starts each,
load 4), **serving no sooner** (344 against 342), and resident memory once serving the same (about 145 MB either way,
five starts each, load 3.2). Why no more: the host asks for one of them at its start after all. crossws (the
WebSocket layer under Hocuspocus, live editing's server) sets a class's prototype to `Request.prototype` as its module is evaluated, so fetch is
loaded then; web crypto, workers and WebSocket are not asked for at the start. Kept as it is: it costs nothing, and a
phone's slower processor pays more for each module loaded.
