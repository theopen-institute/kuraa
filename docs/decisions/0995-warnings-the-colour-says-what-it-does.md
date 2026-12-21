---
status: in progress
area: sync
changes: [0858, 0666]
---
# 0995 · Warnings: the colour says what it does, the words what to do

> Changes [0858](0858-a-testers-fourth-round-sync-words-tables-and-pastes.md) §1, which made another device on an
> older Kuraa yellow here and this one on the older red, and how [0666](0666-the-light-says-how-it-syncs.md)'s light
> says Kuraas apart. Keeps 0666's colours and
> [0782](0782-what-a-copy-and-a-backup-say-of-how-they-stand.md)'s failures that pass by themselves.

**Status: asked for by the owner (2026-12-21); step 1 built, the rest to do.**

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
2. **A server's disk full**: red for all, as it takes in no one's work; to whoever runs it, what to do (free space
   where it runs), with its page in Your servers; to others, that whoever runs it must.
3. **A server missing your work for long**: the light's words and People's the same (People says to check it is
   running and up to date; the light, that Kuraa keeps sending it); to whoever runs it, to check it in Your servers;
   to others, that Kuraa keeps sending it and who runs it.
4. **No device connected for long**: not the guess *"This device may have been removed"*; what to do instead (check
   the server is reached, or ask an admin whether this device is still in).
5. **Health's old versions fetched wrong** ([0756](0756-past-versions-of-large-files-fetched-when-opened.md)): yellow while Kuraa fetches them again (it passes by itself), red only
   where they could not be had (*lacking*, as now).
6. **Health's history sent with a part missing by another's device** ([0868](0868-sealed-packs-on-refs-of-their-own.md)): yellow here (only that device's work does
   not arrive), saying its person must have it repaired; this device's own, red, with what to do.
7. **Health's device not in step on an older Kuraa** ([0962](0962-health-says-a-device-not-in-step.md)): *"Update Kuraa there"* only for a device of this
   person's own; another's said as not in step, which mends itself once its person updates.
8. **The system's notices in the app's words**: the host now writes its own English lines (syncNotices.ts), apart from
   the page's strings; one set of words for both.

## Later

- A button on the light's lines where the warning has one (Update Kuraa, Your servers), as Health has.

## Tested

`core/client/test/syncTrouble.test.ts`: this device to be updated, said once, red where cut off (no server, no other
device on this Kuraa), yellow where a server or another device still syncs with it; another device on an older Kuraa
unsaid; servers on an older Kuraa unsaid while one is not, else red, yours and another's in their own words.
`core/host/test/notices.test.ts`: the notice only where cut off, for this device to be updated or its servers.
