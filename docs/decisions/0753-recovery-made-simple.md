---
status: proposed
area: people
changes: [0138, 0686, 0688, 0689, 0708, 0712, 0738, 0740, 0752]
---
# 0753 · Recovery made simple: one recovery, an heir for the owner, one way to start over

**Status: proposed (2026-12-14), from a review of the code on main of how a lost identity is recovered from.** The
owner asked for *"comprehensive functionality with less complexity"*: clean mechanisms in the code, a less cluttered UI.

## Why

What the code does today, by need:

- **A. A device lost, the identity safe.** The device's key revoked or dropped; it comes back by signing in again.
- **B. The identity's key at risk, the recovery key in hand.** One cryptographic act, a rotation (kel.ts), with a
  choice of the keys kept (recoveryChoice.ts, 0708) and what follows it (a new settings key, servers told, a server
  account that kept the identity deleted).
- **C. The identity lost for good.** A member's place given to the new identity by an admin (`recognise`, 0686, by a
  place link, 0738); the owner's place taken by founding the workspace again (0688), which forks it: a `founded` record
  announced, the old workspace left, a new genesis, places given back as each member follows by link (`goOnIn`,
  `placesToGive`). Settings, themes and credentials carried over on the same computer (succession.ts, 0752).
- **D. A copy that cannot take part.** Found again alone (0138, 0712, 0740).

What the review found:

1. **B is one act behind five doors that do it differently.**

   | Door | Keys kept | Settings key anew | Servers told | Server account deleted |
   |---|---|---|---|---|
   | Settings › You › *Lost a device…* → `POST /api/person/recover` | chosen, else suggested | yes | yes | yes |
   | Remove dialog › *Block and recover* → the same route | suggested, never the lost device | yes | yes | yes |
   | Removed banner, key pasted → `POST /api/person/again` (person.ts `signInAgain`) | **every key known** | no | no | no |
   | Away sign-in → hub-person.ts `signInAgain` | suggested | yes | yes | no |
   | `kuraa-host person recover` | every key known but those named | no | no | no |

   The banner and the command line open again the hole 0708 closed: they keep keys whoever had the identity's key may
   have vouched for, and leave them the old settings key. `recoverPersonFor` (person.ts) has no caller. Two functions
   are called `signInAgain`, with different rules.
2. **Losing the owner always forks the workspace**, even where it has admins: `mayGivePlace` refuses the owner's place,
   and only the owner gives ownership (`owner`, 0070). Every member then follows a link to go on. That fork carries most
   of C's machinery (foundAgain.ts's `founding`, `foundedRecords`, `placesToGive`; Members' `announceFounding`,
   `giveBackPlaces`; Host's `goOnIn`; the hub's `FoundedAgainHere`; Identity's `leaveFor`; the `founded` record), and
   its claim, *founded again in Y's place*, is shown to every member though anyone with a copy may make it, unchecked.
3. **One operation, `Host.foundAgain()`, behind five buttons in four places with three meanings**: the owner's place
   taken (Settings › Workspace, the succession list, Open a folder… › *found*), alone for a copy out with no way back
   (People › *Found again…*), and a workspace waiting for its owner (People › *Begin again*, *Found again…*). The one in
   Settings › Workspace is offered to everyone always, and which of the two it does is worked out where no one sees it.
4. **The person tells B from C themselves**, between *Lost a device…*, *Lost your identity for good?*, a device's
   *Remove…* and the removed banner; and *Make a new identity in its place…* is offered whatever the state, even with the
   recovery key on this device.
5. **Lost for good on a new computer** (the usual way an identity is lost: with its computer) gets nothing: no list of
   the workspaces it had, nothing carried, nothing saying whom to ask. And the succession note leaves out the servers to
   pair again and the devices to add again.

## Proposed

Three needs, three mechanisms, each with one door in the code and one place in the UI.

### 1. One recovery (B)

- **One host operation**, `recoverIdentity` in a module of its own (`recovery.ts`): given the recovery key's line and,
  optionally, the keys to keep and the revoked keys to take back, it works out the choice (`recoveryChoice`, from the log
  gathered first), keeps what was asked among what is offered or else what is suggested (`keysToKeep`), rotates
  (`recoverPerson`), forgets what was taken back (`forgetRevoked`), starts each copy again (`comeBack`), makes the
  settings key anew sealed to none of the keys let go of, tells your servers (`recovered`), and deletes a server account
  that kept the identity (`serverLeft`). What it returns says what was kept and dropped, and the credentials the lost
  keys had.
