---
status: done
area: people
changes: [0050, 0121, 0402, 0702, 0708, 0753]
---
# 0761 · A recovery key of fixed length, and invite links written compactly

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0806](0806-the-recovery-key-opens-and-finds.md) and [1073](1073-an-old-recovery-key-read-for-good.md).
<!-- /made -->

**Status: decided by the owner (2026-12-14), built.** The owner found recovery keys *"getting quite long"* and asked
whether everything in them was needed, and whether they would keep growing forever; then *"Why do keys need the whole
log? That seems unsustainable. Can't they fix to a particular point in the history?"* Asked whether any other key or
link grows, and told that invite links do not but are long for what they say, they asked for both.

## Why

A recovery key's line (`kuraa-recovery:`, [0702](0702-one-holder-and-devices.md)) was base64url of JSON: the
identity's name, the key's secret (128 hex characters, half of them its public key, made again from the rest), and the
identity's **whole log**, each key and signature as hex. Every move of the identity to another device added about
1,000 characters to the next line made, and every recovery about 1,700: 700 characters for an identity never moved,
3,700 for one moved and recovered once, and no end to it.

The log was there so that a device knowing nothing of the identity could recover it from the line alone. No door does
that: Settings › You, the remove dialog, signing in again where your keys were deleted and the command line each
recover where the identity or its workspaces are, and read its log there first (0753's `recoveryChoice`). And the
point the line had to fix is already fixed by the log: each event names the hash of the one before, and the recovery
key's place in it is the **one event that committed to it**, the first to say its hash as `next` (moves keep it).
Everything before that event is fixed by its hash; what came after is outweighed by the rotation the key makes
([0454](0454-one-place-holds-your-identity.md): at one place a rotation outweighs moves).

Carrying the log was also a risk 0702 had to guard against: a device that had heard nothing could rotate a second time
with a used key, the line's own log saying nothing of its use (H2's test kept such a rotation back in the workspaces).

Invite links ([0050](0050-networking-review.md), [0121](0121-server-review.md)) do not grow, but at about 1,500
characters they were twice what they say: hex in text in base64url again, the link's secret written whole (its public
half is the grant's), and a list of the devices its maker came in through that nothing has filled since
[0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md).

## Decided

1. **A recovery key is `kuraa-recovery:` and, in base64url: a byte for the form, the identity's ID (32 bytes), the
   key's seed (32 bytes), and the identity's name** (UTF-8, as it was when the key was made, shown as whose the key is).
   About 110 characters with a short name, **fixed when the key is made**: a key saved once stays the line it was, and
   moves after it change nothing. Built once in the kernel (`@kuraa-writer/kernel/recovery-key`), for the app and the
   browser alike.
2. **A recovery reads the log from what the device knows**: its own identity, and the log its workspaces have (0702,
   principle 4). Someone who deleted their keys as they signed out ([0402](0402-signing-out-of-a-device.md)) has their
   workspaces kept but not open until they are back, so what the device keeps for them keeps their identity's log too
   (`people.json`'s `away`, public as the log is anywhere), and signing in again hears it. Where nothing knows the
   identity, it says so: *This device knows nothing of this identity yet: recover on a device that has your identity,
   or one of your workspaces.* A key the log names nowhere is refused before anything is asked.
3. **The keys trusted as the person's** (0708's *what they vouched for is the person's*) are the identity's keys up to
   and including the event that committed to the recovery key, read from the log: the keys it had when the key was
   made, before anyone could have taken one. Before, they were the keys of whatever log the line carried, which could be
   later than the key's making if the line was copied after a move.
4. **Lines of the form before are still read**, their log used as before, marked `TRANSITION(0761, until 0.33)`.
5. **Invite links are written compactly**: `kuraa-invite:` and, in base64url, a byte for the form, a word of flags
   (what the link holds besides what every link has), and its fields as bytes (compact-encoding, as the peers' messages
   are), the link's secret as its seed alone. About half as long as before. What a link's maker signs is unchanged.
6. **The devices a link's maker came in through are no longer in a link.** Its place in what is signed stays, empty,
   so that a link signs the same on every version; a link of the form before that names any is refused as too old.
7. **Links of the form before are still read** (`TRANSITION(0761, until 0.33)`): those handed out before, and those an
   older Kuraa makes.

## What it costs

- An older Kuraa can't read a compact link: a link a newer device made, pasted there, is *damaged*; shown to an older
  member in a hello, the joiner isn't let in by that member; handed to an older server to give (0698), it isn't
  taken. **PROTOCOL 28** says so, so older devices are told a newer Kuraa is out. Syncing is as before (MIN_PROTOCOL
  unchanged). Nothing is kept for older devices beyond reading their links: Kuraa is a prototype, and its devices
  update together.
- A browser that made its recovery key (0170) gives the same line, made from the identity's first event.

## Not decided

- **Recovering on a device that knows nothing of the identity.** No door does this today; a server's account page says
  the recovery key *gets your identity back, in the Kuraa app*, which holds where the app has signed in to that server or
  joined a workspace. A door for a blank device would read the log from one of your servers or a workspace's members,
  checked against the identity's ID, then recover as every door does. *Settled by
  [0806](0806-the-recovery-key-opens-and-finds.md).*

## Later

- **Devices keeping the log only from the last rotation on.** What came before a rotation is settled; a device that
  has followed it could keep the identity's state there and the events after. It would save little (an identity's log
  grows by an event a move), but would also stop an old, used recovery key putting the identity in dispute by a second
  rotation at an old place. *Known limit.*
- **The backup key's X-Wing half** ([0755](0755-sealed-to-devices-against-a-quantum-computer.md), *Later*): where the
  log names it, a hash of its 1,216-byte public key, not the key, so that each rotation stays short. *Settled by
  [0806](0806-the-recovery-key-opens-and-finds.md): not in the log at all; the backup key names it in a statement of its
  own.*
