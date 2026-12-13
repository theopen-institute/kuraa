---
status: done
area: people
changes: [0206]
---
# 0440 · Credentials on all your computers by default

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0665](0665-the-keys-small-fixes.md).
<!-- /made -->

> Asked by the owner (2026-12-06): *"The setting for personal GitHub backup should also automatically sync when you
> auto import a workspace from another device."* Then, of the way forward shown: *"Go ahead with 1–3, every travelling
> credential."*

**Status: decided by the owner; built.** Changes [0206](0206-credentials-and-the-version-timing.md) (choice B: a
credential shared only once you turn it on). `PROTOCOL` and the contracts are unchanged.

## What was there

Since [0422](0422-the-personal-backup-a-persons-feature.md) a personal backup's address is kept in your settings by the
workspace's own id, and a workspace copied from your list onto another computer of yours ([0376](0376-your-workspaces-on-all-your-computers.md))
takes that id. So the copy already knew its backup and made a remote for it as it opened.

What it did not have was the token. A site's token, like every credential, went to your other computers only where
you ticked **Use on all my computers** beside it, which was off. On the new computer each push to an https backup was
refused, unless that computer's own git sign-in happened to reach the site, and the backup said only *asks for a
sign-in*.

## Decided

1. **A credential that may travel goes to all your computers unless you say otherwise.** Given (or given anew) on a
   computer where your settings are kept, it is sealed into them for your own computers alone, as 0206 seals it; your
   other computers take it as their own. That holds for every credential whose component says it travels
   (`travels: true`): a backup's token, a reference library's key, a voice service's key, a feature's key. One whose
   component asks first (`'if-allowed'`, a tablet's pairing) stays off until you allow it; one that never travels
   never does.
2. **One switch per credential.** *Use on all my computers* (or, where its component asks first, *Allow this … pairing
   on all my computers*) says whether it goes. What you choose is remembered in your settings (`travel:<name>`, which
   0206 kept only for the pairings' allowing), so it holds for a key given later, on any of your computers: off, a new
   key stays where it was given; on again, it is sealed as it is. The pairing's two switches (allow, then share) become
   its one.
3. **Credentials given before this go too, once.** As a computer next opens a workspace, each credential it was given
   (not one taken from your settings) that may travel, and that your settings have never held, is sealed into them. One
   your settings held once and took out (switched off, or its key removed on another computer of yours) is not put back
   by itself: only a key given anew goes. Where two computers each hold one of their own, the first sealed is taken by
   the others, as when you turned sharing on before.
4. **One key, however many workspaces open at once.** A computer with no sealing key makes one, once (as before, never
   where your settings already hold what another computer sealed: Copy identity brings that one).
5. **A backup with no token says what to do.** A push or fetch a site refuses for want of a sign-in, where this computer
   has no token for it, says: give one here, or on the computer of yours that has one, leave its *Use on all my
   computers* on. As a token for a site arrives (given here or taken from your settings), each backup whose last sync
   failed is tried again at once, not at its next round.

## Why

- **The backup should just work on each of your computers**, as its address already does. The token is the other
  half of the same setting.
- **0206's caution was for the pairings**, whose services may count each computer as a device or refuse a pairing
  used on several: those still ask first. A token or key is the person's own and sealed for their own computers alone;
  a server keeping a copy of the settings cannot open it.
- **One switch is simpler than two**, and remembering it in the settings is what makes "off" mean off on every computer.

## Not decided here

- **Copying a workspace from its backup** when none of your computers holding it is online (0422's *Restoring a
  workspace from a backup*). Its own record. *Done in [0445](0445-a-workspace-copied-from-its-backup.md).*