- **Every door calls it**: `POST /api/person/recover`, the hub's away sign-in, and the command line
  (`kuraa-host person recover <key> [--keep <key>…]`: suggested by default, the keys offered printed). The removed
  banner's key field goes (below). Gone: person.ts `signInAgain` and `recoverPersonFor`, the key path of
  `POST /api/person/again` (the route itself, as it takes nothing else: words are shown on this device, not typed).
- **One panel in the UI** (`RecoveryPanel.vue`): the key pasted (or filled in where it is on this device), the keys to
  keep ticked as suggested, the revoked keys to take back, *Recover*, then the new recovery key to save and the
  credentials to change. Opened from Settings › You, from the remove dialog's *Block and recover*, from the away
  sign-in, and by *Renew…* (0736) and *Stop the move* (0702) after their own step. The preview route serves the away
  sign-in too, so no door recovers without showing the choice.

### 2. An heir for the owner (C, the owner's place)

The owner's place passes inside the workspace, as a member's does, instead of by forking it.

- **Heirs in the policy.** A new operation, the owner's alone: `{ t: 'heir', who: string[] }`, the people who may take
  the owner's place (each in the workspace; anyone taken out drops from it). **Where the owner never named any, the
  workspace's admins are its heirs**: nothing to set, nothing to migrate, and a workspace with admins has heirs from the
  day this lands. The owner may name others (a member too) or none. Permissions shows the heirs; the workspace's health
  says when there are none and others are in it (*no one can take your place if you lose your identity*).
- **Taking the place.** An heir's operation `{ t: 'succeed' }` makes them the owner. The one replaced stays an admin, as
  `owner` leaves the giver (0070); sealed spaces follow as they do for `owner` (0073: the readers' yes for the
  owner-reads rule). In the UI: on the owner's page under People, *Lost their identity?* (today shown for anyone but the
  owner) offers an heir **Take their place as owner…**, asked: *only if they have lost their identity; if they have
  not, they can take it back.*
- **Taking it back.** The owner a succession replaced may take the place back by an `owner` naming themselves, whoever
  owns it by then; judging.ts's `owner` case allows it for them. Their devices say a succession they did not expect at
  the top of People, with **Take it back**. Nothing is taken back by itself.
- **The replaced owner stays in.** No one takes them out of the workspace, except by giving their place to their new
  identity (`recognise`): an heir who meant ill cannot remove the one person who can undo it. Their devices can still be
  blocked as any device can.
- **The owner's new identity** comes back as any member's does: the new owner invites it back in its place or gives
  its place to it already in (`recognise`, below), and gives ownership back with the same act (a box, ticked, where
  the place given is one a succession took).

### 3. A member's place: one primitive (C, unchanged in substance)

`recognise` (continuity.ts) stays the one way a new identity takes a lost one's place: by a place link (0738), or
chosen among those already in (0686), both on the lost identity's page (0752). Two changes: it is offered for a replaced
owner too (2, above), and *Proposals* keeps only spaces carried over (0689), as places to give back go with founding.

### 4. One way to start over (D)

- **Found again in the owner's place goes** (0688, 0689, 0738's owner rule): the heir replaces it. With it go
  `founding`, `foundedRecords`, `placesToGive`, `mayFoundAgain`'s owner branch, `announceFounding`, `founded`,
  `giveBackPlaces`, `goOnIn`, `FoundedAgainHere` and the hub's `goOn` join, `leaveFor`, the `founded` record kind
  (dropped as unknown, as any kind a device does not know), `people.foundedAgain` and its notice, Open a folder…'s
  *found*, and the succession list's *Found again*. Identity.foundAgain keeps only its alone form.
- **What is left is a fork, named as one: Make this copy my own…** One label wherever it is offered, and offered only
  where it applies, in People's state at the top: a copy out with no way back (0138), a workspace waiting for its owner
  (0712, 0747), and a workspace whose owner is lost with no heir left (the owner's page, beside *Lost their
  identity?*, for anyone in it). Asked: *Everything here stays and you become its owner; it never syncs with the
  workspace it was again; others join it only by your links.* Settings › Workspace's always-there *Found again…* goes.
