---
status: in progress
area: people
changes: [1013, 1020]
---
# 1039 · The policy of protocol 34 reviewed: three faults shown, and what the gate loses

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1058](1058-what-only-fraud-asked-for-taken-out.md).
<!-- /made -->

**Status: a review's findings and the mends it proposes (2026-12-26). Steps 2, 3 and 4 are built and merged (2026-12-26); finding 1 and the smaller ones are neither decided nor built.** **Held by the owner the same day, but for step 2: not finished, to be taken up again.** Asked
for by the owner after the refactor of [1013](1013-one-log-read-from-the-top.md) and
[1020](1020-the-log-begun-again-in-place.md): a fresh reading of the policy as `main` has it (0c8ca78f2), against one
aim: simple and sturdy for people who work apart and offline and broadly trust each other, where the policy helps
them work together and sets boundaries.

## How it was read

- **The rules, the order, the chain and who is who** (`judging.ts`, `log.ts`, `checkpoints.ts`, `checkpointing.ts`,
  `policyOrder.ts`, `who.ts`, `kel.ts`, `records.ts`, the beginning again in `identity.ts`): read in full.
- **Findings 1 to 3 were run**, on the policy's simulator (`core/host/test/policySim.ts`: the real `Identity` and
  `Checkpointing`, devices passing each other their records), in a test file since deleted. Each finding says what
  was played, so it can be played again.
- **The enforcement side** (`gate.ts`, `cuts.ts`, `bringing.ts`, `merging.ts`, `pathRules.ts`) was read by a second
  reviewer. Its findings are under *What the gate loses*, and were **not traced a second time**: each is to be shown
  by a failing test before it is mended.

## What holds

The rules themselves are sound. `refusal` and `effect` in `judging.ts` are some 300 lines, read in one sitting, and
say one thing each; every device judges the same order the same way; what is refused is on record with why. Reading
is guarded everywhere it is asked, and live edits ask the same question as the gate does.

The faults are in what decides the order, and in what a device does with an order that is not settled yet.

## What was found

### 1. A beginning of the log is believed on the writer's device key alone, whatever it says

*Run, five times of five.* On a workspace with the owner's laptop (the writer) and phone, an admin and a member, all
settled, a genesis was signed with the laptop's device key alone that goes on from the pinned one and says: a
stranger is the owner, the owner is in no group, and its state stood at (`at`) a checkpoint no device holds. The
phone, the admin's device and the member's device each followed it at their next `goOnIfBegun`, and read the stranger
as the owner.

Why: `Identity.differs` compares the state said with the state worked out only where the device holds what `at`
names. Where it does not, the device counts as behind and takes the writer's word. So a state is checked only where
whoever wrote it lets it be.

What it costs:

- A writer's device lost or stolen, with its device key and without the identity's key, takes the workspace.
  [0979](0979-a-handover-the-identitys-own-act.md) closed exactly this for a handover; 1020 opened it again beside it.
- In a sealed workspace it goes round the readers' agreement ([0073](0073-encrypted-spaces.md), step 2b): the state
  may name the owner in any space's audience with nothing left to agree to. `lessSealed` looks at the workspace's
  marks, not at the audiences.

**Proposed.** A genesis that goes on from another carries its owner's identity's signature, as a handover does, asked
with them there. And no device follows one whose `at` it does not hold: it asks for the chain up to `at` first, from
the device that offers the genesis, which then keeps the log of before until those behind have gone on (today
`logs-before/` is written and nothing reads it).

### 2. A removal does not stop whoever is removed until the writer has placed it

*Run.* The owner removed an admin on their phone, which is not the writer; the member's device heard of it. The
admin's device, without the removal among what its operation names, then said that only the admin may change any
file (`perm`, path `''`). The member's device, holding the removal, read the admin as out **and** the rule as
standing: neither the member nor the owner could change a file. The laptop then heard both and placed them, the rule
first: it stands for good, until an admin undoes it. A second rule from the admin after that was refused.

This is 1013's rule as decided (the owner, 23 December): of what is free to go, what takes away goes after what was
made beside it, so that nothing is taken from someone who did not know. The review does not question that for people
who did not know. It asks about two who did:

- **Whoever is removed** has every reason to make more "beside" their removal, and a changed app does so for as long
  as the writer has not placed it. With the removal made on the writer, that is a second or two. Made on another of
  the owner's devices, or by an admin, it is until the writer is next open.
- **A device lost and signed out by its person** is the same: what its key signs beside the revocation counts on
  every device that holds the revocation, until the owner's writer has been open. That is not a matter of trust
  between the people of a workspace.

