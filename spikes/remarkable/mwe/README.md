# rmapi-js 14.4.3: three reproductions

Each runs against a local stand-in for reMarkable's cloud (`stub.mjs`, the endpoints rmapi-js uses, schema 4),
so no account is needed; `4-live-hang.mjs` optionally runs against a real one. Node 24.

```
npm install
node 1-no-time-limit.mjs          # a stalled request: listItems() never settles
node 2-highlights-in-scene.mjs    # Paper Pro highlights: getHighlightPages() finds none, getRmPages() has five
node 3-parser-not-exported.mjs    # the .rm parser cannot be reached for a local file
node 3b-parser-needs-its-polyfill.mjs   # reached by path, rm6.js drops the author table on Node 24
RMAPI_DEVICE_TOKEN=… node 4-live-hang.mjs 6        # optional, real account, read only: how often a listing hangs
RMAPI_DEVICE_TOKEN=… node 4-live-hang.mjs 6 64     # the same, at most 64 requests at once
```

`fixture/` is one PDF as the cloud holds it after being highlighted on a reMarkable Paper Pro (its `.content`,
`.metadata`, the PDF, and the highlighted page's `.rm`), with the handwriting on it taken out and the tablet's
id in the page's author table replaced by a made-up one. The PDF's text is a made-up field note.

---

## Issue 1: a request with no time limit, and every item asked for at once, hang `listItems()` on the real cloud

**What happens.** On a schema-4 account with 397 items, `listItems(true)` from a fresh client (an empty
cache) never settles in about half of all listings: 3 of 6 in one run, and earlier one process in three. In the
hangs, one request (its headers, or its body) never comes back. In a script, Node may then simply end
(*Detected unsettled top-level await*), with no error.

**Why.** `listItems()` asks for every item at once (`Promise.all` over every entry, each 2–3 requests: 530–600 in
flight at the peak here), and `#authedFetch` gives a request no time limit and takes no `AbortSignal`, so a
request the cloud (or the connection) leaves hanging is waited on forever. `1-no-time-limit.mjs` shows the
second part deterministically: one request the stub never answers, and `listItems()` never settles.

**Measured** (`4-live-hang.mjs`, wrapping `fetch`): no limit, 3 of 6 never finished; at most 16 requests at
once, 0 of 6 (about 45 s each); at most 64 at once, 0 of 6, in 13–21 s, as fast as with no limit.

**Suggested.** A time limit per request (`AbortSignal.timeout`, retried as a transient failure, except the
root `PUT`), and a bound on requests in flight (64 seemed right here), both options of `remarkable()` /
`session()`; and an `AbortSignal` callers can pass.

**Severity: high.** Any program listing a library of a few hundred items hangs often, and cannot tell slow from
stuck without wrapping every call itself.

## Issue 2: `getHighlightPages()` finds no highlights made on a Paper Pro

**What happens.** A PDF highlighted on a Paper Pro (software 3.x, 2026) has no `.highlights/` files: each
highlight is a glyph item (`sceneGlyphItem`) in the page's own `.rm` scene, with its text, offsets and
rectangles. `getHighlightPages()` reads only the `.highlights/` files, so it returns an empty map;
`getRmPages()` shows all five (`2-highlights-in-scene.mjs`).

**Suggested.** Read glyph items from the scene too (or instead, where there are no `.highlights/` files), or say
in the docs that these devices keep highlights in the scene. It would also help to document the units: a
highlight's rectangles came out at about 3.18 units to the PDF point (229 dpi), a stroke's at about 2.65 (the
page fitted to the Paper Pro's 1620-pixel width), both from the page's top centre, while `paperSize` says
1404 × 1872.

**Severity: medium.** The API answers wrongly without an error (no highlights, where there are five), but
`getRmPages()` is a workaround.

## Issue 3: the `.rm` parser cannot be used on a file that did not come from the cloud

**What happens.** `parseRm`, `parseRmScene`, `serializeRm` and `serializeRmScene` are not exported from
`rmapi-js`, and the package's `exports` closes `dist/` (`ERR_PACKAGE_PATH_NOT_EXPORTED`), so a page read from a
backup, over USB or over SSH cannot be parsed (`3-parser-not-exported.mjs`).

**And, reached by path** (`3b-parser-needs-its-polyfill.mjs`): `rm6.js` uses `Uint8Array.prototype.toHex()`,
whose core-js polyfill only `raw.js` imports. On Node 24, which lacks it, `rm6.js` loaded alone reads a page's
author table (block 9) as an unknown block, `authors` empty, with no error; with `raw.js` loaded, it reads it.

**Suggested.** Export the parser (or a `rmapi-js/rm` entry point), and have `rm6.js` import the polyfills it uses.

**Severity: low** (a request for something not offered), but the polyfill would matter as soon as it is.
