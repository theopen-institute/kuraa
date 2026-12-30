---
status: done
area: sync
changes: [0858, 0666]
---
# 0995 · Warnings: the colour says what it does, the words what to do

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1106](1106-small-open-items-the-easy-ones.md).
<!-- /made -->

> Changes [0858](0858-a-testers-fourth-round-sync-words-tables-and-pastes.md) §1, which made another device on an
> older Kuraa yellow here and this one on the older red, and how [0666](0666-the-light-says-how-it-syncs.md)'s light
> says Kuraas apart. Keeps 0666's colours and
> [0782](0782-what-a-copy-and-a-backup-say-of-how-they-stand.md)'s failures that pass by themselves.

**Status: asked for by the owner (2026-12-21); built.**

The owner first asked: *"Don't show the yellow warning if someone else in the workspace is behind in versions. Only show
if you're behind others or if all servers are behind. … Only show the server behind if you're the server owner. Yellow
should be actionable, and the warning should suggest that action. Put non actionable problems in red."* Then, looking at
the warnings as a whole: *"Are they coherent? We can change my rule about actionable if needed."*

They were not, under either rule. Most kept 0666's sense, red for syncing that stops and yellow for syncing delayed,
but some did not (an old version fetched wrong is red, though Kuraa fetches it again by itself), and several named no
action, even to the one person who could take it (a full server). Making yellow mean "you can act" and red "you
can't" would have turned a backup tried again, which mends itself, red, the alarming colour for the least worrying
thing, and given one problem two colours by who looks (a full server: yellow to its owner, red to everyone else). So
the colour stays the consequence, and the owner's rule goes into the words and into who is told.

## What is decided

1. **The colour is the consequence.** Red: this device's work reaches no one, or something is lost or refused. Yellow:
   some of it is delayed or uneven, and still goes on. Grey and green as 0666.
2. **Each warning ends with what to do**, a button where there is one (as Health's, [0924](0924-every-health-line-said-plainly.md)); else who does it, or what
   happens by itself and when. None says only that something is wrong.
3. **What passes by itself is said only once it has lasted** (0782's retries, a server long behind): not at once, and
   not in red while it is being mended.
4. **A device's or server's trouble is told in full to whoever can mend it**: a server's to its owner and admins (Your
   servers, 0951), a device's to its own person, on it. Others are told only what it does to their own work, and who
   mends it.

## Steps

1. **Kuraas apart.** *Built* (syncTrouble.ts, serversYouRun.ts, the host's syncNotices.ts).
   - *Cut off*: no device that carries the work syncs with this one: the workspace's servers, where it has any, else
     every other device.
   - This device on an older Kuraa (another runs a newer): *"… runs a newer Kuraa. Update Kuraa here to sync with it."*,
     red where it is cut off, else yellow; the system's notice only where red.
   - Another device on an older Kuraa: not said here; its own light says it, there.
   - A server on an older Kuraa: said only where this device is cut off, red, and the system's notice given. To whoever
     runs it (owner or admin, as Your servers says; asked of the hub as the app starts and as a workspace is chosen):
     *"Your server … runs an older Kuraa, so this device can't sync with it. Update it in Settings › You › Your
     servers."* To others: *"The server … runs an older Kuraa. This device can't sync with it until whoever runs it
     updates it."*
   - The facts of `kuraa.sync-state` are unchanged: only the words and colours read from them.
2. **A server's disk full**: red for all, as it takes in no one's work. To whoever runs it: *"Your server … has stopped
   taking in work: its disk is nearly full. Free space on the computer it runs on. Settings › You › Your servers shows
   what it keeps."* To others: *"… Whoever runs it has to free space on it."* People's server says it the same way.
   *Built* (syncTrouble.ts, MemberView.vue, the host's notice).
3. **A server missing your work for long**: the light and People say it alike. To whoever runs it: *"Your server … has
   been missing some of your work since …. Check that it is running and up to date in Settings › You › Your
   servers."* To others: *"… Kuraa keeps sending it. If this lasts, tell whoever runs it."* *Built.*
4. **No device connected for long**: not the guess *"This device may have been removed"*, but what to check: *"Check
   that this computer can reach the server. If it can, ask an admin whether this device is still in the workspace."*
   *Built.*
5. **Health's old versions fetched wrong** ([0756](0756-past-versions-of-large-files-fetched-when-opened.md)): yellow, as
   Kuraa fetches them again from another by itself; red only where they could not be had (*lacking*, as before).
   *Built* (workspaceHealth.ts).
6. **Health's history sent with a part missing** ([0868](0868-sealed-packs-on-refs-of-their-own.md)): another's device,
   yellow here (only its work does not arrive; its words already say its person's device must repair it); this
   device's own, red, now saying what happens by itself: Kuraa tries again with each change, and to mend the history
   each day (0826). *Built.*
7. **Health's device not in step on an older Kuraa** ([0962](0962-health-says-a-device-not-in-step.md)): *"Update Kuraa
   there"* only for a device of this person's own (the host says which: `yours`, by the person whose device it is);
   another's: *"… It runs an older Kuraa, and adds its work to this workspace's by itself once Kuraa is updated there.
   Nothing is lost."* *Built* (peers.ts `apart`, workspaceHealth.ts).
8. **The system's notices in the app's words**: the sync-trouble table moved to the core's routes
   (`core-routes/src/strings.ts`, `syncTroubleWords`), which the page's `S.syncTrouble` is and the host's notices say,
   its keys unchanged; the hub gives the host's notices its Your servers, so a server's trouble is told as the light
   tells it. A device is named there by its name alone, not whose it is. *Built* (syncNotices.ts, hub-device-services.ts).

## Later

- A button on the light's lines where the warning has one (Update Kuraa, Your servers), as Health has.
  *Done in [1106](1106-small-open-items-the-easy-ones.md).*

## Tested

`core/client/test/syncTrouble.test.ts`: this device to be updated, said once, red where cut off (no server, no other
device on this Kuraa), yellow where a server or another device still syncs with it; another device on an older Kuraa
unsaid; servers on an older Kuraa unsaid while one is not, else red, yours and another's in their own words; a server
long behind and one full, to whoever runs it and to others; no device connected, what to check.
`core/client/test/workspaceHealth.test.ts`: old versions fetched wrong, yellow; another's history with a part missing
yellow, this device's red; a device not in step on an older Kuraa, to update only where it is yours.
`core/host/test/notices.test.ts`: the notice only where cut off, for this device to be updated or its servers, in the
page's words, yours as yours.
