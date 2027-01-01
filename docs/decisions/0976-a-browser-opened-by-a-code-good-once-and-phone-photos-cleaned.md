---
status: done
area: apps
changes: [0108, 0630, 0792, 0848, 0972]
---
# 0976 · A browser opened by a code good once, and phones' photos kept without where they were taken

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1147](1147-ten-more-open-questions-tiff-components-and-looking.md).
<!-- /made -->

> Settles the two items [0972](0972-the-page-and-the-app-hold-what-they-are-given.md) left for the owner. Changes how
> Open in Browser hands the browser its way in ([0848](0848-open-kuraa-in-your-browser-when-the-engine-is-too-old.md)),
> adds one open path to the hub's list ([0792](0792-what-the-architecture-review-of-15-december-found.md) A5), and
> changes which images are cleaned and how they are known ([0108](0108-images-in-git.md),
> [0630](0630-the-kernels-entry-what-two-devices-agree-on.md)).

**Status: decided by the owner (2026-12-20), as 0972 recommended; built.** Two low findings of the security audit of
that day, N-4 and F-5.

## What was wrong, and what is decided

1. **The hub's access code was on the browser's command line** (N-4). Open in Browser started the browser with the hub's
   address and its access code in the fragment (`#token=…`). What starts a program has its arguments in the list of
   processes, which every account on the computer can read: on a Mac while `open` ran, on Linux for as long as a browser
   started so ran (`xdg-open`, then the browser), on Windows in the browser's own command line. With the code, another
   account could read and change every workspace through the hub on 127.0.0.1. **Decided:** the browser is given a code
   good once and for a minute (`#once=…`, a name of its own, never read for `#token=`), which the page trades for the
   access code at once and then goes on as if it had been given it.
   - **Made by the hub, at the app's ask.** The app asks the host it started, over the way it asks it everything (its
     `once`, beside `start`), and the person's hub makes the code: 32 random bytes, kept only in memory (as a digest),
     gone a minute after it is made, four at most (the oldest let go of), compared in time that does not depend on where
     it differs (`core/host/src/once-codes.ts`).
   - **Traded at the hub's one open path that is not a file** (`POST /hub/api/once`, `{ code }` → `{ token }`), on
     `HUB_OPEN` with its reason. It is answered only past the Host check every request has (DNS rebinding), and only
     to a page the hub lets read it (its own origin, or one its operator named, as CORS says); and only by a hub the
     device's app can ask (its owner's, on this computer alone): a server's and a server device's make none and answer
     it as any request without the code. The right code is spent by its first trade. A try that fails (a wrong code,
     none, a request from elsewhere) spends nothing: 32 random bytes are not guessed in a minute, and a page of any
     site open in the browser can send this request, though it cannot read the answer, so were the waiting codes
     spent by a failed try, such a page would keep Open in Browser from ever working. A failed trade is answered as
     any request without the code (401, *Unauthorized*), saying nothing of why. A code is the hub's that made it:
     another person's hub on the same computer has its own.
   - **The page** (`apps/web/src/shell.ts`, `once.ts`) takes it out of the address with the rest, before anything
     else, trades it at its own hub, and connects with what it is given. One refused goes on as given, so the hub
     refuses it as any wrong access code and the page says so as it does for one.
   - `#token=` is as it was for the places that use it: a person's window, the iPhone's page, the command's printed
     address, the tests.

   After this no lasting secret is in any process's arguments on a Mac, Linux or Windows: what the browser's command
   line holds is spent by the page within a moment of its loading, and good for a minute at most if it never loads.

   **The limit this leaves.** Another account that is watching the list of processes at the moment the browser starts
   can read the code and trade it before the page does: the browser takes longer to load the page than a program
   takes to send one request. The page's own trade then fails, and it says the code was refused, which is the sign of
   it. What is closed is the code read afterwards, for as long as the browser runs; what is not is an account already
   watching, which nothing passed on a command line can keep out (*Later*).

