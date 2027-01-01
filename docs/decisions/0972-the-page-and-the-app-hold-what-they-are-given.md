---
status: done
area: interface
changes: [0196, 0446, 0613, 0683, 0792, 0811]
---
# 0972 · The page and the app hold what they are given: books scrubbed, diagrams fetching nothing, the page never framed

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0976](0976-a-browser-opened-by-a-code-good-once-and-phone-photos-cleaned.md), [1006](1006-the-iphones-reports-of-21-december.md), [1106](1106-small-open-items-the-easy-ones.md) and [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).
<!-- /made -->

> Changes how an EPUB's chapters are scrubbed ([0792](0792-what-the-architecture-review-of-15-december-found.md) A6),
> what a Mermaid diagram may set ([0196](0196-components-from-elsewhere.md)), where the app's addresses carry a hub's
> code ([0613](0613-what-the-core-review-of-10-december-found.md) L23), which host the app's player asks
> ([0811](0811-cloud-voices-on-an-iphone.md)), where the desktop app takes in downloads
> ([0446](0446-two-crashes-of-2026-12-06.md)), and how office files are unzipped
> ([0683](0683-word-files-in-fixed-colours-and-drawn-as-typed.md)).

**Status: asked for by the owner (2026-12-20)**, after a security audit of that day: eight of its findings were about
the page, the desktop and phone apps, and files taken in. Six are built; two are left for the owner (*Not decided*).

## What was wrong, and what is decided

