---
status: done
area: people
changes: [0138, 0686, 0688, 0689, 0708, 0712, 0738, 0740, 0752]
---
# 0753 · Recovery made simple: one recovery, and ownership claimed by a fork

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0759](0759-recovery-options-asked-in-a-dialog.md), [0761](0761-a-recovery-key-of-fixed-length.md), [0806](0806-the-recovery-key-opens-and-finds.md), [0862](0862-an-owner-who-lost-everything-and-what-comes-back.md), [0876](0876-the-invite-and-move-pages-say-less.md), [0915](0915-the-genesis-carries-its-state.md), [1020](1020-the-log-begun-again-in-place.md), [1030](1030-a-claim-of-yours-stays-in-your-list.md), [1065](1065-let-in-before-leaving.md), [1069](1069-a-fork-is-a-workspace-of-its-own.md), [1070](1070-forks-made-beside-and-known-of.md) and [1074](1074-a-workspaces-separate-copies-shown.md).
<!-- /made -->

**Status: decided by the owner (2026-12-14), from a review of the code on main of how a lost identity is recovered
from; built.** The
owner asked for *"comprehensive functionality with less complexity"*: clean mechanisms in the code, a less cluttered UI.
On the owner's place they decided: *"If the owner becomes unavailable, the correct path forward is to refound the
workspace. Each participant can choose to join or not join based on their own understanding of the situation"*; no rule
in the code names who carries on (an heir was proposed and declined as *"too much like voting, embedding social dynamics
into the code"*). And of founding again: *"From a git standpoint, it's basically forking … We can have UI support … but
I want the underlying mechanism clear."* Its name: *"If one is the legitimate owner, claiming is 'reclaiming'. If one
is not the current legitimate owner, the claim is contestation and it should be represented as such"*; and *"there's
a lot of complexity to claiming ownership. That should be in a (series of?) dialog that emphasizes that this is a big
deal."*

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

## Decided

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
  their own step. The preview route serves the away sign-in too, so no door recovers without showing the choice. The
  remove dialog keeps its own steps (block the device, then recover), as blocking comes first there; its recovery is
  the same operation, by the same route.

### 2. Claiming ownership is a fork (C for the owner, and D)

The owner's place passes only by someone claiming ownership, and a claim is a fork: one primitive, open to anyone with
a copy, and four layers on it, each a convenience that can be left out without changing what a fork is. No rule decides
who carries on; each person decides whether to join a claim, by the link they are sent, or to stay.

**The primitive: `fork`** (Identity's `forkUnder` in place of `foundAgain`/`beginAgain`, as Identity's `fork` already
makes a copy a workspace of a new ID; Host's `fork` in place of `foundAgain`; `POST /api/peers/fork` in place of
`found-again`).

- **What it does**, as founding again does today: this copy, if in the workspace, leaves it on record (a copy follows
  one genesis); its policy, links, secrets and base are let go of; a new secret; a new genesis, pinned, whose start
  names this person its owner and only member, with the permissions and spaces as this copy judges them (sealed spaces
  as 0740 has them: the key sealed to the claimant once a reader who joins agrees). Files, history, who signs with which
  key and the workspace's ID stay. A workspace waiting for its owner (0712) has no policy judged, so its start names
  the claimant alone.
- **Who may: anyone with a copy and an identity here.** No state gates it: a fork is the claimant's own copy going its
  own way, and reaches no one unless they join. What reaches others (the notice, layer 2) is what is checked: a
  computer whose key was revoked may fork its own copy (0740's *a computer taken from them founds nothing* no longer
  holds), but makes no notice that counts. `mayFoundAgain`, `mayFoundAlone` and `mayBeginAgain` stop gating it; the
  states they read only say where the UI suggests it.
- **One mode.** *In the owner's place* and *alone* are the same act with or without layer 1.

**Layer 1: reclaiming, the owner's word.** The claimant says whether they are the workspace's owner under a new
identity (`reclaims`: the owner's ID, the only person it may name). If so, each permission and space naming the owner
names the claimant instead (`foundedState`'s `swap`, now chosen, not implied), and the start and the notice say it.
Nothing checks it: it is the claimant's word, shown as theirs. If not, nothing is swapped, and the claim is a contest.

**Layer 2: the notice.** Made in the workspace before the copy leaves it (the `founded` record, 0689): the new genesis,
the claimant, whether they say they are the owner, the places offered. It reaches only those still in it, and counts
only as signed by a key that counts there when made; a claimant not in it (a lost owner's new identity) makes none, and
those who stay hear of the claim by its link. People lists **every** notice that counts, each worded as its claimant's:

- reclaiming: *Ana says she is Bo, the owner, and reclaims this workspace.*
- contesting: *Ana claims ownership of this workspace, in place of Bo.*

Several claims are several offers: *Two claims of ownership: Ana's (Bo and Cy have joined), Dee's (no one yet).* None
is *the* workspace. Each person **joins a claim** (by its link) or **stays**, which needs nothing. A notice is shown
until its reader joins a claim or dismisses it; then it is listed, folded, under *Claims of ownership* at the foot of
People. Dismissed in the browser, for the person (0173): what they have read, not what the workspace keeps.

**Layer 3: places offered.** The roles the copied policy had (`founding`'s roles, kept with the fork as the notice
carries them) are given back to each person as they join (`placesToGive`), as far as whoever gives them may. On unless
the claimant says not.

**Layer 4: joining in place.** Joining a claim with a copy of the workspace here keeps the copy: the old policy let go
of, the new genesis pinned, let in by the link (`goOnIn`, `leaveFor`). The hub asks first (`FoundedAgainHere`), now as
*Join Ana's claim?* with the notice's words where this copy has one. The leave it puts on record names the genesis it
goes on in (a `joined` record, signed by their signing key, taken from them as `founded` is once they are out), so
those who stay see who joined each claim. Each person who joins brings their copy's history: everything
the old workspace had when they left it.

**In the code**, the primitive lives where it is (Identity, start.ts) and the layers in one module of their own
(`founding.ts`, from foundAgain.ts and Members' `announceFounding`, `founded`, `giveBackPlaces`). `Members.founding`'s
null-or-not goes; so do `foundedRecords`' *latest one, in the owner's place* rules and `people.foundedAgain`'s single
founding (a list of claims now).

**In the UI: Claim ownership…**, a dialog of steps, as it is a big deal. Each step says one thing and is gone through
in order; *Back* and *Cancel* on each; nothing happens before the last.

1. **What a claim is.** *Claiming ownership doesn't change this workspace. It starts a new beginning of it, with you its
   owner. Your copy leaves this workspace for good and never syncs with it again. Everyone else stays where they are,
   unless they choose to join your claim.* With what this copy knows: who owns it, and when their devices were last
   seen; who else is in it; any claims already made.
2. **Who you are.** *Are you its owner, under a new identity?* **Yes, I'm Bo** (a reclaim, layer 1), or **No** (a
   contest, said as such: *Your claim will be shown as made in place of Bo. If Bo is still around, everyone will see
   both.*). Preset to Yes where the app knows (the list of a lost identity's workspaces in Settings › You).
3. **What comes along, and what doesn't.** The people in it and their places, offered back as each joins
   (*Offer everyone their places back*, ticked); sealed spaces that come along only once one of their readers joins,
   by name; links that stop working; servers to add again.
4. **Confirm.** The workspace's name typed, and **Claim ownership**.

After it: *Your claim is made. Invite people to join it*, with the invite links of People (each offering the person
their place). It is reached from:

- Settings › Workspace, for anyone, always (no longer a danger button among the others: the dialog says what it is);
- People's state at the top, suggested where this copy cannot take part: out with no way back (0138), or waiting for
  its owner (0712, 0747);
- the owner's page under People: *Lost their identity?* (today shown for anyone but the owner) says for the owner
  *their place can't be given; the workspace goes on without an owner, but no one can make admins or change the
  owner's rules; if that is needed, anyone may claim ownership*, with **Claim ownership…**;
- the list of a lost identity's workspaces in Settings › You (0752), reclaiming;
- Open a folder… for a copy of a workspace this identity is not in (0738), beside **Make a copy…**.

**Make a copy…** is the other thing a copy can become, and nothing like a claim: a new, separate workspace with the
files and their history, no permissions, no people, never syncing with the original (0696's `own`, renamed from *Open
as my own*). Offered for any copy opened from a folder; the only choice for a duplicate of a workspace already in the
list.

**What those who stay and those who join see.**

- **The old workspace keeps working.** Everyone in it goes on syncing; only what is the owner's alone stops. Nothing
  urges anyone to claim it.
- **Who has joined each claim**, from the leaves on record (layer 4), in each notice.
- **Who is still in the workspace before**, in the claimant's People (*Dee and Eli are still in the workspace before*,
  from the places offered not taken yet), so they know whom to send links to.
- **Sealed spaces waiting for a reader**: in the claim, each sealed space whose key no one there holds yet says whom it
  waits for (*comes along once Ana or Bo joins*); on each reader's side, the notice says which of their spaces wait for
  them.

### 3. A member's place: one primitive (C, unchanged)

`recognise` (continuity.ts) stays the one way a new identity takes a lost one's place inside a workspace, by an admin
on their own judgment with the authority they have: by a place link (0738), or chosen among those already in (0686),
both on the lost identity's page (0752). An owner's place is never given this way: a claim is how it passes.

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
owned it: Claim ownership…* (reclaiming), or *ask an admin to invite you back in your place: Ana, Bo*; and it lists
the servers to pair again and the devices to add again. **On a computer without the lost one's folder**, the section's
third answer says the same in general: ask an admin of each workspace for a link back in your place; for a workspace
you owned, get a copy of its folder from anyone in it (*Send a copy…*, 0700), open it, and claim ownership.

## What it comes to

| | Before | After |
|---|---|---|
| Doors to a rotation | 5, three rules | 1 (`recoverIdentity`), one rule |
| Founding again | two modes, gated by state, in the owner's place implied | one `fork`, open to anyone with a copy; reclaiming, notice, places and joining as layers |
| What those who stay see | the latest founding, as fact | every claim, as its claimant's word, with who joined |
| Found again / Begin again / Open as my own | 6 buttons in 4 places, 4 meanings | *Claim ownership…* (a dialog of steps) and *Make a copy…* |
| Settings › You sections for trouble | 2, self-diagnosed | 1, asked |

Nothing new in the policy's rules. New: a recovery module and panel, a founding module and the claim's dialog; gone:
five doors' own recoveries, three gates and a mode.

## Steps

1. `recoverIdentity`; every door calls it; person.ts `signInAgain`, `recoverPersonFor` and `POST /api/person/again`
   removed; the command line's `--keep`. *Built.*
2. `RecoveryPanel.vue`, opened from each door; the away sign-in shows the choice (the preview route on the hub). *Built.*
3. `fork`: one primitive in Identity and Host, ungated, reclaiming an argument; `POST /api/peers/fork` in place of
   `found-again`; the layers moved into `founding.ts`; the notice made with or without reclaiming; every notice that
   counts listed; the leave naming the genesis it goes on in. *Built.* A link names the claim's pin (its start) and the
   signing key that granted it, not its genesis: the copy joining finds the claim by its granter's notice, or by the
   joined record of the granter's person, among the records it has.
4. *Claim ownership…*, the dialog of steps, reached from the places above; *Begin again* and the second *Found
   again…* in People made it; the notices listed and worded as claims, with who joined, dismissed into *Claims of
   ownership*; *Join Ana's claim?* as the hub asks; who is still in the workspace before; sealed spaces waiting for a
   reader; the owner's page. *Open as my own* renamed *Make a copy…*. *Built* (`ClaimOwnershipDialog.vue`,
   `GET /api/peers/claim` for what it says; Open a folder… opens the copy, then the dialog).
5. Settings › You's one section with three questions; the guard on *Make a new identity in its place…*; the succession
   list saying what is open for each workspace, and the servers and devices to add again. *Built.*
6. The wiki: Keys-and-codes, Policy, Working-together, Using-Kuraa, Known-limits. *Built* (Policy and Working-together
   said it; the others did not).
