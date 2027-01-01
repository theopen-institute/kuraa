---
status: done
area: people
changes: [0072, 0778, 0806, 0828]
---
# 0830 · Your servers carry your settings, sealed

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0859](0859-a-rotated-key-packs-in-a-new-log.md), [0863](0863-a-recovered-copy-waits-for-the-spaces-you-read.md), [0963](0963-a-server-removed-stops-keeping-your-settings.md) and [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md).
<!-- /made -->

**Status: decided by the owner (2026-12-15); built.** Told that after every computer is lost, settings come back only
from a server device of yours (0806 step 3), which runs only while opened with your passkey, the owner asked: *"Also
fix the meeting place bug and make servers able to carry sealed settings workspaces."*

## Why

Your settings' store is a workspace of your own (0205): your preferences, your servers, and, sealed with the settings
key (0206), your credentials. 0778 sealed every workspace but left this one unsealed (*Not decided*: it has one reader,
and no Permissions to seal it from). So only a device of yours could keep it. On a server, that is a server device of
yours (0384), which reads only while you are there (0073 step 4b). A recovery with nothing but your recovery key found
your workspaces on your servers, sealed or not, but your settings only where a server device of yours kept a copy, and
copied them only while it ran. Without your passkey, your workspaces came back and your settings did not.

A sealed workspace needs no reader to be carried: a server carries it whole, reading none of it (0757), and its keys
are sealed to its readers' devices and backup keys, X-Wing where named (0755). Sealed, your settings can be carried
like any workspace by every server you pair, and opened by your recovery key alone.

## Decided

1. **Your settings' store is sealed**, as every workspace is: founded so, and one founded before this sealed by a
   computer of yours as it opens (a carry, `settings-sealed`, until the unsealed way goes at 0.33). You are its one
   reader. Its keys are sealed to your devices and your backup key, so your recovery key opens it, as it opens your
   sealed spaces. The settings key stays as it is inside it (0206, 0806 step 1): your credentials are sealed twice.
2. **Each server of yours carries it**, as a server of a workspace: one where you have a role (0451), or that keeps the
   workspaces you own (0697). Handed by an invite link for a server to it, as a workspace is (0442), in a request of its
   own (`keep-settings`), so that an older server refuses it rather than take it as a workspace. As a server is paired,
   a minute after your settings open, and hourly where one does not carry it yet. A server that refuses is not asked
   again until the computer starts again.
3. **The server keeps it apart as yours** (`settings-kept.json`: your identity, the store's ID, your name). At the
   meeting point it gives it back as your settings (`Met.you`), from its own device in it, and never among your
   workspaces; it waits at your backup key's topic for it, as it does for its owner and admins, and answers at a
   workspace's meeting place with it too (0828). Its server device of yours, where there is one, is asked only where it
   carries none.
4. **A recovery copies it from the server** (`youJoin`), as any computer of yours copies it, and opens it with the
   backup key it holds for the half hour after (0806 step 3).
5. **What a device a recovery let go of wrote while it was yours is taken, as far as a carrier holds it.** Asked
   whether a recovered computer should take it, as 0806 step 5 takes the key records such a device made, the owner said
   *"Yes, confirm the cause and fix it that way."* A recovery on a computer with nothing of yours lets go of every device
   that wrote your settings, and of every device that wrote a sealed workspace you alone were in; what they wrote
   reaches it only from a carrier. So:
   - A reader takes a pack log signed by a key that was a reader's and was revoked or left behind since, while its
     person still reads the space, and brings in what it holds (`SealedPacks.signerReads`, `Bringing.bringSealedNow`);
     a carrier still keeps only what a reader's key signs now.
   - A device so let go of is never waited for to merge (it merges nothing more): its work is merged here.
   - A key left behind by a recovery and not revoked yet is its person's past word, all of it, until a device of
     theirs says its cutoff (`cutKeysOf`): its commits were no one's until then, and refused.
   - A copy of a sealed workspace from a carrier alone, which starts with none of its history, says its revocations
     only once what it brings in from the sealed packs has gone quiet for 20 seconds, or ten minutes have passed
     (`awaitHistory`): their cutoff is what the carrier held, not the empty copy, which voided all the key ever did, nor
     the first part of a log read (a log is read as its blocks arrive, and the first part brought in alone cut the
     rest).
   - Your settings signed by a key the recovery let go of, or that your workspaces here know was yours and is cut, are
     taken and signed again by the computer the recovery was made on, while it holds your backup key after it (the
     half hour of 0806 step 3; `Judge.leftBehind`). Elsewhere such settings are taken only where kept before (0673).

## What the people involved see

- **You**: nothing new to do. Your settings come back with your workspaces after a recovery from your recovery key
  alone, from any server you paired, whether or not you open it with your passkey.
- **A server's owner**: one more workspace in its list for each person whose settings it carries (`kuraa server list`),
  sealed: the server knows whose it is and how large, never what is in it.

## Steps

1. **The store sealed**: founded sealed (`YouStore`, no `unsealed`), and `carries/settings-sealed.ts`. *Built.*
2. **Handed to your servers**: `keep-settings` (serverAdd.ts), `YourServers.keepSettings`, the hub's `settingsFor`, run
   as a server is paired, a minute after your settings open and hourly. *Built.*
3. **Kept apart on the server and given back at the meeting point**: `paired.ts`, `settingsKept.ts`, `meeting.ts`
   there. *Built*, tried end to end (your-servers.test.ts): paired, the store handed and carried with its pack log and
   keys whole, every computer lost, found by the recovery key alone (`settings: true`, no workspace), recovered, and
   the same store copied from the server.
4. **What is in it opened on the recovered computer**, as decided in 5. *Built*: the same test ends with the setting
   the lost laptop made shown on the new computer; and a sealed workspace recovered from a server alone comes back with
   what the lost laptop wrote in it (recoveryKeyDoor.test.ts). The cause was as suspected, and four more behind it:
   the pack logs refused (their key cut), the lost device waited for to merge, its commits refused as no one's, and the
   copy's revocation cutting them before they came; then the settings judge refused what the cut key signed.

## Not decided

- Whether a server's list shows a settings' store as whose settings it is, rather than as a workspace of no name.
  *Done in [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md).*
- A server unpaired keeps carrying your settings, sealed, until you take it out of the store (no way in the app yet). *Done in [0963](0963-a-server-removed-stops-keeping-your-settings.md).*