2. **HEIC, AVIF and TIFF photos were taken in with their location** (F-5). Import and adding files cleaned only the
   images whose names said PNG, JPEG, GIF, WebP or SVG; any other image, or one named otherwise (`photo.dat`), was
   kept as it came, where it was taken, the camera and when included, though 0108 says images are kept without them.
   **Decided:**
   - **An image is known by its bytes, not its name**, in one check every way the app adds a file goes through
     (`core/host/src/image-check.ts`): new files (`createFiles`: an import of each kind, a Notion export's and a
     Scrivener project's pictures, a Word file's, a component's files), files added or dropped onto a folder, a
     folder's files replaced (a style, a theme), and a document's own files (a linked notebook's drawings). An image
     pasted or dropped into a document was known by its bytes already. SVG, which is text, is one by its name too, so
     that a note beginning with a comment and holding a drawing is not taken for a picture; a file named as an image
     whose bytes are none known is left out as damaged, as before. A file another program changes in the folder is
     not the app adding it, and is left alone; nor is one moved or imported from another workspace, kept there
     already.
   - **HEIC and AVIF are cleaned**, by the image format (`components/format-image/src/heif.ts`, through its `clean`,
     0630), blanked in place: the items holding Exif and XMP, and any other that describes the picture (an `iref` of
     type `cdsc`), found through `meta` › `iinf`/`infe` and `iloc` (versions 0 to 2, in the file's `mdat` or the
     `idat`), are written over, nothing moved or resized, so no offset changes and the picture's bytes are not touched.
     Exif becomes an Exif block saying nothing (an offset, and a TIFF header with one empty directory) and XMP an empty
     packet padded with spaces, rather than zeros, so that a reader that reads them finds them well formed; anything
     else, zeros. Boxes that only say such things are made free space of their size, zeroed: a `uuid` box, `xml `, the
     properties naming a description, its alternative text or when it was made or changed (`udes`, `altt`, `crtt`,
     `mdft`), a sequence's `udta` and `meta`, and free space, where old details may linger. Kept: the picture, its
     colour, size and rotation (HEIF's own `irot`, which readers apply, not Exif's orientation, which they do not), and
     a thumbnail, a picture of the same picture. A file not read with certainty is not cleaned: an item kept in another
     file or made of other items' bytes, an extent of no stated length, a detail outside the `mdat` and `idat` or sharing
     bytes with the picture, an `iloc` or `infe` of a version not known, a box not known at the top or in `meta`, a box
     running past what holds it; nor one made to take the host's time or memory (more than 100,000 extents in all, a
     sequence's boxes more than twelve deep in one another). No library was found that does this in JavaScript without native code (exifr reads
     only; the strippers are JPEG's, or native: libheif, sharp, ExifTool), so it is written here, small. The format
     that cleans AVIF is asked for HEIC too, the two being one container. `CleanedImage`'s kind (`CleanedType`, given
     by format-kit) may now say `heic` and `avif`; `ImageType`, the kinds a document may show, is as it was. For a
     component reading what a type's `clean` answers this is a narrower view broken (`pnpm compat` tells it, format-kit
     not being published); nothing outside the host reads it, and an older image format asked for a HEIC answers
     null, so the photo is left out, never kept as it came.
   - **TIFF is left out**, said as an image none of the formats here can remove the details of (0108: such an image is
     not added), and so are the camera files made on it (DNG, NEF, CR2, ARW, ORF, RW2), Canon's CR3, JPEG XL, JPEG 2000
     and Photoshop's files. A HEIC or AVIF that could not be read with certainty is left out the same way, said as one
     whose details could not be found. An import of a Notion export or a Scrivener project with such pictures leaves
     them out and says so among what it skipped.
   - **BMP carries no such details** (its header holds the picture's size and colours, nothing of where, who or when),
     and is kept as it comes.

   The wiki's page on using Kuraa says which pictures are cleaned as they are added.

## What was run, and what was not

Run, through the test gate: `core/host/test/once-codes.test.ts` (new: the codes, and the trade on a hub, its refusals
and a server device's), `core/host/test/open-paths.test.ts` (the hub's open paths, now five), `apps/web/test/once.test.ts`
(new: the page's trade), the app's Rust test of the link it opens (`tray::tests`), `components/format-image/test`
(with the new `heif.test.ts`: HEIC and AVIF a Mac's ImageIO made from a JPEG saying a camera, a time and a place, and
HEIF made box by box for each `iloc` version, the `idat`, the properties, a `uuid` box, a sequence's `udta`, and each
case not read with certainty), and `core/host/test/image-check.test.ts` (new: through `createFiles` and a folder's
added files), `writing.test.ts`, `other-styles.test.ts`, `audit-low.test.ts` (a document's own files, its host now
given the image format, which cleans a drawing) and the preview's style tests. `folder-links.test.ts`'s *keeps in step
only what was linked here (0967)* failed while this was built, the same with the host's code as it was before this
change (a document made twice, `lisbon-2.md`), and passed twice when run again at the review: not this change's; a
test that fails now and then, left. The new host test failed on the code before this (a HEIC, a
JPEG named `photo.dat` and a TIFF kept with their details). Tried by hand: the cleaned HEIC and AVIF open in macOS's
ImageIO (`sips`), decoded to the same pixels as before cleaning, with no camera, time or place left. Not run: the
desktop app itself (Open in Browser on a Mac, Linux or Windows), `tauri.spec.ts`, and HEIC and AVIF from a phone (a
real iPhone's photo was not at hand: files made by the Mac's ImageIO stood for them).

## Later

- **The code handed to the browser without a command line.** An account watching the processes as the browser starts
  can still trade the code first (above). Closing that needs a way to the browser that no other account sees: on a
  Mac, opening the address by the system's own call (`NSWorkspace`) puts nothing in any process's arguments; Linux
  and Windows have no such way for every browser.
- Bytes in a HEIF's `mdat` that no item names (left over by an editor that rewrote a file) are not looked at: only
  what the file says is a detail, and free space, is blanked. Zeroing what no item or track names would need a sequence's
  sample tables read too. *Known limit.*
- TIFF cleaned (its directories rewritten without EXIF, GPS and XMP), so that a scan or a camera's raw file can be
  added; until then it is left out.
  *Done in [1147](1147-ten-more-open-questions-tiff-components-and-looking.md) for pictures; a camera's raw file is still left out.*
