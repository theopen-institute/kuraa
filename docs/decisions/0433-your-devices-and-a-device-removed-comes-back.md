---
status: done
area: people
changes: [0035, 0064, 0111, 0138, 0402]
---
# 0433 · Your devices and keys made clear, and a device removed comes back

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0435](0435-one-add-a-device.md), [0454](0454-one-place-holds-your-identity.md), [0767](0767-your-devices-each-a-view.md), [0916](0916-the-removal-carries-the-secret.md), [1004](1004-a-device-listed-once-and-told-it-was-removed.md), [1005](1005-unsent-work-put-back-by-a-device-signed-in-again.md), [1025](1025-settings-met-again-and-where-each-workspace-is.md), [1029](1029-a-workspaces-new-secret-from-your-list.md), [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md) and [1095](1095-a-device-removed-where-it-can-be.md).
<!-- /made -->

> Asked by the owner (2026-12-06), after a user's feedback: *"I messed everything up by revoking my access from my
> device. Now, I have to go through every workspace on my other device, and delete it and re-add it. I can't just
> sign back in."* The owner: *"I would like to make it harder to do something annoying."* Changes
> [0035](0035-identities-and-signing-keys.md) (revoking a key), [0064](0064-four-kinds-of-settings.md) (Settings › You),
> [0111](0111-people-first.md) and [0138](0138-a-blocked-computer-starts-afresh.md) (**Block…** beside your own
> computer), and [0402](0402-signing-out-of-a-device.md) (signing in again after *Delete my keys*).

**Status: decided by the owner (2026-12-06), from the review below; built** (see *As built*). First built as a
section of its own, *Account*, with the host's address moved to *This device*; the owner, trying it: *"I don't like
the extra sections. This content should go back where it was. All I wanted was cleaner key management."* So the keys
stay in Settings › You, where they were, made clear there, and nothing else moves.

## What was there

Settings › You held, from the top: your name, email and colour, and this device's name; language; theme and style;
smart punctuation; workspace keys; your workspaces on your other devices; *Signed in as …* with the recovery key's
reminder; three subpanels, **Sign in from another device**, **Sign in on a server** and **Account recovery**;
**Sign out…**; a browser seat's sign-in; and the host's address and access code where the shell runs no host.

What went wrong, most harmful first:

1. **The most permanent action had no guard.** *Sign in from another device* held *Your computers*: keys as
   `a1b2c3d4…`, no names, each with **Revoke**. One click revoked that device's key in every workspace. Nothing asked
   first, and what it did was said only after. Two computers of yours were told apart by their keys' first digits.
2. **A subpanel named for adding held removing.** *Sign in from another device* held four things: your identity sent
   to another device, one taken from another, the list with Revoke, and the keys themselves.
