---
status: done
area: editor
changes: [0419]
---
# 0671 · No cover by chance from the workspace's pictures

**Status: asked for by the owner (2026-12-12), from a tester's report; built.** It changes
[0419](0419-an-icon-and-a-cover-by-chance.md)'s cover by chance.

A tester's report: *"When I push “add cover” it automatically adds this random image of an error console I took and
added to kuraa like a week ago…"* Under 0419, Add cover sets a photo from Unsplash at once where the person has an
Unsplash key, and where they have none (or Unsplash is not reached) one of the workspace's pictures by chance. The
tester had no key, and the workspace's one picture was a screenshot.

A workspace's pictures are its content: screenshots, scans, figures, put there for a document. None of them was put
there to be a cover, and one taken by chance looks like a mistake, and can bring something from one document onto
another's page.

## Decided

- **A cover by chance only from Unsplash.** Add cover sets a photo at once where Unsplash gives one, as 0419 says.
  Otherwise, without a key, without the person part (a browser on a server) or with Unsplash not reached, it opens
  the picker, where a picture is chosen: uploaded, one of the workspace's (*In the workspace*), or from Unsplash
  (`random.ts`).
- **The picker says what a key gives.** Its Unsplash tab, where it asks for a key, says that with one Add cover also
  puts a photo on at once.

## Not chosen

- **Covers made in the app** (0414's and 0419's *Not done*: gradients, plain colours), which would give everyone a
  cover at once, with no key and offline. They need a cover that is not a picture, a change of its own, left for if
  a cover with no key is to stay one press.
- **The workspace's pictures by chance, said as such** (*A picture of the workspace, by chance: Change*). The cover
  would still be one nobody chose for it.
