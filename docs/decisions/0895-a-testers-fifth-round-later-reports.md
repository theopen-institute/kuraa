---
status: done
area: interface
changes: [0096, 0099, 0389, 0508, 0742, 0744, 0856]
---
# 0895 · A tester's fifth round: the later reports, the quick ones

**Status: asked for by the owner (2026-12-18), from 26 reports a tester filed after the round's first triage (0890,
0891, 0893 built the rest); built.** The ones with a clear cause and a small fix. The others (who a commit is credited
to, a title's quotes, folders a drag opened, the Computers list, the Go menu, the corkboard's folder cards, a comment's
Cancel, a section renamed, a slow server) wait for a second pass, the owner, or a closer look.

## Decided

1. **The Health box rounded like the cards around it.** *"This formatting looks out of place with the square boxes."*
   Its corners were the theme's scale (`--radius`, a number with no unit), so none; now the cards' (`--r-10`).
   *Built.*
2. **Room where things touched.** *"No gap before the green text"*: Set differently on this device, straight after Your
   workspaces' (?), now with room before it, in the heading's size but not its weight. *"There should be a gap between
   this paragraph of text and the button"*: Claim ownership… under "Lost their identity key?", 4px from it, now 10.
   *Built.*
3. **Words as a person says them.**
   - A person's box under Only people you choose (0508) says "Can change", ticked or not: unticked it said "Reads
     only", the box naming itself by what it was not.
   - Sealed refs (0868): "only devices on Kuraa 0.33 or later", not "this version of Kuraa or later", which read as
     the version before.
   - A picture's description: "Description (alt text)", not "…, for people who cannot see it".
   - Battery and data (0389): the choice the system makes named as the system names it: In Low Power Mode, In Low Data
     Mode on a Mac or an iPhone; when battery saver is on, on a metered network elsewhere. Not "When the system asks".

   *Built.*
4. **Add a field left when the document's settings are.** Settings › Document stays in the window as another section
   shows (it keeps what was typed), so a field being added was still being added on coming back. Another section shown,
   it is left, as Escape leaves it. *Built.*
5. **No word count before it is known.** *"In the split second before it loads, it should say a loading indicator of
   sorts instead of just saying 'zero words'."* The corkboard said 0 words of every card, and its heading 0 in all,
   until the host had said; the Words panel and the inspector's section 0 until counted. The corkboard shows no count
   until it has them; the panel and section "…". *Built.*
6. **No .DS_Store in Files.** *"Whenever I open a file in Finder this .DS_Store reappears."* What the computer makes for
   itself (a Finder's .DS_Store, Thumbs.db, an editor's backup) was kept out of commits already, but listed where no
   global .gitignore named it, as on the owner's Mac it did. Now never listed. *Built* (file-list.ts).
7. **A document keeps its extension.** *"You shouldn't be able to rename the file extension to anything but md.
   Currently, if you do that, it breaks everything."* Rename let a document's filename lose its extension, and the
   file was no longer the document. A filename that would not open as the kind chosen above takes that kind's
   extension; another kind is chosen above, as ever. *Built* (RenameDialog.vue).
8. **The sealed history counted as history.** *"Why are the records so big? Isn't that just a bunch of keys?"* Disk use
   (0742) counted all of Kuraa's folder as Records: the sealed copy of the history in it too (the packs sealed for
   others, and since 0868 the sealed refs' repository), hundreds of MB beside a few of records. That copy is counted
   with History now, its hint saying so. *Built* (diskUse.ts).
9. **A server by its newest device's name.** *"Why is this still there? And why is it called that? Didn't it get
   renamed?"* A server was named by its first device in the workspace (0099, 0856); App Testing's had joined again with
   a new device, and the old one, gone, kept the computer's old name, which the server went by. Now by its newest.
   Why the old device was not let go of is not looked into here. *Built* (identity.ts).
