---
status: done
area: interface
changes: [0049, 0109, 0195, 0501, 0720, 0774, 0906, 0930, 0937, 0968, 0983, 1093, 1114, 1152]
---
# 1157 · Twenty more open questions: documents included, pictures coded, and devices not reached

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).
<!-- /made -->

> Twenty more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2027-01-01): *"yes, do all twenty as you recommend"*: fifteen to build (one of them found
built already, 8; one built in part, 10), four closed as no, and six items that only say how something works marked as
known limits. Built; untried in the desktop app, on a tablet and on an iPhone.**

## What is decided

1. **A document included in another is a box naming it** (Quarto's `{{< include _methods.qmd >}}`): a click opens it, and
   it follows the document as it is renamed or moved ([0109](0109-a-documents-own-files.md)). *Built.*
2. **A spot or an area of a picture is coded**, as comments have been on one
   ([1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md)). *Built.*
3. **Kinds of box a component adds appear at once in an open document** ([0906](0906-callout-kinds-components-add.md)). *Built.*
4. **Several notifications about one document are said in one line**, "Mateo and Ana commented"
   ([1114](1114-notifications-shown-a-mark-its-list-and-one-bar.md)). *Built.*
5. **Components' settings have the same (?)** as the rest of Settings ([0930](0930-fewer-words-everywhere.md)). *Built.*
6. **Blocks of code are numbered with their captions**, and referred to, as figures are; and Quarto's own settings for
   these names are read ([0501](0501-numbered-figures-tables-and-equations.md)). *Built.*
7. **Document settings gives the options for someone who renders by hand**, ready to copy
   ([0195](0195-the-workspaces-own-bibliography.md)). *Built.*
8. **A tab opens without waiting for the file list** ([0982](0982-a-documents-room-asked-for-at-once-and-a-first-screen-before-the-code.md)). *Built already, by
   [1100](1100-the-page-starts-as-it-was-left.md).*
9. **Titles and details read from each document are kept between starts** ([0983](0983-what-links-read-of-each-document-kept-between-starts.md)). *Built.*
10. **Less is read again in large workspaces**: in housekeeping ([1093](1093-a-change-to-your-settings-as-its-steps.md)), *built*;
    and of large folders ([0834](0834-what-differs-between-two-trees-by-libgit2s-diff.md)), *measured, and left open*: below.
11. **A backup whose address git's settings change says where it goes** ([0968](0968-the-git-program-runs-nothing-a-repository-names.md)). *Built.*
12. **A device that is on and can't be reached says so** ([0049](0049-joining-on-slow-networks.md)). *Built.*
13. **A line of Health dismissed on one of your devices is dismissed on all** ([0937](0937-a-testers-seventh-round.md)). *Built.*
14. **A file of more than 64 MB goes to a tablet**, in parts ([0720](0720-files-dropped-on-a-tablets-folder.md)). *Built.*
15. **Quitting does not wait for the closing page** ([0774](0774-quitting-leaves-the-dht-at-once.md)). *Built.*
16. **No section that starts folded for everyone** ([0685](0685-sections.md)). *Decided against; nothing to build.*
17. **No window buttons drawn by Kuraa on Windows and Linux** ([0514](0514-the-windows-row.md)). *Decided against; nothing to build.*
18. **A list number's look is not matched in exports** ([0481](0481-a-list-number-takes-its-items-look.md)). *Decided against; nothing to build.*
19. **No time limit on what the page asks of its host** ([0985](0985-a-lost-device-looked-for-in-a-moment.md)): a slow
    answer is better than an error. *Decided against; nothing to build.*
20. **Six items that only say how something works are known limits**
    ([1120](1120-others-comments-go-with-their-document.md) twice,
    [1132](1132-what-was-done-last-given-to-a-server-on-closing.md), [1138](1138-what-was-not-sent-is-what-was-typed-here.md),
    [1139](1139-a-document-in-a-space-is-renamed-as-any-other-is.md), [1141](1141-a-document-both-renamed-alike-merged-as-one.md)).

## How

- **An include is a paragraph that is that line alone.** The cursor in it shows the line as it is written, to be changed.
  It is written as it is, without the backslash Markdown would put before its `<`, as Quarto would not know it then;
  so are Quarto's other shortcodes in the text. One that starts with `/` (from the project's top) is shown, and neither
  opened nor followed.
- **A place in a picture** is chosen as for a comment (1152), and a # beside it codes it. Where a code's passages are
  listed it is said to be a place in the picture.
  The code box no longer closes as it opens where the page was still scrolling when it was asked for.
- **An editor opens again** when who adds to what its format draws changes, as it does when a component with a part in
  the editor is turned on.
- **Numbered blocks of code** are Quarto's: `{#lst-…}` with `lst-cap`, and a div of that name. Solutions, remarks and
  algorithms are read too, and `crossref:`'s titles, prefixes and delimiter.
- **The options for rendering by hand** name the workspace's bibliography and the header's own, as one given on the
  command line takes the place of the header's.
- **What a header says is kept** by its bytes' name and for the version of Kuraa that read it, so that an update reads
  them anew.
- **Housekeeping** weighs again only the folders of loose objects that changed, and gathers at most 64 MB of packs at a
  time, the smallest first.
- **git's larger cache of folders** was measured on Kuraa's own repository (11,122 files): 400 commits compared in 0.29 s
  in place of 1.13, for about 60 MB more memory. Held to 16 MB it took 0.92 s, hardly worth having. It is a change to
  libgit2 itself, so it waits for a build of it to be published, with a bound that a phone can keep to.
- **A device not reached** is one that answered through another and no direct connection got through to: it is said to
  have been on, and when, until it is connected again. One that did not answer may well be off, and is *offline* as before.
- **Dismissed lines** are in your settings, one for each, so that two dismissed at once on two devices are both kept.
  Those dismissed on a device before stay so there.
- **A file to a tablet** may be 256 MB, held whole by the host while it goes.
- **As the app quits**, the host is stopped once the page before has been left, which is when what it had still to send
  has gone. The closing page then asks for the steps so far.

## Later

- A render made by Kuraa leaves an include's line as it is: only Quarto puts the document's text there. *Done in [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).*
- A place in a picture opened from the list of a code's passages: the picture opens, and the place is not brought into view. *Done in [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).*
