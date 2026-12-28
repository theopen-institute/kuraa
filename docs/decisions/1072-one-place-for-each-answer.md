---
status: done
area: people
changes: [0946, 0950, 0952, 0967, 1000]
---
# 1072 · One place for each answer in the policy and identity code

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1073](1073-an-old-recovery-key-read-for-good.md).
<!-- /made -->

**Status: done (2026-12-28).** The audit of 28 December ([1065](1065-let-in-before-leaving.md)) found the same work
written out in several places, some of the copies no longer alike, and transition code past its version. This is that
cleanup. It changes nothing in what a log means or in what is said between devices.

- **A workspace as handed on has one shape** (`peers/portable.ts`). What a copy is made by (its ID, secret, origin,
  genesis, branch and records) was declared nine times and checked by four functions that had begun to differ. It is now
  declared, checked and made there.
- **A new copy begins one way** (`peers/join.ts`, `newCopyAt`), joined by a link, copied from a device or from a backup:
  the empty folder, its repository, its git folder beside it, and the device's key.
- **The beginnings of a log are read in one module** (`peers/beginnings.ts`): the walk back from a genesis along what
  each goes on from, whether two are of one log, which are the workspace's other copy, and which no device goes on
  under. The walk was written out eight times.
- **A log is let go of by one function** (`Identity.forgetLog`), whether for another beginning or for none, so nothing
  new can be cleared in one case and left in the other.
- **"Which workspace is this, and is it held here?" is asked of the hub's `nodes`** (`ownId`, `held`). Six places
  worked it out, some from the open workspaces alone: one found at the meeting point after a recovery was offered again
  while the copy already here was closed.
- **Why changes to who is in a workspace are not settled is worked out once** (`unsettledOf`), and People and Health each
  say it in their own words. Health now says at once, as People did, that you have a primary device to choose.
- **The state of a genesis built whole from a policy** was used by tests alone, and is theirs now.

## Transitions dropped

Each was due by 0.38 ([0754](0754-transitions-marked-to-go.md)):

- **File names of before [0946](0946-file-names-in-the-titles-own-script.md)**: a file named `ete.md` for *Été* no longer
  counts as named for its title. It keeps its name when its title changes. In a folder linked with a tablet it is renamed
  at the next round.
- **Links of before [0967](0967-a-link-kept-by-the-computer-it-was-made-on.md)** that a computer has not kept in step since are kept in
  step only once linked there again.
- **The server's `--no-device-backups` and `--no-device-credentials`** ([0950](0950-who-uses-a-server-from-a-browser.md)) **and
  `--accounts-email-passkeys`** ([0952](0952-accounts-by-who-and-new-accounts.md)). A server whose service still gives one does not start on
  this version: take them out of its command line first. The act and the answer that apps of before 0952 used are gone too.
- **The compatibility check's reading of releases of before [1000](1000-what-the-review-of-21-december-found.md).**

A dispute between two owners in one log can come only of a handover made as an operation, before
[1052](1052-a-persons-devices-are-the-persons-to-say.md), so it is marked to go with the rest of that.

## Kept past their version

- **The pack logs** ([0757](0757-the-workspaces-own-history-sealed.md), [0868](0868-sealed-packs-on-refs-of-their-own.md)): 0868's step 7 takes them out.
- **The recovery key's form of before [0761](0761-a-recovery-key-of-fixed-length.md).** Dropped, a key written down then would
  recover nothing.

## Not decided

- Whether the recovery key's old form ever goes, and how anyone holding one would be told to save a new one first.
  *Settled by [1073](1073-an-old-recovery-key-read-for-good.md): it is read for good.*
