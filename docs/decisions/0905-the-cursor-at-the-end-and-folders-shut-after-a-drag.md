---
status: done
area: editor
changes: [0641]
---
# 0905 · The cursor at the end on opening; folders a drag opened, shut again

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0925](0925-your-components-from-a-git-repository-or-a-zip.md), [1006](1006-the-iphones-reports-of-21-december.md) and [1110](1110-ten-more-open-questions-answered-again.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-18), from a tester's fifth round (0904's undecided item, and a report on
dragging in the file tree); built.** The owner also decided three of the round's other questions here: the Go menu
stays, to be added to later; folders' open state, which the tester asked to follow them across devices, the owner
asked to keep for each device (see *Not decided*: since 0379 it already follows you); and a component may come from a
git repository, its updates applied only when you approve them, the screens for it built later (*Later*).

## Decided

1. **A document opens with the cursor at the end of its text, the page shown from its top.** *"When I open this
   document, I don't want the cursor to automatically go there. I like where the scroll position is, but the cursor
   should be at the end. Keep the cursor at the end of the document, but start scrolled to the very top."* 0641 put
   the cursor at the start of the text, below the title. Now it goes where writing goes on, at the end, while the page
   still opens at its top with its title in view. The first key typed brings the end into view. A new document keeps
   the cursor at the start of its empty text (0303); Return, Tab or ↓ in the title still go to the start of the text;
   0641's exceptions (a tab shown again, a match, a conflict, the focus kept where you are typing) stay as they were.
   A document of a kind with no header opens with the cursor at its end too. *Built* (docHeader.ts, Editor.vue,
   header.spec.ts).
2. **A folder a drag opened shuts again when the drag ends, unless the drop went into it.** *"If I want to move a
   folder/file not into a folder, but below it, it's hard because the folder keeps wanting to automatically open. I
   like that, but also need to move my folders. Also, if it automatically opens but I don't do anything with it, it
   should close back up instead of staying open."* A closed folder held over in a drag opened after 0.6 s and stayed
   open. Now it takes a second of holding still over the folder's middle, so a folder passed over on the way stays
   shut; and every folder the drag opened shuts again when the drag ends, apart from the one the drop went into and
   the folders around it. A drag that is cancelled shuts them all. This is how Finder's list view does it. *Built*
   (FilesView.vue, newfile.spec.ts).

## Not decided

- **Folders' open state for each device.** The owner chose to keep it for each device, on being told that it already
  was. In fact, since 0379 the folders closed in the file tree are kept with your settings and follow you to your
  other devices. Where the host does not keep your settings (the web app in a browser, 0205), they stay in that
  browser, which is likely what the tester saw. Whether to keep 0379, or make the folds each device's own, is put to
  the owner again. *Settled by [1110](1110-ten-more-open-questions-answered-again.md)*: 0379 is kept.

## Later

- **A component added from a git repository, its updates approved by hand** (owner, 2026-12-18). Today a component
  comes only from a folder on the computer (0196, step 8), already built, and a newer version of one already loaded
  needs it removed and the app started again. The repository, the ref followed and the commit installed would be kept
  by the host beside the component, not declared by the component, so that a component cannot point its own updates
  elsewhere; its `package.json` version is compared, and a new version's manifest checked (`manifestProblem`) before
  it is offered. No published contract changes. The screens for it are to be built later. *Done in
  [0925](0925-your-components-from-a-git-repository-or-a-zip.md)*, with a zip file as a way in beside it.
