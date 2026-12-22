---
status: done
area: people
---
# 0899 · What the policy audit of 18 December found

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0903](0903-the-policy-settled-by-checkpoints.md), [0915](0915-the-genesis-carries-its-state.md), [0916](0916-the-removal-carries-the-secret.md), [0918](0918-an-operation-names-its-person.md) and [0919](0919-the-reactions-in-one-place.md).
<!-- /made -->

> An audit of the policy as one system, from the code on `main` at cfd12e62b, nothing run: how a workspace's rules are
> made, carried, ordered and judged, from [0066](0066-permissions-without-a-centre.md) to
> [0883](0883-a-device-in-already-let-in-by-a-link.md), through the base
> ([0504](0504-the-policy-settled.md)) and the break ([0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md)).
> Written as [0831](0831-what-the-core-audit-of-15-december-found.md) was: what is sound, the holes met, then the
> refactors, each to be struck by the change that does it.

**Status: built: R1 to R8, each as it says (R3's rest replaced by R6).** The owner asked (2026-12-18), after the policy had been explained to them and they
had asked whether it was due for an audit: *"yes, start the policy audit in a worktree. i'm looking for a more robust
but still distributed system."* Of R6 the owner chose checkpoints, the same day, from their design: *"Workspaces are
not shared goods that have to be contested. Everyone has their own copy, and if the agreement among workspace members
falls apart everyone just goes their own way. … The purpose here is not to* enforce *consensus so much as facilitate
it. This is why there's never any voting. If people disagree, they take their data and go home."* And: *"go with
checkpoints, merge the audit and start R1."* The refactors go in the order below, the first three without a change to
the protocol.

## What was read

About 10,400 lines in `core/host/src/peers/`: the judging (`judging.ts`, `who.ts`, `start.ts`, `policy.ts`,
`policyOps.ts`, `cuts.ts`, `clashes.ts`), the order (`policyOrder.ts`, `policyBase.ts`, `baseKeeper.ts`), the
records (`records.ts`, `recordStore.ts`, `recordIndex.ts`, `keyRecords.ts`, `kel.ts`, `gossip.ts`, `intake.ts`), what
is made and reacted to (`identity.ts`, `policyMaking.ts`, `members.ts`, `inviting.ts`, `self.ts`,
`workspaceSecret.ts`, `founding.ts`, `continuity.ts`, `nodeMembership.ts`, `access.ts`), and where the policy reaches
the work (`gate.ts`, `merging.ts`, `bringing.ts`); the property tests (`policy-properties.test.ts`) and the base's
(`policy-base.test.ts`); the wiki's two policy pages; and the 23 records since 0504 that patched the base or the break.

What the policy is, for the measure of it: on this computer, the eight workspaces' record files hold between 11 and
71 records, 9 to 66 KB each. The sticking points of the last two weeks were never size. They were, each: the base and
the device disagreeing on who settles (the loops of
[0731](0731-a-device-on-another-log-is-not-out.md)–[0737](0737-a-start-not-to-follow-let-go.md), and *settling stopped
for good … does not count this device in* on the owner's settings, 2026-12-14, unexplained); a workspace left waiting
for its owner by the break (the Notes workspace, still); and work held back for an operation that never came
([0819](0819-a-start-held-whole-by-its-genesis.md)). None was in the judging.

## What it found sound

- **The judging core.** `evaluateInOrder` is one pure function of an order and a context: bounded (`OPERATIONS_MOST`,
  `SHARE_MOST`, `OPERATIONS_KEPT_MOST`, each person's share so no one floods it), deterministic, and every refusal on
  record as a clash with why. The property tests make histories at random with every adversary 0078 named, play them on
  three devices, and check the rules of Policy-in-full in *any* order a base might settle on and in the order with no
  base; that settled stays settled; and that repeats change nothing. This is the part to keep whole.
- **One evaluator** ([0616](0616-one-evaluator-where-there-is-no-base.md)): the same judging with the base's order and
  without, 0078's second evaluator gone. **One answer to where the policy begins**
  ([0746](0746-where-the-policy-begins-the-records-say.md)): the device keeps only the genesis it trusts, the rest is
  read from the records, by the same function the base uses.
- **Records are each their maker's word**: signed, an operation's ID the hash of it with its parents and signer; a
  person's operations and statements taken from anyone, a device out included (`records.ts`, `judge`); the base and
  the secret only from a person's device. The record store counts its changes and the memos key on the count (0831 R3).
- **What is out is one notion** (`cuts.ts`): a key dropped, revoked or left behind, a person taken out or gone, each
  with what of theirs still counts, read in one place by the gate and the judging alike.
- **The gate** judges a history's commits by the policy at the operations each names (`Kuraa-Policy`), caches its
  verdicts, and takes nothing from a person it does not know yet.

## 1. Holes met on the way

- **B1. Work waits for an operation without end, and nothing says so but a log line.** A commit naming an operation this
  device does not hold is held back whole (`gate.ts`, `waitFor`; `bringing.ts` throws `WaitingForPolicy` for a branch
  and for a space), tried again at each hello, asked for only from the device the work came from (`askFor`, the link's
  `ops` message). The policy travels with the records, so it ends when the operation comes from anyone; but three paths
  let go of records (`RecordStore.drop`, `Intake.setBack` past `PolicyTooLarge`, `Identity.leaveFor`), and 0819 was
  the case where one never came again. No Health line, no limit, no way to judge the work with the operation absent.
- **B2. Which base is current is read by who the owner is now.** `Identity.baseRecord` walks the chain of bases begun
  again by `previous`, taking only those made by a device of `policy.owner` (`ofOwner`). After an `owner` handover,
  a base the former owner's device began drops out of the chain, and every device goes back to the one before it, with
  its order: the settled prefix moves. Not shown by a test; `policy-base.test.ts` has no handover. If real, the chain
  should be fixed by its links alone, the owner's word checked once, where each link was made.
- **B3. A genesis without a start is a dead end that three overdue transitions keep open.** `Policy.waiting` (a
  genesis pinned, no start to follow) refuses links, invites, leaving and every operation, and waits for *Claim
  ownership…*. It was the break's state for a workspace from before 0712; its ways out, `startLate`
  ([0750](0750-your-settings-started-late-in-place.md), `settings-started-late` carry), `addedBefore`
  ([0727](0727-devices-of-before-removed-and-added-again.md)) and a start kept as the pin put back to its genesis
  (0746), are marked `TRANSITION … until 0.31` and still in 0.33 (`node dev/scripts/transitions.mjs --due` lists them:
  `identity.ts:455, 913, 1529`, `members.ts:707`, `peers.ts:214, 956`, the carry). Today a device also sits in
  `waiting` for the moment between taking a genesis and its start.
- **B4. The secret is not part of the removal.** `removeDevice`, `removePerson` and `removeServer` make the operation,
  then `newSecret()` as a second record with its `rekey` mark; which secret counts is the base's order's to say, or the
  clock's where there is none (`workspaceSecret.ts`, `secretMatches`, `applySecret`). Because the second step may not
  count (made by a device then out, raced by a link for one person, a key lost), four after-the-fact runs exist to make
  the secret anew once more: `leftHere`, `racedHere`, `lostHere`, `secretAnewFor` (`members.ts`), each re-reading the
  policy and every record at every refresh.
- **B5. The members rule can throw where it is not guarded.** `BaseKeeper.readNow` calls `stoppedForGood`, which calls
  `membersOf`, which evaluates the whole policy (`PolicyTooLarge`, or any failure); `PolicyBase.membersAt` guards the
  same rule, `readNow` does not: the read rejects, and the order is not written down for that round.
- **B6. Cost at the bound.** `policyInOrder` works out who is who again at every identity record in the order by
  re-reading the prefix (`contextOf(before.slice(0, n))`): with *k* identity records among *n*, *k·n*. `membersOf`
  (the base's rule) evaluates the whole policy and who is who at every `apply` batch, memoised by length alone.
  `baseRecord` evaluates both again at each call. Nothing at 71 records; at `OPERATIONS_KEPT_MOST` (20,000) with
  hundreds of identity records, seconds for each record taken, on every device. Listed, not measured
  ([0238](0238-tests-for-real-questions.md)'s rule: a problem foreseen is designed for, not measured).

## 2. Where the fragility is

Three layers, told apart by what each must agree on:

1. **The records travel by gossip.** Every hello carries a digest; a device wants what it lacks and is sent it; a
   record is its maker's word. Nothing to coordinate; every device ends with every record. Sound.
2. **The order.** The base (Autobase) gives one total order with a settled prefix. Its liveness needs a majority of its
   indexers (the servers in, else the owner's devices) online together and writing. When they are not, settling stops;
   when they are gone for good, the owner's device begins a new base, on record, and the others follow it: ten records
   in ten days ([0731](0731-a-device-on-another-log-is-not-out.md), [0733](0733-begun-again-by-itself-not-on-and-on.md),
   [0735](0735-not-begun-again-where-the-base-counts-this-device-out.md), 0737, 0746,
   [0747](0747-left-behind-by-the-break-said-and-mended.md), [0749](0749-a-base-begun-again-chosen-by-its-key.md),
   [0751](0751-a-device-that-settles-writes-once.md), 0819, [0883](0883-a-device-in-already-let-in-by-a-link.md))
   are each about this layer: who settles, when it has stopped, which base is next, how often to begin again, what an
   indexer must write to count. The base is kept in a Corestore of its own per workspace, replicated beside the link,
   its order written to `base-order.json` for the other processes, its membership brought to the policy's by `match`.
   Every incident of the two weeks but 0819 is here.
3. **What depends on the order.** The policy (which operation counts), the secret (which one is current), the gate
   (whether work is taken), who writes and settles the base itself (circular: the order decides who may extend it).

What the order buys, read against the tests: *the same policy on every device* is given by the records alone, in
`linearOrder` (parents first, then by ID), and the tests prove it (*is the same from the same operations, in any
order*). What the base adds is **finality**: a prefix nothing later reorders, so a device let in stays let in, and a
verdict on work does not turn. That is worth having; the question is whether it needs a consensus engine with its own
store, its own replication, its own membership, a chain of base records and three guards against beginning again.

The **modes** a device may be in today, each with code of its own: pinned to a genesis with a start, or without one
(waiting); with the base's order, or without it (joining, or the base not open); a workspace from before the base
moving into one; a claim of ownership announced, joined, or handed back; a start made late; a start kept as the pin
and put back; added before 0.29 and signing in again; settling stopped and begun again, by itself, held back for
*often*, held back for *uncounted*, or by the owner from Settings. Thirteen. Each is a place where two devices can
read the same records differently, which is what every loop was.

## 3. Refactors

In this order: the first three change no protocol and close what is open now; the next three are one break with a
carry; the last two follow.

- **R1. The break's leftovers go.** The three transitions due at 0.31 (0727, 0746, 0750) and their carry, `startLate`,
  `mayStartLate`, `addedBefore`, the kept-start conversion in `pin`, 0747's *Not decided* answered as *decided
  against*. A workspace still waiting since 0.29 is founded again by its owner (the Notes workspace is in this state
  already). One merge. *Done (worktree-policy-r1): `addedBefore` and its route, strings, marks and sign-in-here section
  gone; `startLate`, `mayStartLate`, `lateStart`, the `settings-started-late` carry and `makePolicy`'s `after` gone;
  0730's sign-in-first line and 0747's open item closed; the wiki's paragraph on devices of before gone. Not gone:
  `followStart` putting a kept start back to its genesis, which 0746 marked a transition but which every device joining
  by a link needs still (a link names the claim's start, and the joined copy's `kuraa.genesis` must match the founder's:
  peers-forks.test); its marker dropped, the line kept until a link names the genesis itself (R4).*
- **R2. The wait for an operation bounded and shown (B1).** Health says what work waits, for which operation, since
  when, and from whom; the operation is asked of every member connected, not the one the work came from; and past a
  limit, or at the owner's word, the work is judged with the operation absent, refused if it was needed, said so. One
  merge, with a test that drops the record on one side.
  *Done (worktree-policy-r2).* `policyWaiting.ts` keeps each wait (whose work, on what, which operations, since when);
  the operations are asked of every device connected, a server too; the wait counts only from the first time some
  device was there to ask, and after an hour of that the operations are given up on: known from then on as held by no
  device, as a device's own word that it lacks them already was (0898's `unheld`), so the work is judged by the policy
  held here, and refused where that does not allow it, the log saying so. The sync light says it as trouble
  (`kuraa.sync-state` 1.2, `policyWaits`) once it has waited ten minutes with someone to ask. Not built: the owner's
  word, which the hour makes needless; and the test is of the bound alone, as nothing in a test can drop a record on
  one side without the next hello bringing it back. With [0898](0898-policy-named-before-a-fresh-start-not-waited-for.md)
  (built), which goes first: an operation only earlier work names is never waited for; this bounds what remains. With
  [0897](0897-commits-point-into-the-policys-log.md) (proposed): its log position would end most waits sooner, but
  the log it names is the base's, which R6 replaces; the checkpoint is the place for that question.
- **R3. Settling with one state and one action (B2, B5).** The base's chain fixed by its `previous` links and the
  signer's word where each was made, not by the owner now; `readNow` guarded as `apply` is; beginning again *only* by
  the owner from Settings, never by itself (0733's and 0735's guards go with it), Health saying since when settling
  has not moved and which of the devices it counts on are missing. One merge, in step with R6's choice.
  *Done in part (worktree-policy-r2): the two holes.* B2 was real, and worse than read: before the fix the test
  (peers-finding, "stays in the base begun again after the owner hands the workspace over") found no base at all
  after the handover, as a fresh start's chain begins only from a base of the owner's. `baseRecord` now judges
  whose device began each base by who owned the workspace when it was begun: the first owner, then each handover the
  policy applied, by when it was made (the records' clocks; a former owner is still an admin, and the owner can begin
  again over any base they began). B5: `readNow` takes the members rule through a guard like the base's, a failure
  logged once and read as not stopped. The rest (begin again only from Settings, Health on settling) is not built: R6
  replaces the base, and its Health is the checkpoint's.
- **R4. The genesis carries its state (B3).** The `start` folded into the `genesis` (0712's state inside the first
  operation): the pin is the genesis, always; `startFrom`, `pinIn`, `whyNotFollow`, `followable`, `waitingPolicy`,
  `droppedByOwner`, `Policy.waiting` and `start.ts` but `firstState` go. A workspace from before is read as one (a
  genesis followed by its followed start is the new genesis), `TRANSITION(0899, until 0.36)`. Founding again makes the
  one record. A protocol bump.
  - *Built, 2026-12-18, in [0915](0915-the-genesis-carries-its-state.md): the genesis carries its state; a workspace
    from before read as one, its pin carried to the start it followed; the floor at 31.*
- **R5. The removal carries the secret (B4).** A `revoke` or `drop` that takes a device, person or server out carries
  the new secret sealed to each remaining member's box key (0702's statements name them), in the same signed
  operation, ordered with it: which secret counts is which removal counts. The `secret` and `rekey` kinds,
  `currentSecret`, `secretAnewSince`, `secretMatches` by the clock, `leftHere`, `racedHere`, `secretAnewFor` and the
  secret half of `lostHere` go; a device joining takes the secret of the last counted removal. With R4's bump.
  - *Built, 2026-12-19, in [0916](0916-the-removal-carries-the-secret.md): the removal carries the secret, sealed to
    each remaining device's X-Wing key; `revoke-key` records carry it too; a device sealed nothing is handed it over its
    link; what it gives up on purpose is said there.*
- **R6. The order decided: Autobase narrowed, or checkpoints in the records.** Two ways; the second is proposed.
  - *(a) Keep the base, as R3 leaves it:* an order and nothing else, its failure shown, mended only by the owner. Keeps
    `policyBase.ts` (307), `baseKeeper.ts` (393), the Corestore per workspace, the chain of base records, the second
    replication channel, and 2-of-3 agreement among three servers.
  - *(b) A `checkpoint` record instead:* made by a settling device (the same rule as today's indexers: the servers in,
    else the owner's devices), naming its previous checkpoint and the operations it places after it, in the order it
    judged them; signed, gossiped as any record. The settled prefix is the chain of checkpoints; after it,
    `linearOrder`. Two checkpoints from one previous: the least ID is the chain, the other's operations stay unsettled
    until the next. Settling never *stops for good*: whichever settling device is next online makes the next
    checkpoint from the last it holds; no base to begin again, no chain of bases, no `base-order.json`, no second
    store, no membership to `match`. What it gives up is Autobase's majority among several servers: one settling
    device's checkpoint wins at a fork by ID, not by count. Today's workspaces run one or two servers; with one
    indexer Autobase is already the one device's word. A spike as 0504's, then a record of its own.
  - *Decided (b), by the owner.* What settled it: a checkpoint is a weak and replaceable authority. Present, it fixes
    the past within a minute, and so closes backdating (a member removed writing an operation that names old parents,
    its ID ground lower than the removal's, placed before it for ever by the fallback rule alone). Absent for a while,
    nothing stops: every device judges the tail by the fallback rule and agrees. Gone for good, what it settled stays
    settled, the tail is as with no settling at all, and the way on is founding again. Refined with it: the owner's
    devices always may write a checkpoint, and every server the owner invited may too (no odd number, no order they
    came in: nothing votes); a handover is placed by the old owner's last checkpoint. For the spike: the rule at a
    fork (the least ID; or the longer chain, the least ID breaking ties, which makes a fork from far back pointless),
    and pacing (a short random wait, nothing written where a checkpoint covering the same operations came meanwhile).
  - *Spiked, 2026-12-18, and designed in [0903](0903-the-policy-settled-by-checkpoints.md)*, which narrows the
    settlers to the owner's devices alone (the owner: *"simpler and cleaner without clear downsides"*): the longer
    chain, then the least ID; a fork harmless; backdating closed; the build in five steps there.
  - *Built, 2026-12-18, in 0903: Autobase gone, the chain read with the keys cut along it; what the build found is there.*
- **R7. An operation names its person.** Each operation carries its maker's identity ID and the number of the
  statement by which the signing key is theirs (0713); `personOf` then checks the statement, not who is who as of a
  prefix. `policyInOrder`'s contexts per identity record (`contextAt`, `WHO_KINDS`) go; the cuts stay the order's, in
  one pass (B6's larger half). With R4's bump.
  - *Built, 2026-12-19, in [0918](0918-an-operation-names-its-person.md): `person` and `n` on each operation, signed;
    one naming none is its key's person's as the whole order says; one pass over the order for the cuts.*
- **R8. The reactions in one place.** What `Members` runs after the fact at every refresh (`givePlacesByLinks`,
  `giveBackPlaces`, `carryOverSpaces`, `unlinkStale`, `lostHere`, and what R5 leaves) becomes one module with one
  entry: the policy changed from one state to the next, each reaction a function of that difference, run once per
  change. `members.ts` (1,074 lines) keeps the people's view and the admin's operations. *Built, 2026-12-19, in
  [0919](0919-the-reactions-in-one-place.md): `reacting.ts`, one run per change of the records, a link's grace its
  clock; the audit's work plan is done.*

## Not decided

- R6's choice between (a) and (b), and whether three servers' majority is worth a consensus engine: the owner's.
  *Settled by the owner (2026-12-18): (b), checkpoints; a majority among servers is not wanted, as nothing votes.*
- Whether R4, R5 and R7 go out as one protocol bump (0.34), with 0754's carries, or two.
  *Settled: one bump, with [0903](0903-the-policy-settled-by-checkpoints.md).*
- B2 as stated is read from the code; a test with a handover after a base begun again says whether it is real.
  *Settled: real, shown by the test, fixed (R3).*

## Later

- B6's smaller half: `membersOf` and `baseRecord` memoised by the policy memo's key rather than evaluated again; only
  if R6 keeps the base. *Dropped: R6 replaced the base (0903); both went with it.*
