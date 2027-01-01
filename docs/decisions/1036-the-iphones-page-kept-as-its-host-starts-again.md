---
status: done
area: interface
changes: [0653, 0984, 1016]
---
# 1036 · The iPhone's page kept as its host starts again, and a new document written in at once

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1121](1121-nothing-moves-as-it-opens.md) and [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md).
<!-- /made -->

**Status: built (2026-12-25).** From App Testing's reports. The iPhone's part is compiled, not tried on one.

## Decided

1. **A host started again takes the page it finds.** *"Sometimes, half a second after opening the app in iOS, the screen
   will reload, disrupting user experience and resetting whatever had happened."* iOS takes the host's socket while the
   app is away, so it is started again on nearly every return (0984), and each start made an access code of its own,
   which the page had to be loaded anew for. The app now makes one code as it starts, the same for every start of its
   host. The page stays, is told that it was away long enough to believe none of its connections, and makes them again;
   it is loaded only where iOS has ended it.
2. **A document's cover, icon and the line under its title come with its text.** *"Pages with banners or icons have a
   content jump shortly after load."* The text is shown before its room is joined (0653), and these were drawn only
   after. They are now drawn once, with the text shown first, and passed to the editor as it takes over.
3. **A document made from a set is written in from the moment of Return.** *"It needs to put the cursor in the text. Also,
   it needs to be ready to edit faster."* While it is made, its title was shown (1016) and nothing could be typed. Under
   the title is now a field, with the cursor. The editor takes its words and the cursor once it is open. On a phone the
   focus passes from field to field, as iOS puts the keyboard away otherwise. Left before then, the host adds the words
   to the document; and where it could not be made, the tab stays while it holds words that are nowhere else.
4. **A set opened again shows its last rows at once**, and the host's answer over them. *"Document set loading is slow. On
   iOS at least. Cache?"* The answers were kept a minute, and lost at each reload of 1.

## Not decided

- **Notes released only as Notes changes.** A Kuraa release makes one of Kuraa Notes where anything in it changed (0636),
  and the host it carries changes nearly every time. Recommended: only where the notes apps' own code changed, where
  devices of the two versions could not sync, or when asked.
  *Settled by [1038](1038-kuraa-notes-released-for-its-own-changes.md).*
- **The drawer beneath the page on a phone**, the page moving aside from over it. Recommended, once the lag reported on an
  older iPhone is understood, as it moves the whole page with the finger.
  *Done in [1037](1037-the-sidebar-beneath-the-page-on-a-phone.md).*

## Later

- Tried on an iPhone: left and come back to, with a document open and something half typed; and a document made from a
  set, the keyboard staying up. *Done: the owner's iPhone has had it since, and none of their reports since is about it ([1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md)).*
- A set's documents read again only where they changed: the host reads each of them for every answer, one to two seconds
  for four hundred on a phone, and up to ten as the app starts. *Done in [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md).*
- A set's last rows kept from one start of the app to the next.
- What makes typing slow on an older iPhone: its log is needed.
