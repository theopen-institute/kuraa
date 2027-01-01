---
status: in progress
area: people
changes: [0903, 0918, 0942, 0945, 0974, 1012]
---
# 1013 · One log, read from the top

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1020](1020-the-log-begun-again-in-place.md), [1021](1021-the-writer-is-the-device-its-owner-says.md), [1026](1026-the-reports-of-25-december.md), [1039](1039-the-policy-of-protocol-34-reviewed.md), [1052](1052-a-persons-devices-are-the-persons-to-say.md), [1053](1053-the-primary-device-passed-on-by-itself.md), [1054](1054-the-word-that-lets-someone-in-carried-in-their-join.md) and [1144](1144-back-before-their-leaving-was-heard.md).
<!-- /made -->

**Status: decided by the owner (2026-12-22) and built; nine reviews between 22 and 24 December found faults, each
mended; the owner's review, a trial on two devices and the release left (2026-12-24).** This record is the rules as
they stand. How they were come to, review by review, was written here at length and is in this file's history
(`git log -p`, up to 24 December); *How it was come to*, below, lists it.

The owner, after the review of [1012](1012-the-policy-reviewed-settled-work-judged-once.md): *"I think what I want
should be extremely simple: an ongoing log of membership policy changes. It should be possible for everyone to build
them from scratch, producing a common understanding of the status quo. If we need a single authority to determine
sequencing, that's fine. If it's useful to have snapshots to protect against erratic behavior in the case of future
bugs, that's also fine."* And: an admin's change does not wait for the owner; nothing of the reader of before is
kept; a full review by the owner before the release.

## What was wrong

Until 0.33 everything who is in a workspace was worked out from lay in one order, and each operation was judged by who
was who before it. [0903](0903-the-policy-settled-by-checkpoints.md) had the checkpoints place operations and
revocations alone; [0918](0918-an-operation-names-its-person.md) then worked who is who out once, from all the
records, and estimated where each key's word had ended. So what an identity did later changed what had counted before
(0.34.0's loss of a member; a handover undone by its giver's move), and each such case was mended by a rule of its
own (0939, 0942, 0945, 0974, 0979, 1011, 1012).

## The rules

**The log.** Everything who is in the workspace, and what they may do, is worked out from: the policy's operations,
each person's changes of their identity, their claims on their devices' keys, their revocations of those keys. Each
entry is judged once, at its place, by the log before it: it counts if its maker might make it as things stood just
before. Nothing after an entry is asked about it. Undoing is a new entry. A change counts at once, on every device
that holds it; an admin's waits for no one.

**The chain.** Checkpoints fix the order. Each names the one before it and places what came since, in order, all
of it in one. What a checkpoint on the chain read has placed stays placed. Every device reads the log from its first entry;
no state is taken at another's word.

**The state, a check.** A checkpoint may say a hash of the state the log makes up to it (`state`; every version
writes one now). A device that works out another than the chain's last says so (Health, as failing: "Update Kuraa on
both") and follows the chain all the same. It is no part of what a checkpoint must say: one that says none is read,
so a later version may say another kind, or none, with no change of protocol.

**One writer.** One device writes the checkpoints at a time, a device of the owner's.

- A chain begins with a checkpoint that makes its key the first writer.
- The writer changes by an *appointment*: a checkpoint by another key that says "this key is the chain's n-th
  writer". It counts only where **there is no writer to go on**: the writer's term has ended, or this checkpoint's
  own places end it. A term ends where the writer's key is no longer a device's of the owner's as the log stands at
  the checkpoint's end (the workspace handed on to someone else; the key revoked, left behind by a recovery, or
  dropped), and where the writer says so itself (below). And where n is one more than the chain has had, and the key is a device's of the owner's as the policy
  stands at the end of the checkpoint before it, not cut as the log stands with the checkpoint's own places.
