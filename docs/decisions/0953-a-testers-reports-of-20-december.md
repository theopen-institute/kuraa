---
status: done
area: interface
changes: [0293, 0876, 0914, 0936, 0937]
---
# 0953 · A tester's reports of 20 December: Workspace settings' commands, Error logging, a blocked network, held updates

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1026](1026-the-reports-of-25-december.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-20)**, from App Testing's reports, triaged: *"go ahead with the small fixes …
do item 1 as well"*. Built.

## Decided

1. **The commands box says nothing twice, and Duplicate… is beside Rename….** *"Box at bottom of workspace settings"*:
   the box of commands at the foot of Workspace settings (0876) said *Uses sealed refs (experimental).*, which How it is
   kept's Sync line says already; and held Duplicate… (0914), a command on the workspace as a whole. The line is gone
   from the box; Duplicate… is in the heading, beside Rename workspace…, with its (?), on a computer of your own as
   before. The box holds only Claim ownership… and Switch to the new encrypted sync…, where they apply, and is not
   drawn otherwise. *Built* (SettingsWorkspace.vue, SettingsWindow.vue).
2. **Error logging: a box, then where.** *"Error logging"*: Settings › You › Reports offered *Send to*, with *Nowhere*
   first, and below it *Send one each day, and after a crash*, unticked and greyed while nowhere was chosen: two
   controls for one choice. It is now **Error logging**, a box first, *Send reports automatically each day and after a
   crash* (`reportsDaily`), and, only while it is ticked, *Send to*: your servers that take reports, with **Other…**
   last, which shows the address field. No *Nowhere*: unticking is that. Ticked with nowhere chosen yet, reports go to
   the server keeping your identity where it names itself (0699: not saved as your choice, so it may name another
   later), else to the first of your servers listed (saved), else Other…'s field is shown for an address. Unticked,
   `reportsDaily` is false and `reportsTo` is kept: **Send a report…**, which stays, still sends there. The words sit
   beside the server's own, *Collect error logs and crash reports from users* (0950). *Built* (ReportsSetting.vue).
3. **A blocked network said by what still syncs.** *"Vague error message"*: People said *This computer can’t reach
   others over the internet. Devices on this network, and servers, still sync.* where the DHT can't be reached (UDP
   blocked, or no network at all), and How it is kept said it another way. Both now say it by what still syncs: a
   server connected (its device, or over TCP to one): *This network blocks direct connections. Syncing through your
   servers.*; else a device on this network: *This network blocks direct connections. Only devices on this network
   sync.*; else nothing, as the sync light says it is offline already (0666). *Built* (peopleView.ts, blockedSaid).
4. **An update held for a server you own offers to update it.** *"Repetitive update warning message"*: 0951 lets a
   server's owner update it from the app (Update…, in its view under How it stands). The held update's notice (0293,
   0937) now names, for each server it is held for that you own, **Update kuraa.example.org…**, before Update anyway:
   it opens Settings › You at that server's own view, where Update… asks, downloads and restarts as 0951 has it. Not
   updated from the notice itself: Update… there asks first and says how it goes, and only its owner sees it. The host
   says each server's own key with it (the key Your servers knows it by), so the page can tell which are yours.
   *Built* (appKeys.ts, settingsWindow.ts, YourServersSetting.vue).
5. **A server's old device does not hold the update.** The same report: the notice named *consolidated-feb2024-4* at
   0.29.1, kuraa.theopen.institute's old device (28f99635…), still a member of App Testing, while its device now ran
   0.34.1. A server's device is no longer what holds an update where **another device of the same server was heard
   from since** (the same server by its key, or by the web side both said, for a server set up again with a new key),
   or where it **has not been heard from in 30 days**. A server runs one release at a time, so the device heard last
   says what it runs; one silent a month is more likely gone than waiting, and People and Health still show it.
   *Built* (serverWord.ts, speaksForItsServer).

## Considered

- **Duplicate… in the document's ⋯ menu, or among the danger buttons.** It makes a new workspace and harms nothing:
  beside Rename… in the heading, as the other command on the workspace as a whole.
- **Keeping Nowhere, hiding only the box.** The owner asked for the box first; nowhere is the box unticked.
- **Saving the identity server as your choice when ticking.** It names itself for its people (0699) and may change:
  where it does, yours follow it, as before.
- **Update… run from the notice.** It would download and restart a server without its view's question and progress;
  opening the view is one click more and says what happens.
- **A server's device left out only by release.** Comparing releases needs each device's, which an old device may not
  have said; when each was last heard is always known here.

