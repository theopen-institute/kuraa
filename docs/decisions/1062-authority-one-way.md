---
status: done
area: people
---
# 1062 · Authority one way: an owner for each beginning, a writer its owner's identity names, a person's devices in their own log

**Where it stands (2026-12-28).** This is the proposal as it was written on 26 December, kept for what later records
cite: it was written as 1043 on a branch, never merged, and its number went to another record. Its parts were built,
each in the form its reviews, the trials ([1063](1063-the-writers-rules-on-random-histories.md)) and the owner left
it, which is not always the form below: a change of owner as a new beginning
([1050](1050-a-change-of-owner-is-a-new-beginning.md)), one kind of beginning
([1051](1051-one-kind-of-beginning.md)), a person's devices theirs to say
([1052](1052-a-persons-devices-are-the-persons-to-say.md)), the primary device passed on
([1053](1053-the-primary-device-passed-on-by-itself.md)), ways in
([1054](1054-the-word-that-lets-someone-in-carried-in-their-join.md)), a restriction's line
([1055](1055-what-an-admin-had-taken-stands-when-they-restrict.md)) and a secret that stays
([1056](1056-a-workspaces-secret-that-stays.md)). Where those differ from this, they stand. What it left open is
theirs to carry, so its two lists are headed *then*.

**Status: proposed (2026-12-26). The four choices left to the owner are decided (*Decided by the owner*); the
proposal as a whole is not yet, and nothing is built or run.**

**Reviewed the same day, at the owner's asking, by a third reading: the direction right, not ready to decide as a
whole.** Its findings are not worked into the parts below yet, so read them with these in mind:
- *Part 1*: naming a new writer by the higher number can unsettle what a writer only away has settled since, which
  1013 took out on 24 December ("a writer that is merely away is waited for"); no clause for a writer's key since
  removed; the asking misses [1044](1044-a-primary-device-left-behind-by-a-sign-in.md)'s case.
- *Part 2*: a tidying is signed by the writer's device, not the owner; no writer is named after one; no rule between
  two beginnings from one; someone joined by a link and not placed yet drops out as links end.
- *Part 3*: two copies of an identity each removing a device can leave the person's key one that was sealed to a
  device removed (what `without` prevents today); a device added after a removal in one chain takes the cut's rank; a
  browser's own sign-out has no place. The review would take the part into a record of its own.
- *Part 7*: closing a link at its date is what the audit of 24 December took out (`inviting.ts`, `unlinkStale`): a
  device that had slept unlinks, settles, and puts out someone who joined in time. This record had not read that.
- *Part 5*: the line is what the restriction's maker held, not what had been taken; undefined where restrictions
  overlap; lost at a tidying.
- No migration is said beyond a carry, and no count of lines at which to stop.
The review confirmed step 1's mends by reading, and part 6. Two reviews asked for by the owner
the same day, one of joining, leaving and identity, one of the policy and its records, each read `main` (e5884bb0f,
then c78fd8ea5: Kuraa 0.38.0, protocol 35) and came to one proposal between them. The owner, on a change of protocol:
*"I'm happy to do a new version if it will improve code."* And: the primary way of working is without a server.

Every fault this record names was found by reading. Each is to be shown by a test that fails before it is mended,
and the larger parts tried on the policy's simulator before they are built (*Steps*).

## What is wrong

How much of Kuraa this is: some 43,750 of `core/host/src`'s 108,882 lines; 167 of the 440 records from 0600 on, 98
of them mends (43 found in use, 55 by an audit); about eighteen audits in twenty days. Each audit found more, as
there are many states to find faults in. [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md) and
[1041](1041-a-persons-key-and-three-acts.md) took away much of what failed in use (a device that changed its key,
a device joined once for its person and again for each workspace). What is left:

1. **Authority runs in a ring.** The writer's chain of checkpoints fixes the order
   ([1013](1013-one-log-read-from-the-top.md)); the order says who owns the workspace and which keys are cut; and
   the owner, and whether a key is cut, say which chain counts. So a device reading the chain judges the policy as
   it walks it, and terms, appointments, the count of writers and the choice between branches are each a mend of
   that ring. [1039](1039-the-policy-of-protocol-34-reviewed.md): they are "several times the rules' size, and most
   of their comments name the audit that added the case".
2. **The log begins again in three ways**, each believed by a rule of its own: tidying, on the writer's word
   ([1020](1020-the-log-begun-again-in-place.md)); a handover, an operation in the log with an order of its own; a
   claim of ownership, a fork. 1039's first finding, held by the owner, is the gap between them: a beginning that
   names a new owner is followed on the writer's device key alone.
3. **What one signer signs is told as loose records.** One holder signs for an identity
   ([0702](0702-one-holder-and-devices.md)), and still a person's devices are worked out from a statement for each
   key, a binding in each workspace, a record for each device's X-Wing key, one for the person's own key and one for
   each removal, numbered by the time they were signed
   ([0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md)) and joined afterwards (`who.ts`). 1041
   needed rules for either order of arrival, and a key "owed", as a removal and the person's new key are two
   records.
4. **A removal says where its line is; a restriction does not.** Work is judged by the policy as it stands when it
   comes. A removal from the workspace says the commits its maker held, so what came before it stays. A permission
   narrowed says none: a device that was off since before someone's accepted change, and hears they were restricted
   since, refuses it, and the others have taken it.
5. **Four ways of sealing a key to those who should have it**, each with its own rules for whom and when again: your
   settings' key (to each computer, one by one), the workspace's secret, your own key (1041), a sealed space's keys.
   And the workspace's secret seals nothing: it is where a workspace's devices meet, and what a device shows to be
   told the workspace is held here. It is made anew at every removal, carried in the removal
   ([0916](0916-the-removal-carries-the-secret.md)), kept in five places, and 1040's sixth decision found it does
   not keep out someone removed.
6. **A join by a link waits for a device that may invite**
   ([0711](0711-only-those-who-may-invite-let-people-in.md)), which without a server is often off. A link is closed
   in three places, by any device in. A way in under way is kept in five notes of five forms. And four faults in the
   code of a join (*Steps*, 1).
7. **A record's signature does not cover all it says**: a checkpoint's state is under its ID and not under the
   record's signature.
8. **One thing has many words** in the app: 96 terms and 71 lines for waiting or failing in this area; one act is
   remove, block, take out, revoke, forget and let go.

## Proposed

Two things are decided already and give one signer in two places: one holder signs for an identity, and one writer
fixes a workspace's order. The proposal uses that. Authority runs one way:

    a beginning fixes the owner
      -> the owner's identity, read from its own log with no workspace's order, names the writer
        -> the writer's checkpoints fix the order
          -> the order says the rest: who is in, the admins, who may do what

The owner's rules stand, all of them: a change counts at once and an admin's waits for no one; what was made beside
a removal stands, but for the removed person's own operations and a dropped key (1013, 1039 step 3); one writer, the
device its owner says ([1021](1021-the-writer-is-the-device-its-owner-says.md)); one holder; every device of a
person's opens every workspace of theirs, by their own key, which no server is given (1041).