- So no one is made the writer over one whose term stands. A writer that is merely away is waited for: changes
  count meanwhile, and are only not fixed in their place. A writer that is lost is signed out by its owner
  (Settings › You), and another device of theirs goes on by itself (since
  [1021](1021-the-writer-is-the-device-its-owner-says.md): by itself only where it is the one they have left; else
  the one they choose). (For a day there was *Confirm them on this
  device*, which made another device the writer on request: pressed on a device that was offline, it put out what
  the first writer had settled meanwhile. Taken out 24 December.)
- Once a writer's own key is placed as cut, nothing it writes after counts.
- **The writer ends its own term** by a checkpoint that places nothing: the owner moves the writing off a device
  seldom open (People: *Confirm changes on another device…*), and it is said as a workspace is taken off the
  writer's computer. Any device of the owner's is appointed next: another by itself, at its next change; the one
  that ended only where asked (*Confirm changes on this device*); since 1021, each only where asked. The owner (24 December): the button stays,
  beside Invite under People, on the writer's device where its owner has another.

**Several branches.** Read: the one with the most writers appointed, then the longest, then the least ID. The same
on every device holding the same records. The writers are counted one after another: a writer's own key going on
after its term ended is no new writer, and keeps its number (the seventh audit, below). Two with as many writers and the same owner are nothing to say (two of
the owner's devices each began the chain, or each went on after a lost writer, while apart: one is read, what the
other placed is placed again). Two with as many that end with two owners are a *dispute*: Health says so, and the
people settle it. Not where the branch read ends with a handover placed and the other does not: that is the
handover itself, seen from a device of the giver's that had begun a chain of its own.

**What is not placed yet** counts at once, in an order every device works out alike. Each entry comes after what it
rests on: an operation after those its maker had seen and after the claim on its key (one that names its maker
waits for a claim of theirs to be held, so it is never placed before it and passed over for good; of several
claims on its key, it waits for those made by the time of the statement it names, not for one restated since
under a later key of the identity); a claim after the change of the identity that brought in its key, and not
before that change is held; a change of an identity after the one before it; a revocation
after the operations its maker had seen. Of those free to go, in this order: identities that begin; claims;
operations; then what takes away (someone taken out, a device dropped, a link closed); then what cuts a key (a
revocation, a recovery, a move); last a handover. Of what cuts a key, an identity's change goes just before the
first operation that rests on it, in the operations' own order, and one nothing rests on after them all (they
went by ID, so a later recovery could fall before the change an invitation rested on). **Nothing is taken away from what was made beside a removal or a
cut**: an admin's invitation made on a train while they were being taken out stands, and is undone by hand if it
should not. A handover beside a cut of its key counts for nothing, and is made again if it was meant.

**A signing key** is the first identity's that claims it (0939).

**What is refused** is derived from the log, the same on every device, with its place and the entry that made it
so, and shown in Health to the owner and the admins (below). Its maker, if neither, is not told (*Later*).

**Of before.** Records and operations of older forms stay read. Chains of before 0.37 are not: each workspace's
chain begins again from how its log stands, written by the owner's device as it opens the workspace. One thing of
the old chain is kept until then, on each device that followed it: the last handover it had made final
(`kuraa.handover`, 0942), which with those before it goes as an operation does, not last. Read from the top by the
rule above, a handover long settled fell after any later move or recovery of its giver's identity, and the
workspace was the giver's again.

## What the rules do not do

The owner (23 December): *"This is a system designed for people who trust each other broadly. Privacy is provided
with sealed spaces, but it's unusual that somebody will be actively trying to subvert ownership. If that trust
breaks (due to changes in opinion or outright theft), forking is often the valid answer."* And: *"These rules are
meant to provide order among people who trust each other. If there's actual fraud, forking and rewinding changes
manually is valid."* Of a stolen device of the owner's: *"We don't need to solve all problems with policy. Social
conventions are still the most important."* So:

- **What a stolen device did before its key's cut was placed stands**, until someone undoes it by a new entry
  (before: a revocation reached back, 0708).
