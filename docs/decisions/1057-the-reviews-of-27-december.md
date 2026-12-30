---
status: done
area: people
changes: [1048, 1050, 1052, 1053, 1054]
---
# 1057 · The reviews of 27 December

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1061](1061-out-without-a-word-said.md), [1064](1064-one-answer-each.md) and [1104](1104-small-open-items-the-host.md).
<!-- /made -->

**Status: done (2026-12-27).** Three reviews read what came after 0.38.0 (records 1043 to 1056): two of the policy
log and its beginnings, one of identities, devices and joining. Each fault they showed was weighed by the owner's
rule: deliberate fraud is rare and is answered by a fork, so nothing is built against it; honest work is not to be
lost, and nobody honest is to be shut out or left unheard. What an honest history reaches was mended, each from a
test that failed first (`review-1227.test.ts`, `audit-1227-devices.test.ts`, `audit-1227-joining.test.ts`, and beside
the tests of what they change). What only someone with a stolen key reaches was left.

## Mended

The log and its beginnings:

- **A sign-out is noted though a change waits.** One change whose maker's statement never came stopped every
  sign-out from being noted, and a checkpoint from being written for it. Notes are worked out wherever every record
  a checkpoint names is held, and placed with whatever of the tail settles.
- **An identity's keys are those on every branch its keys signed** (`keysEver`). A recovery made on a device that had
  not heard of the identity's move left what a device stated under the moved-to key unreadable, and the log stopped
  being read there for good.
- **A key two identities stated is read for each** (`personsOf`). A second identity's claim on a device's key undid
  everyone that key had let in.
- **A beginning no device goes on under is no second copy** (`givenUp`). After a device crossed to the other
  beginning (1048), the one it left was still said as another copy, and work under it held apart.
- **A handover's word is checked before its beginning is held or said** (`handedHolds`): by the identity's keys of
  whoever owned the workspace under any beginning of this device's line. Any member's beginning with a word of the
  right shape was held, and said as a copy.
- **A workspace handed on twice is two copies, each with a primary device.** A beginning beside the one a log is read
  from is not put in that log's tail, so no checkpoint places it: placed, one copy's first checkpoint was the other's
  too, and one copy had no primary device.
- **A handover's beginning is followed though its maker was signed out since** (`unheard`): two quick handovers left
  a workspace with no owner any device agreed on.
- **The primary role passed on and unheard keeps the workspace on the device** (`stoodDown`, and `moveOff` ends the
  term where passing fails).
- **A log of before still written is told by the chain, not by clocks** (`noteWrittenBefore`), and is said still
  after this device's line was tidied.

Devices and recovery:

- **A device left behind by a recovery and added back is in.** Which of your keys are removed is asked of the
  workspaces too (`keysRemoved`), and a device that knows it was removed offers no key it had (`keptToSay`).
- **A device removed again after a recovery kept it is removed** (`keepRevoked` replaces an entry by an earlier key).
- **Signing in again with the recovery key opens your settings.** The backup key is held before a settings key is
  made anew (`backupsHeld`), in `recoverIdentity`, so every way in does it: the key of before and its backup copy
  were replaced unopened, and saved credentials, workspaces and servers shut for good.
- **The request for a new settings key is kept with the revocation, and with a recovery before anything restarts**:
  a removal or recovery that stopped part-way never made it.
- **`vouch-answer.json` is deleted at sign-out.**

Joining and the server:

- **A joined device's proof is waited for before its link is tried**: a member that had not heard of it, and could
  not have made its link (0711), turned it away, and its proof was dropped as it came.
- **A place given by a link is kept until given**: a failure marked it done.
- **A server writes an account before answering a move asked again**: after a save that failed the repeat was
  answered from memory, the device let its identity key go, and a restart left only the recovery key.
- **Running a server** says to back up `accounts.json`, the accounts' key and `people.json`.

Comments that 1054 and 1056 made untrue are made true (`members.ts`, `continuity.ts`, `hellos.ts`, `keyRecords.ts`).

## Left, as fraud a fork answers

- **A recovered identity's old key can still state signing keys, and sign a handover.** Only someone holding the key
  of before the recovery can; no record tells them from an honest device left behind, and passing over the latter's
  work was tried and takes honest work away (eight tests of 1013 and 1039).
- **A sign-out's secret outranking a removal's**: moot since no removal makes a secret (1056).

## Not decided

- A recovery on a device that has not heard of a removal undoes the removal, and says nothing. Removing the device
  again now takes; whether the person recovering is asked first needs a place in the recovery's dialog.
  *Settled by [1061](1061-out-without-a-word-said.md): said in Your devices once the removal is heard.*
- A join refused after the welcome (a one-person link used on two devices) leaves its device neither in nor out,
  and told nothing. The smallest form: the device asks whether its own join is among the policy's clashes
  (`clashes.ts` has the words), shows the existing "out of the workspace" state and offers to join again by a new
  link (0883). *Done in [1061](1061-out-without-a-word-said.md).*

## Later

- A join waiting for its person's statement (`NOT_SAID_YET`) is kept in memory only, and a welcome to a device not
  joining is dropped with its word: a restart loses the join. Keep the link and the word beside `joinedLink`.
  *Done in [1064](1064-one-answer-each.md), for the join that waits; a welcome to a device not joining is still dropped.*
- The server sign-in and Kuraa Notes still offer a kept key from a device that knows it was removed; the Settings
  door and the CLI's recovery hold no backup key before the settings key is made anew.
  *Done in [1104](1104-small-open-items-the-host.md); not in the CLI's recovery, on a host on its own, which keeps no settings.*
- Other files a sign-out leaves (`move-in.json`, `moves-made.json`, `moved-without.json`, `settings-taken.json`,
  `backup-xwing.json`): read which hold secrets. *Done in [1104](1104-small-open-items-the-host.md): none does; the three still written are deleted too.*
- An appointment over a signed-out primary device is read by the records a device holds (`checkpoints.ts`): two
  devices holding different records can read it differently until they meet. *Known limit.*
- The architecture the third review asks for: facts the log rests on that only grow; one function for "was this
  ever this identity's key" (`keysEver` is used by the log; `handedBy`, `who.ts` and `workspaceSecret.ts` read
  narrower); one place for "which of my devices are out"; a journal for recovery and removal.
