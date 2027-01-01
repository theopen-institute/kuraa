---
status: done
area: interface
changes: [0166, 0210, 0211, 0375, 0460, 0482, 0514, 0534, 0538, 0582, 0764, 0788, 0878, 0888, 0949, 0962, 0964, 0965, 0990, 1084, 1125]
---
# 1154 · Twenty more open questions: search by picture, licences, and what was not kept

> Twenty more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2027-01-01): *"yes, do all twenty as you recommend"*: the first fourteen built, five
closed as no, one found done already. Built; Paste in a folder's menu is untried in the desktop app, and what is new in
Kuraa Notes on a Mac and an iPhone.**

## What is decided

1. **A comment saved just as its document reconnects is carried into the new room**, as unsent words are
   ([1125](1125-what-the-people-sim-found-mended.md)). *Built.*
2. **Undo after deleting a document right after Kuraa opens stays long enough to press** (1125). *Built.*
3. **Sepia for e-books** ([0460](0460-epubs-a-format-shown-as-it-is.md)). *Built.*
4. **How a workspace works is set in Settings › Workspace** ([0878](0878-workspace-parameters.md)
   step 2, [0888](0888-a-notes-workspaces-txt-notes-read-as-markdown.md)): names from files, the newest first, search
   always shown, and `.txt` files read as Markdown. *Built.*
5. **Paste in a folder's menu**, for files copied in the Finder, in the desktop app
   ([0482](0482-files-and-folders-pasted.md)). *Built.*
6. **A move or a rename is not a change**, in a set's Modified and Modified by
   ([0166](0166-a-sets-columns-from-history.md)). *Built.*
7. **A workspace copied from a repository offers to keep it as its personal backup**
   ([0788](0788-a-workspace-from-a-repository.md)). *Built.*
8. **A device out of step is still listed in Health after Kuraa restarts** ([0962](0962-health-says-a-device-not-in-step.md)). *Built.*
9. **Why adding a workspace failed is said after the connection was cut** ([0534](0534-adding-a-workspace-says-how-it-goes.md)). *Built.*
10. **Kuraa Notes says when changes of yours were not kept** ([1084](1084-changes-not-kept-said-wherever-you-are.md)). *Built.*
11. **Whoever runs a changed Kuraa for others says where its source is** ([0964](0964-looking-for-updates-turned-off-and-the-source-linked.md)). *Built.*
12. **Kuraa Notes carries its licences, and a package with no licence file has its licence's standard text**
    ([0965](0965-each-copy-carries-its-licences.md)). *Built.*
13. **Search finds the documents that show a picture or a file** ([0990](0990-search-by-links-and-citations.md)):
    `shows:figures/map.png`. *Built.*
14. **The arrow keys go between a document's title and a set's fields under it** ([0375](0375-a-sets-fields-under-the-title.md)). *Built.*
15. **No search conditions drawn as chips** ([0538](0538-search-shows-properties-by-name.md)): it would reverse
    [0217](0217-search-suggests-properties.md). *Decided against; nothing to build.*
16. **An Office file's toolbar does not fade while typing** ([0764](0764-a-shown-files-bar-where-the-formatting-bar-is.md)): its buttons are needed. *Decided
    against; nothing to build.*
17. **No New from template in a document's own menu** ([0211](0211-templates.md)): documents are made from the file list.
    *Decided against; nothing to build.*
18. **Settings changed in `pnpm dev` are not offered to the app** ([0582](0582-pnpm-dev-reads-your-settings.md)): a trial should not reach real
    settings. *Decided against; nothing to build.*
19. **No floating inspector in composition mode** ([0210](0210-the-inspector.md)): the mode is for the page alone. *Decided
    against; nothing to build.*
20. **What waits for you has a place on every device** ([0949](0949-a-recovery-key-not-saved-waits-for-you.md), [0514](0514-the-windows-row.md)): the notifications'
    list ([1113](1113-notifications-kept-by-the-core-said-by-a-component.md),
    [1114](1114-notifications-shown-a-mark-its-list-and-one-bar.md)) has the recovery key not saved, on a phone too.
    *Done there.*

## How

- **A notice that holds** (`Notice.holds`) is not replaced by one that only informs: that one waits until it has gone.
  The notes with Undo and Redo hold.
- **Settings › Workspace has a card, Files**, with a checkbox for each of the four, for whoever may change the
  workspace. Each is written to `.kuraa/workspace.json` as it is changed. `.txt` read as Markdown changes how files are
  merged, so the workspace is opened again for it; another device does so as the change reaches it.
- **Paste in the menu is the system's own**, so a page needs no leave to read the clipboard: what it pastes goes to the
  folder the menu was opened on. It is offered only where the system draws the menus (0482 had no way without that).
- **A move is told from a change by git's own word**: a renamed file of the same content, or one in which Kuraa wrote
  only what the move needed (its title, the links to what moved). It is `FileChange.moved` (`kuraa.host` 6.15), for any
  component; search's `modified:` reads the same.
- **The offer to back up** is shown where a token for the repository's site is kept, as a push needs one. Where the
  backup could not be made, the workspace is added all the same, and why is said.
- **Out of step is worked out from what was last fetched** of each device, which is kept on disk, not from what came
  since the start.
- **A failure no one was there for is kept** with the joins given up (1040), for a week, and said once by the page when
  it is back. Only where the connection closed before the answer.
- **Kuraa Notes** says it at the foot of its list, and lists them: which note, and when.
- **`kuraa server run --source <https://…>`** sets where *Kuraa's source code* points, on the sign-in page and in
  Settings of those who use Kuraa from a browser there. Someone's own Kuraa app is not the server's, and its link stays
  its own.
- **The standard texts** are SPDX's, seven of them in `dev/scripts/licences/`, as the packages without a file are under
  few licences. Each is given once in a list, said to be the standard text, since the package's own notice of who wrote
  it is not there to give. Kuraa Notes' list has its host's packages, libgit2, BareKit and, on the Mac, Sparkle, and is
  opened by **Licences** in its menu.
- **What a document shows is in the workspace's index** (`IndexedDocument.shows`, `kuraa.workspace-index` 1.1): what its
  images name (not one written by reference, `![Map][map]`). Links gives it to search, beside `links-to:` and `linked-from:`.
- **↓ from the title goes to the first field of the line under it**, and from there to the text; ↑ goes back the same
  way. Return and Tab in the title go to the text, as before. An arrow never changes a number or a choice there.
