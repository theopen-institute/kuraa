---
status: done
area: people
changes: [1013, 1021]
---
# 1053 · The primary device passed on by itself

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1057](1057-the-reviews-of-27-december.md).
<!-- /made -->

**Status: built (2026-12-27), after a trial on set and random histories (below).** The last piece of the order agreed
for *Authority one way*: how the owner moves the confirming of changes from one of their devices to another.

## What was so

One device of the owner's, the primary device, confirms the changes to who is in
([1013](1013-one-log-read-from-the-top.md)), and which one is the owner's to say
([1021](1021-the-writer-is-the-device-its-owner-says.md)). Moving it took two acts on two devices: on the primary
device, **Change the primary device…**, which ended its term and named no one; then, on another of the owner's,
**Make this the primary device**. Between the two no device confirmed anything. And the term was open to every
device of the owner's: two that each took it up apart (one asked, one left alone after a sign-out) wrote two chains,
one of which every device then let go of, with what it had settled.

## Decided

**The primary device names the next one, in the checkpoint that passes the writing on.**

1. **A checkpoint of the primary device's may name another signing key** (`writer`, in its ID): that key is the
   chain's next writer from there, its number one more. It counts where the key is a device's of the owner's as the
   policy stands at that checkpoint's end (their identity ever signed for it, 
   [1052](1052-a-persons-devices-are-the-persons-to-say.md)), dropped by nothing, and not the writer's own. Before
   it, the primary device confirms all it holds.
2. **No term is open between, and nothing is appointed after it.** One device confirms before the checkpoint and one
   after. The device named goes on once it holds the checkpoint; until then changes wait for it, counting all the
   same, and no other device of the owner's may take the writing up, asked or not.
3. **Chosen on the primary device**, in Settings › Workspace › How it is kept: **Change the primary device…** asks
   which of the owner's other devices, by its name (one: asked at once; several: chosen from a list). It needs
   neither device online with the other: the checkpoint travels as any record.
4. **A device named and lost** before or after it took the writing up is signed out by its owner (Settings › You),
   and another of theirs is made the primary device where they say so, as for any lost primary device (1021).
   Nothing is taken over from a device that is merely away.
5. **A workspace taken off the primary device** passes the writing to the owner's one other device; with several,
   the term is ended as before and the owner chooses one of them there.

What stays: who may be appointed where there is no writer to wait for, and that the owner says which (1021); how a
chain is read at a fork; a term ended by a handover or by the writer's own key noted.

## What was tried

The rule, on the policy's simulator (`policySim.ts`).

- **Set histories** (`writer-passing.test.ts`, five): the writing passed on and back, every device reading the same
  writer and policy; passed to a device that is away, the changes waiting and a third device of the owner's unable
  to take it; refused to a key not the owner's, to itself, to one signed out, and on a device that is not the
  writer; a device named and lost signed out, and another made the primary device; what the device of before writes
  after it passed the writing on, after or beside that checkpoint, counting for nothing on any device.
- **Random histories** (`writer-passing.random.test.ts`), 60 of 30 steps, the same seeds each way: three devices of
  the owner's and two other people's, the writing moved in about one step of six while devices are apart, a device
  of the owner's signed out now and then.

  | | devices under one log reading another policy | more than one log | something settled, then undone | steps with no primary device | moves made |
  |---|---|---|---|---|---|
  | ended and taken (before) | 0 | 0 | 6 | 107 | 86 |
  | passed on | 0 | 0 | 1 | 0 | 77 |

  The one left is a primary device signed out just after it confirmed changes that the device signing it out had
  not heard: the rule for a lost primary device (1013, 1052), which this does not touch.

## What it costs

- **Made on the primary device.** An owner at their other device opens the workspace on the primary one to change
  it; if that one is lost, they sign it out, as before.
- **A device named that never opens the workspace again** holds the writing until its owner signs it out. Changes
  count meanwhile and are not confirmed; People says they wait for the primary device, as for any that is away.
- **Protocol.** A device of before reads such a checkpoint as none. Protocol 36 is not released: this goes out in it.

## Later

- **Asked from the device taking over**, with the primary device answering while both are connected, so the owner
  need not go to the primary device. The owner allowed for a live exchange (2026-12-27); naming the next device on the
  primary one needs none, and came first.
- **The term ended with no one named** (5, with several devices) made to name one too, once removing a workspace can
  ask which. *Settled: said in [1058](1058-what-only-fraud-asked-for-taken-out.md) too, and kept there.*
