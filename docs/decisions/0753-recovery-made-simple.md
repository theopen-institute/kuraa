---
status: proposed
area: people
changes: [0138, 0686, 0688, 0689, 0708, 0712, 0738, 0740, 0752]
---
# 0753 · Recovery made simple: one recovery, founding again as a fork

**Status: proposed (2026-12-14), from a review of the code on main of how a lost identity is recovered from.** The
owner asked for *"comprehensive functionality with less complexity"*: clean mechanisms in the code, a less cluttered UI.
On the owner's place they decided: *"If the owner becomes unavailable, the correct path forward is to refound the
workspace. Each participant can choose to join or not join based on their own understanding of the situation"*; no rule
in the code names who carries on (an heir was proposed and declined as *"too much like voting, embedding social dynamics
into the code"*). And of founding again: *"From a git standpoint, it's basically forking … We can have UI support … but
I want the underlying mechanism clear."*

## Why

What the code does today, by need:

- **A. A device lost, the identity safe.** The device's key revoked or dropped; it comes back by signing in again.
- **B. The identity's key at risk, the recovery key in hand.** One cryptographic act, a rotation (kel.ts), with a
  choice of the keys kept (recoveryChoice.ts, 0708) and what follows it (a new settings key, servers told, a server
  account that kept the identity deleted).
- **C. The identity lost for good.** A member's place given to the new identity by an admin (`recognise`, 0686, by a
  place link, 0738); the owner's place taken by founding the workspace again (0688), which forks it. Settings, themes
  and credentials carried over on the same computer (succession.ts, 0752).
- **D. A copy that cannot take part.** Found again alone (0138, 0712, 0740): the same fork, in no one's place.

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
2. **Founding again is a fork, but the code does not say so.** Underneath, it keeps the copy's files, history and who
   signs with which key, lets go of the policy, links, secrets and base, and begins a new policy under a new genesis
   whose start copies the permissions and spaces, the founder its owner (Identity's `beginAgain`, start.ts's
   `foundedState`); the workspace's ID stays, and the genesis pinned tells the two apart, so they never sync again
   ([0688](0688-a-workspace-founded-again.md)). Around that, conveniences are built into the primitive:
   - **who may fork is gated by state**, three ways (`mayFoundAgain`: anyone but the owner, and only in the owner's
     place; `mayFoundAlone`: a copy out with no way back, or waiting for its owner; `mayBeginAgain`), so one act has
     two modes chosen by a rule no one sees (`Members.founding` null or not);
   - **continuity is fused in**: in the owner's place, every permission and space naming the owner is given to the
     founder (`foundedState`'s `swap`), always the owner, never a choice;
   - **the notice is fused in, and worded as fact**: the `founded` record, made only in the owner's place, is shown
     to those who stay as *founded again by X in the place of Y*, the latest one alone (`foundedRecords`), though anyone
     with a copy may make it.
3. **One act, five buttons, three meanings**: in the owner's place (Settings › Workspace, the succession list, Open a
   folder… › *found*), alone for a copy out with no way back (People › *Found again…*), and a workspace waiting for its
   owner (People › *Begin again*, *Found again…*). Which one the button in Settings › Workspace does is worked out
   where no one sees it.
4. **The person tells B from C themselves**, between *Lost a device…*, *Lost your identity for good?*, a device's
   *Remove…* and the removed banner; and *Make a new identity in its place…* is offered whatever the state, even with
   the recovery key on this device.
5. **Lost for good on a new computer** (the usual way an identity is lost: with its computer) gets nothing: no list of
   the workspaces it had, nothing carried, nothing saying whom to ask. And the succession note leaves out the servers to
   pair again and the devices to add again.

## Proposed

### 1. One recovery (B)

- **One host operation**, `recoverIdentity` in a module of its own (`recovery.ts`): given the recovery key's line and,
  optionally, the keys to keep and the revoked keys to take back, it works out the choice (`recoveryChoice`, from the log
  gathered first), keeps what was asked among what is offered or else what is suggested (`keysToKeep`), rotates
  (`recoverPerson`), forgets what was taken back (`forgetRevoked`), starts each copy again (`comeBack`), makes the
  settings key anew sealed to none of the keys let go of, tells your servers (`recovered`), and deletes a server account
  that kept the identity (`serverLeft`). What it returns says what was kept and dropped, and the credentials the lost
  keys had.
- **Every door calls it**: `POST /api/person/recover`, the hub's away sign-in, and the command line
  (`kuraa-host person recover <key> [--keep <key>…]`: suggested by default, the keys offered printed). Gone: person.ts
  `signInAgain` and `recoverPersonFor`, and `POST /api/person/again` (it takes only a recovery key now: words are shown
  on this device, not typed; `/api/person/again/here` stays).
- **One panel in the UI** (`RecoveryPanel.vue`): the key pasted (or filled in where it is on this device), the keys to
  keep ticked as suggested, the revoked keys to take back, *Recover*, then the new recovery key to save and the
  credentials to change. Opened from Settings › You, from the remove dialog's *Block and recover*, from the away
  sign-in, from the removed banner's *I have my recovery key*, and by *Renew…* (0736) and *Stop the move* (0702) after
  their own step. The preview route serves the away sign-in too, so no door recovers without showing the choice.

