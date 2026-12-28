---
status: done
area: sync
---
# 0696 · A copied folder is not that device

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0738](0738-a-lost-identity-succeeded.md) and [1065](1065-the-state-folder-sorted.md).
<!-- /made -->

> Acts on what [0038](0038-equal-peers.md) left as a known limit (*Copies of a folder share a device key*), and
> re-argues [0576](0576-this-devices-keys-in-the-key-store.md)'s *Left in files* for the device key.

**Status: asked for by the owner (2026-12-12); step 1 built; step 2 built (the owner, 2026-12-13: *"Yes, move forward with this"*).** The owner asked what happens when a
folder that already has a `.git` folder, and Kuraa's settings, is opened as a workspace. Told that a copy of a synced
workspace is opened as the very device it was copied from, and asked *"What if I added a folder owned by somebody
else?"*, they said: *"build the guard, and also explore moving the device key out of the folder."*

## What was there

**Open a folder…** adds a folder that is already a git repository as it is. A workspace that syncs keeps, in its
repository:

- the workspace's id and secret, in git config (`kuraa.workspace`, `kuraa.secret`);
- **this device's key pair**, in `.git/kuraa/device.json`: who the device is to the others, the key its `signs` record
  is made by (which signing key its commits are signed with, and so whose device it is);
- its own log in the policy's base (`.git/kuraa/base/`, 0504: a writer its `signs` record names), the invite links it
  made and answers for, the link it joined by, and whom it held back (0670).

So a copy of the folder (a Finder duplicate, a zip sent to someone, a folder on a shared drive, a backup restored
elsewhere) carried that device with it, and was opened **as that device**:

- **Someone else's copy** (Ada sends her folder to Grace, who is not in the workspace): Grace's Kuraa connected as
  Ada's device, let in by the others, and was sent what Ada's device may read, changes after the copy included. It then
  said that the device signs with *Grace's* signing key, which, as the records are read (the latest `signs` counts),
  made it Grace's device to the others, and so, Grace being in no group, out: Ada's real device, the same key, with it. An honest mistake cut Ada off. Commits were never
  at risk: they are signed with the person's signing key, kept outside the folder (0035), which no copy carries.
- **Your own copy** on the same computer: the same workspace twice on one list, one device key in two places, each
  saying it is the same device; and what the hub does by workspace id (deleted on another computer of yours, 0545; your
  workspaces, 0376) reached both.
- **Your own copy** from another computer: one device key on two computers.

0038 said to use `kuraa-host fork` or to join again instead. The app said nothing.

## What is decided

### Step 1 (built): Open a folder… tells a copy apart, and opens it only as this computer's

Before a folder that is a git repository is added, the hub asks whether it is **a copy of another device's
workspace** (`copiedFolder.ts`): it syncs (`kuraa.workspace` and `kuraa.secret`), and either

- **the workspace is on this list already**, in another folder (`listed`); or
- its device has said which signing key it signs with (its latest `signs` record), and that is **not this computer's
  signing key** for its person. A signing key is kept beside its person's identity, on one computer, never in a
  workspace: what the copy says it signs with tells whose computer it came from.