- **Someone taken out, with a changed app, can add beside their removal** until the writer places it.
- **A former owner, with a changed app, can write a branch from before the handover**; with as many writers it is
  the dispute above, and with more it is read. One key alone cannot make it more: a stolen device signed out, or a
  former owner's one device, stays at the number it had, and the branch that cut it is read; and a branch whose
  writer's key its owner has signed out is read after every other, however long (the third full audit: a key signed
  out that had never been the writer wrote a first checkpoint of its own from the top and made its branch the
  longer, and with one writer each the longer was read. The mend asks one thing of records a branch does not
  place, which this record had set out not to do: the owner's identity's word on its own key.) (Since 24 December an
  appointment needs the writer's term ended, and a key that ends its own term and goes on keeps its number; and
  since the second full audit a writer's term is ended by another's appointing checkpoint only where that places
  the writer's key cut by its identity's own word, not by a drop, which any key of the owner's can make). Two
  keys that were both the owner's at that point can, each appointed after the other: that is fraud, and the answer
  is the workspace claimed again. Where a stolen device holds the identity's key as well, its holder can sign the
  owner's other devices out and go on as the owner would. So too one device alone, where it is the one that
  keeps the owner's identity and its key store is opened (the third full audit's second round): signed out, it
  hands the workspace on in a branch of its own, the new owner's device is appointed there, and that branch has
  more writers than the one that signed it out. A recovery of the identity does not close this: the old key hands
  on twice in a branch that leaves the recovery out, and is read with no dispute said. A stolen identity is
  answered by the workspace claimed again, not by the policy (the owner, 25 December: left so).
- **Nothing is placed while the writer is away.**
- **A writer made so while behind keeps what the lost writer settled only where it has not settled more itself**
  (the fifth audit, above): sign a lost device out from one that has synced.
- **A handover is made only where it is settled at once**: on the device that confirms the changes (People says
  so on another, and to sign a lost one out first), and not on one that ended its own term until it goes on
  again. A claim handed back by a link follows the same rule: the link is made only there, and its handover waits
  until its device may settle it. So none is left unplaced by the app; one made by `kuraa owner` on another
  device still can be.
- **A handover not placed yet is undone by a recovery or a move of its giver's identity**, with what the new
  owner did since: it is made again (the owner, 24 December: left so, as a stolen identity then cannot hand the
  workspace away beside its owner's recovery). The app makes one only where it is placed as it is made (above),
  on a device made the writer first where it had written no checkpoint yet.
- **Two of the owner's devices that each begin the chain while apart** (after the update, say): one branch is
  read, and what the other had placed is placed again after it. Where the branch read holds a removal, those the
  removed person had let in on the other are out, and are let in again.
- **A handover made just before the update, on devices that had not met since**, can be read two ways, each
  naming another owner, and does not mend itself (the audit of 24 December; very rare, not mended): the devices of
  a workspace lately handed on sync before they update.
- **A key's revocation made by someone since taken out** stays waiting, and Health goes on saying so (the same
  audit; 0.36.4 did worse; not mended).
- **A handover made with 0.36, whose giver recovered their identity before the new owner's device had followed
  it**, can read as two owners after the update, each device by the handover it had followed, and stay so (the
  sixth audit; 0.36 had lost the handover on both). The devices of a workspace lately handed on sync before they
  update; where owners disagree after, the workspace is claimed again.
- **A handover confirmed can become unconfirmed for good** where two of the owner's devices each began the log
  apart, one handed on, the other's longer chain came and its device went away, and the old owner left: the new
  owner reads as the owner and confirms nothing (the sixth audit). The reader's choice between chains is left as
  it is; the owner claims the workspace again (tried).
- **Someone's own leaving, made on an old device and arriving after they were let back in**, takes them out
  again at the update (the sixth audit, one history): they are let in again.
- **An owner's identity moved twice beside itself** (two moves from one key) reads as no one's: no checkpoint of
  theirs counts until the workspace is claimed again.

The answer to fraud is the workspace claimed again (Claim ownership…: 0753), the others told and sent a new link,
and what should not have been done undone by hand.

