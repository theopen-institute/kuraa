---
status: done
area: interface
---
# 0419 · An icon and a cover by chance

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0671](0671-no-cover-by-chance-from-the-workspace.md).
<!-- /made -->

> Extends [0413](0413-a-documents-icon.md) (a document's icon) and [0414](0414-header-art.md) (header art).

**Status: built.** *Its cover by chance from the workspace's pictures taken away by [0671](0671-no-cover-by-chance-from-the-workspace.md): from Unsplash only, else the picker.* The owner, after Notion: *"When adding an icon or cover, pick something random first. Then, users
can continue with the choice process to pick something specific."*

## What changed

**Add icon sets an icon at once**, by chance, and opens nothing. The icon is one of about a hundred emoji: things,
plants, animals, weather and places (no faces, hands or flags, which would say more than an icon set by chance
should). The icon, clicked, opens the picker as before, to choose another or remove it.

**Add cover sets a cover at once**, by chance, from the first of these that has one:

1. **Unsplash**, where the person has saved their access key and Unsplash answers: a wide photo of one of a
   dozen quiet subjects that suit a band over a title (landscape, mountains, ocean, sky, texture, paper, …). It is
   kept and credited as a photo chosen in the picker is, and told to Unsplash as used (its guidelines) as it is set.
2. **A picture in the workspace**, any one the file list has, written relative to the document as one chosen in the picker is.
3. **None**: the picker opens, as Add cover opened it before.

While Unsplash is asked, the button says *Adding a cover…* and a second press does nothing. **Change**, on the
band, opens the picker for one chosen.

Either is one edit of the header, undone as any.

## How

- `randomIcon()` (client, `randomIcon.ts`): the emoji, in the code, so nothing is loaded to choose one.
- `@kuraa/cover`: `GET unsplash/random` in the person part (`/photos/random`, a subject by chance, landscape,
  `content_filter=high`); `randomCover()` (`random.ts`) tries it, then the workspace's pictures (`ctx.files()`);
  the band's offer runs it, and opens the picker where it finds nothing.

## Not done

- Covers made in the app (0414's *Not done*), which would give everyone a cover by chance with no key and no
  pictures in the workspace, as Notion's gallery does.
  *Decided against for now in [0671](0671-no-cover-by-chance-from-the-workspace.md).*
- A Lucide icon by chance: the emoji alone, as Notion does. *Known limit.*
- Documents' own files (0109, `trip.md.files/…`) are not among the workspace's pictures, here or in the picker's
  *In the workspace*: the file list counts them as part of their document. *Known limit.*
