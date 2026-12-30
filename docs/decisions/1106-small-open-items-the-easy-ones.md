---
status: done
area: interface
changes: [0144, 0147, 0166, 0194, 0210, 0460, 0489, 0697, 0720, 0742, 0764, 0832, 0876, 0929, 0936, 0951, 0972, 0973, 0981, 0984, 0990, 0995, 1086, 1088]
---
# 1106 · Small open items: the easy ones

> Builds what the records it changes had left under *Later* or *Not decided*, each a small thing with one plain answer.

**Status: asked for by the owner (2026-12-29), after [1104](1104-small-open-items-the-host.md) and
[1105](1105-small-open-items-the-page.md). Built.**

## What is decided

### In the page

1. **A set's columns are arranged by dragging their headings** in its list too (0144), by the same code as under
   *Columns*; pressed, a heading sorts as before. *Built.*
2. **An innate column can be given a name of one's own** (0166), as any other column; left empty, it is Kuraa's again.
   *Built.*
3. **On the row of a folder with a text of its own, Enter opens the text and Delete deletes the folder** (0147), asked
   first. Its folding is left to → and ←; Enter still folds a section, and a folder with no text. *Built.*
4. **A document dropped on the inspector's bookmarks is bookmarked there** (0210). *Built.*
5. **A pane dropped on another pane's tabs puts its tabs among them** (0489), where it was dropped. *Built.*
6. **The way back is over a shown file too** (0764): a picture, a PDF or a book in a set or in a document has the
   folders and documents it is in at its top, as a document has. *Built.*
7. **Add files…, a button** on a tablet's name and on each of its folders (0720), for a screen with nothing to drag
   from: it does what a drop does. *Built.*
8. **EPUBs of a tablet and of the library are read where they are** (0460, 0181, 0233), as their PDFs are, with **Save a
   copy** in the bar. *Built.*
9. **A tablet's folders linked to the workspace are in Settings › Workspace** (1086), a line each with how the link
   stands, and **Unlink**. *Built.*
10. **A line of Health about a server you run has a button to it** (0995): its view in Your servers. The sync light has
    no list of its own any more; its lines are Health's. *Built.*
11. **Release notes beside *update available*** on a server you run (0951): a link to the release's page, which the
    server gives with the newer release. Only an `https:` address is made a link. *Built.*
12. **A document's place is kept as the editor takes the preview's place** (0981): scrolled in the preview, it does not
    go back to the top. *Built.*
13. **Joining says the network may be in the way only where the link names no server** (0876). With one, looking for
    long has another cause. *Built.*
14. **A Notion page's icon comes in as the document's** (0194, 0413), where it is an emoji. *Built.*

### In the host

15. **Packages, tools and caches are counted in Disk use** (0742), in one line. *Built.*
16. **Loose objects are packed at 32 MiB** whatever the packs beside them weigh (1088). *Built.*
17. **`cites:` parses a document once for each text it has had** (0990): its keys are kept by the text's hash, in
    memory. The index is not told of citations. *Built.*
18. **`--token-file` for the desktop app's `--join`** (0973), as the host has it. *Built.*
19. **A backup's sync begun while the app is away is put off** (0984), whatever begins it; and what was put off is only
    pushed on coming back where data is being saved. *Built.*
20. **A DHT slow to let go is said once** (0984), not once for each workspace on the node. *Built.*
21. **A report you send says how each workspace stands** (0936): its files, versions and records, counted. Not one sent
    by itself. *Built.*
22. **`server status` lists the folders set aside** (0832) for as long as they are there. *Built.*
23. **A server's owner sees whose each workspace is** (0697), where an account handed it over. *Built.*
24. **The policy's replay compares what each reading passed over** (0929). *Built.*
25. **A theme's zip is bounded as a whole** (0972), not only by each file in it. *Built.*

## Tested

`core/client/test/layout.test.ts` and `dev/tests/e2e/panes.spec.ts`: a pane dropped on another's tabs.
`components/files/test/tree.test.ts` and `subdocuments.spec.ts`: Enter on a folder with a text of its own.
`components/sets/test/set.test.ts` and `sets.spec.ts`: an innate column renamed and Kuraa's again; a heading dragged;
the way back over a picture in a set, clear of its bar. `inspector.spec.ts`: a document dragged onto the bookmarks.
`paired-devices.spec.ts`: PDFs chosen by the button, an EPUB of the library read, a linked folder said in Settings.
`core/client/test/syncTrouble.test.ts`: which lines have a button to your server.
`components/import-notion/test/notion.test.ts`: a page's icon.
`core/host/test/`: disk use with tools, loose objects at 32 MiB, health in a report asked for and in no other.
`core/server/test/server.test.ts`: a folder set aside, said in `server status`.
