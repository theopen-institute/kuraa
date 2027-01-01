---
status: done
area: sync
changes: [0142, 0247, 1026]
---
# 1087 · A set's file merged by its settings, the later choice kept

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1109](1109-ten-more-open-questions-answered.md) and [1141](1141-a-document-both-renamed-alike-merged-as-one.md).
<!-- /made -->

**Status: decided by the owner (2026-12-29), built.** It goes with `MERGE_VERSION` 14
([1141](1141-a-document-both-renamed-alike-merged-as-one.md)), not alone:
devices on two versions could merge the same commits differently, so between them only one makes merges (0038). Who
merges it, and what becomes of a column's options, answered since, by [1109](1109-ten-more-open-questions-answered.md).

## What happened

App Testing's list of reports was sorted on two devices before they had met: *In Process*, ascending, on one
(24 December, 14:40), and last modified, newest first, on the other (25 December, 07:09). `.kuraa-set.yml` is merged line
by line, so both were kept between git's marks. Since [1026](1026-the-reports-of-25-december.md) the first of the two is
read and the marks go with the set's next change. But the first is not the later: the choice made last was dropped, with
nothing said, and four days on the marks were still in the file.

## What it decides

1. **A set's file is merged by its settings**, as `.kuraa/features.json` is, and never left with marks. What one side
   alone changed is taken; two different settings changed are both taken. A property is met by its key, a view by its
   type. A sort is one setting, its key and its order together: half of each would be a sort no one chose. *Built.*
2. **One setting changed differently on both sides is the later change's.** It is a choice of how a list is shown, not
   writing: nothing is lost that a click does not bring back, so nothing is asked and no conflict is counted. *Built.*
3. **Later is said by the last commit on each side, since what both started from, that changed the file**, merges left
   out; not by the newest commit of each side. Here the side with the older sort had the newer commit (08:12, a report
   ticked done), and would have won. At the same time, or where no commit is known (a merge of merge bases), it is the
   first in the order of their text, so every device makes the merge alike. *Built: a type asks for
   it (`DocumentType.mergeByTime`) and is told of each side (`MergeSide.changed`, kuraa.format 4.17); a file moved is
   looked for under its old name too.*
4. **Where a side's file cannot be read as YAML**, it is merged by its lines, as now. One with marks from before is read
   as 1026 reads it, which stays. *Built.*
5. **The Sets component merges its own file** (1109), as a document type merges its documents: what a setting is, and
   which list holds a property's options, is the component's to know. The merge's version is said with the types' (`mergeSignature`). *Built: `components/sets/src/merge.ts`, by a type
   of its own, on every device that has Sets, whether or not a workspace has it on.*
6. **Options both sides added to a column are both kept** (1109): those both have in the order both keep, then one
   side's, then the other's, the later change's last. One taken away on a side, and left as it was on the other, goes. *Built;
   columns and a list's conditions the same way. A condition is met by its key and how it compares.*
7. **Which view is shown is one setting**: a board chosen on one device and a calendar on the other show the later
   chosen, the other view kept. *Built.*

## What to know

- Comments written by hand in the file are both sides' where the lines they changed do not meet. Where they do, the file
  is one side's with what differs set in it, and the other's new comments go.

## Not decided

- Who merges it: the Sets component, by a merge of its own for its file, or the core, by a rule for any file of settings
  a component keeps in a folder. The second serves the next such file too; the first is what document types do. *Settled by [1109](1109-ten-more-open-questions-answered.md): Sets.*
- What becomes of a property's options where both sides added some: both kept, or the later list whole. *Settled by [1109](1109-ten-more-open-questions-answered.md): both kept.*
- A device whose clock is wrong: its change may win or lose wrongly. Taken as harmless for a view; not looked into.
  *Known limit.*