**Proposed.** One narrower rule in the tail: an operation by someone a removal takes out (or made a member only), or
signed by a key a drop or a revocation cuts, goes **after** that removal where the removal is not in its own past.
Everything anyone else made beside it keeps its place, as now. No ring can come of it between people (only the owner
takes an admin out, and no one the owner); between two keys of one person that drop each other, the lesser ID first,
as elsewhere.

**Built, and merged at the owner's word (26 December 2026)** (`log.ts`, `logOrder`). Shown first: the run above as a test, in
which neither the member nor the owner may change a file on `main`. Then the rule, as soft waits in the tail (as a
join's for its admit): an operation by someone a `revoke` takes out or a `grant` makes a member only, or signed by a
key a `drop` cuts, waits for that removal where the removal's maker had not seen it. Narrower than
proposed, to leave the owner's rule where it was meant:

- **Not their word that let someone in by a link** (`admit`): those an admin let in, not knowing they were being
  taken out, stay in, as the owner decided. A cut key's admits do go after its cut.
- **Not what a person made beside their own leaving**, nor a recovery or move of an identity: as before.
- **Not a revocation's key**, so not the device lost and signed out by its person, the finding's second case. Tried
  and taken out: what a revocation's maker had seen (`policyHeads`) is said by whoever passes the record on, the
  identity's key signing the revoked key alone. A rule resting on it lets whoever holds the device say its later
  work was seen, or any member say that nothing was, and cut more than its person saw: the hole
  [0708](0708-four-holes-in-the-identity-closed.md) closed, which 1013's rule keeps shut by asking nothing of it.
  Closing this case needs what was seen under the identity's signature: a change of the record's form, and of
  protocol.
- **A ring**, which a member can make by "taking out" whoever takes them out, is not broken by ID (they could then
  choose theirs): the removal that would be refused as the log stands there is waited for no longer. Of two that
  would both count (two keys of one person dropping each other), the lesser key's first. Run twelve times with
  fresh keys: the rule of whoever was taken out came after their removal each time.

What it reverses: none of 1013's tests, as narrowed. What is new: someone added to the workspace directly (not by a
link) by an admin being taken out, or by a device being dropped, is not in; honest changes made on a device before
its drop, not yet seen by the dropper, count for nothing.

Between versions: only what is not placed is read otherwise; a device follows what the writer places in the order
it places it. So the rule holds once the writer has it, and until then devices of the two versions may read the
tail apart.

### 3. A device believes a removal the rest of the workspace refuses, and stays out

*Run, as far as the policy; the node's part read.* The owner removed an admin on the writer, which placed it. The
admin's device, behind, then removed a member, and the member's device heard that from the admin's device before
anything else. It read its own person as out and itself as out. The laptop and the phone, hearing the same removal
after the admin's, refused it: the member is in for them.

A device that reads itself as out closes its node (`gossip.ts`, `changed`), and closes it again at every start
(`node.ts`, `start`), so it never hears what would put it right. The others dial it and find nothing. It needs no
one's bad faith: an admin's laptop left closed for a week does it. The way back today is a new link.

**Proposed.** A device acts on its own removal only once the chain places it; until then it goes on listening for
the policy's records (and sends nothing of its work). Or, the lesser mend: out, it still asks the devices it knew for
policy records at each start, and comes back in where they say so.

### Smaller, read and not run

- **"The owner reads everything" is a start, not a rule.** With it on, a new space names the owner; its maker may say
  an audience without them in the next operation (`effect`, `space`: `owner` is added only as a space is made), and
  `owner-reads` on again is refused as said already. Either the audience of a space keeps `owner` while the rule is
  on, or the setting's words say that readers may decline.
- **An admin may drop a key that is no one's yet.** If the drop reaches the writer before the claim on that key, it
  counts, for good, the owner's new device among those it can reach. A drop of a key no one has claimed (and that
  was never a server's) refused instead would also take "a drop after the claims on its key" out of `logOrder`.
- **What a device made and the writer had not placed is lost at a beginning**, and told as a number
  (`begunSaid`). A space made offline is then in no policy, with files written into it. 1020 has this under *Later*
  ("made again by itself"); with finding 1's mend the device holds what it needs to do so.
- **The taken-out mark** (0702, M13) keeps no one out that a new identity and the same link for anyone would not let
  in. It could go, with its state and its refusal.
- **`effect` checks again what `refusal` has refused** (`grant`, `revoke`, `publish`, `sealed`): it runs only where
  nothing was refused, so those lines never decide anything.

## What the gate loses

From the second reviewer's reading; each to be shown by a test first.

