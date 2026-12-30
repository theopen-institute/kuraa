---
status: done
area: people
changes: [1040, 1042]
---
# 1045 · Mends to joining and leaving, each from a test that failed first

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1055](1055-what-an-admin-had-taken-stands-when-they-restrict.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-26: "Build the mends, each from a failing test first"), built.** A review of
joining, leaving and identity the same day, and a second reading of it, listed seven faults that need no change of
form. Each was to be shown by a test that fails before it is mended. Five were shown and mended; one was shown and is
not mended here, as its mend is a change of form; one could not be shown, and is left.

## Mended

1. **A checkpoint's ID is checked as its record comes** (`records.ts`, `readRecord`). A checkpoint is signed over its
   ID alone, and the ID was checked only as the chain was read (`checkpoints.ts`). So a copy that places, follows or
   says the log makes something else, its ID and signature as they were, was taken as signed and kept; the true one,
   coming after, was one held already, and the chain ended there on that device. Now such a copy is no record. What a
   checkpoint says the log makes is in its ID, so that is covered too. Built.
2. **The readers a beginning names are withheld from though the device stops midway**
   ([1042](1042-readers-a-beginning-named-given-nothing-unagreed.md); `identity.ts`, `goOnUnder`). Who read each
   sealed space until then was held in memory, and the note of whom to withhold from was written after the beginning
   was pinned: stopped between the two, the device went on under the beginning withholding from no one, the policy of
   before gone. Now who read each space is kept beside the records before the pin (`readers-before.json`), and the
   note is made from it as the device goes on, or as it starts where it had stopped (`goOnIfBegun`). Built.
3. **A join does not end as done where its operation in the policy could not be made** (`welcomes.ts`). It was logged
   and the join went on: its person held a copy that was in no one's People, with nothing saying so. Now the join
   fails, saying why, and what it left is taken away as for any failed join. Where the device has only not said yet
   whose it is, the join waits for that as before. Built.
4. **A device's key is noted as out of a workspace only on the word of the device that made the link**
   (`hub-joins.ts`; [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md)). A device joining is answered
   by any device, and one that said "removed" had the joining device note, for good, that its one key was out of that
   workspace: a device taken out itself, or a stranger with the link's topic, could say so. Now the note is written
   only where the link's maker says it. On another device's word the device still joins as a new device that once, as
   a removed copy joined again ever did, with no note kept: so a device truly removed, joining again while only a
   server or another admin's device is on, does not wait for the link's maker. Built.

   Tried and not taken: the note written once the device is in and its records say its key is out. They do not: with
   its person let in again, a device of theirs counts as in (`who.ts`, `devicesFrom`).
5. **A join by a link with no end date is given up after a week with no device to let it in** (`hub-joins.ts`,
   `goOnWith`). A join cut short is gone on with at every start; one by a link with a date ends at it, and one with
   none was tried for ever. The week is counted from when the join was begun, which its note now keeps, and is as long
   as such a link's topic is announced. It is said where the workspaces are listed, as any join given up. Built.

## Shown, not mended

6. **A device that was off undoes work the others had taken.** A change is judged by the policy as it stands when it
   comes (`gate.ts`). Bo changes a file while he may, and Ada's device takes it; Ada then keeps the file to herself. A
   device that was off hears of both at once, refuses Bo's change, and its merge keeps the file as it was; Ada's
   device, bringing that merge in, honours it, and the change it had taken is gone. Shown by a test in
   `gate.test.ts`, marked as failing (`it.fails`): it turns as the fault is mended. The mend is a change of form (a
   restriction saying where its line is, as a removal does), which is not decided.

## Not shown

7. **A device let in counting as in for ten minutes** (`admission.ts`, `letIn`). The list is in memory and lasts ten
   minutes, but no wrong behaviour was found to test for: the device on the list was let in by a link checked a moment
   before, is not on it once out, and since 1040 one that connects again shows the link it used and is let in by that.
   The list is spare, not at fault. Left as it is.

## Later

- The fault shown and not mended (6): with whatever is decided of how a restriction says its line. *Done in
  [1055](1055-what-an-admin-had-taken-stands-when-they-restrict.md).*
- The ten-minute list (7) taken away, once a join carries its own letting-in.
  *Settled: said in [1054](1054-the-word-that-lets-someone-in-carried-in-their-join.md) too, and kept there.*
