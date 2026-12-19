---
status: done
area: people
changes: [0078]
---
# 0504 · The policy settled, on Autobase

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0517](0517-the-secret-by-the-order.md), [0616](0616-one-evaluator-where-there-is-no-base.md), [0708](0708-four-holes-in-the-identity-closed.md), [0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md), [0749](0749-a-base-begun-again-chosen-by-its-key.md), [0751](0751-a-device-that-settles-writes-once.md), [0897](0897-commits-point-into-the-policys-log.md), [0903](0903-the-policy-settled-by-checkpoints.md), [0918](0918-an-operation-names-its-person.md) and [0922](0922-health-said-plainly.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-08); the spike done (its findings below); built in four steps (below).** It interprets how changes made at the same
time are settled ([0078](0078-restrictive-wins.md), [Policy in full](../wiki/Policy-in-full.md) steps 3–4) by bounding how far back
"at the same time" reaches. It builds [0066](0066-permissions-without-a-centre.md)'s sequencer of policy changes, which
that record left for later, and makes it any workspace's, not only a shared server's. It would be rules 17.

The owner: *"It seems important to have a fixed rule for settling policy and locking it. This isn't a huge issue for an
individual and their phone, but it's important for large workspaces. We need a window past which new changes can't be
made."* And: *"If there's an actual dispute, it should be mediated socially, not by tech. Forking is always the
possibility of last resort. This is a consensus community. The tech here is just to manage communication; it's not
voting."*

## What was there

