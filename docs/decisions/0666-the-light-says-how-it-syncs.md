---
status: done
area: sync
changes: [0377, 0391]
---
# 0666 · The light says how the workspace syncs

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0782](0782-what-a-copy-and-a-backup-say-of-how-they-stand.md), [0858](0858-a-testers-fourth-round-sync-words-tables-and-pastes.md) and [0995](0995-warnings-the-colour-says-what-it-does.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-12); built.** It changes what the light beside the workspace's name shows
([0377](0377-sync-with-nothing-to-press.md)'s warning, and the connection light before it), which sync trouble the
host notifies of ([0391](0391-the-platform-for-the-host.md)'s `sync` notice), and the offline banner.

A tester's report, with a picture of the workspaces' menu offline, a warning triangle on every row: *"The number of
warnings communicates the information well, but makes the app unpleasant to use offline. It is designed to be offline
first, no? Make it less bothersome."* Being offline is not something wrong with any workspace: the work is kept, and
syncs once the computer is back online.

Under 0377 the light was the open document's connection to the host (green, amber while connecting, red when lost),
and a triangle took its place for anything that kept the workspace from syncing, offline included. The owner: *"What
if we went the other way: using the traffic lights for syncing and make host connection an actual warning/error?
Amber seems unnecessary because it's transient."* And: *"Green means syncing is in good health, Yellow means syncing
is delayed/inconsistent, Red means syncing is failing, Gray means offline."*

## Decided

**The light is how the workspace syncs** (`ConnectionLight.vue`, `syncTrouble.ts`'s `healthOf`):

- **Green**: all is well. Other devices that are merely off are well too (0377: a desktop off for the weekend), and
  so is work on its way to a backup.
- **Grey**: this computer is offline. Its work syncs once it is back. Nothing else is said while it is: neither a
  server not reached nor a backup's error, which offline is the cause of.
- **Yellow, with a "!"**: syncing is delayed or uneven. A server that has not taken in this device's work for ten
  minutes, or no server or other device connected for half an hour while online (0377's two cases).
- **Red, with a "!"**: syncing fails. A backup whose last sync failed, this device removed from the workspace, a
  device on a Kuraa this one does not sync with, a server whose disk is nearly full.
- **No light** where the workspace has nothing to sync with: no other device, no online copy. A light that is always
  green says nothing.

Yellow and red carry a "!" so that they are not told apart from green by colour alone. They are buttons, as 0377's
triangle was: pointed at, they say what is wrong; pressed, the workspace syncs again and Settings opens where it is
seen to. Green and grey are not pressed. The tooltip leads with a line for the colour (*Syncing is failing.*), then
the document's connection and who else is here, as before.

**The workspaces' menu marks only yellow and red** (`workspaceMenu.ts`): the same dot with its "!" on the row, in
place of the triangle. Nothing for green, and nothing for offline: offline is this computer's, not any workspace's,
and the light says it once.

**Losing the host is a banner, not a colour** (`App.vue`). When the page loses the host (the open document's
connection, or with none open the host not answering), a banner says so after 3.5 seconds: *Connection lost.* (it
said *You are offline.*, which is now the grey light's), with how many edits wait to be sent and Try again. The app
tries again by itself meanwhile, and a loss of a moment is no news, so there is no amber. The seconds count from the
loss: the app's own attempts to reconnect do not start them again. The light shows nothing while the host does not
answer, as it cannot know how the workspace syncs.

**Notifications only for red** (`host/src/syncNotices.ts`). The host's `sync` notice, which a listener tells the
person once it has lasted (0628), is given only for what fails: the four red cases above. Delayed syncing sees to
itself, or is seen when the light is looked at; offline was never told, and a backup's error while offline is not
either.

**The contract** (`shell.surfaces` 2.4). `ConnectionInfo.sync` is the light's colour, `'good' | 'delayed' | 'failing'
| 'offline'`, absent where there is no light. `ConnectionInfo.trouble` and `LayoutContext.syncTrouble()` stay as 0377
made them; the lines no longer include offline.

## Not chosen

- **The host's connection as the light, and a cloud or triangle for sync.** That was 0377's arrangement: it put the
  rare, transient thing (the host lost) in the place looked at every day, and made the everyday thing (how it syncs) a
  warning symbol.
- **Amber while connecting.** It lasts a moment, and when it lasts longer, the banner says so in words.
- **A grey dot in the menu for each workspace while offline.** It is the same fact on every row.

## Not decided

- Whether a red light that lasts should also be said in the app, not only by the system's notification.
  *Done in [1114](1114-notifications-shown-a-mark-its-list-and-one-bar.md): trouble that lasts an hour is in the device's notifications.*
