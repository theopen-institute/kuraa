---
status: done
area: sync
changes: [0858, 0666]
---
# 0990 · Yellow is what you can do: Kuraas apart said where someone here can mend it

> Changes [0858](0858-a-testers-fourth-round-sync-words-tables-and-pastes.md) §1, which made another device on an
> older Kuraa yellow here and this one on the older red, and the light's colours of
> [0666](0666-the-light-says-how-it-syncs.md) for Kuraas apart.

**Status: asked for by the owner (2026-12-21); built.**

*"Don't show the yellow warning if someone else in the workspace is behind in versions. Only show if you're behind
others or if all servers are behind. … Only show the server behind if you're the server owner. Yellow should be
actionable, and the warning should suggest that action. Put non actionable problems in red."*

## What is decided

1. **Yellow is for what this person can do something about, and says what; red, for what they can't.** Applied here to
   devices on Kuraas apart, the light's and the workspaces' menu's lines and the Health card's.
2. **This device on an older Kuraa** (another on a newer): yellow, *"… runs a newer Kuraa. Update Kuraa here to sync
   with it."* It was red. The hub's notice of it (syncNotices.ts) is given as before.
3. **Another device on an older Kuraa: not said here.** Its own light says it, there. Unless every server of the
   workspace is on an older Kuraa (one server on this one still carries the work): then each is said, as
   4 and 5.
4. **A server you run** (owner or admin in Your servers, as both may update it from the app,
   [0951](0951-a-newer-server-said-and-taken-from-the-app.md)): yellow, *"Your server … runs an older Kuraa, so this
   device can't sync with it. Update it in Settings › You › Your servers."*
5. **Another's server:** red, *"The server … runs an older Kuraa. This device can't sync with it until whoever runs it
   updates it."*, as nothing here can mend it.

Which servers you run is asked of the hub's Your servers as the app starts and as a workspace is chosen
(serversYouRun.ts). The facts of `kuraa.sync-state` are unchanged: only the words and colours read from them.

## Later

- The rule of 1 for the light's other yellow lines: a backup tried again (0782), a server long missing your work, no
  server reached, a key or a permissions change awaited. Each is to be looked at: given an action where there is one,
  else said in red or not at all.

## Tested

`core/client/test/syncTrouble.test.ts`: this device to be updated, yellow and once; another device on an older Kuraa
unsaid; servers on an older Kuraa unsaid while one is not, else yours yellow and another's red.