3. **Signing in here replaced who you are, unasked.** Pasting an identity replaced the one here ("It replaces the one
   made here"), even where the one here had signed work.
4. **One act, three names, two places, two guards.** *Revoke* (no question), **Block…** beside your own computer in a
   workspace's People (asked, and it revokes the key everywhere), and the revocation inside *Delete my keys*.
   "Computer" and "device" were both used for the same thing.
5. **Recovery, an emergency, sat with the routine.** *Account recovery* held saving the key (routine) beside
   recovering (the old key no one's, a new recovery key, every device signed in again), and said what it costs only
   after.

And a device whose key was revoked could not come back. Signing in again on it with the same identity changed nothing
(`importPerson`: the identity is already here), so it kept its revoked key. Its copies took themselves out
(`PeerNode.start`), and every other device refused it before its hello (`refuse`), so even a new key could not have
shown itself. The only ways left were **Start afresh…** (a workspace of its own) or deleting each copy and joining
again by a new invite link: what the user was doing.

## Decided

### Your keys in Settings › You, where they were

Settings › You keeps what it had, in the same order. Its part about you on this computer, which held *Signed in as …*
and the three subpanels, now holds, in the order people come to it:

- **The line at the top:** *Signed in as Ada on Ada's MacBook*, and the recovery key's state: *not saved* with
  **Save it…**, or *saved elsewhere*.
- **Your devices**, by name (0332's names, as your workspaces know them), this device first and marked, each with its
  kind where known (a server seat, held: *browser on a server*) and when it was last seen. Each other device has
  **Remove…**. No key is shown outside *Keys*. This device's name is still changed under your name.
- **Add a device…**: your identity copied, or shown as words (0171), for the other device. **Approve a browser…**:
  0170's sign-in on a server, renamed.
- **Sign out of this device…** (0402, unchanged).
- **Lost a device, or someone has your identity?**, folded: what recovering costs said first, then the recovery key
  pasted. Recovering is the answer for a device that may be in someone else's hands: it holds your identity, so only a
  new identity key shuts it out.
- **Sign in here as you from another device**, folded beside it: only for a device whose identity was made here and
  has signed nothing yet, as on a first run (0386). Anywhere else, where it would replace an identity that has signed
  work, it says so and asks once more before replacing it. The usual way to be someone else here is *Sign out*, then
  *Who is using Kuraa?*.
- **Keys**, folded: the keys themselves, as before.


### One act: Remove device

**Remove…** beside one of your devices, in Settings › You, and beside your own device in a workspace's People (where
**Block…** stays for others' devices, an admin's), opens one dialog:

- It names the device, its kind and when it was last seen: *Remove Ada's iPhone (last seen 2 minutes ago)?* It says
  what follows: the device stops syncing all your workspaces, what it signs from now on is not yours, it keeps the
  copies it has, and it can come back by signing in again on it, with the words another device of yours shows or your
  recovery key.
- **Seen in the last hour**, it asks plainly whether it is really gone: *It was in use a few minutes ago.*
- **It may be in someone else's hands**, a box, off: ticked, each workspace it is in gets a new secret (0050), so it
  can no longer find the others, and it comes back only by joining each workspace again. The dialog then points to
  recovering your identity, since the device holds it.
- The button says the device's name: **Remove Ada's iPhone**. This device is never offered: *Sign out…* is for this
  one.

*Revoke* and *Block…* for your own device are gone from the interface; the host's routes stay as they were, with the
box's new secret beside revoking.

### A device removed comes back

On a device whose key your identity revoked (as a workspace's records say: `w.cut` holds its key), each copy says so
in place of *ask for a new invite link*: *This device was removed from your workspaces. Sign in again to use them
here.* **Sign in again** asks for the words your other device shows, your identity's line, or your recovery key, and
only yours. Then:

- a new signing key for this device, vouched for by your identity; the old one's revocation kept and still said;
- each workspace's copy starts syncing again: its device's new key shown in its hello, and taken by the other devices
  where the device was out only because its key was revoked by its own person (not dropped in the workspace, its
  person not taken out, and it knows the workspace's secret). Their records then say it is in, as for any device of a
  person in the workspace.

A device removed with *It may be in someone else's hands* does not know the workspaces' new secrets, and joins each
again: that was asked for. A device removed by a workspace's **Block…** before this record joins again too, as
**Block…** said it would.

Proof is asked although the device holds your identity: it is the act someone using the device must take
deliberately, and a person who removed a device they gave away does not want whoever has it now back in by a click.
Against someone who can read the files, only recovering helps, and the dialog says so.

## As built

- **The page.** `YourKeys.vue` in Settings › You, in `PersonKey.vue`'s place (gone), its subpanels hiding the rest of
  You as before (`sub`). Settings' sections and everything else in You are as they were; `DeviceNameField` tells You's
  keys this device's name, for the top line.
- **Removing.** `RemoveDeviceDialog.vue`, from Settings › You (`POST /api/person/revoke` `{ key, elsewhere }`) and from your own
  computer in a workspace's People (`DELETE /api/peers/devices/:key` with `{ secret }`: `false` revokes without a new
  secret, `true` makes new secrets here and in every other workspace it is in). For others' devices **Block…** is as
  it was. Its warning within the hour by `seen`, the latest any workspace saw a device signing with that key.
- **What You's keys read.** `GET /api/person`'s `keys` each with `names`, `held` and `seen` (`HostOptions.keysSeen` on a
  hub, from every workspace and your settings' store), and `removed`: this device's key revoked by its identity (as
  `revoked.json` or any workspace's records say). This device's own key is listed even when revoked, so its row stays.
- **Signing in again.** `POST /api/person/again` `{ line }` (the words, the identity's line, or the recovery key; only
  this identity's, 409 where this device is not removed): a newer identity log taken, the old key's revocation kept in
  `revoked.json`, a new signing key, then every workspace's syncing started again (`Host.comeBack()`, the hub's
  `comeBack` for every workspace and your settings' store, so it works with none open).
- **Taken back.** `devicesFrom` (`who.ts`) also says which devices are out only because their own person revoked their
  key (or left it behind when recovering) and that person is still in: `Identity.mayComeBack()`. The node does not
  refuse those at the firewall (lifting Hyperswarm's ban), hears out their hello, waits for their proof even where they
  show the link they joined by long ago, and takes from it only their new key, its vouch and their person's log
  (`proven`, still only from a device that knows the secret). One whose proof shows no new key is sent the records that
  say it was revoked, and told it was removed. A device let in by a link in the last ten minutes is no longer let in by
  that link once removed. A copy's status says `mayComeBack`, and People says *Sign in again…*, opening Settings › You.
- **Tests.** `peers-review.test.ts` (only a device its own person removed may come back; one dropped, or whose person
  is out, stays out), `peers.test.ts` (on real nodes: a phone removed, re-keyed and taken back, a document made on it
  reaching the laptop; not taken back after a new secret), `host.test.ts` (the person's routes: the new fields, signing
  in again by the identity's line and by the recovery key, refused for another's), and the browser spec that reaches
  your keys (`dev`).
- **Not tried end to end:** `Host.comeBack()` through a hub's `/api/person/again` (the network tests start the phone's
  host again with its new key, as they give hosts their keys), and the desktop app. A removed device's last-seen time
  is not kept (removed devices' hints are let go of), so its row shows none.
