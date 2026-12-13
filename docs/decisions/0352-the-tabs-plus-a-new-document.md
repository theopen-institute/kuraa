---
status: done
area: interface
changes: [0343]
---
# 0352 · The tabs' ＋ makes a new document

*Since [0378](0378-a-new-document-where-you-are.md):* the new document goes where you are, the open file's folder too, as the sidebar's ＋ does.

Changes [0343](0343-small-screens-and-touch.md)'s ＋ in a pane's tabs, after the owner tried it on their iPhone
(2026-12-04): *"The + in the tab strip should open a new blank document, not a selected document. It should be
possible to choose a document to open by long-pressing"* it.

**Status: built.**

Where one pane is seen at a time (below 900px), a pane's tabs end in ＋ (0343). It listed the workspace's files, and
the one chosen opened in a new tab. Now:

- **＋ tapped** makes a new document, as the sidebar's ＋ does (0097: in the folder shown, else at the top; blank,
  its file made once something is written), and opens it in a new tab of that pane, beside what was open.
- **＋ held** (a long press, or a right-click) lists the workspace's files, as ＋ did, and the one chosen opens in a
  new tab of that pane.

As a browser's tab strip has it: ＋ a new page, and holding it for more.