A folder that does not sync, one whose device has said nothing yet (no other device knows it as anyone's), one that
signs with this computer's key, and one already on the list in that folder, open as before, without a question.

A copy is refused (409) with which kind it is, and the app asks:

| Kind | Asked | Opened, once the person agrees (`as`) |
|---|---|---|
| **yours**: a workspace this person is in (the copy's policy gives them a role) | *"Shared" was copied from "Ada's MacBook". Open it as this computer's own copy? It syncs with your other computers as a new one of them; the one it came from goes on as it was.* | `device`: a device of theirs anew in the same workspace. What was the copied device's alone (its key, its log in the base, its links, the link it joined by, whom it held back, the runs it waited on, its name) is let go of; the workspace's id, secret, genesis, records and history stay, as a copy from a backup is made (0445). Its person being in the workspace, the others let the new device in as they would any new device of theirs. |
| **theirs**: a workspace this person is not in | *"Shared" is a copy of Ada's workspace, which you are not in. Open it as a workspace of your own? Its files and history stay, but it won't sync with Ada. To work in theirs, ask for an invite link.* | `own`: a workspace of their own that syncs with no one. All the above let go of, and the workspace's too: its id, secret, genesis, records, devices (the `kuraa://` remotes) and who was out of it. The allowed signers stay, so the history's signatures still read as whose they were. Shared later, it is founded anew as any. |
| **listed**: the same workspace already on this list | *"Shared copy" is a copy of "Shared", already in your list. Open it as a separate workspace of your own? …* | `own`, as above. A second device of one workspace on one computer stays possible by an invite link (0138's *another copy here*), as before. |

`device` is refused for any but *yours*. Nothing is let go of until the person agrees; cancelled, the folder is left as
it was. The words are kept plain: no keys, secrets or devices' ids.

What step 1 does not reach:

- **The command line** (`kuraa-host --dir`, `kuraa-host` peer commands): it opens what it is told, as a developer's tool.
- **A folder replaced in place**: a copy put where a listed workspace's folder was is opened at start, as that entry,
  without being asked. Rare, and step 2 catches it.
- **A changed Kuraa, or the command line, used on purpose**: the copy's key is still in its files. Whoever holds a
  copy can connect as that device until its person removes it. Only step 2 takes the key out of the copy.

### Step 2 (built): the device key's secret half in the key store

Proposed first (below, as it was weighed), then built as *Built*, after it, says. Moving the whole of `.git/kuraa/` out of the folder was weighed and set aside:

- **No natural key to file it under.** By workspace id (as servers keep `devices/<workspace>.json`) two copies on one
  computer would be one device, which 0138 keeps apart. By the folder's path, a move in the Finder or a rename makes a
  new device, and Move out of the cloud (0103) would have to file it again.
- **Every opener would need a place for it.** The peer command line, `startHost`, the Bare host and the notes app build
  a workspace's identity from its folder alone.
- **The key is not alone.** The device's log in the base (`base/`) is bound to the key by a signed record; the links,
  the link joined by and whom it held back are the device's too. All of it would move.

Instead, as 0576 did for the signing keys (`storedPair`): **`device.json` keeps the public half and the name of an item
in the system's key store, which keeps the secret half**, named by its person's folder (`people/<folder>/device/<key>`,
0479), where the app has a key store and is not in development (0576's `deviceKeysInStore`). Then:

- A copy carries no device. Opened on another computer, or by another person on this one, its key is not in their store:
  it **is** a copy, told apart without reading records (and so also where the device had not said anything yet). Step
  1's question and its two ways to open it follow as they are, and `device` makes a new key in the store. The base's log
  goes with it, as in step 1.
- The same folder on the same computer (a Finder duplicate, a backup restored there) still finds its key: step 1's
  `listed` question covers the one case where that matters.
- Where there is no key store (the command line, servers, development), the file keeps the key as now. Servers already
  keep a copy of each device key outside the folder (`devices/<workspace>.json`), and could read it from there instead.

**Migration**: a key in a file is moved into the store the first time it is opened, keeping its public half, so no
device changes, as 0576 moved the signing keys. Only where step 1 finds the folder to be this computer's: a copy made
before the update is told apart as it is opened, never adopted.

**Open questions for step 2**: a locked or unavailable key store at start (0576's `KeyStoreUnavailable`: the workspace
waits, rather than making a new device); a phone's (the iPhone's Keychain, an Android keystore); whether the base's
corestore primary key should follow into the store too; and whether 0576's argument for leaving it ("the secret is in
git config anyway") still holds: the secret only lets someone find the workspace's devices, the key lets them in as one.

### Step 2, built (2026-12-13)

[0700](0700-a-workspaces-history-beside-its-folder.md) had meanwhile moved a workspace Kuraa makes out of its folder
(its git folder in `~/.kuraa/repositories`), so a copied *folder* no longer carries the key for those. What step 2 still
answers: a copy of `~/.kuraa` itself, or of the disk (a backup restored on another computer, Migration Assistant), and
a coder's repository opened as a workspace, its `.git` left in it. In both the key now stays with the computer.

- **Where**: `device.json` keeps the public half and `keyStore`, the item's name, `<person's prefix>device/<public key>`
  (`storedKeys.ts`, `deviceKeyPair`), as 0576 keeps the signing and box keys. The person is the one the workspace's
  host is opened for (`PeerNode`'s `personFile`, given to `Identity` and `WorkspaceConfig`); where none is given and
  the computer keeps several people, the file keeps the key, and their host moves it over as it reads it.
- **Moved over** as it is first read under the app, the same key, so no device changes. Not under an app (a server, the
  command line, `pnpm dev`, development): files, as before.
- **Never made anew**: a file naming an item this computer's store has not is refused (`KeyNotHere`), never a new key in
  its place, as the workspace's base and records are bound to it. A store that fails to answer (a phone locked since it
  started) is waited for (`KeyStoreUnavailable`), never taken as having none.
- **A copy told apart by its key**: Open a folder… (`copiedFolder`, `keptDeviceKey`) takes a device key whose item is
  not in this computer's store as another computer's whatever its device has said, and asks as step 1 does; one made
  a device of yours anew lets go of the file only, never an item it names (a duplicate made here names this folder's
  own). A listed workspace whose folder was replaced by such a copy fails to open, saying its key is another computer's.
- **Signing out with your keys deleted** (0402) takes each listed workspace's item out of the store too, the file left
  naming it, so the folder opened again is no longer this computer's device; a workspace merely taken off the list keeps
  its item (its folder may be opened again, as the same device).
- **Left open**: a workspace's item stays in the store after its workspace is taken off the list and its folder
  deleted (a few bytes, nothing a copy can use).

### Known limit, kept: the base's own keys stay in `base/`

The owner asked to move *"the base key into the Keychain too"*. It cannot be, with the libraries the base is made of,
and was weighed and kept as a limit (the owner, 2026-12-13: *"yes, record it in 0696"*):

- **What it is.** The base (0504) is the workspace's ordered record of who is in it and what each may do, one log per
  device, all put in one order. Its store (Corestore 7) keeps a **primary key**, a seed each device's log key is made
  from, and each log (Hypercore 11) keeps its own **secret key**, this device's writing key among them. Neither is the
  device key: they write to this device's log in the base on this computer, and do nothing else.
- **Why it stays.** Both are written into the store's own database (`setSeed`; each core's header), not a file beside
  it; Corestore takes a primary key given from outside but writes it there all the same, and refuses one that differs.
  No option keeps them out. Doing so would mean patching Hypercore and Corestore, at the heart of syncing on every
  platform, checked again at each of their updates: not done, as established libraries are kept as they are.
- **Who could use them.** Only someone with a copy of `~/.kuraa` or of the disk (a backup, a computer restored from one):
  a copied workspace folder carries no `.git` since 0700, and none of the base. And they must also be let in to the
  workspace, as a member's device or by a live invite link (the copy holds none: `links.json` keeps links' ids, not
  their secrets), as devices carry the base only over links let in (`baseKeeper.ts`, `carry`).
- **What they could do.** Add entries to their copy of this device's log and hand them on: Hypercore takes a log's
  entries from any peer that has them, signed by its key. Devices that take them see this device's log in two
  versions, and turn away its real later writes to the base (its policy changes) until that is put right; where the
  device is an indexer (an owner's device, usually), perhaps sway the order the base settles, not looked into further.
- **What they could not.** Make anything count: each entry is a record judged by its own signature, made by a device's
  or an identity's key the copy has not (the device key in the key store; the identity's on its holder). Nor connect as
  the device.
- **Weighed against the rest.** The same copy holds every workspace's whole history in plain text: reading is the larger
  exposure, and its answer is the copy's own: an encrypted disk (FileVault) and encrypted backups, and sealing what
  leaves the devices (0073). The worst left here is a member with a backup of yours disrupting your device's policy
  writes; no one is impersonated, nothing is taken over.

## Where

- `packages/host/src/storedKeys.ts`: `deviceKeyPair`, `keptDeviceKey`, `forgetDeviceKey`, `KeyNotHere`;
  `peers/config.ts`'s `deviceKey`; `hub.ts`'s `leave`. Tests: `packages/host/test/deviceKeysInStore.test.ts`.
- `packages/host/src/copiedFolder.ts`: `copiedFolder` (which kind of copy, if any) and `makeCopyOurs` (what is let go
  of for each).
- `packages/host/src/hub.ts`: `openFolder(path, init, as)`, `copyMadeOurs`; `hub-routes.ts`: the 409's `copied`.
- `packages/client/src/workspaceActions.ts`, `hubApi.ts`, `strings/workspaces.ts`: the question.
- `packages/host/test/copiedFolder.test.ts`: all three kinds, and a copy opened as a device anew syncing with the one
  it came from.