## Where two things clash

The owner (22 December): *"In cases of conflict, we should fall back to the more conservative case. Requiring an
action to be repeated is not a huge deal, especially if the UI can indicate it coherently and clearly. Likewise, we
don't need to automatically undo actions done with stolen keys. They can be undone as new records if it makes things
simpler."* Where a rule would have to choose, the entry is refused and made again; no rule is kept only to save
someone that.

## What is refused is shown, and where

The owner (2026-12-22): *"If there's a conflict or if some action is undone, it's very important that the UI display
this to owners and admins"*; *"the log should also show where the conflict happened, so it can be interpreted and
understood"*, *"or it should be derivable in a fixed way from the log"*. Derived, not kept: as each entry is judged
once, at its place, every device reading the log has the same list of what was refused, each with its place in the log,
who made it and what it would have done, why it was refused, and the entry before it that made it so (the removal, the
revocation, the link's ending: the last entry that touched the person, key or link the refusal turns on). The owner and
the admins are shown that list, not its maker alone; what undoes something earlier is an entry like any other, shown
with what it undid.

## Weighed and not taken

- **Timestamps** for the order: each device's own word, backdated with a changed app, wrong with a wrong clock, and
  never final, as an older entry may still come.
- **No checkpoints at all**: the whole log read as the part not placed is. Some 700 lines fewer and nothing waiting
  on a device, but nothing ever settled: a change a month old, come late, puts everything since in another order.
  **The owner (24 December): keep the writer.**
- **The branch that has placed most wins, with no appointments** (the review of 24 December tried it): settled
  people could still go out, and a former owner's longer branch won.
- **A state said in full in checkpoints** (built and taken out on 23 December): the owner's device's word taken
  where a device could not work it out.
- **Each workspace's log started afresh from one new first entry** (23 December): it would lose the history by
  which anyone can build the state from scratch.
- **One cap in place of each person's share of operations** (24 December): the shares are a few lines, and with
  them whoever floods the policy can still be taken out. The owner: no arbitrary cap.
- **A handover placed before what cuts a key, always** (24 December, tried): it mends the handover undone at the
  update, and lets one made with a stolen identity stand beside its owner's recovery, which 1012 and 0942 had
  closed. Kept for those the old chain had made final alone (*Of before*).
- **The branch placing the most entries, not the longest** (24 December, tried): a former owner's branch from
  before a handover then won over the new owner's.
- **The first new checkpoint taking the old chain's order whole** (24 December, tried on 84 histories made by
  0.36.4): the old chain placed no changes of identities, and its order read by these rules made other owners in
  16 of them.
- **A server as the writer**, and **an appointment by the recovery key outranking others**: under *Not decided*.

## Protocol 34: what it breaks

One raise of the protocol for all of it (`PROTOCOL` and `MIN_PROTOCOL`, [link.ts](../../core/host/src/peers/link.ts)):
a device of before would read another policy from the same records, so it is told a newer Kuraa is out and does not
sync. The next release is 0.37, and no release goes out between. What rides on it, each said in full where it was decided:

- **This record.** The log read once from the top, each entry by what is before it; checkpoints that place the
  identities' changes too, and (step 2) say the state after them; the order of what is not placed; each workspace's
  log begun again (step 4); the kinds made fewer (step 5).
- **[1000](1000-what-the-review-of-21-december-found.md)**, the items marked *built for protocol 34*: a removal that
  says the spaces' commits apart from the workspace's own (A1), and the others so marked there.
- **[1011](1011-three-weaknesses-in-the-policys-reading.md)** and
  **[1012](1012-the-policy-reviewed-settled-work-judged-once.md)**: the mends to how the policy is read, as far as
  this record leaves them standing (a handover standing after its giver's identity moves; a link granted by a revoked
  key).
