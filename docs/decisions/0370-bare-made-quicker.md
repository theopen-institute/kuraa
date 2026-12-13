---
status: done
area: apps
---
# 0370 · Bare made quicker where it was slower

[0358](0358-where-bares-time-goes.md) measured where the host under Bare is slower than under Node once the runtime's
fixed start is set aside, and the owner chose Bare for phones (2026-12-04). Four of its findings, taken in turn at the
owner's asking, each merged on its own and added here as it is:

1. **Calls to libgit2's thread**: every message copied in JavaScript (bare-structured-clone).
2. **The first commit of many files**: thousands of Node-API calls, each a layer more under Bare.
3. **A folder's listing**: bare-fs reads 32 names a request, with a path made for each.
4. **Node's globals at the start**: fetch, web crypto, workers and WebSocket loaded before the host runs.

Measured on this Mac (Apple silicon), Bare 1.39, Node 24.20, the computer's load given with each.

## 1 · Large answers to and from libgit2's thread carried as JSON

**Status: built.** Bare copies a message between threads in JavaScript: bare-structured-clone walks the value and
encodes it again, and the other side decodes it, where Node uses V8's serializer, in C++. Timed alone
([wire-probe.ts](../../packages/host-bare/src/wire-probe.ts), best of five, load 5–6), each message as the thread's
are:

| | Node, cloned | Node, JSON | Bare, cloned | Bare, JSON |
|---|---:|---:|---:|---:|
| 5,000 small calls, one at a time | 51 ms | 44 | 76 | 79 |
| 2,000 calls carrying 3 kB | 21 | 34 | 41 | 43 |
| 20 calls carrying 5,000 entries (a listing) | 98 | 74 | 165 | **40** |

So under Bare a large answer goes quicker as JSON text (V8's own JSON, and one string copied) than Node's clone; a
small one gains nothing, its cost being in the message itself. [wire.ts](../../packages/host/src/wire.ts), on both
sides (repositoryThreaded.ts, libgitWorker.ts): under Bare, a call's arguments or its answer that hold 256 values or
more and are made only of what JSON gives back as it was (plain objects and arrays, strings, finite numbers,
booleans, null; an object's property left undefined, which a reader finds undefined either way) go as JSON; anything
else (bytes, a Date, a Map, an instance of a class, a small value) as it is. Under Node all as before. An answer that
came as JSON is not walked again for bytes to make Buffers of (the host did so for every answer, copying each array).

In the host (`profile.ts micro`, libgit2 on its thread, load 5.2–5.6), Bare with it against without: **20 listings of
1,000 files 45 ms → 27 ms (−40%)**, Node's 37–38; 2,000 resolves, 500 blobs read and 200 written as they were (small
answers, or bytes). What is left of a call's cost under Bare, about 8 µs more than Node's for each, is bare-worker's
message itself.

Tried: [wire.test.ts](../../packages/host/test/wire.test.ts) (what goes as JSON and what does not, and that it comes
back the same), and bare.test.ts, the host under Bare committing and listing through its thread.

## 2 · The first commit: each folder read once, the index asked only where it holds something

**Status: built.** 0358 measured a first commit of 5,000 notes 25% slower under Bare (5.01 s against 6.26) and put
it down to Node-API calls, about ten a file, each a layer more under Bare. Measured again on today's main, the
difference was 4–9% (libgit2 in place 4.71 s against 4.94, on its thread 4.53 against 4.95, load 4.5–7), and the
calls are not where it is: 50,000 of them at even 40 ns more each is 2 ms. Timed phase by phase inside `commitAll`
and `stageInto` (load about 6, libgit2 in place, one round):

| First commit of 5,000 notes | Node | Bare |
|---|---:|---:|
| status | 34 ms | 48 |
| before staging's loop: whether each path is there in exactly its case | ~440 | ~810 |
| for each new file, what the index holds under its name as a folder taken out (libgit2's `removeAll`) | 949 | 956 |
| each file added (libgit2 reads, hashes, compresses and writes it) | 3,022 | 2,824 |
| everything else in the loop (lstat, the index looked in, ignored or not) | 111 | 83 |
| the tree written | 224 | 235 |

So Bare's difference was in one place, `existsExactly` (worktree-paths.ts): for each path, to tell a rename in case
alone on a file system that ignores case, it read the path's whole folder, 5,000 listings of 100 names, and a listing
is where Bare is slower (§3). And 0.95 s under either runtime went to libgit2's `removeAll`, called for every new file
and walking all the index's entries each time (it grows as the square of the files staged), almost always to find
nothing.

Built, in [repositoryLibgit.ts](../../packages/host/src/repositoryLibgit.ts)'s `stageInto`:

- **Each folder read once** for all the paths asked of it in one staging (`existsExactly` takes a map of the folders
  read), and the paths not there found by a set, not by looking through the list for each.
- **Taken out only where the index holds something.** A file new to the index may have been tracked as a folder, or
  one of its folders as a file; what is there is now taken out only where the index holds a file at that folder, or
  files under that name. An empty index (a first commit) holds nothing; otherwise the first few are looked for by
  libgit2 at each path as before (a commit of a few files in a large workspace reads no more), and past those the
  index's entries are read once. A file staged meanwhile cannot be in the way of another (a file on disk is not
  where another's folder is), so what the index held when first asked holds for the whole staging.

`profile.ts bench --files 5000` (libgit2 in place, medians of three, load 5.5–6.3): **Node 4.79 s → 3.54 s (−26%),
Bare 4.97 s → 3.65 s (−26%), Bare 1.03× Node** where it was 1.04–1.09×. What is left is libgit2's own work on
each file, a loose object written for each, the same under either runtime.

Tried: repository-libgit.test.ts's staging test (against the git program, as `git add -A` takes each path), with a
folder become a file and a file become a folder staged again among 80 files new to the index, past the first few.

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
