---
status: done
area: process
changes: [0736]
---
# 0980 · The transitions due at 0.36, dropped

> A follow-up to the security audit of 2026-12-20: the code kept for older devices and data whose
> `TRANSITION(<record>, until <version>)` mark had come due ([0754](0754-transitions-marked-to-go.md)), with 0.35 out
> and 0.36 next. Puts an end to asking to renew an identity without the recovery key ([0736](0736-renewing-without-the-recovery-key.md)).

**Status: done (2026-12-20).** One commit for each record, so that one can be taken back alone.

Kuraa is a prototype with no public use, and its devices update within days: an older form that has had its versions
to pass goes. What goes with a transition goes too: a carry's file, its line in the list and its test; the words of a
prompt that goes; a test of the older form alone. Kept are those whose loss would lose someone's data or keys on a device,
a backup or a paper that no version carries forward.

## Dropped

- **0743**: an app's signer from before step 5, keeping no log, no longer read as one with no log (`signed()`).
- **0702**: Settings › You's ask to renew an identity whose log names no backup key, with *I don't have it* (0736:
  `renewDeclined`, its route, its file, its words, and `ownedAlone`, said with it alone); a server's words for a device from
  before statements (the refusal stays, said as for any key that is not a device's); a server's drop of recovery keys it
  kept for its accounts before 0702.
- **0705**: a history kept where everyone's were (`~/.kuraa/repositories`) no longer moved into its person's folder as
  its workspace opens: one still there stays, and works so.
- **0713**: bindings and vouches from before they were numbered no longer said or made again, nor an unnumbered vouch
  taken as the same. A server's joining of a server device's passkeys to its account's at its start stays: it is what
  joins those given back while accounts were off (`giveBackPasskeys`); its mark is taken off, and it is said so.
- **0709** (the owner chose not to wait on checking the servers: kuraa.theopen.institute had none unsealed;
  kuraa.mateo.lol was not reached): a server device from before 0709 is no longer sealed as its person signs in to it;
  one still unsealed stays as it is. A server device made now is sealed as it is made, as before. An account's key in
  no vault is still put in one by its first passkey with a PRF: an identity moved to a server with no passkey that gave
  a PRF, on a server with no recovery key, is in no vault today too, so that is not only a transition. Its mark is taken
  off, and it is said so.
- **0755**: your settings' key no longer made anew where it was sealed to box keys before every computer of yours could
  open X-Wing (nothing is sealed to a box key since [0871](0871-nothing-sealed-to-a-box-key.md)). A device's request with no X-Wing key,
  and its holder's answer with none, are read as before: a device whose X-Wing key could not be read as it asked asks so
  still, and has it named later. Their marks are taken off.
- **0762**: a server installed before 0762 is no longer given its command `kuraa` as a version runs well, and the
  commands are no longer written as `kuraa-host` too (a service starts `kuraa-host.mjs` itself; an older server's
  `kuraa-host` files are left where they are).
- **0804**: libgit2's `setServerTimeouts`, a pack writer's `abort` and a pack builder's `writeInto` called as the pinned
  build (`es-git-326e273-kuraa.9`) has them; the `git-helper-gone` carry and its test; `servesGit` no longer said in a
  hello (hellos are read loosely: a device of 0.35 that says it is not refused).
- **0809**: libgit2's `enableFsync` called as the pinned build has it.
- **0812**: Kokoro's fp16 folder fetched before no longer removed once the 8-bit one is here.
- **0823**: a reMarkable folder's id kept in the cache before 0823 no longer moved to where the host keeps it.
- **0778, 0830**: the carries `workspace-sealed` (on a hub it sealed nothing since 0914) and `settings-sealed`; what
  their test showed of a workspace made sealed or unsealed is kept as a test of its own.
- **0761**: an invite link written as text, its fields joined by `|`, no longer read: refused as from a much older Kuraa.
- **0834**: the trees no longer read here where libgit2 has no `diffTreeEntries`; its test compares with `diff-tree`
  alone.
- **0852**: a release's shell files read from its code's manifest alone, not from a file beside it.

## Kept, and why

- **0705, the first person's files moved into their folder** (`DevicePeople.settle`, and its call in `deviceHub.ts`):
  the same code makes a new device's first person's folder (which stays), and the device's start, its tests and a
  phone's own files lean on its moving what is in the device's folder. Dropped alone, a device not yet carried would
  start its first person in an empty folder, their identity's keys left beside it. Worth a branch of its own, splitting
  the making from the moving.
- **0761, a recovery key of the form before** (its identity's log in it), and its test: a recovery key is saved by its
  person, outside Kuraa, and no version makes it again: dropped, one saved before 0.31 would recover nothing.
- **0802, lockboxes sealed `xwing-1`** (both signers, `spaceKeys.ts`, the vectors' script): what was sealed so is
  opened, kept and carried still, never sealed again: dropped, those epochs' keys, and what they open, would be lost.
- **0757, a backup's sealed logs of the spaces its person reads, put there before 0757**: a backup made then may still
  be restored; and it lives in `sealedPacks.ts`, which stays with 0868's pack logs.
- **0868, the pack logs**: due at 0.35, but the trial of sealed refs ends with its step 7, after weeks of use, and the
  sealed workspaces not switched to sealed refs still travel by them.

## Later

- The first person's move (0705) split from the making of their folder, and dropped. *Done in [1000](1000-what-the-review-of-21-december-found.md) S7 (r1221-stores-leftovers).*
