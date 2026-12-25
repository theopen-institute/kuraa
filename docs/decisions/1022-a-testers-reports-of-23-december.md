---
status: done
area: interface
changes: [0096, 0296, 0397, 0508]
---
# 1022 · A tester's reports of 23 December: a card opened wherever it is clicked, a move undone to its place, a look for updates shown, who can edit documents

**Status: built (2026-12-24).** From App Testing's reports, four of them.

## Decided

1. **A card opens wherever nothing on it is edited.** *"You should be able to click in more places to open one of
   these"*: on the corkboard (0096) only a document's title opened it, and its synopsis, written in place by a click,
   took all the room down to the card's foot, empty or not. The synopsis is now as tall as its words, and a click
   anywhere else on the card opens it, with ⌘ and ⌥ as on its title; on a folder's card too, and in the outline where a
   row has no field. A click that ends what is being written on a card only ends that.
2. **A move undone goes back to its place.** *"If you undo moving a folder, it works, but doesn't remember its
   position"*: a move is shown at once, before the host has made it (0093), and what undoes it (0397) took the folders'
   orders after it was shown, so those it put back were the moved ones: a folder or file came back at the top of its
   folder, and an arranging within a folder was not undone at all. The step is now taken before the move is shown.
3. **A look for updates asked for is shown, though one is ready.** *"If you press check for updates when you already
   have an older update downloaded, it won't update you to the newer one"*: it did look, and downloaded a newer one, but
   quietly (0296), its window saying meanwhile that the older was ready, with **Restart Now**, which took that. The
   window now shows the look asked for, and the download, and then the newer one ready; the older again only where there
   is none newer. A look the app makes on its own stays quiet.
4. **Who can edit documents**, not *Who can change things* (0508), which could be read as changing people's roles too;
   the words beside it follow (*Can edit*, *Admins can always edit*).