- **A lost owner of a workspace they had alone** opens its folder (Open a folder… › *Open as my own*, 0696), as today
  for any copy not theirs: there is no one to follow, so nothing is lost by its being a new workspace.

### 5. Settings › You: one section, three questions

*Lost a device…* and *Lost your identity for good?* become one section, **Something wrong with your identity?**, which
asks in turn and shows only what the answer leads to:

1. *Do you still have a device or a server keeping your identity?* Yes: a device of yours lost is removed from your page
   (A, with *Block and recover* where it held your identity); none lost, nothing to do.
2. *Do you have your recovery key?* Yes: the recovery panel (B).
3. *Neither:* **Make a new identity in its place…** (0752). Where this device keeps your identity and it works, said
   first: *your identity works here; make a new one only if someone else may have it.*

The removed banner keeps its words (shown here, typed on the device keeping your identity) and gives *I have my
recovery key* to this section's panel instead of a field of its own.

**After a new identity** (0752's note), the list says, for each workspace the lost one had, who can let you back
(*ask an admin: Ana, Bo*; *ask an heir: Ana*; *you had it alone: open its folder as your own*), and lists the servers
to pair again and the devices to add again. **On a computer without the lost one's folder**, the section's third answer
says the same in general: ask an admin of each workspace for a link back in your place, and for a workspace you owned
alone, open a copy of its folder as your own.

## What it comes to

| | Before | After |
|---|---|---|
| Doors to a rotation | 5, three rules | 1 (`recoverIdentity`), one rule |
| Ways the owner's place passes | fork, announce, follow by link, places given back | `succeed`, taken back by `owner` |
| Records of who continues whom | `continues`, `founded`, `succeeds.json` | `continues`, `succeeds.json` (local) |
| Found again / Begin again buttons | 5 in 4 places, 3 meanings | *Take their place as owner…* (heirs) and *Make this copy my own…*, each where it applies |
| Settings › You sections for trouble | 2, self-diagnosed | 1, asked |

New: two policy operations (`heir`, `succeed`), one widening of `owner`, one rule that a replaced owner is taken out only
by `recognise`. Everything else is removal or a door joined to another.

## Steps

1. `recoverIdentity`; every door calls it; `signInAgain` (person.ts), `recoverPersonFor` and the key path of
   `POST /api/person/again` removed; the command line's `--keep`.
2. `RecoveryPanel.vue`, opened from each door; the away sign-in shows the choice (the preview route on the hub).
3. Heirs: `heir` and `succeed` in policyOps.ts and judging.ts (admins where none named; `owner` widened for the
   replaced owner; the replaced owner taken out only by `recognise`); Permissions shows and sets them; Health says when
   there are none.
4. In People: *Take their place as owner…* on the owner's page for an heir; *Take it back* on the replaced owner's
   devices; `recognise` for a replaced owner, giving ownership back where ticked.
5. Found again in the owner's place removed (the list under *4*); *Make this copy my own…* the one fork, offered where
   it applies; Settings › Workspace's button and Open a folder…'s *found* gone; the browser tests that founded again
   (peers-forks, 0740's) made heir tests.
6. Settings › You's one section with three questions; the guard on *Make a new identity in its place…*; the succession
   list saying whom to ask, and the servers and devices to add again.
7. The wiki: Keys-and-codes, Policy, Working-together, Using-Kuraa, Known-limits.

Steps 1–2 stand alone and close the 0708 hole: worth doing first whatever is decided of the rest.

## Not decided

- **Default heirs: the admins (proposed), or none until the owner names some.** The admins cover every workspace with
  one without anyone doing anything, and they hold most of the owner's power already; none is safer but leaves most
  workspaces as they are today, to fork.
- **Whether a replaced owner's identity, itself stolen and with no recovery key, may keep taking the place back.**
  Then the heir and whoever has the identity could take it in turn; the remedy proposed is the fork (*Make this copy my
  own…*). A limit (taken back only once, or only before the heir names new heirs) would close it at a rule's cost.
- **Whether `succeed` should wait** (an heir's taking counted only after a while, for the owner's devices to object):
  time is not judged in the policy's order, so this is proposed without; *Take it back* stands in for it.
- **Whether *Make this copy my own…* should keep the workspace's ID** (as Found again alone does, 0740) or make a new
  one (as Open as my own does, 0696): one of the two would do for both.
