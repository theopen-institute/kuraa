---
status: done
area: interface
changes: [0744, 0900, 0936, 0953, 1013, 1016, 1021]
---
# 1026 · The reports of 25 December: a workspace's primary device, a peek's head on its document's line, where reports may go

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1044](1044-a-primary-device-left-behind-by-a-sign-in.md) and [1087](1087-a-sets-file-merged-by-its-settings.md).
<!-- /made -->

**Status: built (2026-12-25).** From App Testing's reports: the plain faults, and the wording the owner asked for. Not
tried on an iPhone.

## Decided

1. **One word for the device that settles changes: the workspace's primary device.** *"'Confirm' is a confusing
   concept … Can we just say that workspace owners need to designate a primary device for each workspace. Find the best
   way of framing it and change all language."* The app said that a device *confirms* changes to who is in (1013), which
   says what it does and not what a person is asked. It now says *This workspace needs a primary device*, with **Make this
   the primary device** under People and **Change the primary device…** under How it is kept, and what one is for behind
   the (?). Nothing works otherwise: the device that made the workspace is the primary one without anyone choosing, as
   it was (1021). In the code and in the policy's pages it stays *the writer*.
2. **A peek's head on a phone is on its document's line.** *"Can this be consolidated? There's a lot of empty space in the
   header."* The sheet's two buttons had a row, and the document's ⋯ one under it. They are now one line, ⋯ then the two,
   under the handle; the sheet is drawn down from anywhere along it. A folder or a file shown as it is, which have bars
   of their own, keep the row.
3. **How it is kept, within its card.** Its Details were wider than a phone: a long path did not cut short, and a count
   never wrapped, so that a server's address beside it was one or two letters wide. On a phone each count is now beneath
   its name. Three kinds of record were listed by their name in the code (*xwing*, *backup-xwing*, *joined*), and now
   say what they are. WebKit on a phone no longer enlarges the text of a line wider than the window, anywhere in the app.
4. **Error logging says where each server of yours stands.** *"I have a server in my 'you' settings, but it's not
   available in the dropdown list here. Why not?"* The list held only the servers that had said they take reports, and
   nothing of the others. It now says *Asking your servers…* until they answer, and lists one that takes none, or was
   not reached, saying so. And one that takes reports could be left out: a server that had answered anything within the
   minute was not asked again, though what it had answered was not that.
5. **Add a device says to begin at the new device.** *"This feels backwards. Shouldn't it offer words and then the new
   device inputs them? Or is this way better?"* It stays as it is (0454): the words are typed where your identity's key is, so the
   device giving the access is the one where you act, and it says which device is asking before you let it in. The other
   way round, whoever read the words off your screen first would be the one let in. What was missing is the first step,
   which is now said first.
6. **A set's file two devices changed at once is read all the same.** Two devices changed the sort of App Testing's
   list, and the merge kept both between git's marks. They are no YAML, so the sort was lost, and the next change would
   have written the file afresh, without what Kuraa does not know in it. The first of the two is now read, the same on
   every device, and the next change leaves no marks.

## What to know

- The phone in report 4 had not had your settings since 21 December, which is why it had nowhere to send to though the
  laptop had: it was removed that day and signed in again. That is
  mended in [1025](1025-settings-met-again-and-where-each-workspace-is.md).

## Later

- A set's file merged by its keys, as `features.json` is, so that no marks are made: two changes of one setting would
  then take one of them, and two of different settings both. It changes how merges are made, so needs a new merge version.
  *Settled by [1087](1087-a-sets-file-merged-by-its-settings.md).*