- **[1010](1010-an-identity-retired-without-a-new-rule.md)** needs no protocol of its own, and is released with it.
- **For the release notes:** a handover of ownership made with 0.35.1 or before no longer counts (*Not decided*,
  settled 24 December): where a workspace's owner reads as the one who gave it away, it is handed on again. And: every device of a workspace handed on lately syncs
  before it updates; where two devices read different owners after, the owner claims the workspace again.

## Steps

1. **The reader** (`log.ts`: `logOrder`, `policyByLog`). *Built.*
2. **The checkpoints place the whole log** and say a state as a check (`checkpoints.ts`, `logState`). *Built.*
3. **The app reads by it; the reader of before deleted** (`policyOrder.ts` on `log.ts`). *Built.* The owner's real
   workspaces (28) read the same people in, in the same roles, as 0.36 reads them
   (`dev/scripts/policy-replay.ts --against v0.36.4`).
4. **Each workspace's chain begun again** (the carry `log-begun-again`, and its twin for your settings' store).
   *Built.*
5. **The kinds made fewer.** *Built:* `rule`, `secret` and `rekey` gone; *once an admin, only the owner changes
   their place* gone; the rules asked in one place (`Policy.refuses`). *Left, as the logs do not start afresh:* the
   join as one entry, `unlink` alone, one `settings` entry, `drop` gone, `xwing` in the statement.
6. **What is refused shown** to the owner and the admins, in Health, with its place and cause (`clashes.ts`,
   `causeOf`). *Built.* Not built: a view of the log entry by entry.
7. **One writer at a time** (`checkpoints.ts`, `checkpointing.ts`). *Built 23 December; an appointment only where
   the writer's term has ended, 24 December.*
8. **The owner's review, a trial on two devices, then the release.**

Tests: `log.test.ts`, `checkpoints.test.ts`, `policy-holes.test.ts`, `policy-1012.test.ts`, `writer-lost.test.ts`,
`policy-apart.test.ts`, `policy-review-1224.test.ts`, `policy-audit-1224.test.ts` and `accomplice.test.ts` (from
the reviews, on real identities, invite links and checkpointing; thirteen histories made and settled by 0.36.4's
code are read, kept in `core/host/test/histories-0.36.4/` and `histories-0.36.4-update/`).

## How it was come to

In full in this file's history. In short:

- **22 December.** Decided; the reader built. A review and an audit: what is not placed may still be reordered; the
  state as a hash; a disagreement had no way out.
- **23 December, morning to evening.** Four more readings. A state said in full built, then taken out. What is
  refused shown in Health. The owner: the careful rule for clashes; a stolen device's handover left to a fork.
- **23 December, night.** The owner's principle (people who trust each other; fraud is a fork). One writer at a
  time, in place of the rules for choosing between chains (who gave the workspace away, whose key is cut, who
  recovered), where most faults had been. Nothing taken away from what was made beside a cut.
- **23 December, late.** A review with real identities: a lost writer was never taken over from; a writer whose key
  was cut wrote on; a device joining late refused a revocation the chain had placed; the state stopped a device
  following. Mended; the state made a check that only reports.
- **24 December.** An audit: a false dispute between two of the owner's own devices (a dispute is two owners
  since); *Confirm them on this device* could fail silently. A third review: that button undid settled history
  (taken out; an appointment only where the term has ended); a removal voided what was made beside it where a key's
  cut did not (the order above); an operation placed before its maker's claim was lost for good (it waits); the
  state made optional in a checkpoint's form. Timestamps and no writer weighed; the owner keeps the writer.
  Retiring an identity ([1010](1010-an-identity-retired-without-a-new-rule.md)) not offered in 0.37: its button
  hidden and the host refusing to begin one.
