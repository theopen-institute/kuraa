---
status: done
area: people
changes: [0479]
---
# 0719 · A person made with their file: one class for a person's keys, handed down

> Changes [0479](0479-several-people-signed-in-at-once.md), whose hub acted on its person through `personAt(file)`, its
> hosts through `personFileOf`, and its peers through `PeerOptions.personFile`, each falling back on the one person
> this computer keeps where none was given.

**Status: item 4.6 of the identity review after 0708 (2026-12-13), "a person class with its file required, duplicates
merged". A simplification: nothing a person sees changes, but one thing below (Why). Built, all five steps; what is
left is under Later.**

## What was there

A person on a device (their identity, its recovery key, the device's signing and box keys, its vouch, the keys they
revoked: all kept beside their identity's file, `person.json`, in their folder, 0705) was reached in several ways, the
file optional in most:

- `personAt(file)`, an object of person.ts's and holder.ts's acts bound to the file, made by the hub; and again on
  every identity route by http.ts (`personKeys`), from `personFileOf(host)`, `HostOptions.personFile ?? personFile()`.
- The peer layer took `personFile?` in `PeerOptions`, `NodeOptions`, `MemberOptions`, `JoinOptions` and `CopyOptions`,
  and fell back on `personFile()` in `Self`, `Members` and `WorkspaceConfig`; with a person given in memory and no
  file, `Self` left the device's box key out of its statement.
- Whom a device is for (a person in memory, or none on a server; a server device's vouch, signing key and revoked
  keys; the computer it is on) was copied field by field, each with its own `undefined` test, wherever a node is made:
  the host's peers, its going on in a workspace founded again, the hub's join and copy, your settings' copy, and the
  two in join.ts.
- About 55 functions (person.ts, holder.ts, revoked.ts, boxKey.ts, settingsRing.ts, settingsSigned.ts,
  settingsTaken.ts) default their file to `personFile()`, the process's one person.

During 0712 this bit: the tests' devices, given their person in memory without a file, had no box key, were never
stated, and silently counted for nothing until every test was given `deviceFileFor(dir)`.

## What is decided

1. **`PersonKeys`, made with the person's file, which it cannot be made without** (person.ts): `file`, `dir`, and the
   acts on their keys bound to it (in place of `personAt`). Made once where a person's process starts (the hub, from
   `HubOptions.personFile`; the notes app; the command line), and handed down: the hub to each of its hosts
   (`HostOptions.keys`), your settings' keeper, your workspaces and your servers; a host to its peers (`SyncHost.keys`).
   Only the entrances fall back on the one person this process keeps (`personFile()`): a host given none (read as it
   is asked, as `personFileOf` read it, so a test that sets `KURAA_PERSON` as it goes is followed), the notes app's host
   given none, and the package's own `joinWorkspace` and `copyFromDevice`, for a caller that names no one.
2. **The peer layer always has it** (`NodeOptions.keys`, `JoinOptions.keys`, `CopyOptions.keys`): `personFile?` gone
   from every option, and with it the fallbacks to `personFile()` and the statement without a box key.
3. **Whom a device is for, one bundle** (`DeviceFor`, `deviceFor`, person.ts): the keys, and what is given in place of
   reading them, carried alike by every way a node is made; `NodeOptions`, `JoinOptions` and `CopyOptions` extend it.
   The person it is for read in one place (`personOf`), where the hub (twice) and your settings' keeper wrote it out.

### Why one thing changes

A device given its person in memory and no file used to state itself without a box key. The notes app (host-bare's
notes.ts) and the phone's Bare host (main.ts) give theirs so: their statements now name their box key, as every
other device's do, so they count after a fresh start (0712) and can be sealed to. In the tests, devices given their
person in memory are stated now, so their person's devices make the fresh start (0712), after which a device vouched
for without a box key counts for nothing: the tests' server devices are stated as a server states one, and the
tests' desktops are given keys of their own beside their person's file (as `deviceFileFor` gave the peers' tests),
not the box key of the tests' shared `KURAA_PERSON` folder.

## Steps

1. **`PersonKeys` in place of `personAt`**, the hub making it. *Built.*
2. **A host made with its person's keys** (`HostOptions.keys`, the hub's; `personFileOf` gone), and your settings'
   keeper with the hub's. *Built.*
3. **The peer layer given them, always** (`SyncHost.keys`, `NodeOptions.keys`, joins and copies), `PeerOptions.personFile`
   and the fallbacks gone. *Built.*
4. **`DeviceFor`**, in place of its fields copied one by one in seven places. *Built.*
5. **Your workspaces and servers given the hub's keys** (`personFile?` gone from their options), and `personOf`.
   *Built.*

## Later

- **The free functions' default** (`file = personFile()`, about 55 of them): the command line and some 240 calls in
  the tests rely on it, and `SettingsKeys`' `person?`, whose tests switch `KURAA_PERSON` between two computers as they
  go. Each to take its file, or to be reached only through `PersonKeys`.
- **The files beside a person's, one list**: `signingFile`, `revokedFile`, `vouchedFile`, `recoveryFile`, `boxFile`,
  `sealKeyFile`, `anewFile`, `signedFile`, `takenFile`, `movesMadeFile`, `movedWithoutFile`, `moveInPendingFile`,
  `youDir` and `KEY_FILES` each say `join(dirname(person), '<name>')` in a module of its own: `PersonKeys`' paths.
- **A server device's hub has no person's file of its own**: it is given its signing key, vouch and revoked keys apart
  (`signing`, `vouched`, `revokedFile`), and its `personFile` falls back on the server process's, so its keys, its
  repositories (`defaultRepositories`) and its box key are read from the server's own folder. A `PersonKeys` at the
  server device's folder (its `vouch.json` named apart from a computer's `vouched.json`) would carry them.
  *Done in [0781](0781-a-server-devices-own-keys.md).*
- **What tests give in memory** (`person`, `signing`): `Self` and `Members` still branch on a person given
  (`followLog`, `ownVouchFound`, adopting a log, `revokeOwn`); tests could give a `PersonKeys` whose file holds them.
- **The person as a device reads it**: `personOf` for the hub and your settings; `Self.person()` (cached by the file's
  time) and the hub's `copyMadeOurs` (a vouch in its place) still their own.
- **The server's side** (`Accounts`, `ServerDevices`): files of their own, named by hand.
- **http.ts' `personKeys`** spreads person.ts, holder.ts and the host's `PersonKeys` into one object; the routes could
  take the class and the modules apart.
