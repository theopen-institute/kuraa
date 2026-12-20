---
status: done
area: sync
changes: [0077]
---
# 0246 · The lead of a session: held by one device, known to all of it, taken from one that writes nothing

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0807](0807-edits-signed-by-their-device-and-what-links-hold.md), [0851](0851-what-a-busy-device-typed-comes-in-once.md), [0865](0865-a-device-whose-git-is-busy-leads-no-session.md), [0866](0866-a-merger-that-merges-nothing-is-passed-over.md) and [0972](0972-the-gate-and-commits-bound-to-their-workspace.md).
<!-- /made -->

> Changes who leads a room's session and how the lead moves ([0077](0077-one-leader-per-room.md)): no longer the
> lowest key among the devices each one is connected to, but one device that holds the lead until it hands it on,
> known to every device of the session from what each says it sees; and taken from a holder that writes nothing.
> Interprets [0066](0066-permissions-without-a-centre.md) (edits pass only through devices that may change the
> document). Answers the audit's open finding ([0225](0225-what-an-audit-of-the-core-found.md),
> [0226](0226-what-the-audit-found-next.md), *Not done*). Rooms are shared only between devices of the same room
> protocol (2, said in `hello`); no `PROTOCOL` bump.

**Status: accepted; built (steps 1 to 4).** The audit found that room leadership is worked out from each device's
own connections. The owner chose the way out: the leader is worked out over the union of what the devices of a session
see, so that every device in it agrees on one leader even where they do not all see each other; and when the leader
writes nothing, another device takes over. Shown this proposal, the owner chose as it recommends: devices of another
room protocol in sessions of their own, met in git (not the old rule in a mixed session, nor refusing them); the lead
staying where it is (not moving to the first in order when it joins); the order by a hash of the session and the key,
those passed over last (not the policy's order of people, seats first, or devices that committed before); and a holder
stalled after `maxCommitMs` and twice `idleCommitMs`. And, as recommended: a commit counts as written once it is here
and signed by the holder; a holder that cannot save hands on by itself; views are not signed; step 1 first, alone.

## What goes wrong now

- **Two leaders where not every device sees every other.** Ada's device (A) is linked to Bo's (B) and Cy's (C); B and
  C are not linked to each other (a network that lets one pair through and not the other; or for the 20 seconds before
  a tunnel through A is tried). All three are in one session: B's and C's edits reach each other through A. Each
  works out the lowest key of the writers *it* is linked to: if B < C < A, B finds itself lowest of {A, B}, C of
  {A, C}. Both lead. A commit that comes by git, or an edit made outside the app, is brought into the one document by
  both, and its text is there twice. (rooms.ts:243-253.)
- **A leader not linked to a device is never missed by it.** `rejoinMs` starts only when the link *to the leader*
  closes. Where the leader is reached through another device and that link goes, nothing notices.
- **A made key leads.** Keys are random, and making one that sorts first takes a minute of trying
  (`000000…`: some 16 million tries). A device with such a key, joining any session, has the one leading hand the
  lead to it (0077: *one with a lower key that joins leads once the one leading has made its last commit*). Nothing
  makes it commit. Everyone's typing then lives only in the rooms; when the others leave, they write nothing of it
  (0077: only the leader writes), and when it leaves, nothing is left.
- **Found reading for this: a device can build on a commit its room does not hold.** A `base` or `close` names a
  commit the session's text is held in, and the device taking the lead over builds on the newest it has
  (`takeOver`): what the file has beyond it is brought in. But `base` is often said without how far the room's edits
  went (`sv`: whenever the room has been changed since, which is always just after a commit is brought in), and is
  taken from any writer in the session as it comes, before that device's room may hold the edits the commit
  stands for (a device that has just joined from another's state). Building on such a commit, the room's text,
  written over the file, takes away a change that is in the commit and not in the room. That is one way the random
  test's outside commit (`o2x`) could go missing on all three devices (below).

## The lead is a thing held, and handed on

- **One device holds the lead of a session.** The device that starts a session holds it. Joining one never takes
  it. It passes only by its holder handing it on, to one device it names; or it ends, the others going on in a
  session of their own (a fork, a new id, 0077). So **at most one device holds the lead of a session id at any
  moment**, whatever the devices see of one another, and however their views of the session differ.
- **Only the holder writes the room's text, commits it and brings changes into it**, as 0077 says of the leader.
  `Host.leads` is the holder; `mayLead` is gone.
- **The lead stays where it is.** It does not move to a device that joins and ranks before the holder: moving it
  costs a commit and opens a moment where no one leads, and it was what let a made key take every session it joined.
  The rank (below) only says who takes it next.
- **The next is chosen by a rank that cannot be made in advance**: first devices not passed over (below), then by
  `sha256(session id, key)`. The session's id is random and made after the keys, so no key ranks first in sessions
  in general; each writer is as likely as another to be the next.

## What each device says it sees

Each device in a session says which of the session's devices it is linked to, and whether it holds the lead:

```ts
{ type: 'room', op: 'view', key, session, device, seq, sees: [device keys], holds: boolean, leader }
```

- **Sent when it changes**: on joining, when a link in the session opens or closes, when the device takes or hands on
  the lead. Leaving, a device says it sees no one (`sees: []`). Nothing is sent on a timer.
- **Passed on through the session**: a device takes a view newer (`seq`) than the one it holds of that device, keeps
  it, and passes it to its other devices in the session. A device that joins, or a link in the session that opens, is
  sent every view held (one `views` message).
- **Bounded** (0136): `sees` lists at most 64 devices, a room keeps the views of at most 64, and only of devices of
  the workspace. `seq` is the time in milliseconds, kept rising: a device started again is not taken for its old self.
  A device that leaves says it sees no one, so its view joins it to no one; the views go when the room is left.
- **Size and rate:** a view is some 150 bytes and 65 more for each device seen: under a kilobyte for eight devices.
  One change sends one view, passed once over each link of the session: some twenty messages for five devices, beside
  the Yjs updates every keystroke sends. In a room that no one joins or leaves, none at all.
- **The same holds for what the holder says of its commits** (`base`, with `sv`, below), its handing on (`lead`) and a
  named version asked of it (`version`, `versioned`): passed on through the session, each once (by its id, a device
  keeping the last 2,048 seen). Before, they reached only devices linked to the holder.
- **Whom it knows to lead** (`leader`) is in a device's own view, and in its `open` and `sync`; its own view goes to
  every device with the file, in its session or not, so a device knows of the sessions beside its own whether they are
  led (*Two sessions meeting*).

## The union, and how fast it agrees

- **A device works out who is with it** from the views it holds and its own links (which it knows as they are): two
  devices are joined where each says it sees the other, and both may change the document. Edits pass only through such
  devices (0066: an edit is taken only where the device passing it on may change the document too), so a device that
  only reads joins no one to anyone; its own view is not needed. Who is with it: those joined to it, step by step.
- **The holder is known to all of them** by its view (`holds`), passed on whether or not they are linked to it.
- **They agree once the views have gone round**: a link's change is said by both its ends at once and passed on, so
  every device with it hears it after as many hops as are between them, tens to a few hundred milliseconds over the
  DHT. One's own links being always as they are, a device never counts as with it someone it has no link to and no
  path to; a stale view farther away can keep a device counted a moment after it has gone, never the other way.

## The lead handed on

- **The holder leaving** (no one in the room here any more, after `dropMs`; the host stopping) writes and commits as
  now, then names the next: the first by rank of the writers with it. It says `lead { to, base, at }`, passed through
  the session, then leaves. The one named takes the lead over on that commit, as `takeOver` does now. The others know
  the holder by its view.
- **The one named not reached** (gone too, or apart): no one holds the lead where it was meant to go. After `rejoinMs`
  with no holder among them, the devices still together go on without it (next point).
- **A holder gone without a word**: no longer among those with a device (its link, or a link on the way, closed).
  As now, it is waited for (`rejoinMs`), no one leading meanwhile; back in time, the session goes on as one. Else the
  first by rank of the writers still together goes on in a fork, which it says (`open`, `was`: the session before),
  and the others follow it; a device that follows says so too, so it reaches those not linked to the one that forked.
  Until the first by rank has forked, the others wait for it (as `goOn` did), counting among the candidates those that
  forked from the session and are still in the fork (not one come back since, two sessions having met), and looking
  again whenever who is with them changes (one waited for may have gone). Both were found by the model test (below):
  without them, devices of a session could wait for ever for one that would not fork.
- **Where the holder in the middle leaves and the others are apart** (A held the lead; B and C see only A), it names
  one, say B, who goes on in the session. C, apart from B, has no holder with it, and goes on in a fork after
  `rejoinMs`. The two meet in git as two sessions do. (Today both B and C would go on in the session, each leading.)
- **A named version** is asked of the holder through the session, and answered the same way.

## Why no text shows twice and none is lost, even while devices disagree

- **Twice** means one change brought into one document by two devices. Only a holder brings a change in; a session id
  has one holder at most; two sessions never combine (0077). Devices that disagree on who is with whom disagree only
  on whether to wait or to fork: a fork is a new id, which meets the other in git.
- **Lost** means a room's text written over a file holding a change the room does not. Two rules close it:
  - **A commit the lead is built on is one the room holds.** Every `base`, `lead` and `close` says how far the room's
    edits went when the commit was made or brought in (`at`: the holder's room's state vector then, which it always
    knows; not `sv`, which says the commit holds the text exactly as it was there, and is said only where it does). A
    device holds a base only once its own room's state covers that `at`, and takes the lead over on the newest base it so holds. A base whose edits are on their way is kept once
    they come; one apart from them never is, and the base before it is used: what the file has beyond that is brought
    in, merged as an outside change with the room, which holds the same change already, so it shows once.
  - **Moving to another session** (0077's meeting) stays as it is: only once the other session holds the last commit
    and the room has nothing beyond it.
- **What a window costs is time**: no one leads (edits wait in the rooms, as during `rejoinMs` now), or a fork that a
  wider view would not have made (two sessions, met in git).

## A holder that writes nothing

- **What it owes.** Each device knows what its room holds (its state vector) and what the holder has said it
  committed (`base` with `sv`). A device's room *owes* from the moment it holds an edit the holder's last commit does
  not cover. Each new commit covering what was owed then starts the count again from what is owed now; one covering
  everything ends it.
- **Proof, not word.** A commit counts once it is here (git brings it, through any device) and is signed with the
  holder's key (signing.ts, `commitSigner`, against the key the records say the holder signs with). A holder saying it
  committed what it did not gains nothing. Every commit a holder makes says how far the session went in it (`sv`: the
  room's state as last written, `committedSv`), not only one made with nothing typed since. A commit of no change of
  text (only what features keep, say) is made by no one: it counts where it holds the room's text as it is here, the
  room being as it was then. A commit said and not yet here gives the holder `stallMs` more from when it was said, once.
- **Over how long.** A holder commits at most `maxCommitMs` after an edit while people type, `idleCommitMs` after
  they stop. A device finds the holder **stalled** when its room has owed for `stallMs`: by default `maxCommitMs` and
  twice `idleCommitMs`, six minutes, and never under a minute (`HostTimings.stallMs` sets another: the tests' short
  timings would otherwise pass over a holder slowed by a busy computer). Each device measures with its own clock; no
  times are compared between devices. A device that may not change the document finds no one stalled: its own edits,
  refused, are in its room and never committed.
- **A holder that cannot save passes it on itself**: saving paused (a rebase under way), or failing, for
  `idleCommitMs` while it owes, and another writer with it: it hands the lead to the next, as on leaving, without the
  commit it cannot make. The next commits; the commit reaches it by git.
- **Taken from one that does not.** The device that finds the holder stalled, and is the first by rank with the
  holder put last, says `pass { over, to }` through the session, and waits for the holder to hand on to it
  (`HANDOVER_MS`, 10 seconds). A holder that hears it is passed over hands on to the one named, if that is whom it
  would name itself (so a device it has itself found stalled cannot take the lead by saying so). Not handed on in
  time, the one that passed it over goes on in a fork, as for a holder gone, and the others follow it once they too
  find the holder stalled (they hold the same edits and commits, so within moments). The holder, if it stays, stays
  alone in the old session; it and the fork meet in git.
- **Passed over is remembered** for the session and its forks while this device has the room: such a device ranks after
  every other (not out: where every writer has been passed over, the rank is as before). A session it leads is joined
  only where there is no other, and met as any: a device moves to another session only once that one holds its commit,
  which a holder that writes nothing never does (so the devices do not go round, into its session and out again; the
  model test found it). Holding a session this device comes to again, it is watched as any holder.
- **Never two holders on the way:** the lead moves from a holder that does not write only by its handing on, or by a
  fork.

## A key made to lead

- It no longer takes the lead by joining (it stays where it is), nor ranks first as the next (the session's own
  order), and leading, it must commit or be passed over within `stallMs`. Leading a session it starts, it is as any
  device; making garbage of the text and committing it is what any writer can do, signed and in the history.
- **Servers** never lead: their keys may change no file (0099, [0112](0112-server-hardening.md): a server's commits
  are refused; `mayWrite` is false for them already). A seat's key held by a server
  ([0174](0174-keys-a-server-holds-change-no-one.md)) signs edits, and leads as any device of its person.
- **Considered and not chosen** as a rank: the policy's order of people (owner, admins, the longest in: 0072), a
  person's own devices, seats first, or devices that have committed before. Each is something devices may see
  differently for a while (records and history come at different times), so they would disagree on the next more
  often; and none of them is needed once the lead stays put and must be earned by commits.

## Two sessions meeting

As 0077, but the session kept is the one with the lowest id among those **led** (a device of it says who holds its
lead), not the one with the lowest leader's key (which no device can tell for a session whose holder it is not linked
to). A session whose devices are going on without their holder is neither joined nor moved to: it will be a fork of
its own in a moment, and devices moving into it, then out to its fork, then back to the lower id, could go round for
ever (the model test found it). A session with no holder gives way to one led. The rest is as it is.

## Devices on the old rule

A device of an earlier version works out the leader the old way and says nothing of what it sees. In one session with
it, the two rules would name two leaders. So:

- **Each device says its room protocol in `hello`** (`rooms: 2`; none said is 1). Devices share sessions only with
  devices of the same room protocol: an older device's `open` is kept only for what it has open (run outputs,
  outputs.ts), and this one says nothing of its sessions to it. Each side opens a session of its own; they meet in
  git, as devices with different versions of a document's type already do (the type's version is in the room's key).
- The cost, while a rollout lasts: people on an older version and a newer one do not see each other's typing; each
  side commits, and git merges (a conflict block where both changed the same paragraph). The desktop app updates
  itself (0145); servers when their operator updates them, so a seat's browser and a desktop on the newer version are
  apart until then.
- Not chosen: the old rule in any session with an older device (two rules kept, the old one's bugs kept with it);
  refusing to sync with older devices (a `PROTOCOL` bump, as 0077 made: no one syncs until all have updated).

## How it is shown

New cases in sessions.test.ts, the network between devices able to cut one link (not only a device's) and to hold a
link's room messages back:

- **Two devices that do not see each other**: three devices, B–C cut, all in one session. Sampled every 50 ms
  throughout, at most one device holds the lead, and every device names it. An outside commit brought in at B and
  another at C, typing on all three: each once in every room and file.
- **The holder in the middle leaves**: the one it names goes on in the session; the other, apart, in a fork after
  `rejoinMs`; once mended, one session, each edit once.
- **A holder not linked to a device is missed by it**: A–B–C with C holding the lead; A–B cut: A goes on in a fork
  after `rejoinMs`.
- **A base said before the edits it stands for**: the updates to one device held back while the holder brings in a
  commit and says it; the holder then cut off. The one going on builds on the base before, and the commit's change is
  there once.
- **A holder that cannot save** (a rebase under way in its repository) hands on the lead; what was typed is committed
  by the next; once the rebase is done, every edit once.
- **A holder that writes nothing and will not hand on** (its commits and its handing on stubbed out): after
  `stallMs` and `HANDOVER_MS` the others fork and commit; it is passed over there.
- **A key made to sort first** joins a session under way and does not take the lead; as the next, the session's own
  order decides.
- **A device on room protocol 1** (its `hello` says none): in a session of its own; both sides' edits once, by git.

A model of the rule alone (leadership.test.ts: the views, who is with whom, who holds, who is next, waits, forks and
sessions meeting, on leadership.ts's functions; links that deliver in order after a while and lose what is on its way
when cut; no git): 200 histories made at random from seeds (`KURAA_LEAD_SEED`), of three to six devices opening and
leaving the document, holders leaving and naming the next, links cut and mended, for eight seconds; then every link
mended and thirty seconds of nothing. Since step 3, holders also stop writing now and then, half of them handing the
lead on when passed over, the rest paying no heed. In every one: never two holders of one session at any moment;
never one passed over chosen next while another is not; at the end, one session, one holder, every device naming it
(but a holder that writes nothing and will not hand on, alone in its own). Some twenty-five seconds. (1,200 seeds were
run while building each step.)

The random test of three devices (seed 77) is kept as it was; beside it, the same widened (step 4).

## Size, and the steps

About 1,200 lines with the tests: rooms.ts rewritten in its leadership half (some 300 lines of 800 changed), a module
of its own for the rule (leadership.ts, some 250, no I/O), room-sessions.ts and saving.ts a little (the `sv` of every
base, handing on without a commit, `stallMs`), `hello` one field. Each step merged alone:

1. **A base is one the room holds** (*built*): every `base` and `close` (a handover is a `base`) says `at`, the room's
   state vector as it held the commit; a device holds a base only once its room covers it (`basesAt`, `holdsBase`), and
   builds on, and says it is based on, only one it holds (`heldBase`, `takeOver`). A device of an earlier version
   says no `at`, and its bases are taken as before. Bases are still told only to devices linked to the one saying
   them; passing them on through the session is step 2's. Shown by *a commit said to be held before the edits that
   hold it arrive* (sessions.test.ts): the leader's edits to the other device held back while it brings in a commit,
   then the leader leaves. Before, the other built on that commit and its room's text, written over the file, took the
   commit's change away; now it builds on the one before (after `LEAD_WAIT_MS`), and the change comes in once.
2. **The lead held and known across the session** (*built*): views (`view`, `views`), who is with whom (leadership.ts),
   the holder kept until it hands on (`lead`, `Rooms.handOn`), the next by the session's order, forks by those together,
   `base` and named versions passed on through the session, meeting and joining only a session led, by its id; room
   protocol 2 in `hello` (link.ts, `ROOM_PROTOCOL`). The lowest key that joins no longer takes the lead (`awaiting` gone; its
   `HANDOVER_MS` now step 3's). The model test; the cases of partial links, the middle leaving, a holder missed and an older
   device (sessions.test.ts, *the lead of a session, where not every device sees every other*).
3. **A holder that writes nothing** (*built*): what is owed (`Rooms.owes`, `stallCheck`), commits as proof (`prove`;
   `committedSv`, `committedSvOf`), `stallMs` (from the timings; at least a minute, step 4), handing on when it cannot save
   (`cannotSave`, looked at every `idleCommitMs`, twice in a row), `pass` and a fork from a holder that will not
   (`HANDOVER_MS`, 10 seconds), passed over remembered. Its cases in sessions.test.ts (*a holder that writes nothing*):
   one that cannot save (a rebase under way there), one that writes nothing and pays no heed, a made key; and the
   model test's holders stopping, half of them handing on when passed over.
4. **The random test widened** (*built*): sessions.test.ts, *the lead of a session, at random*: the history of the seed-77
   test (`atRandom`), with one link alone cut now and then (the three in one session through the third) and a device's
   git busy a while (a rebase under way: leading, it cannot save and hands on), for seeds 77, 1 and 2
   (`KURAA_SESSION_SEEDS`). And no test gains a flake from passing over: a holder is given at least a minute
   (`stallMs`), so a busy computer under the tests' short timings is not taken for one that writes nothing; only the
   case of a holder that writes nothing sets it short. The cases that look at who leads take whichever device does
   once the document is open on all three (opening at once on a busy computer decides it), and cut links around it.
   Widened, seed 77 first showed a typed token three times: a link cut while the third device had the document closed
   split the session, with edits on both sides not yet committed, which git kept as a conflict block (0077's *Not
   done*, not this rule). A link is now cut only with the document open on the third, the rooms committed first, as the
   split always waited for; and nothing is typed, nor a replaced room followed, on a device whose git is busy (a
   document does not open there: no branch to save to).

## The random test's missing commit

`edits, comings and goings, … (seed 77)` failed twice under load: an outside commit (`o2x`) missing on all three
devices once settled. Run once here, it passed (12 s). Its splits cut off one device whole and mend all links, so B
and C apart as above happens only for the moment links come back one by one, while the device cut off is in a fork
of its own (another session, not two leaders of one). What can lose a commit is the base taken before the room holds
it (*What goes wrong now*, last point), which step 1 closes. The test prints `BRING …` and `MISSING …` (which commits
added or took the token away) if it fails again: a commit by one of the devices taking it away would point there; no
commit having added it at all, to the bringing in.

## Not done, for later

- **Merges by the lower key** (0038, [0229](0229-the-merger-of-three.md)) have the weakness this record takes out of
  rooms: of two devices, the one with the lower key makes merges and the other takes them, and work a device's merger
  holds is left to it. A key made to sort first would be every device's merger, and one that never merges would hold
  everyone's work apart (each device's own commits still kept). Not in this change: a rule of its own is needed (who
  merges when the one that should does not), as this one is for rooms. *Done in [0866](0866-a-merger-that-merges-nothing-is-passed-over.md): work left to a merger that has not merged it in a minute is merged here.*
- **Views are not signed.** A device can say it sees devices it does not, as it can drop the edits it should pass on;
  either only delays, and a holder that is not reached writes nothing the others see, so it is passed over. *Decided against: either only delays, and a holder not reached is passed over.*
- **A holder that commits what it should not** (the text made garbage) is what any writer can do: it is signed, in the
  history, and can be restored. *Decided against: what any writer can do; signed, in the history, restorable.*
