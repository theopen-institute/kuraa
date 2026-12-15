---
status: in progress
area: people
changes: [0778, 0806, 0819]
---
# 0821 · Your servers carry your settings, sealed

**Status: decided by the owner (2026-12-15); steps 1 to 3 built, step 4 not working yet.** Told that after every computer is lost, settings come back only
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
   workspace's meeting place with it too (0819). Its server device of yours, where there is one, is asked only where it
   carries none.
4. **A recovery copies it from the server** (`youJoin`), as any computer of yours copies it, and opens it with the
   backup key it holds for the half hour after (0806 step 3).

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
4. **What is in it opened on the recovered computer.** *Not working yet.* The copy arrives, and the backup key opens
   its everyone-space (*1 open here with your backup key*), but none of the lost computer's settings is brought in. Not
   yet known why. One suspect: a reader takes a pack log only where its signing key is a reader's now
   (`SealedPacks.take`, `readLog`), and a recovery on a blank computer cuts every lost device's key. 0806 step 5 lets a
   reader take *key records* a key made while it was a reader's; nothing does so for pack logs. If that is it, sealed
   workspaces recovered from a carrier alone come back empty as well, which no test tries yet (the recovery tests copy
   unsealed workspaces, or plain git from a member). Keeping the laptop's key in the recovery did not settle it: the key
   given was not kept, so it is still open.

## Not decided

- Whether a reader takes a pack log made by a key a recovery cut, as far as a carrier holds it (as 0806 step 5 does for
  key records), should step 4's cause be that: what a lost device wrote while it was yours, and nothing after.

- Whether a server's list shows a settings' store as whose settings it is, rather than as a workspace of no name.
- A server unpaired keeps carrying your settings, sealed, until you take it out of the store (no way in the app yet).
