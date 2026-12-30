---
status: done
area: apps
---
# 0845 · A browser too old says so

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0848](0848-open-kuraa-in-your-browser-when-the-engine-is-too-old.md).
<!-- /made -->

**Status: decided by the owner (2026-12-16); built.** Shown that a new person's Mac stayed on "Opening your
workspaces…" for good, its host answering everything and its log saying nothing wrong: *"yes, do it"*, of a page that
says the engine is too old in place of one that never starts.

## What it was

The desktop app shows its pages in the system's web engine (WKWebView on a Mac), which is updated with the system, not
with Kuraa. The page's code needs Safari 16.4's engine or later: it keeps regular expressions with lookbehind and a
class's static block, which an older Safari cannot even parse. On a Mac kept at macOS 12.0.1 (Safari 15.1) the page
failed as it loaded, drew nothing, and WebKit went on showing the last page drawn, the app's own starting page, so the
window said "Opening your workspaces…" for ever. The app itself asks only for macOS 11 (`LSMinimumSystemVersion`),
which is right: macOS 11 and 12 both take a Safari of 16.4 or later from Software Update. What they need is updating,
not a newer system.

## Decided

1. **The page tests the engine before its code runs** (`apps/web/public/unsupported.js`, a classic script ahead of the
   module in `index.html`): lookbehind in a regular expression, and `structuredClone`; together they stand for Safari
   16.4, Chrome 98, Firefox 94. Where either is missing it shows, in the page, that Kuraa needs a newer engine and
   how to get one, and takes the root away so the page's code, should it start after all, draws nothing over it.
   *Built.*
2. **Said for where it is.** In the desktop app's window (its address carries the shell's connection): *Kuraa needs a
   newer version of this system*, the latest macOS update from Software Update, then open Kuraa again, its files safe.
   In a browser reaching a hub or a server: *This browser is too old for Kuraa*, with the browsers that are not.
   *Built.*
3. **In English only**: the app's languages are in the code that cannot run. *Built.*
4. The wiki's [Known limits](../wiki/Known-limits.md) says what Kuraa needs. *Built.*
5. **Safari 16.4 for everything, PDFs and books too** (the owner, of supporting an older Safari still: *"add the
   polyfills"*). The page itself started on 16.4, but a PDF called what only Safari 18.4 has (pdf.js's modern build:
   `Promise.try`, `URL.parse`, `RegExp.escape`, Uint8Array's base64, `Math.sumPrecise`), and an EPUB what 17.4 has
   (foliate-js: `Object.groupBy`, `Map.groupBy`), so below those they opened to nothing. The PDF view takes pdf.js's
   legacy build, as its text already did (`components/format-pdf/src/view/pdfjs.ts`), which carries polyfills for all
   but `Promise.withResolvers` and `AbortSignal.any`; those two and the groupBys the page fills in before anything
   loads (`apps/web/src/polyfills.ts`), each only where the browser has none. pdf.js's worker code has them too: the
   page lets no worker start (`worker-src 'none'`), so pdf.js runs it on the page. *Built.*

## Not decided

- Supporting Safari before 16.4 (macOS 11 and 12 as they came): the page's code would be built for it (a static
  block), one regular expression of Kuraa's own written without lookbehind, Safari 15.4's `Array.at`, `Object.hasOwn`,
  `structuredClone` and `<dialog>` polyfilled, and 27 style rules with `:has()` would still be lost. Weighed against
  it: every Mac that runs Kuraa takes Safari 16.4 or later from Software Update, free, and nothing here can test an
  old engine (Playwright carries only today's WebKit). Not done for now. *Settled by [0848](0848-open-kuraa-in-your-browser-when-the-engine-is-too-old.md): the owner, weighed again
  for older Macs: "we're sticking with safari 16.4"; where the engine is older, Kuraa opens in another browser.*

## Later

- Should the page's code come to need a newer engine than Safari 16.4 (a regular expression's `v` flag, a library
  calling what Safari 16.4 lacks), the test in `unsupported.js` and its words, or `polyfills.ts`, move with it;
  nothing checks that they do. *Known limit.*
