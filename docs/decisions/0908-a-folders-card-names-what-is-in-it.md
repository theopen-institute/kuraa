---
status: done
area: interface
changes: [0096]
---
# 0908 · A folder's card names what is in it

**Status: asked for by the owner (2026-12-18), from a tester's report; built.** *"Not sure I love this formatting. Love
the idea, but can you try something else?"*, of the corkboard's folder cards. Five ways were drawn for the owner, who
chose this one.

## What was there

A folder's card on the corkboard (0096) was drawn as a stack: tinted, with two cards outlined behind it, and only
"Folder · 91 documents · 1,199 words" under its name. It said that it was a folder, heavily, and nothing of what was in
it.

## What is decided

**A folder's card is a card as a document's is, and names what is in it.** No stack: it is told apart by its folder
icon, its name in the folder's colour and its coloured top edge. Where a document's card has its synopsis, a folder's
lists its first four things by title (documents by their titles, folders by name, in the file tree's order, as its own
board would show them), then "and 87 more". Its documents and words are at its foot, where a document's words are. A
folder with text of its own (0147) shows that text's synopsis above the list, which then names three. The titles come
from the tree the page already has, so the host is asked nothing more. The outline's rows are as they were. *Built*
(CorkboardView.vue, styles.css, corkboard.spec.ts).
