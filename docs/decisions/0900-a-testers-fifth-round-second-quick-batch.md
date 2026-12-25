---
status: done
area: interface
changes: [0217, 0545, 0551, 0722, 0742, 0744, 0806]
---
# 0900 · A tester's fifth round: the second quick batch

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1026](1026-the-reports-of-25-december.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-18), from the round's reports left after 0890, 0891, 0893, 0895 and 0896;
built.** Eight reports, each a title and a picture, whose remedy is small: what a box shows, folded or said once,
and two sizes said as what they are. The rest wait for the tester, the owner, or a closer look.

## Decided

1. **A device's row says less.** *"This is really cluttered and confusing."* A device in a person's view listed what
   it can do (as it said when it last connected) on a line of its own, and said the same time twice when it was last
   seen as it last synced (0551). What it can do is now its title's tooltip; its state is one line, and when the two
   times are the same, "had all your work" once beside it. Remove… stays on the row. *Built* (MemberView.vue,
   peopleView.ts).
2. **How the workspace is kept, folded once.** *"This looks messy (all of these drop-downs)."* How it is kept (0744)
   was four boxes that folded, one under the other. Now one, Details, holding the four as two-column lists, each under
   a heading of its own (The largest files, Records by kind…). *Built* (WorkspaceKept.vue).
3. **The recovery key's field closed until asked for.** *"It should be closed until the person clicks recovery
   options."* Where the backup half of a key is to be pasted (0806), the field was open at once. Now a line and "Use
   your recovery key…", the field, Use it and Cancel shown after it; Escape closes it again. *Built* (YourKeys.vue).
4. **The ? centred.** *"The question mark is off-center."* The help tip's ? was a character, set in a font whose
   question mark sits to one side of its box. Now drawn, centred in its circle in every font. *Built* (HelpTip.vue).
5. **A component removed, and a button to restart.** *"This 'Removed: In use until the app starts again' stuff is
   really sketchy… possibly with a button to restart the app."* Now "Removed. Still in use until Kuraa restarts." and
   Restart Kuraa beside it, where the app can restart itself (the desktop app: every workspace saved, the app quit and
   started again, as after an update, 0893). Not in a browser, where the page has no app to restart. *Built*
   (ComponentsElsewhere.vue, shell.rs `restart_app`).
6. **A workspace's size on a server said as what it is.** *"There is a large difference in what it says the size of
   this workspace is (what my laptop says vs in the server menu)."* The server keeps the workspace sealed and with its
   whole history, the laptop shows its files; the line now says "… MB with its history". *Built* (identity.ts).
7. **What is kept of workspaces let go of, counted.** *"Something is very wrong with the storage. It shouldn't be nearly
   that much."* Disk use (0742) did not say what is kept, for 30 days, of a workspace deleted or taken off this device
   (0545); now a line under it does, and its hint says it is this device's disk. Whether that is all of the tester's
   814 MB is not known: a history kept of a person's device let go of is the other suspect, and is not looked into
   here. *Built* (diskUse.ts, SettingsDiskUse.vue).
8. **Search's Narrow by, plainly.** *"I don't really like this, it doesn't really add anything in my opinion."* The
   list a search shows before anything is typed (0217) named fields by their keys and said in how many files each is.
   Now by their names in plain words (`in-process`: In process) and what each is, no counts; a field with nothing to
   say shows no second line. *Built* (suggest.ts, SearchResults.vue).

## Not decided

- What the rest of the tester's 814 MB is (item 7), on their Mac: the kept folder and the people's histories measured
  there.