- **24 December, a fresh review** (two reviewers not given the earlier conclusions; each fault run again before it
  was mended). A handover placed ended its writer's term whoever's it was, so a new owner's only device settled
  once and never again (a term ends where the key is no longer the owner's). People were out after the update with
  nothing done beside anything: an operation waited for every claim on its key, those restated under a later key
  too (it waits for those of its statement's time). Past 500 entries waiting, the checkpoint that appoints could
  not place what lets it (a checkpoint places all that waits). A writer dropped by the policy was never replaced.
  The writer could not be moved (it ends its own term). The chain read slowly where checkpoints held identities'
  changes. A handover long settled was undone at the update by its giver's later recovery (*Of before*). A claim
  placed before the change of its identity that brings in its key counted for nothing for good (it waits). The
  carry took a checkpoint saying no state for one of before (told by its chain now).

- **24 December, an audit** (three reviewers; its five mends each run again here first). People out at the
  update where the inviter had changed identity and the invited recovered later (an identity's change placed by
  what rests on it). A new owner who could never settle, handed on from a device that was not the writer (a
  handover made only on the writer). Old checkpoints taken back from devices not yet carried, Health saying for
  good that the update could not finish (refused at the door). Links of 0.36.4 refused where the workspace had
  been handed on (the handover they named is under their signature: kept). A false dispute after an ordinary
  handover. Its rule that the new owner's device take the writing over by the handover it places was withdrawn
  by the audit itself: a stolen device signed out could hand the workspace to an accomplice
  (`accomplice.test.ts`).

- **24 December, a fourth audit**, of the branch as mended (its findings each run again here by its stories
  first). Five mends, the missing rule its own words: *a device settles only once it has caught up, goes on from
  the longer history when it finds one, and hands the job over in a way the others will hear.* (1) Health could
  not say that the update read people differently (the comparison's key had lost the handover followed: put
  back). (2) Someone let in while the link's maker's computer slept was out when it woke after the link had
  expired: the maker, the writer, unlinked its expired link and settled that before it heard of the join. **No
  link is unlinked for having expired any more** (its maker's, 0121, nor one for anyone, 0112): the expiry is
  checked by the device letting someone in, and only one who could make the link anew lets anyone in by it
  (0711); a link revoked is unlinked as before. (3) A device of the owner's that signed the lost writer out
  before it had heard all that one settled put those entries after the key's removal, where they counted for
  nothing: **a writer made so while behind goes on from the end of the chain of before once it holds it**,
  appointed again there (`checkpointing.ts`, `settledWithout`); the reader's rule is as it was. (4) The writer
  taking the workspace off itself with no device connected took its word that it stops with it: **refused then**,
  where a person asks and another device of the owner's could go on (`hub.ts`, `NOT_WHILE_ALONE`). (5) A join
  made by a device whose clock was behind had not seen the word that let it in, and fell before it at the
  update: **a join is read after the admit of its link and key, where held** (`log.ts`). And five lesser ones:
  a key's revocation a checkpoint places is taken from anyone; a checkpoint of before is refused though this
  device wrote it; a handover is refused to someone with no device in the workspace; the refusal on a device
  that is not the writer names *Confirm changes on another device…*; Health counts what is settled as People
  does. Left: its 7, 9, 12, 13, 15, 17 and 18, and its question of handovers made with 0.35.1 or before (*Not
  decided*).

- **24 December, a fifth audit**, of the branch after those mends: fit, and ready for device testing after two.
  (1) Someone let in by a link could be out for good, and no one told: their device, welcomed twice at once, made
  its join before it had said whose key it signs with; the join named no one, was settled before the statement
  came, and was passed over as no one's. **A person's join is made only once it names its maker** (`makePolicy`,
  `named`: the statement is said before every join, `welcomes.ts`, and a join that would name no one is not made
  and is tried at the next welcome); naming one, it waits for the statement (0918). One settled so already is
  listed in Health, to be let in again. The reader is as it was: it cannot tell a join made too early from the
  histories of before that hold no statements. (2) The refusal of the fourth audit's 4 advised *Confirm changes on
  another device…*, which, done alone, led to what it was there against: the advice is gone, and the removal is
  refused too where this device gave the confirming up and none has gone on since. Lesser: a device that gave the
  confirming up goes on by itself once the owner has no other device in; a join does not rest on an admit that
  rests on it. **The limit of the fourth audit's 3**, said here: the writer made so while behind goes on from the
  chain of before only where that chain, as held now, is longer than its own; where it had settled more changes
  of its own first, or a third device took over, what the lost writer had settled is placed after its key's
  removal, and those let in are let in again (0.36.4 lost them in each of these too).

- **24 December, a sixth audit**: ready for device testing after one mend. A computer removed by the owner or an
  admin still counted as one its person has in the workspace: a workspace could be handed to someone with none,
  and the confirming be offered to a device that was gone (`Identity.hasDeviceIn`, asked in both places). And a
  join refused because its device had not said whose it is was never made again, against what the fifth audit's
  mend said of it: it is made once the device has (`welcomes.ts`, `joinAgain`). Three rare cases left as they are,
  by the owner (under *What the rules do not do*). Tried for them: a workspace whose handover no one can confirm,
  claimed again by its owner, is theirs with a log of its own that their device confirms
  (`policy-audit-1224.test.ts`).
- **24 December, a seventh audit**: at a fork the branch with the most writers is read, and one key alone could
  raise its own count, by ending its term (a checkpoint placing nothing) and appointing itself again, as often as it
  took. So a stolen writer, signed out by the owner on another device, read as the writer again with the signing
  out unplaced; and a former owner, from before the handover, read as the owner; neither a dispute, nothing said to
  anyone. What this record said of a stolen device above was not true. Mended in `readChain`: the writer's own key
  going on after its term ended is appointed with the number it had, not the next (`nextCheckpoint` writes it so),
  so a branch one key writes alone never outnumbers another. Built, with a test for each history
  (`checkpoints.test.ts`). Left, by the owner's principle: two keys that were both the owner's passing the term
  between them.
  Its second finding: judging made a copy of every operation applied so far for each operation judged, so reading
  the policy took time growing with the square of its length (12,000 operations: 3.0 s). The view a rule asks its
  questions of is given none to copy (`judging.ts`, `view`): 24 ms for the same, and nothing read otherwise (the
  28 real workspaces read as before). Left: the order itself (`logOrder`) still grows somewhat faster than its
  length, 0.8 s at 12,000, far past what a workspace holds.
  Its third finding, the clock: a device took no record dated more than ten minutes ahead of its own clock,
  whatever the kind. So a device whose clock ran a day fast had all it made left out by every other for that day:
  its removals, and where it was the writer its checkpoints, on which the others' chain then ended. Nothing reads
  those dates. Mended at the door (`records.ts`, `dateDecides`): a record is held back by its date only where the
  date can decide something. And the four kinds of which the later by date still counted are numbered, as
  statements have been since 0713, the number in what their maker signs: `ack` (as a binding), `founded` and
  `joined` (past every word of a claim held), `continues` (past every word held for that identity); read by
  `saidLater` in `founding.ts`, `continuity.ts` and `members.ts`. Before, the date was the passer-on's, so any
  device passing an old word on again made it the latest. Records of these kinds made till 0.37 carry no number:
  between two of them the date decides still, and they alone are held back by it (TRANSITION, until 0.39).
  Tried by `clock-ahead.test.ts`. **Not changed, and why:** the links closed as a lost device is signed out
  (`closeLinks`), which sets a link's date against the revocation's. Nothing the records hold orders a link and a
  revocation; closing every link open when the revocation is taken would have each device that comes back weeks
  later close the links made since; and saying in a link what its maker had seen is a new signed field for a rare
  case whose worst is a link to make again, or one to close by hand. A link's record is still held back by its
  date for it. Nor the numbers themselves, which are the clock's or one past the highest known: a device once far
  ahead leaves a high number that another of the same person passes only once it has heard of it.
  Its simplifications, where no fault was shown, taken where valid (the owner): the rule that a link for anyone lets
  in only where a person admitted is implied by the next (who let them in could have made the link), so
  `admittedByPerson` is out of the state; two branches never reached, out; the rules said a third time at the top of
  `policy.ts`, stale (it still had the `rule` kind), cut to a pointer at the wiki's table. Left for
  [1020](1020-the-log-begun-again-in-place.md)'s step 2, which changes the same door: operations placed before
  their parents (`parentsFirst`) and `lacks`. Left: who is who worked out in one place, which is large.
- **The second full audit (24 December; the owner: build its four recommendations).** Each shown in a test first.
  *A key of the owner's signed out took the chain by a drop*: from before the placing of its own revocation it
  dropped the writer's key (a person's key drops their own) and appointed itself in the checkpoint that placed the
  drop, one writer more than the branch that had cut it. An appointment over a writer whose term stands now needs
  that writer's key cut by its identity's own word in what the checkpoint places (a revocation, a change of the
  identity); a drop ends a writer's term only where the writer places it (`checkpoints.test.ts`). *A ring of
  joins and admits across two pairs* (each join waiting for an admit that rested on the other) put everything
  after it last, by key, parents after their children: a join now waits for its admit only while something else
  is free to go, and of joins so stuck the least goes first (`log.test.ts`). *A join could be made again*: the
  word that lets a key in by a link (admit) is used up by the join it lets count, so someone taken out of a group
  is not back by the same join until let in anew (`second-audit-1224.test.ts`; `letInBy` no longer says a device
  was let in where its join has counted). *The place of a cut* among the operations is worked out by a loop, not
  a call for each operation that rests on another. Noted and left: a once-link's use is kept by the link's ID, not
  bound to its key; a handover not placed sits after every free cut; some dead code in the chain's reading.

## Not decided

- **Handovers made with 0.35.1 or before** (signed by a device's key alone, 0979) no longer count, and the
  workspace reads as its giver's again (the fourth audit of 24 December). *Settled by the owner, 24 December:* not
  read for another version; the workspaces that can be looked at are checked before 0.37 (of the owner's 28, two
  hold one, and their owner reads the same), and the release notes say it: a workspace handed on before 0.36
  whose owner reads as the giver after the update is handed on again.
- **Whether the owner may make a server of theirs the writer** (always on: what is not placed would last seconds).
  Recommended after 0.37, as the owner's choice for a workspace, and not in a sealed one.
  *Settled: said in [1021](1021-the-writer-is-the-device-its-owner-says.md) too, and kept there.*
- **Whether an appointment made with the recovery key outranks one made without**, which would keep a recovery
  over a thief who signs the owner's devices out, for one more rule.
- **Whether retiring an identity (1010) is offered or deleted**, at 0.38. *The owner, 24 December:* it stays in
  0.37 as it is, built and not offered (its button hidden, the host refusing to begin one), though three audits
  listed it as code that could go: its record kind is read from this protocol on, so offering it later breaks
  nothing. *Settled, 24 December: deleted.*
- **The kinds left in step 5**, each the owner's.
- **Whether the app offers, as a key is revoked, to undo what it did since.**

## Later

- **Health saying when what a device had read as settled is settled no more** (the seventh audit): the sign that
  another branch was read over the one it knew, which would also show the two-key case left above. It needs each
  device to keep what it had read as settled, and would speak in harmless cases too (two of the owner's devices
  that began apart). The owner, 24 December: not in 0.37.
- **A member whose own change was refused is told** (the audit of 23 December): Health shows refusals to the owner
  and the admins alone. *Done in [1084](1084-changes-not-kept-said-wherever-you-are.md).*
- **Changes made without knowing of each other, in the order of their makers' dates** where no other rule orders
  them (they go by ID now): closer to what people expect, and a wrong clock would reach only what is not placed.
- **A writer that has written 60 checkpoints in an hour tries again by itself**: it waited for the next change.
  *Done in [1013](1013-one-log-read-from-the-top.md)* (24 December: after ten minutes).
- **A test that opens a data folder really written by 0.36** (the audit of 23 December): there is none; records
  made by 0.36.4's code are read (`histories-0.36.4`).
- **The limits on records as they arrive, and the chain reader's "could this key ever be an owner's"**, made
  simpler: they are each device's own, and need no change of protocol.