1. **A refused change made on top of an allowed one takes the allowed one with it.** The gate keeps this device's
   whole file where the last change to a path is refused (`gate.ts`, the last verdict for each path), so an allowed
   change beneath it by someone else is not merged either, and the note of what was not kept names only the refused
   commit's maker. The allowed author's own device then moves onto that merge and loses the change, told nothing.
   *Direction:* keep the file as the last allowed commit left it.
   *Shown, and built.* Run with three devices: the third kept the file as it had it, and the allowed change's maker's
   own device fast-forwarded onto that merge and lost the change. Now the gate says, for a file refused, the commit
   that holds it as someone who may left it beneath the refused change, where that came in with it
   (`GateResult.beneath`), and the merge every device makes (`mergeJudged`) is two: that commit with this side first,
   then what was made on top of it with that merge, where the file is kept as the first merge has it. Both are merges
   as devices make and check them already, the same two whichever side a device is on, so nothing of how a merge is
   judged changes, nor the version of merging. A device not updated yet makes the one merge as before, and loses as
   before; but its merge's word that it kept the file out is no longer taken where it drops a change that counts
   (below), so the others, and that change's maker, keep it.
   *The check of a merge's word, shown and built too.* It looked at the last change alone on each side
   (`wouldRefuse`): run, the one merge made the old way, dropping the allowed change with the refused one, was taken
   by its maker's own device with nothing refused. Now, where someone who may had changed the file beneath what was
   kept out, the merge is to hold the file as the plain merge of its other side with that commit does, made again
   here; else what it holds is its maker's own change, judged as any. And a merge's own change refused on top of an
   allowed one says the side that holds it, to bring in first, as a commit's does (run).
2. **After the hour's wait, a refusal that rests on a cutoff commit not held is written into a merge**, and nothing
   judges it again when the commit comes. In spaces the cutoff's tips are every space's in one list
   ([1000](1000-what-the-review-of-21-december-found.md), A1), so some are always absent to a device that does not
   read them all, and any later commit by someone removed holds the whole range back for the hour. *Direction:* a
   space's cutoff named for that space under a key its readers alone can make, so that absent only ever means on its
   way; no refusal written while a head it rests on is absent.
   *Shown, and built another way*, the hour kept (a commit no device will bring would else hold everything back for
   good). Run: the change of someone removed, made before their cutoff and refused after the hour, stayed out once
   the cutoff's commit came, on every device. Now such a refusal is said in its merge (`Kuraa-Unsure`, beside
   `Kuraa-Refused`); after work comes into a branch, the workspace's own or a space's, a device judges those again
   (`countsNow`), and where the change counts, puts it back: a commit on that merge, signed as its own, the file as
   the plain merge has it (`Kuraa-Restored`), brought in as work is. The gate takes such a commit as no one's change,
   whoever signed it (`putBack`), so that what no one left may change, the own notes of whoever was removed, is put
   back too; on terms that leave its maker nothing to choose: made on a merge that says it kept that change out so,
   the change the last to the file on that side, counting on the device that judges, and the file as the plain merge
   has it, made again there. Run between real hosts (`peers-put-back.test.ts`), the one commit not yet come set up by
   hand; in a space, run so too, three devices that read it. Not built: refusals written before this, which say nothing to look for. A device not
   updated judges the commit as its signer's change, and refuses it where they may not change the file. Two devices
   that both see it may each put it back: the same file twice, merged as one. The cutoff named for each space is as
   it was.
3. **A signed commit naming an operation this device gave up waiting for is judged as whoever brought it**: refused
   from a server, taken from its maker's own device, while the log says "judged by the policy held here".
   *Direction:* a signed trailer naming this workspace is enough to count the commit as its signer's.
   *Shown, and built so.* Run: a commit signed by who alone may change the file, saying this workspace and naming an
   operation known and not held, was refused as its bringer's from another person's device (and from a server). Now a
   commit that says this workspace, and no other, is its signer's whatever policy it names (`madeHere`): the name is
   under their signature. One made before commits said their workspace is told by the operations it names, as before.
4. **Others' own files are moved by someone who may not move the document**: the document's change is refused, the
   move of everyone's files beside it taken, and they end beside no document, where they are no one's own.
   *Direction:* a move counts only where its maker may change the document at both names.
   *Shown, and built so.* Run: a member moved a document only its owner may change, and the owner's notes beside it;
   the document stayed and the notes went. Now the files moved with a document count as moved only where the commit's
   maker may change the document at both names (`ownMoves` says which document each went with); else each is judged
   as any change to someone's own file, and stays. Where they may make the new name and not take away the old, a copy
   of the document comes under the new name, with no one's notes.