1. **An EPUB chapter skipped the scrubber by writing its type otherwise** (the audit's CP-1, medium). The book's view
   scrubbed only a chapter whose media type was written exactly `application/xhtml+xml` (or HTML, SVG, CSS); one written
   `APPLICATION/XHTML+XML`, or with `; charset=utf-8`, was neither parsed nor scrubbed, and its frame showed it as
   XHTML, scripts, handlers and the web's pictures in it. The page's own policy, which the frame takes in every engine
   tried, still kept its scripts from running; the scrubber, the second guard, was gone. **Decided:** each file's type is
   read as a browser reads it (its essence, in lower case) before foliate-js loads it, so such a chapter is parsed and
   scrubbed as any other; markup given as bytes is not handed on; and a file of any kind not known to run nothing
   (pictures, sounds, films, fonts) is handed to its frame as text, so a way of writing a type not foreseen fails
   closed. Scripts are refused by their type's essence too, and a chapter's `<?xml-stylesheet?>` naming XSLT is dropped
   (the audit's open item (c)). Built.
2. **A Mermaid diagram could have every reader's page fetch an address** (CP-2, medium). A diagram's own settings
   (`%%{init: …}%%`, or `config:` in its front matter) could turn HTML labels back on, and an `<img>` in a label loaded
   as Mermaid drew it, in the reader's page, before Kuraa's check of the drawing: who opened the document, and when,
   told to whoever wrote it; or a request on the reader's network. Reading Mermaid 12.4 further found two more ways: a
   node's own picture (`A@{ img: "https://…" }`, loaded at once), a sequence actor's `icon`, and CSS of a diagram's own
   (`classDef`, `style`) that loads an address (`mask-image: url(…)`). **Decided:** Mermaid is told that `htmlLabels`,
   `themeCSS`, `fontFamily`, `altFontFamily`, `dompurifyConfig`, its MathML and its ids are settings no diagram may
   change (its `secure` list, which it applies at any depth); and a diagram that names a picture in a shape's own data
   that is not plainly an icon's name or a path of the host's, or CSS that loads an address elsewhere, is refused before
   Mermaid draws it: *A diagram may not load pictures or styles from the web.* A diagram's theme, colours and the rest
   of its settings still apply. Built.
3. **The app's page could be framed by a page of the same site** (CP-3, low). The page's policy is a `<meta>`, where
   `frame-ancestors` counts for nothing, and the host sent no header: a page served at another port of the same address
   (another program, or another account on the computer) could show the app in a frame with the person's own storage,
   logged in, and lead their clicks. **Decided:** every file of the web client, as a host, a hub or a server's web
   serves it, goes with `X-Frame-Options: DENY`. Not with a policy of `frame-ancestors 'none'` beside it, as first built: WebKit
   hands a page's policy on to the frames the page makes itself, and refused a book's chapters (`blob:` frames) by it,
   so no EPUB opened in the Mac app's engine (found by `epub-files.spec.ts` in WebKit; Chromium showed them). A policy
   what serves the page set itself (a server's sign-in pages, the render page's) is as it was. Nothing frames the app's
   page: the desktop and phone apps show it on its own, and it frames only what it makes (`blob:`, `srcdoc`). Built.
4. **The hub's code was in the address the app itself made** (CP-3's note, and 0613 L23 beside it). A person's page in
   the phone's one window, the iPhone's own page and the command's printed address carried `?token=`, which goes to the
   host with the request and stays in a browser's history. **Decided:** each now carries it in the fragment
   (`#token=`), as Open in Browser already did; the page reads it there. A link with `?token=` is still read by the web
   page (one typed or kept, and the tests'); it is taken out of the address as before. Built.
5. **The app's player posted, from outside the browser, to any address a page named** (N-2, medium). Its check of the
   host read `http://localhost:1@192.168.1.1/` as this computer (the part before `@` is a name and password), and a
   joined host's page, which is not this app's code, could start a reading. **Decided:** the address is read as a URL
   (http, no name or password, a loopback host); the host is asked only where the page that started the reading is this
   app's hub's (on a computer: not a joined host's), and only at that page's own origin, the hub it is served by;
   otherwise the passages are asked of the page, as where no host is named. The player follows no redirect. Built.
6. **On Linux, downloads waited in a folder another account could make first** (N-3, low): `/tmp/kuraa-downloads`.
   **Decided:** they wait in the app's cache (with `KURAA_USER_DATA`, in that folder), each in a folder made anew and
   readable by the person alone; a folder that is a link or another's is refused, and one an earlier run left under the
   same name (the cache is not cleared as the temporary folder was) is passed over. Built.
7. **A small office file could take down each host that opened it** (F-4, medium). Word, Excel, PowerPoint and
   OpenDocument files were unzipped whole, in one call on the host's thread, with no bound on what their parts unpack
   to: a file of a few megabytes can say its parts are gigabytes. **Decided:** one way to unzip them, for their fonts,
   their fields and the file kept as it is added: the parts counted as they are listed, by the sizes the zip declares
   (which the unpacking holds each part to), and the file refused past 256 MB or 10,000 parts before anything is
   unpacked. A file refused so is as one that is not a zip: its fonts not read, its fields not shown, kept as it came.
   Built.

## What was run, and what was not

Run: the new tests of each, through the test gate (`components/format-epub/test/epub.test.ts`,
`components/blocks-mermaid/test/mermaid.test.ts`, `core/host/test/http.test.ts`, `core/client/test/peopleSignedIn.test.ts`,
`apps/kuraa/test/host-cli.test.ts`, `components/format-office/test/zip.test.ts`), and `cargo check` of the app with
its tests. Mermaid's settings were tried in Node against Mermaid 12.4: without the `secure` list a directive set
`htmlLabels` and `themeCSS`, with it neither. The player's address rules were tried in a small program on the `url`
crate. Run at the review: the app's Rust tests of the player and of downloads, and `epub-files.spec.ts` and
`block-renderers.spec.ts` in Chromium and WebKit (a book's chapters and a Mermaid diagram drawn with the page so
served). Not run: the iPhone app (its page's address changed with the page that reads it), and `tauri.spec.ts`.

## Not decided

- **The hub's code on the browser's command line** (N-4, low). Open in Browser hands the browser an address with the
  code in it, which another account on the computer can read in the list of processes (on Linux, for as long as a
  browser started so runs; on a Mac, only while `open` runs). The audit's fix, a code good once and for a minute that the
  page trades for the real one, needs the hub to answer one request without its code (an exchange, where 0792 A5 lets
  only files be had so), or a message from the app to its host to mint one. Recommended: the hub mints the one-time code
  at the app's ask over its protocol, and answers its exchange as the only open path that is not a file, saying so in
  HUB_OPEN. The owner's to decide. *Settled by [0976](0976-a-browser-opened-by-a-code-good-once-and-phone-photos-cleaned.md)*
- **HEIC, TIFF and AVIF photos taken in with their location** (F-5, low). Import and adding files clean only `.png`,
  `.jpg`, `.gif`, `.webp` and `.svg` by name; any other image, or one named otherwise, is kept as it came, location and
  camera and all, though [0108](0108-images-in-git.md) says HEIC and AVIF cannot be added. AVIF is now a kind the app
  shows. Each way changes what people see: (a) leave such images out, said as an image none of the formats here can
  remove the details of (an import of a Notion export or a Scrivener project with iPhone photos then leaves them out);
  (b) clean them too: AVIF and HEIC are one container (their `Exif` and XMP items taken out), TIFF's directories
  rewritten without its EXIF, GPS and XMP; a BMP carries none. Either way, an image found by its bytes, not its name.
  Recommended: (b) for AVIF and HEIC, the commonest (a phone's photos), and (a) for TIFF until it is cleaned. The
  owner's to decide. *Settled by [0976](0976-a-browser-opened-by-a-code-good-once-and-phone-photos-cleaned.md)*

## Later

- Other zips read whole, by the person's own choice rather than a member's: a Notion export's parts
  (`components/import-notion/src/recognize.ts`), a zip offered to Import (`components/import/src/choose.ts`), and a
  theme's zip, bounded by each file but not by their number (`core/client/src/theme.ts`). The office helper's bounds
  would fit them.
  *Done in [1106](1106-small-open-items-the-easy-ones.md) for a theme's zip, and in [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md)
  for the importers'.*
- A diagram's label that is CSS text (`url(https://…)` written as words) is refused with the rest; and a Mermaid of a
  later version may bring other ways to load a picture. Drawing diagrams in a frame of their own, under a policy that
  lets no picture from the web load, would close the class whatever Mermaid adds. *Known limit.*
