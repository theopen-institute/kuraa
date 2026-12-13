---
status: done
area: components
---
# 0162 · The host's checks, and small parts, from libraries

> Follows [0136](0136-what-a-review-of-the-whole-application-found.md) (what a request may send, and
> the static files' folder), [0127](0127-a-tauri-shell.md) (watching each folder on Linux) and
> [0154](0154-search-by-words.md) (the contract's `disk` event, from file watching).

**Status: built.** The owner prefers established libraries to code of our own where a library does
the job. Parts of the host that were written by hand are now libraries: what requests and settings
say is checked by zod schemas, files are watched by chokidar, the web client is served by sirv,
versions are semver's, and a program is found by `which`. What each refuses, and in what words, is
as before, except where said below.

## What changed

- **What a request sends** (`input.ts`). Each route of the host's API says what its body and query
  are as a zod schema (zod 4), in place of some forty checks by hand (`str(v, name)`, `typeof`). What
  does not fit is refused, 400, with the schema's words for the first thing wrong: *Missing path*,
  *Not a chunk*, *A link lasts some hours…*, as before. A field that was always taken leniently (a
  title that is not text: none; a message of spaces: none) says so with `.catch`. Checks that come
  after something else (running turned off, 403; a document that is not there, 404) still come
  after it: the field is taken as it is, and checked where it is used. A body that is no JSON object
  is refused (*The request's body is a JSON object*), where before its fields were read as missing.
  The hub's joins are a union by `kind`. The JSON-only body, the token, the Host check and the CORS
  rules (`origins.ts`) are as they were.
- **Settings** (`settingsFrom`). One schema for each field, made two ways: strictly (what the app
  saves), where a value that is there but wrong is refused in plain words, as before; leniently (a
  file on disk), where it is the default and a list's wrong items are passed over. A relay's key
  written once in capitals and once not is now one key.
- **The feature contract** (`checkFeatures`). A feature's own shape is a zod schema
  (`FeatureShape`), each message what follows its name, as before; what depends on other features
  (an id or a companion suffix taken, what requires what) is still checked across them. No JSON
  Schema is published from it: a feature is a module of functions, which JSON Schema cannot say,
  and its TypeScript types stay the published interface.
- **Watching files** (`watch.ts`): chokidar 6, which watches as `watch.ts` did by hand: the system's
  recursive watching on macOS and Windows, each folder on Linux (so a file saved by renaming another
  over it is still seen). Git's folders inside `.git` are not looked into; `.git/HEAD` and an
  operation's files are still told, and the `disk` event (0154) hears what it did. Links are never
  followed. Out of watches (ENOSPC, EMFILE), watching stops and says so, as before. Not chokidar 4
  or 5, which watch every file on macOS, each with a handle of its own; chokidar 6 is a rewrite,
  out since October, so it is newer than the rest.
- **The web client** (`serveStaticFrom`): sirv, in place of a table of types and our own reading.
  Only the files in the client's folder when it was listed are served, never one outside it nor a
  dotfile; listed again when `index.html` changes (the client built again while the host runs). A
  path that does not decode is still 400. What Vite names by its content (`assets/`) is kept by the
  browser for good (`immutable`, a year); the rest is asked again each time (`no-cache`, with an
  ETag). A path with an extension that names no file is now 404, not `index.html`.
- **Versions** (`isVersion`, `compareVersions`, and `scripts/release.mjs`): semver's. A version is
  taken only as semver writes one, so `01.2.3` and `1.2.3-a..b`, taken before, are not. The names
  stay, for `peers/node.ts`.
- **Finding a program** (`findExecutable`): `which`, so a file found must be one that may be run, and
  on Windows any of PATHEXT's extensions (`podman.cmd`). Only in the folders listed: `which` on
  Windows looks in the current folder first, which is passed over.

## Not changed

- **Sizes** (`parseSize`, run-kit) stay ours. The `bytes` library reads a size only with its
  unit's `b` (`4gb`); given `4g`, as Podman and our settings write sizes, it reads the number before
  the letter and says 4 bytes, with no error. Using it would need our own pattern in front of it,
  which is all `parseSize` is.
- **R's `renv.lock`** (`engine-r`) stays checked by hand: it is a list of what is allowed, read
  for safety, and plain code says so best.
- **`peers/`** is changed elsewhere, at the same time.