**Whose word is the identity's**, said once and used wherever the identity signs below: one signed by the
identity's key now, or by a key it moved from since its last recovery; of several, the later key's first, then the
higher number. One under a key of before a recovery counts no more. (1041's rule for the person's key, and
[1012](1012-the-policy-reviewed-settled-work-judged-once.md)'s for a handover.)

### 1. An owner for each beginning, and a writer the owner's identity names

- **A beginning (a genesis) fixes the owner for as long as it is the beginning.**
- **The owner's identity names the writer**: a record in the workspace, signed by the identity, "the n-th writer
  under this beginning is this key", naming the event of the identity's log it was made under. Any key the owner
  chooses; never a server's device of a person's.
- The first beginning is signed by a device of the owner's, and names itself the first writer. Every change of
  writer after it is the identity's act: where the identity is kept, with *Confirm it is you*, or by the server's
  page where a server keeps it.
- A checkpoint counts where its key was named so. Between branches: the tip named by a word that counts first, then
  the higher n, then the longer, then the lesser ID. Checkpoints of before stay good by any word a key once the
  identity's signed.
- After a recovery the writer is named again; after a move it need not be. It is asked for, not done at once: each
  device of the owner's that holds a workspace and reads its writer as cut, or its naming as counting no more, asks
  the device that keeps the identity, and one confirmation signs for every workspace then asking.

What it takes away, by reading and as an estimate: the terms and their ends, a device making itself the writer, the
writers counted from the chain, the dispute between two owners, and every judging of the policy while the chain is
walked (`checkpoints.ts`: the chain's judge from six questions to two; `checkpointing.ts`: who may take the writing,
and when); about half of those two files' 730 lines, and what People says of which device confirms.

**Its price**: only the owner's identity changes which device confirms, where today a button on that device does.
A device that could make itself the writer is the ring again, so this is not a choice within the part.

### 2. One kind of beginning

- **Tidying is checked, not believed.** The writer may begin the log again with the state as it stands; a device
  checks that state against the log it holds, and follows none past a place it does not hold: it asks for the chain
  first. A device that held the log of before keeps it and serves it (`logs-before/` is written today and read by
  nothing). One behind that finds no one holding it joins again by a link, as now.
- **A handover is a beginning signed by the giver's identity** that names the new owner, checked the same way, and
  taken up as the new owner's identity names a writer. The `owner` operation, its place in the order and its rules
  go.
- **A claim of ownership** ([0753](0753-recovery-made-simple.md)) is a beginning its claimant's identity signs. No
  device follows it by itself: its person chooses, as now.
- So one record and one check, and one question says what a device does: did the owner it knows sign it?
- **At any beginning**: each device makes again, under it, what it had made that was not placed (1020, Later). The
  invite links not yet used end, and the app tells whoever made them (tidying ends them today, saying nothing).

This answers 1039's first finding: nothing changes the owner on a device key's word. That finding is the owner's,
held; this is a proposal for it and builds nothing of it unasked.

### 3. A person's devices in their identity's own log

The identity's log is a chain already (`kel.ts`), carried into every workspace already, and signed only where the
identity is kept. It gains events for the person's devices:

- a device added: the key it signs with, its device key, its X-Wing key, what it is, and for a server's device
  which server, with the device's own word that it holds them;
- a device removed, naming the person's own key anew in the same event;
- the person's own key named.

A person's devices and own key at any place are then read along one log. The list of devices kept that a recovery
or a move says already (`keep`) is where the reading starts again.

- **Two such events at one place** (the device that keeps an identity restored from a backup, or stopped between
  signing and keeping) are not a dispute, and neither is passed over: both count, read as one step, as `kel.ts`
  reads one change signed twice today. A key removed is never added again by such an event, so adding is a joining
  and a removal wins; only a recovery brings one back, as its *removals to undo* does today. Of two that name the
  person's own key, the lesser until a later event names one. A dispute stays what it is for a recovery and a move.
- **Each workspace's log still places these events**, and an operation names the event it was made under. Three
  kinds of record with three ranks become one, whose order among themselves is their own.

What it takes away: the numbering of statements, the records for X-Wing keys and for the person's own key, the keys
a key is made *without*, the key owed and 1041's rules for either order of arrival, the binding for people's
devices (a server keeps its own), and what reconciled the loose statements with the identity's log.

What it does not do: a removal's cutoffs are each workspace's, and the device keeping the identity may hold no copy
of one, so they stay what a device of the person's says as it brings the removal
([0708](0708-four-holes-in-the-identity-closed.md)). What a lost device signs beside its signing out counts until
the writer has placed the removal, as today (1039, finding 2's second case).

### 4. What is not placed yet

Unchanged in what counts. With parts 1 to 3 and 6 its order is: operations and events that add, by ID, each after
what it names; then what takes away; then events that cut a key; and 1039 step 3's waits, as they are. The
handover's rank, the claims' waits, and a join's wait for its admit with the ring that could make, go. To be shown
under the random tests, not by reading.

### 5. Every restriction says where its line is

Work is judged by the policy as it stands, as now. Every operation that takes away a right to change (a permission
narrowed, someone out of a group, an admin made a member) says the commits its maker held, as a removal from the
workspace does. Work the policy now refuses counts where it is within the cutoff of the restriction that refuses
it. So what was taken before a restriction is taken on every device, one that was off too; what is outside is
refused whatever it says of itself. Where the restriction's maker cannot read the space its path is in, it says
none, and work there is judged as today.

### 6. One recipient for what is sealed, and a secret that stays

- **Your settings' key is sealed to your own key**, once, as 1041 seals a workspace's.
- **A workspace's secret is the one it was made with.** No removal makes one anew or carries one, and nothing is
  sealed again to a key named later for it (`secret-for`). It stays known only to those in the workspace and those
  invited. Someone removed can still find where its devices meet; they know each device's lasting key already
  (1040, accepted by the owner), are told they are out, and open nothing sealed after. To be rid of them wholly, the
  workspace is begun anew.
- A sealed space's keys as 1041 has them.

### 7. Ways in

- **A join by a link for one person counts without an admit.** Such a link is bound to its own key
  ([0121](0121-server-review.md)), so its holder alone joins by it; whether it was used or closed is judged in the
  join already. What the admit added was its device's clock on the link's date. So such a link ends as it is used or
  closed; at its date, once a device of its maker's or an admin's has been on since and closed it. Without a server,
  such a join needs any device of the workspace on to copy from, not an admin's.
- **A link for anyone keeps its admit, carried in the join** (1039, Later): no operation of its own, no wait.
- **A link is closed one way**: the `unlink` operation, its maker's or an admin's. The `revoke-link` record and the
  list in the folder's settings go.
- With them goes the ten minutes for which a device let in counts as in before its join has come.
- **One journal for a way in** (1040, Later: decided, not built), and a refusal said as a code, not read from its
  words.

### 8. Records, and words

- One form for a record, whose signature covers everything it says; a checkpoint's ID checked as it comes.
- One word for one thing in the app.

## Steps

None built.

1. **Mends that change no form**, each from a test that fails first:
   - a device joining takes any device's word that it was removed, and keeps a key of that workspace's own for good
     (`join.ts`, `hub-joins.ts`): only the word of the device that made the link;
   - a join ends as done though its operation in the policy failed (`welcomes.ts`);
   - a device let in counts as in for ten minutes from a list in memory (`admission.ts`), until part 7 takes it away;
   - a join gone on with for ever while the link's maker is off (`hub-joins.ts`);
   - an altered checkpoint kept in the true one's place (the ID checked as it comes);
   - the note of readers withheld ([1042](1042-readers-a-beginning-named-given-nothing-unagreed.md)) written after
     the pin, so a stop between skips it;
   - a device that was off undoing accepted work (part 5's fault), if it runs as read.
2. **Random tests of the writer's rules as they are**, on the policy's simulator (`policySim.ts`: the appointment,
   the choice between branches, the beginning again, which have set histories only today). They say how much the
   ring costs.
3. **Parts 1 and 2 tried on that simulator**, the audits' histories played again; then part 3.
4. **One protocol**, with parts 1 to 7, and one carry.
5. **Words**, at any time.

## Decided by the owner (2026-12-26)

Three of the four choices the two reviews left to the owner, each decided as both reviews preferred (the fourth
was decided so too, on a part since found wrong, and is open again below):

- **Only the owner's identity changes which device confirms changes** (part 1's price).
- **Invite links end at every beginning**, said to their makers; a beginning carries no list of links used and
  closed.
- **Work made offline after a restriction its maker had not heard of is refused**, as today.

## Not decided, then

- **How a link for one person ends at its date.** The owner chose, as put to them: only once a device of its maker's
  or an admin's has been on since, the join needing no admit. Put without the finding of 24 December that such a
  closing puts out people who joined in time (the review above, part 7), so open again. Three ways, as the two reviews
  now see them:
  - (a) as part 7 has it: no admit, any device to copy from. An expired link works on nobody's clock until it is
    closed, and closing it at its date brings the fault of 24 December back.
  - (b) any member's device signs the join, for a link for one person only, checking the date. No unlink at the date.
    Looser than [0711](0711-only-those-who-may-invite-let-people-in.md): a member with a changed app or a clock set
    back lets someone in by an admin's expired link not yet used.
  - (c) 0711 kept: the signature goes inside the join, for both kinds of link, from a device that may invite only (or
    a server, for one person). No operation of its own and no unlink at the date, so the fault does not come back;
    without a server the join waits for an admin's device, as today.

  Both reviews: (c), as it reverses nothing the owner decided in 0711 and is one rule for both kinds; (b) only if
  joining with no admin's device on, without a server, is worth more than 0711's reason.
  *Settled by [1054](1054-the-word-that-lets-someone-in-carried-in-their-join.md).*
- Whether a device counts as behind by the chain's last checkpoint and what it places, not by two devices holding
  the same records. Not traced: no fault is claimed yet.
  *Settled by [1050](1050-a-change-of-owner-is-a-new-beginning.md): by the last checkpoint.*
- Whether a key's revocations are counted against their maker's share. Not traced.
  *Settled by [1020](1020-the-log-begun-again-in-place.md): no shares of the log are counted.*

## Later, then

- What the workspace's secret does on the local network and for a tunnel asked on another workspace's link, and
  that operations of before that carry a secret stay read: to be traced before part 6 is built.
  *Done in [1056](1056-a-workspaces-secret-that-stays.md).*
- What a claim of ownership makes today (`founded`, `joined`) folded into part 2's one beginning: not read.
  *Settled by [1051](1051-one-kind-of-beginning.md): a claim is one of the three kinds of beginning.*
- A server as the writer: possible under part 1 as the owner's own choice, as a writer can no longer begin the log
  again on its own word. Not proposed.
  *Settled: said in [1021](1021-the-writer-is-the-device-its-owner-says.md) too, and kept there.*
- What a lost device signs beside its signing out (1039, finding 2's second case): not closed here.
  *Settled by [1052](1052-a-persons-devices-are-the-persons-to-say.md).*

## Weighed and not taken

- **No writer**, with whoever is removed losing what they made beside their removal: the order before
  [0903](0903-the-policy-settled-by-checkpoints.md) with one rule changed. It answers backdating by someone removed,
  goes against the owner's rule for what was made beside a removal, and leaves what the writer was brought in for:
  with nothing settled, what is done later, or a fault in the reading, reaches all that was ever done.
- **No one holder**, any device of yours adding and removing devices:
  [0454](0454-one-place-holds-your-identity.md) took the identity off every device because any one lost was the
  identity lost.
- **Any device or server letting in by any link**: closed twice ([0112](0112-server-hardening.md), 0711).
- **Your own key in the account's vault** where a server keeps your identity: the owner chose the wait over a server
  that can read (1041), and the server opens that vault as you sign in.
- **A commit judged at the place in the policy it names**: a place not yet placed is not fixed, and judging by a
  place's own past takes what the log refuses.
- **Of two device events at one place, the lesser read**: one come late would take away a device long in use.
