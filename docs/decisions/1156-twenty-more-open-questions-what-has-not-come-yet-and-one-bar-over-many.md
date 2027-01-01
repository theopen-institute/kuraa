---
status: done
area: interface
changes: [0120, 0148, 0396, 0591, 0686, 0689, 0766, 0882, 0906, 0915, 0968, 0969, 0972, 1061, 1121, 1149, 1152]
---
# 1156 · Twenty more open questions: what has not come yet, and one bar over many documents

> Twenty more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2027-01-01): *"yes, do all twenty as you recommend"*: fifteen built (one of them in part,
15), four closed as no, and ten things waiting to be tried on an iPhone marked done. Built; untried in the desktop app
and on an iPhone.**

## What is decided

1. **A picture or a linked file that has not come yet is said to be on its way**, also when whoever added it has gone
   ([0882](0882-a-picture-not-here-yet-shown-on-its-way.md), [1149](1149-ten-more-open-questions-bibliographies-and-back.md)). *Built.*
2. **The page alone works in Source, and for an earlier version** ([0120](0120-composition-mode.md)). *Built.*
3. **In a folder shown as one text, documents far from the screen let go of their editors**
   ([0148](0148-a-folder-as-one-text.md)), and have them again as they come near. *Built.*
4. **The formatting bar is there in a folder shown as one text**, on a computer ([0396](0396-a-formatting-bar-over-the-text.md)). *Built.*
5. **A callout's name can be given in other languages** ([0906](0906-callout-kinds-components-add.md)). *Built.*
6. **A template is brought up to its shape** from the shapes page ([0591](0591-templates-and-shapes-joined.md)). *Built.*
7. **A PDF is linked to by an id of its own**, as a document is ([0766](0766-fields-and-settings-for-every-file.md)), so the
   link still works once it is moved. *Built.*
8. **A spot in a picture is chosen by the keyboard** ([1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md)). *Built.*
9. **An import that would unpack to an enormous size is refused** before it is unpacked
   ([0972](0972-the-page-and-the-app-hold-what-they-are-given.md)). *Built.*
10. **A report that comes too slowly is cut off** ([0969](0969-the-servers-limits-against-strangers.md)). *Built.* Sign-in
    mail is not limited by the address's domain: many people share one. *Decided against; nothing to build.*
11. **A git push to Kuraa never runs a program the repository names**
    ([0968](0968-the-git-program-runs-nothing-a-repository-names.md)). *Built.*
12. **History names someone who replaced a lost identity as who they are now**
    ([0686](0686-a-new-identity-takes-a-lost-ones-place.md), [0689](0689-continuity-carried-further.md)). *Built.*
13. **A notice about a recovery, settled on one of your devices, is settled on all**
    ([1061](1061-out-without-a-word-said.md)). *Built.*
14. **Cards about sites and tablets in Settings say they are loading** ([1121](1121-nothing-moves-as-it-opens.md)). *Built.*
15. **Old forms past their version are dropped where nothing can still need them**
    ([0754](0754-transitions-marked-to-go.md), [1058](1058-what-only-fraud-asked-for-taken-out.md)). *Built in part*: below.
16. **Removing a workspace from your list deletes nothing** ([0544](0544-a-repository-kuraa-made-deleted-with-its-backup.md)). *Decided against; nothing to build.*
17. **No app that is only an icon in the menu bar** ([0244](0244-kept-in-the-menu-bar.md)). *Decided against; nothing to build.*
18. **No option of a chunk's own to keep R's state** ([0842](0842-a-sessions-state-named-and-kept.md)). *Decided against; nothing to build.*
19. **No setting for how long fetched versions are kept** ([0769](0769-packs-that-leave-past-versions-out.md)). *Decided
    against; nothing to build.*
20. **Ten things waiting only to be tried on an iPhone are done**: the owner's has had them since, and none of their
    reports since is about them ([0717](0717-the-phones-bar-keyboard-and-page.md),
    [0857](0857-the-iphones-keyboard-and-folds-as-it-starts.md), [0943](0943-the-page-reconnects-as-it-comes-back.md),
    [0992](0992-back-in-settings-by-a-swipe.md), [0994](0994-the-drawers-button-at-the-pages-top.md),
    [1015](1015-the-iphones-reports-of-23-december.md), [1017](1017-the-iphones-own-menus.md),
    [1036](1036-the-iphones-page-kept-as-its-host-starts-again.md),
    [1037](1037-the-sidebar-beneath-the-page-on-a-phone.md), [1103](1103-the-page-kept-before-it-is-left.md)). Those about
    the background and about days of use stay open.

## How

- **What is on its way** is not known by name, as a device learns what a commit names only once it has the commit. The
  host says whether other devices' work is still coming in (`/api/arriving`), and while it is, a file that is not here
  is said to be on its way. It is asked again as files change, so one that never comes is said not to be here.
- **An editor let go of** is one only read, scrolled more than 5,000 pixels away, its height kept so that nothing moves.
  One that was worked in stays, as what was done in it could no longer be undone.
- **One bar over many documents** is the editor's that is worked in; until one is, the first's. The view says where
  it goes (`EmbeddedEditor.bar`, `editor.embed` 1.4).
- **A callout's `labels`** are by language (`{ fr: 'À retenir' }`), chosen by the document's language, else `label`.
- **A template brought up to its shape** gets the parts the shape asks for now and the template lacks, and the shape's
  version. What needs a choice (a field to fill in) is left, and what is written in it is kept.
- **A PDF's id** is among its fields, in the file beside it (`report.pdf.files/fields.yml`), given as it is first linked
  to. A copy of the PDF has none, so that the id names one file. An Office file is linked to by its path, as before.
- **A spot by keys**: Enter puts one in the middle of what is shown, the arrows move it, with Shift they make it an area,
  and Enter comments there.
- **Too much to import** is more than 2 GB or 100,000 files, by the sizes the zip gives.
- **Too slow** is under 8 KB a second, after the first 20 seconds.
- **A version's maker** is in its commit, as `Kuraa-Person: <id> <name>`, where exactly one person of the workspace has the
  name. Versions made before have none, and show the name they were made under.
- **Old forms dropped**: a component's failure as hosts before 0.37 sent it, and two carries of a computer's settings for R
  and Podman. No device that speaks the older protocol can connect now, and the owner's Mac has no such settings left.
- **Old forms kept**: those a workspace begun before [0915](0915-the-genesis-carries-its-state.md) is read by. Several in
  use still begin with them, and would no longer open, so they are no longer marked to go. The others due may be
  needed by a device that has not been seen on a later version, or by a workspace not opened since; they stay marked.

## Known limits

- While a device is catching up, a link to a file that was never added is said to be on its way too, until it is done.
- A spot chosen by keys is moved by a hundredth of the picture at a time.
- An editor let go of and made again has its cursor at its start.