Each policy operation is judged by its own past, and of two made at the same time (neither in the other's past) the
one that gives less counts. Nothing bounds that: an operation whose parents are a year old, from a device offline that
long or made so on purpose, is at the same time as everything since, and a removal made so takes back a grant settled
months ago, and with it all that grant let its holder do. Records travel by gossip of whole sets (`gossip.ts`).

## What is decided

- **Policy operations, and the records judging them reads, go into an Autobase**
  ([holepunchto/autobase](https://github.com/holepunchto/autobase)): each device appends to its own log, Autobase puts
  them in one order on every device, and our rules are its `apply`. `apply` may read only what is in the base, so the
  identity records the policy reads go in too (`key-event`, `vouch`, `revoke-key`, `held`); invite links and the
  workspace's secret stay in gossip (the secret must never reach a removed device). Which secret counts is the base's
  order's to say, by a mark of each secret made that names its record and not the secret
  ([0517](0517-the-secret-by-the-order.md)).
- **Settled is fixed.** What the indexers have signed (`signedLength`) never changes again.
- **Each change judged in the order, by all before it** (the owner chose this after the spike, 2026-12-08: *"do A"*):
  not by its own past, and no restrictive wins (0078) between changes at the same time; a late change, ordered after
  what was settled, can take back nothing of it. A late removal is an ordinary removal from where it falls. A dropped
  key's later operations count for nothing, as now.
- **Settled as soon as the indexers have a change.** No waiting time.
- **The indexers follow from the policy, never a setting, and are an odd number** (the owner, after the spike's first
  finding, 2026-12-08): the workspace's servers where it has any, otherwise the owner's devices; one while there are
  one or two to choose from (a laptop and a phone: the laptop, or whichever made the workspace), three from three. Not
  admins, who are many and often away. **The owner may begin settling again** where most of them are lost.
- **Settling is not deciding.** Indexers make and sign no change and judge none; every device still checks each one
  (0066: no role makes a server an authority). Settling only fixes an order so that communication converges. A dispute
  is the people's to settle among themselves; forking stays the last resort.
- **Rules versions apply from where they are settled**, no longer to the whole history: with the order fixed, a maker
  can no longer choose parents from before one.
- **Nothing settled yet takes effect at once.** A change takes effect on every device as it arrives; until it is
  settled, a change made at the same time may still come before it in the order.

## What the spike found

In `spikes/autobase` (Autobase 7.28.2, Corestore 7.16; `node lost-indexer.mjs`, `lost-indexer-more.mjs`,
`one-indexer.mjs`).

- **A lost indexer** (2026-12-08). Dropping an indexer is itself a change to settle, and it settles only with the
  indexers before it: most of them. So:
  - **Two indexers, one lost: settling stops for good.** The laptop drops the phone; its `apply` has one indexer, but
    settling still counts on two, and nothing more is settled in fifty rounds; a new phone added is never an indexer.
    Changes still take effect, unsettled, as today. The phone found again, settling goes on.
  - **Three, one lost: nothing stops.** The other two settle, the drop with it, and a new phone becomes an indexer.
  - **One, with the phone a writer only:** the laptop settles at once alone; the phone's changes once they meet;
    the phone lost and dropped changes nothing.
  - Of the phone's changes made apart after its drop, none counts (as a dropped key's today).

  Hence: **an odd number of indexers**: one while there are one or two to choose from (the owner's laptop and phone:
  the laptop, or whichever made the workspace; one server: it), three from three. And as most of them lost stops
  settling whatever their number (the one, of one), **the owner may begin it again**: a new base, its first operation
  the owner's, naming the old one and how far it was settled, the operations held of it carried over in their order,
  and every device moving to it on the owner's word. Not tried yet.

- **What `apply` is told of settling: not enough to judge by** (`indexed-flag.mjs`). Each node comes with its causal
  heads and an `indexed` flag, but the flag says only how it stood when applied: a change applied unsettled is not
  applied again when it is settled. So "judged as made at the settled point" cannot be read from Autobase's settling in
  `apply`; it must follow from what `apply` is given (the order, each change's heads), or from entries of our own.
- **On Bare, and on every platform** (`bare-smoke.cjs`, bare-runtime 1.39 as host-bare has it): Autobase writes,
  settles and reads again after reopening. Its native addons (rocksdb-native, sodium-native) ship builds for macOS,
  Windows, Linux, iOS (device and simulator) and Android; sodium-native the host has already. RocksDB is new: about
  17 MB a platform before compression.
- **Dishonest indexers** (from Autobase's and Hypercore's code, not tried): they cannot make or alter a change (each
  device signs its own log) nor make a device judge one otherwise (each runs our rules). They can settle early, stop
  settling, or never take in one device's changes, which then take effect unsettled. Two histories signed by them,
  shown to two devices, are found as soon as those meet: Hypercore freezes the log (*two conflicting signatures*), and
  settling stops, for the owner to begin again. The indexers being the owner's devices and servers, this is accepted.

- **In the order alone** (the owner: *"do A"*, 2026-12-08). Each change is judged by everything before it in
  Autobase's order, settled or not; restrictive wins (0078) and "each judged by its own past" go. Two changes at the
  same time are ordered by Autobase, the same on every device, by no merit; one not allowed where it falls is refused,
  on record as a clash (`refused`). What anyone ever made an admin, spaces made with a nonce and the rules' version
  (0121) are as far as the order has come, never what comes after: the order being no one's choice, the whole history
  0121 judged by is not needed. Built as `evaluateInOrder` beside `evaluate` (policy.ts), not used by the app yet.
- **Over the randomized histories** (policy-properties.test.ts, *the policy in one order*: 300 histories each,
  honest and with adversaries, in any order Autobase might settle on, parents first): *What always holds* holds, read
  in the order (nothing by someone out, a dropped key or a link unlinked after its removal; a join only after an
  admit; servers; the owner; clashes on record), and **nothing later changes how one before it was judged**. Today's
  `evaluate` fails that last at once: two permissions for one path made at the same time narrow each other after.
- **Through Autobase itself** (`policy-autobase.ts`: Ada's laptop the indexer, her phone, Bo's and Cy's laptops making
  operations on the policy as each knows it, some on an old view of it, meeting and parting at random; 60 runs, up
  to 60 steps, up to 13 unsettled at once, over 200 reorderings of what was unsettled): on every device after every
  step, the settled part kept its order and each in it was judged as before; all met, every device came to the same
  order and policy.
- **No fast-forwarding.** Autobase lets a device that is behind take the settled view from its peers, and read it from
  them entry by entry; once they are gone it waits for ever (one run did). Each device works the whole order out
  itself (`fastForward: false`): the policy needs every entry anyway.
- **Beginning again** (`restart.mjs`): settling stopped (the laptop, one of two indexers, lost), the owner's phone
  begins a new base, its first entry naming the old and how far it was settled, then every entry it holds of the old
  in its order, and says so in the old base. Bo's device reads that word there, opens the new base, finds it begins
  with what was settled as it has it, carries over its own change the new one lacked, and writes on; the new base
  settles. The word is the owner's, and only the owner's moves a device.

## Built in steps

1. **Who is who as far as the order has come.** `evaluateInOrder` asks who a key is (its person, a key revoked, a key
   a server holds) as the records before each operation in the order say, not as all of them do: a key revoked, or
   marked held, cuts only what comes after it, as a dropped key does; what it signed before counts, its revoker's view
   of the policy no longer asked. Who is who is worked out again only where a record bearing on it came in between.
   Built (2026-12-08): `policyInOrder` (who.ts) over records in one order; used by the app since step 3, over the
   base's order (`policyOf`, policyOrder.ts).
2. **The workspace's base** (host `peers/policyBase.ts`): one Autobase a workspace, kept in `.git/kuraa/base/` beside
   the records; written to and read in its order; carried over the links devices already have (Corestore's
   replication on the link's own protomux, beside our channels); no fast-forwarding. After each batch its writers and
   indexers are brought to what a rule over the order says (adding before removing, never the last indexer). On Node,
   Bare and in the desktop app; the iPhone's build links its addons as it does the others' (untried on a device).
   Built (2026-12-08). Found building it:
   - **Encrypted with a key of its own, not the workspace's secret**: the secret is made anew whenever a device is
     removed, and a base's key is for its life. The key is carried as the secret is, never to a removed device.
   - **A writer's log has a key of its own**, made with the device's store, not its device key: a device that lost its
     store and wrote again with the same key would fork its own log, which freezes it. The device names it, signed.
   - Autobase, made to promote a former indexer and a new one in one batch, left the new one idle (indexers two, an
     even number) until it wrote something: so each device newly an indexer writes an entry of its own at once.
   - Only one program opens a base at a time (RocksDB's lock): the command line asks the running host.
3. **The policy from the base**: **the base orders; gossip still delivers.** A device joining is not a writer until
   its join is in the order, so its records must reach the base through one: the records of who is who and the
   policy's operations still travel by gossip as now, and every writer appends those it holds that the base lacks
   (twice is harmless: the first counts). The policy is worked out by step 1 over the order, and after it over what
   has come but is not in it yet: a change takes effect as it arrives, and takes its place once in the order, where
   what is settled is never judged otherwise. In detail:
   - A device's `signs` record names its log in the base (`writer`). The writers are the devices in the workspace (as
     the order so far says), by the log each names; the indexers, the workspace's servers in the order they came,
     else the owner's devices in the order they came, an odd number of them.
   - A `base` record says which base the workspace has and its key: made by a device of the owner's, withheld from a
     removed device as the secret is.
   - A workspace from before moves when its owner's device next opens it: it makes the base and appends the records it
     holds in today's order (each revocation, and each mark of a held key, after the last operation its maker had
     seen, so what counted counts); a new workspace makes its base with its genesis. Until a device has the base's
     order, its policy is worked out as before (since [0616](0616-one-evaluator-where-there-is-no-base.md): in that
     same order, as the base's tail is, no longer by 0078's rules).
   - Every device updated together.

   Built (2026-12-08): `peers/policyOrder.ts` (the base's kinds, its writers and indexers, the order a workspace
   moves in), `peers/baseKeeper.ts` (the host's node keeps the base and writes its order to `base-order.json`, which
   every process here works the policy out from: the command line too, which cannot open the base itself). Found
   building it:
   - **A device that writes appends at once** what it makes and what it takes by gossip, and works the policy out over
     the order it then has: a change takes effect where it is made, and a device let in by another counts on it as soon
     as its join arrives there (otherwise its first fetch, asked a moment later, was refused).
   - **What has come counts at once, after the order**, even where no device here writes: a device just let in does
     not write until its join is in the order, and the one that let it in may be gone by then (a link for anyone, its
     maker away): a third device it lets in, and a change it makes (a copy of the workspace on the same computer
     removing its key, 0138), must count all the same. Only the order's part is settled.
   - **A device that finds itself out tells the others first** what it holds that they lack: the base's order may
     say so before its own change has gone out.
   - **Only the host keeps a base**, never a device still joining (the host started after it opens the same store).
   - **Starting afresh lets go of the base** (0138): the workspace's policy begins again in a base of its own, made by
     its owner's device; a base the workspace no longer names is closed, and its store taken away where another is
     named.
   - **The order is kept whole**, not looked up in the records kept: those keep only the latest of what says the same
     (a renamed key's vouch), and a vouch moved later would change how an operation before it was judged.
   - **An operation can reach the order before its parent** (found after merging, 2026-12-08: spaces.test failed 4
     times in 6): one made while the base was still opening is appended only when the base opens, after one made
     on it meanwhile. Judging dropped the later one for good, its parent not yet seen, with no clash said. Now each
     operation waits in the order until right after the last of its parents (who.ts `parentsFirst`), the same on
     every device; one whose parents never come is still left out.
   - **Removing the only indexer stops settling**: the workspace's one server, taken out by the owner, is cut off
     before it can sign its own removal. Changes go on taking effect, unsettled. Step 4 begins settling again.
4. **Beginning again**: the owner's, from Settings › This workspace where settling has stopped (a word, not a
   setting), as `restart.mjs` tried it; and by the owner's device by itself where its own change left most of the
   indexers out (the only server taken out), as nothing else could settle again. Built:
   - **A new base carries on from the old**: the owner's device makes it, says so in a `base` record naming the one
     before (`previous`), and appends the old order to it whole, settled and not, before anything else. The base a
     workspace uses is the chain of these from the first, each made by a device of the owner's; every other device
     follows it, closing the old one and taking its store away, and names its log in the new one (its `signs` again).
     The new base is carried over the links already open, as the old one was (each base its own channels on a link).
   - **Stopped for good** is when most of those settling counts on now (Autobase's indexers, which become the ones the
     order names only once most of the old have signed it) are devices the order no longer lets write. Then nothing
     could ever settle there, so the owner's device begins again at once, by itself. Not where they are only away:
     they may come back.
   - **The word, where settling has not moved for an hour**: the peers' status says how far settling has come here
     (`settling`: how many settled, of how many, since when it has not moved, whether it stopped for good), and
     Settings › This workspace says so in the people's section, with **Begin settling again…** for the owner
     (`POST /api/peers/settle-again`, refused to anyone else). Others are told only that it has not moved.

## Tried on the phone (iOS Simulator, 2026-12-08)

The iOS app built for the Simulator (iOS 27), its host under Bare there, with a host under Node on the same Mac, the
phone signed in as the owner's device by its words:

- **A copy of your workspace made a base of its own.** The phone copying a workspace of the owner's (Copy here…,
  0376) is the owner's device, and its node, started for the copy before it held the workspace's `base` record (the
  list in your settings carries the records as they were when listed), made a second base and named it. Both devices
  went on following the first (the earlier by its maker's clock), but the stray `base` record stays among the records,
  and with a phone's clock behind the computer's it would have been the one followed. A copy's node now opens or
  makes no base (`copying`) until it goes on as its host's (`becomeMember`). *Since v0.31.0's CI:* the record had not
  always come by then (the device copied from sends its records only once the copy goes on as a member), and the copy
  made a second base; so a copy makes none until it holds the records of a device it came from (its hello's digest),
  unless all of them have gone or a minute has passed (`mayMakeBase`). Opening a base the workspace names is not held up.
- **A phone took no connections from the local network.** Devices on one network find each other by saying where
  they take TCP connections (lan.ts, 0053), on one listener per process (tcp.ts), opened with no address named: all of
  them under Node, but under Bare `localhost`, the loopback alone. A computer reached the phone only by dialling out
  from the phone; two phones on a network with no DHT would never have met. Under Bare it listens on `::` now, which
  takes IPv4's too (tried: a computer's connection to the phone's address on the network taken).