5. **Writing in a space does not ask whether its maker reads it** (`mayWrite` asks `mayRead` for own files alone).
   Small: transport stops it in practice.
6. **Commits are judged by the policy as it stands when they come**, this device's own unmerged work too. It settles
   the same everywhere and is a fair answer to backdating, but no page says it: a week's offline work in a folder
   restricted meanwhile is refused on the device that made it.

And where it grows with the history: the whole tree listed for each commit that adds a path, and an ancestry walk for
each cutoff head for each commit of someone cut.

## Less of it

The rules are a small part of what there is. Choosing the writer, the choice between branches of the chain (five
steps of it), the tail's six ranks, the wait of a join for its admit and the ring that wait can make, and the
beginning again are several times the rules' size, and most of their comments name the audit that added the case.
Findings 1 to 3 all come from one device settling the order for the others.

- **The admit inside the join.** What lets a join count is a device's word that the link held by its clock. Carried
  in the join as that device's signature, and judged where the join falls, it needs no operation of its own, no wait
  of one for the other and no ring.
- **Finding 2's rule in place of most of what the chain is for.** 1013 weighed no checkpoints at all and the owner
  kept the writer (24 December), for the reason given there: a change a month old, come late, would put everything
  since in another order. With whoever is removed unable to act beside their removal, what is left of that is
  changes by people still trusted, come late. Whether that is enough to let the writer go is the owner's, and is the
  third part of the audit of joining and leaving ("policy with no primary device", put off there).

## Steps

Steps 2, 3 and 4 built; 1 and 5 not.

1. Finding 1: the identity's signature on a genesis that goes on; no following past an `at` not held. A change of
   protocol.
2. Finding 3: a device's own removal acted on once placed, or policy records asked for while out. *Built*, the second
   and lesser way, as it changes nothing of what the records make: a device that reads itself as out no longer closes
   at once. It tells the others what it holds, then listens ten minutes (`LISTEN_OUT_MS`) with every device held back
   as [0670](0670-the-removals-gaps.md) holds one whose key is not shown: no work sent, served or fetched, the
   records of who is in still taken. Records that put it back in end the wait and it syncs again; otherwise it closes
   as before. At each start too, so a device already out by such a removal is mended by starting it while one of the
   others is on. (`peers-out-listens.test.ts`: without it the member's device stays out.) Not mended: a device whose
   others are all off for those ten minutes, until it is started again.
   *Mended on 0.38.0's candidate:* a copy listening so was still open when its person joined the workspace again by
   a link, and the two asked for one workspace on one connection, so neither was linked ("No device was online to
   let you in"); the copy out is now closed as the join begins (`hub-joins.ts`). And a link that could not be made
   left a timer that read it, an error nothing caught, half a minute later (`node.ts`, linkUp).
3. Finding 2: the narrower rule in the tail. *Built*, and merged at the owner's word (26 December 2026).
4. *What the gate loses* 1 to 4, each from a failing test. All four *built*.
5. The smaller ones, as the owner chooses.

## Not decided

- Whether a beginning of the log needs the owner there to sign it (finding 1), which ends tidying by itself at 5,000
  operations and makes it a thing the owner is asked for.
  Held by the owner (2026-12-26) for an audit of forking: a workspace taken so is left by forking it, each device
  holding all of it, so the lesser mend may be enough, a device not following in silence a beginning that changes the
  owner or that it cannot check. Not tried: whether the stolen device removed first stops it already.
  *Settled by [1050](1050-a-change-of-owner-is-a-new-beginning.md): only its owner begins it.*
- Whether whoever is removed, and a key cut, lose what they made beside it (finding 2): it narrows the owner's rule
  of 23 December for those two alone. *Settled here, step 3, merged at the owner's word (26 December 2026): for a
  person removed and a dropped key, not for a revocation.*
- Whether a device out by an order not placed yet goes on listening (finding 3), and for how long. *Settled here,
  step 2: ten minutes, when it takes the removal and at each start.*
- Whether "the owner reads everything" binds a space's maker, or its words change.
- Whether, with finding 2's rule, the writer is still wanted. *Dropped: finding 2's rule is taken out ([1058](1058-what-only-fraud-asked-for-taken-out.md)).*

## Later

- The admit carried in the join. *Done in [1054](1054-the-word-that-lets-someone-in-carried-in-their-join.md).*
- A drop of a key no one has claimed refused.
- The taken-out mark and `effect`'s second checks removed.
- The wiki saying that work is judged by the policy as it stands when it comes.
  *Done in [1055](1055-what-an-admin-had-taken-stands-when-they-restrict.md).*
