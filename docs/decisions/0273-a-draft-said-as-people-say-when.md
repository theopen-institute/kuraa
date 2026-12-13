---
status: done
area: editor
changes: [0270]
---
# 0273 · A draft said as people say when, and first in its folder

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0306](0306-whats-new-in-an-arranged-folder-goes-at-the-top.md).
<!-- /made -->

*Since [0306](0306-whats-new-in-an-arranged-folder-goes-at-the-top.md): in an arranged folder everything its order does not name comes first, not drafts alone, and a draft is named there when its file is first written.*

**Status: built.** Revises [0270](0270-an-untitled-document-called-by-when-it-was-made.md): the words for when an
untitled document was made, and where it stands in the sidebar.

The owner: "For the date placeholder title, I'd like to make it shorter and more conversational. Instead of giving the
full date, is there a library that gives more natural sound things like 'Yesterday, 2:30pm' or 'Last Friday, 9am'?
Also, these untitled documents should sort to the top of the sidebar list."

## What is decided

**When, said by how far it is from now** (`spokenDate(at, now)`, `@kuraa/kernel`), in local time, everywhere 0270
showed the full date (the title's placeholder, the sidebar row, the tab, the window's title):

| Made | Said |
| --- | --- |
| today | *Today, 2:30pm* |
| yesterday | *Yesterday, 9am* |
| two to six days ago, this week | *Tuesday, 11am* |
| two to six days ago, the week before | *Last Friday, 9am* |
| earlier this year | *November 24th, 12:05am* |
| another year | *June 23rd, 2025, 4:23pm* |
| ahead (another device's clock) | *Tomorrow, 9:30am*, *Friday, 9am* |

An hour on the hour has no *:00*. The week is the en-US one, from Sunday: *last Tuesday* said on a Thursday would be
heard as the week before's, so a day in this week is named alone.

**By date-fns' `formatRelative`** (date-fns 4, MIT): it tells which of those kinds of day a moment is, by calendar
days (not hours, so 11pm yesterday is *Yesterday* at 1am); a locale of Kuraa's own (the en-US one, with its
`formatRelative` patterns replaced) says them. `Intl.RelativeTimeFormat` says *1 day ago*, not a day and a time; Day.js'
calendar plugin does what date-fns does, with a global plugin to register; date-fns is the most used, and imported a
function at a time.

**Drafts come first in a folder, above its folders too.** A draft (a document New file made, not yet titled: its name
says when) stands before the folders, the newest made first (`arranged`, `@kuraa/files/contract`); then the folders,
then the other files, as before. Other documents without a title (made before 0270, imported, or a section a book runs
on untitled between its chapters) keep 0270's place, first among the files: a book's untitled section moved to its
start would change the book. In a folder with an order of its own (0093), a draft the order does not name comes first
too, not last; one it names (dragged there) stays where it was put. A book and the subdocuments follow the tree's order, as 0270 had them.

## Left as it is

- The words are worked out when a row, tab or title is drawn: an app left open past midnight says *Today* of
  yesterday's draft until it is drawn again (a file changed, the tree opened or closed). A clock to redraw them was more
  than the words are worth.
- The words are English, as 0270's were; a language pack (0269) would bring date-fns' locale for its language.
