---
status: done
area: interface
changes: [0048, 0594, 0599, 0607, 0685, 0744, 0764, 0925, 0964, 0976]
---
# 1147 · Ten more open questions: TIFF pictures taken in, components from the command line, and a server that does not look

> Ten more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2026-12-31): *"Yes, do all ten as you recommend"*. Built; untried on a phone, in the
desktop app and on a real server.**

## What is decided

1. **Statistics says which files make the history large** ([0744](0744-a-workspaces-health-in-settings-workspace.md)): the
   five whose versions take the most room, a deleted one said to be. *Built.*
2. **Khaani's Concepts page shows a map's categories** ([0607](0607-items-and-categories-in-place.md)), each with how many
   locations it has. *Built.*
3. **A component adds to a shown file's ⋯ menu** ([0764](0764-a-shown-files-bar-where-the-formatting-bar-is.md)): Read aloud's is
   there for a PDF. *Built.*
4. **A Khaani document of no kind is given one under its title**
   ([0594](0594-a-documents-kind-under-its-title.md)). *Built.*
5. **A TIFF picture is added, its details removed**
   ([0976](0976-a-browser-opened-by-a-code-good-once-and-phone-photos-cleaned.md)). *Built.*
6. **`kuraa components`** adds, checks, updates and removes components from the command line
   ([0925](0925-your-components-from-a-git-repository-or-a-zip.md)). *Built.*
7. **A server's own looking for a newer Kuraa can be turned off**
   ([0964](0964-looking-for-updates-turned-off-and-the-source-linked.md)). *Built.*
8. **No switch to pause syncing** ([0048](0048-shared-workspaces-always-sync.md)): a shared workspace syncs, and a pause
   is easy to forget. *Decided against; nothing to build.*
9. **No colour or icon for a section in the file list** ([0685](0685-sections.md)): its heading is
   enough. *Decided against; nothing to build.*
10. **No switch to keep Khaani from moving documents into their kind's folder**
    ([0599](0599-khaani-keeps-each-kind-in-its-folder.md)): your own arrangement inside each folder is kept. *Decided
    against; nothing to build.*

## How

- **The history's largest files** are read when Statistics is opened, not before: it walks the whole history.
  Pictures, PDFs, office documents and other such files of 16 KB or more are counted, as each version of one is kept
  almost whole; a text's versions are kept as what changed, and weigh little.
- **A TIFF is cleaned by what is kept, not by what is taken out.** Of each picture in it only the fields that say how it
  is drawn stay, where they were; everything nothing kept points to is zeroed, or cut off at the end. So a field no one
  has heard of goes too. Its small copies go, as they may show what the picture no longer does. A file that is not read
  with certainty is not added, as before (0108). It is not shown in Kuraa, as a HEIC is not.
- **A camera's raw file is not a TIFF picture**, though many are made like one: known by its name or its fields, it is
  left out, as what it says of the camera is needed to draw it.
- **A picture dropped alone that the page cannot draw** (HEIC, TIFF) goes to the host as any file does, and is cleaned
  there; it was refused by the dialog that makes pictures smaller.
- **`kuraa components`** does what Settings › Components does, by the same code, in the same folder. A host running goes
  on as it is; what was done is in use when it next starts.
- **A shown file's menu** is `ShownParts.menu` (`shown.places` 1.1), made as the menu opens.
- **Look for updates** is among the server's settings in the app, on unless turned off, and `--no-look-for-updates` on its
  command line. A server that does not look does not update itself; its owner can still choose **Update…**, which looks
  then. It is in effect at the server's next start.

## Later

- A TIFF larger than 4 GB (BigTIFF), and one whose compression is not known here, are left out. *Known limit.*