### 2. Founding again is a fork (C for the owner, and D)

The owner's place passes only by founding the workspace again, and founding again is a fork: one primitive, open to
anyone with a copy, and four layers on it, each a convenience that can be left out without changing what a fork is.
No rule decides who carries on; each person decides whether to follow, by the link they are sent.

**The primitive: `fork`** (Identity, in place of `foundAgain`/`beginAgain`; Host's `fork` in place of `foundAgain`;
`POST /api/peers/fork`).

- **What it does**, as today: this copy, if in the workspace, leaves it on record (a copy follows one genesis); its
  policy, links, secrets and base are let go of; a new secret; a new genesis, pinned, whose start names this person its
  owner and only member, with the permissions and spaces as this copy judges them (sealed spaces as 0740 has them: the
  key sealed to the founder once a reader who follows agrees). Files, history, who signs with which key and the
  workspace's ID stay. A workspace waiting for its owner (0712) has no policy judged, so its start names the founder
  alone.
- **Who may: anyone with a copy and an identity here.** No state gates it: a fork is the founder's own copy going its
  own way, and reaches no one unless they follow. What only reaches others (the notice, layer 2) is what is checked.
  `mayFoundAgain`, `mayFoundAlone` and `mayBeginAgain` stop gating it; the states they read only say where the UI
  suggests it.
- **One mode.** *In the owner's place* and *alone* are the same act with or without layer 1.

