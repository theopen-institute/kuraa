---
status: done
area: interface
---
# 0414 · Header art

> Extends [0413](0413-a-documents-icon.md) (the row above the title) and
> [0108](0108-images-in-git.md) (images added without their details); follows
> [0191](0191-outside-data-viewed-copied-or-linked.md) (outside data viewed at its source).

**Status: built.** The owner: *"I'd like a new component that can create header art, using
uploaded files or unsplash as a search source. This is also similar to Notion."* Asked whose
Unsplash key: each person's own. Asked how an Unsplash photo is kept: *"Linked, but with local
caching (not in the repo)."*

## What changed

**A component, Header art** (`@kuraa/cover`, id `cover`, on by default). A band across the top of the
page, the whole width of the editor, not the text's column, with the document's picture in it,
cropped to the band; the icon (0413) sits under it, above the title.

**Kept in the header.** `cover:` the picture, `cover-position:` where it is cropped (0 the top, 100
the bottom; 50 if not said), and for a photo from Unsplash `cover-by:` and `cover-by-link:`, who
took it and their page there. The picture is a workspace image, written relative to the document as
an image in it is (`trip.md.files/sea.jpg`), or an Unsplash address (`https://images.unsplash.com/…`). Any
other web address is not fetched (a page's server would learn who opened the document and when, as
0108's images at web addresses say): the band says so, and offers to change it.

**Added from three places.** **Add cover** joins Add icon above the title (`OverTitleContext.offer`).
Its picker:

- **Upload**: a picture from the computer, through the core's dialog for images (0108: its details
  removed, a smaller size offered), kept with the document's own files (0109: `trip.md.files/`) as a
  picture dropped in its text is (`WorkspaceFiles.uploadImage`; the dialog is in the part's `ui`).
- **In the workspace**: the workspace's images, by name, to choose one already there.
- **Unsplash**: searched with the person's own access key, asked for there the first time (with a
  link to make one), kept on this computer with their keys, never in a workspace (kept by the
  component's person part: `PersonContext.kept`, feature contract 4.20). The photos are shown as
  Unsplash asks (their addresses, the photographer named and linked, Unsplash linked); choosing one
  tells Unsplash it was used (its `download_location`), as its guidelines require.

**Linked, cached on the device.** An Unsplash cover stays a link in the header, as Unsplash's
guidelines ask, so nothing of it is committed. The host fetches it once, through the component's
route, and keeps it in this computer's cache for the component (`FeatureContext.cacheDir`), never in
the workspace; every later view, offline too, is served from there. The cache is a cache: cleared,
the picture is fetched again when next shown. Only `images.unsplash.com` is fetched.

**Changed in place.** At the band's top right, while the pointer is on it: **Change** (the picker),
**Reposition** (drag the picture up or down, or ↑ and ↓, then **Save position**, Enter, or Escape to
leave it), **Remove** (every field of it). The credit, for a photo from Unsplash, at its bottom
right, clear of the icon. Where the person may not change the document,
the band is shown and nothing is offered.

**It is not part of the document's text**, as 0413's icon is not: not rendered, not in a book.

## How

- Feature contract 4.20: `ClientFeature.overTitle` (`OverTitle`, `OverTitleContext`: the context
  under the title's, with `documentFiles()` and `offer()`); the core draws parts in a band before the text's
  column (`Editor.vue`, `OverTitle.vue`), and their offers in the row above the title.
- `PersonContext.kept(name)`: a file the component keeps beside the person's keys
  (`<their folder>/features/<id>/<name>.json`), as references and devices keep theirs.
- The band is drawn before the text's column, so a press in it is its own, not the text's (`Editor.vue`'s
  blank-margin click passes it by).
- `@kuraa/cover`: its person part (`unsplash/key`, `unsplash/search`, `unsplash/used`) and its
  workspace part (`image?url=…`, the cache).

## Not done

- Covers made in the app (colours, gradients, patterns), as Notion's gallery has.
  *Decided against for now in [0671](0671-no-cover-by-chance-from-the-workspace.md).*
- Unsplash with Kuraa's own key, for no setup: an app registered with Unsplash, once the owner wants
  one.
- A server's browser seat: no person part there, so no Unsplash search; uploads and pictures in the
  workspace work, and covers chosen elsewhere show. *Known limit.*
- Untried as built: a search with a real access key (Unsplash's answers are tested with a fake), and
  the phone's host (Bare, which the component says it runs on, as its fetch and files are the host's).
