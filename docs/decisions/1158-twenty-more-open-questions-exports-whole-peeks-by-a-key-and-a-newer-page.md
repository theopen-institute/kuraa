---
status: done
area: interface
changes: [0107, 0194, 0197, 0490, 0540, 0744, 0798, 0985, 0986, 1000, 1157]
---
# 1158 · Twenty more open questions: exports whole, peeks by a key, and a newer page

> Twenty more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2027-01-01): *"yes, do all twenty as you recommend"*: fourteen to build (two of them
found built already, 7 and 11) and six closed. Built; untried in the desktop app and on an iPhone.**

## What is decided

1. **Documents included in another are in what Kuraa exports**: a render, a website, a book, a document included in one
   included too ([1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md)). *Built.*
2. **A coded place in a picture is brought into view** from the list of a code's passages (1157). *Built.*
3. **Quarto's files (`.qmd`) open as documents**, and are exported with their code shown, not run ([0107](0107-rendering-without-podman.md)). *Built.*
4. **An Obsidian note shown inside another is included in it** ([0197](0197-importing-from-obsidian.md)). *Built.*
5. **A Notion page's cover comes with it, and its blocks' colours** ([0194](0194-importing-from-notion.md)); its icon and its words' colours did already. *Built.*
6. **Space peeks at the document chosen** in the file list, and on the corkboard and in Search's results ([0490](0490-peeks-over-the-page.md)). *Built.*
7. **A document set as a board** ([0142](0142-document-sets.md), [0164](0164-a-set-only-in-its-list.md)). *Built already, by [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md), and as a calendar by [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md).*
8. **A coding carries its code's name and colour**, so that it can be read, and its code made again, wherever its file
   goes ([0798](0798-codes-that-come-with-a-move.md)). *Built.*
9. **A browser tab left open while its host was updated says so**, with **Reload** ([1000](1000-what-the-review-of-21-december-found.md)). *Built.*
10. **"Connection lost" is not said of a host at work** ([0985](0985-a-lost-device-looked-for-in-a-moment.md)). *Built, for the app's own host.*
11. **A phone back from the background checks its connections at once** ([0782](0782-what-a-copy-and-a-backup-say-of-how-they-stand.md)). *Built already, by [0984](0984-back-from-the-background-without-a-wait.md), [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md) and [1083](1083-where-the-host-listens-let-go-of-as-the-app-leaves.md).*
12. **A start does not read again the files that are as they were** ([0986](0986-the-starts-other-work-after-the-first-screen.md)). *Built.*
13. **A change to one document of a set does not read the whole history again** ([0540](0540-a-changed-row-stays-put.md)). *Built.*
14. **Statistics says how much each device has sent and received** ([0744](0744-a-workspaces-health-in-settings-workspace.md)). *Built.*
15. **No background or page width of its own for the page alone** ([0120](0120-composition-mode.md)). *Decided against; nothing to build.*
16. **No component's own row in the list of notifications, nor a part asking first whether its kind is wanted**
    ([1114](1114-notifications-shown-a-mark-its-list-and-one-bar.md)). *Decided against; nothing to build.*
17. **No notice but sync's is taken away by itself** ([0651](0651-sync-noticed-again-once-back-online.md)). *Decided against; nothing to build.*
18. **Nothing is dropped in Kuraa's own folder on a tablet while changing the tablet is off** ([0720](0720-files-dropped-on-a-tablets-folder.md)): one
    rule for a drop anywhere. *Decided against; nothing to build.*
19. **A kind of workspace is a set of starting choices, and no more** ([0878](0878-workspace-parameters.md)): what the workspace's own file
    says holds. *Decided; as it is.*
20. **Three reports that could not be reproduced are closed** ([0678](0678-a-testers-small-frictions.md), [0902](0902-a-testers-fifth-round-third-quick-batch.md),
    [1121](1121-nothing-moves-as-it-opens.md)), to be opened again if they are seen again.

## How

- **An include is put in before Pandoc reads the document**, by one function the renders, the websites and the books
  share (`core/kernel/src/included.ts`), so that references, pictures and links in the included document are found from
  where that one is. A document that is not there, or that includes itself, stops a render and is named; a website leaves
  it out, and says so in the log, as one bad line should not take a site down. An R Markdown document is rendered by R
  from its own file, and is as it was.
- **A `.qmd` is Pandoc's Markdown**, with no type of its own. A chunk is shown as code in its language, without its `#|`
  lines. Nothing in it runs.
- **An embedded note** is included where it is whole and on a line of its own. Within a line, or for a part of a note
  (`![[Note#Heading]]`), it is a link as before.
- **A Notion cover** is among the page's own files, cropped as it was there; one of Unsplash's is named by its address, as
  Header art names them.
- **Space** shows the peek as the last one was. A set's rows open as the set says, and keep to that.
- **The name and colour a coding carries** are those of its code when it was made. The codebook's are shown wherever it
  holds the code.
- **A newer page is told by the name of the app's script** in the page the host gives, asked for only when the host is
  heard again after being lost. So no version is sent or compared. It is not loaded by itself, as someone may be writing.
- **The app's own host is asked, once, before it is called lost**, with no limit on how long it may take: on one device a
  host that has gone refuses at once, and one at work answers late. A host across a network is called lost as before,
  since there silence may be either.
- **Files' hashes are remembered** beside the device's other caches, by their size and times, for the files in spaces. The
  workspace's own were spared already, by git's index.
- **The history is read whole once**, and what is committed on top is read alone; whole again after a merge.
- **What each device sent and received** is counted from when Kuraa started, and is not kept.

## Later

- Footnotes of two documents joined by an include, where both use the same label: Pandoc takes one of them.
- A chunk's `echo: false` in a `.qmd`: its code is shown all the same.