**Layer 1: continuity, a claim.** The founder may say whom they continue (`continues`: a person in the copied policy,
the owner where they lost their identity). Then each permission and space naming that person names the founder
instead (`foundedState`'s `swap`, now chosen, not implied), and the fork's start and its notice say it. Nothing checks
it: it is the founder's word, shown as theirs. Not given, nothing is swapped.

**Layer 2: the notice.** Made in the workspace before the copy leaves it (the `founded` record, 0689): the new genesis,
who founded it, whom they say they continue, the places offered. It reaches only those still in it, and counts only as
signed by a key of someone in it when made; a founder not in it (a lost owner's new identity) makes none, and those
who stay hear of the fork by its link. People shows **every** notice that counts, each worded as a claim: *Ana started
a new founding of this workspace on 14 December, and says she continues Bo.* Several foundings are several offers;
none is *the* workspace. Nothing to press: one follows by the founder's link.

**Layer 3: places offered.** The roles the copied policy had (`founding`'s roles, kept with the fork as the notice
carries them) are given back to each person as they come by the founder's link (`placesToGive`), as far as whoever
gives them may. On unless the founder says not; each person's place is theirs to accept by coming, as before.

**Layer 4: going on in place.** Joining a fork with a copy of the workspace here keeps the copy: the old policy let go
of, the new genesis pinned, let in by the link (`goOnIn`, `leaveFor`; the hub's `FoundedAgainHere` asks first, now
showing the notice's words where this copy has one). Work done in the old workspace since the fork comes along with the
copy, as its history is the same.

**In the code**, the primitive lives where it is (Identity, start.ts) and the layers in one module of their own
(`founding.ts`, from foundAgain.ts and Members' `announceFounding`, `founded`, `giveBackPlaces`): continuity,
the notice, places offered. `Members.founding`'s null-or-not goes; so do `foundedRecords`' *latest one, in the owner's
place* rules and `people.foundedAgain`'s single founding (a list now).

**In the UI**, one act, one name, one dialog: **Found again…**. The dialog says what a fork is (*your copy becomes a new
founding of this workspace, with you its owner; it never syncs with this one again; others join it only by your
links*), offers *I continue …* (a person, chosen; preset where the app knows whom, as below) and *Offer everyone their
places back* (ticked). It is reached from:

- Settings › Workspace, for anyone, always: no longer a danger button, as it changes only this copy;
- People's state at the top, suggested where this copy cannot take part: out with no way back (0138), or waiting for
  its owner (0712, 0747);
- the list of a lost identity's workspaces in Settings › You (0752), with *I continue* the lost identity;
- Open a folder… for a copy of a workspace this identity is not in (0738), beside *Open as my own*.

**What those who stay and those who follow see.** A fork has costs the code should not hide and the UI can make easy:

- **The old workspace keeps working.** Everyone in it goes on syncing; only what is the owner's alone stops (making
  admins, the owner's rules, the owner's reading of sealed spaces). Nothing urges anyone to found it again. On the
  owner's page under People, *Lost their identity?* (today shown for anyone but the owner) says so for the owner: *their
  place can't be given; if it is needed, anyone may found the workspace again*, with **Found again…**.
- **Several foundings, each with who has followed.** People lists each founding by its notice: who started it, when,
  whom they say they continue, and who has gone on there. For the last, going on in place says which founding it goes
  on in: the leave it puts on record (`goOnIn`) names the new genesis, so those who stay see *Ana's founding: Bo and Cy
  have gone on there*. Following one is its link, opened, and the copy kept (layer 4).
- **What comes along.** Each person who follows brings their copy's history, everything the old workspace had when
  they left it; what is written there after the last of them has gone stays there. Where people are still working in
  the old workspace, the founding says so (*Dee and Eli are still in the workspace before*, from the places offered
  not taken yet), so the founder knows whom to send links to.
- **Sealed spaces come along through their readers.** In the founding, each sealed space whose key no one here holds
  yet says whom it waits for (*comes along once Ana or Bo follows*, from the readers its start names and agreed has
  not), and the founder's dialog lists them before forking. On each reader's side, the founding's notice says which of
  their spaces wait for them.

### 3. A member's place: one primitive (C, unchanged)

`recognise` (continuity.ts) stays the one way a new identity takes a lost one's place inside a workspace, by an admin
on their own judgment with the authority they have: by a place link (0738), or chosen among those already in (0686),
both on the lost identity's page (0752). An owner's place is never given this way: a fork is how it passes.

### 4. Settings › You: one section, three questions

*Lost a device…* and *Lost your identity for good?* become one section, **Something wrong with your identity?**, which
asks in turn and shows only what the answer leads to:

1. *Do you still have a device or a server keeping your identity?* Yes: a device of yours lost is removed from your page
   (A, with *Block and recover* where it held your identity); none lost, nothing to do.
2. *Do you have your recovery key?* Yes: the recovery panel (B).
3. *Neither:* **Make a new identity in its place…** (0752). Where this device keeps your identity and it works, said
   first: *your identity works here; make a new one only if someone else may have it.*

The removed banner keeps its words (shown here, typed on the device keeping your identity) and gives *I have my
recovery key* to the recovery panel instead of a field of its own.

**After a new identity** (0752's note), the list says, for each workspace the lost one had, what is open to you: *you
owned it: Found again…* (continuing the lost identity), or *ask an admin to invite you back in your place: Ana, Bo*;
and it lists the servers to pair again and the devices to add again. **On a computer without the lost one's folder**,
the section's third answer says the same in general: ask an admin of each workspace for a link back in your place; for
a workspace you owned, get a copy of its folder from anyone in it (*Send a copy…*, 0700), open it, and found it again.

## What it comes to

| | Before | After |
|---|---|---|
| Doors to a rotation | 5, three rules | 1 (`recoverIdentity`), one rule |
| Founding again | two modes, gated by state, in the owner's place implied | one `fork`, open to anyone with a copy; continuity, notice, places and going on as layers |
| What those who stay see | the latest founding, as fact | every founding, as its founder's claim |
| Found again / Begin again buttons | 5 in 4 places, 3 meanings | *Found again…*, one dialog, reached where it applies |
| Settings › You sections for trouble | 2, self-diagnosed | 1, asked |

Nothing new in the policy's rules. New: a recovery module, a recovery panel, a founding module and dialog; gone: five
doors' own recoveries, three gates and a mode.

## Steps

1. `recoverIdentity`; every door calls it; person.ts `signInAgain`, `recoverPersonFor` and `POST /api/person/again`
   removed; the command line's `--keep`.
2. `RecoveryPanel.vue`, opened from each door; the away sign-in shows the choice (the preview route on the hub).
3. `fork`: one primitive in Identity and Host, ungated, continuity an argument; `POST /api/peers/fork` in place of
   `found-again`; the layers moved into `founding.ts`; the notice made with or without continuity, and every notice
   that counts listed.
4. The *Found again…* dialog, reached from the places above; *Begin again* and the second *Found again…* in People
   made it; People's notices listed and worded as claims; `FoundedAgainHere` showing the notice. What those who stay
   and those who follow see: the leave naming the founding it goes on in, who has followed each, who is still in the
   workspace before, sealed spaces waiting for a reader, and the owner's page saying what stops without them.
5. Settings › You's one section with three questions; the guard on *Make a new identity in its place…*; the succession
   list saying what is open for each workspace, and the servers and devices to add again.
6. The wiki: Keys-and-codes, Policy, Working-together, Using-Kuraa, Known-limits.

Steps 1–2 stand alone and close the 0708 hole: worth doing first whatever is decided of the rest.

## Not decided

- **Its name in the UI**: *Found again…* (kept, as it is known) or *Start a new founding…* (says a fork is one of
  possibly several).
- **Whom continuity may name**: anyone in the copied policy (proposed: it is a claim, and swaps only what named them),
  or only its owner.
- **Whether *Open as my own* (0696) stays beside *Found again…*** for a copy not this identity's: a new workspace with
  a new ID, that no one can go on in. A fork without continuity, notice or places offered is nearly the same. (For a
  duplicate of a workspace of your own it stays either way: two copies of one workspace on a hub need two IDs.)
- **The fork ungated**: 0740 kept a computer whose key was revoked from founding again (*a computer taken from them
  founds nothing*). Ungated, it may fork its own copy, which reaches no one, as it can make no notice that counts.
- **How long notices are shown** to those who stay: until they follow one, until they dismiss it, or always under
  People's history.
