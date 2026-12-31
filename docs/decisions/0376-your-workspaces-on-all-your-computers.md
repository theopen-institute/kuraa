---
status: done
area: sync
---
# 0376 · Your workspaces on all your computers

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0387](0387-welcome-offers-your-workspaces.md), [0442](0442-your-servers-take-your-new-workspaces.md), [0454](0454-one-place-holds-your-identity.md), [0464](0464-offered-from-devices-still-about.md), [0496](0496-yours-offered-by-name.md), [0500](0500-people-out-of-the-workspace-picker.md), [0534](0534-adding-a-workspace-says-how-it-goes.md), [0789](0789-one-of-your-workspaces-from-its-server.md), [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md), [0935](0935-settings-written-less-and-held-work-waits-for-nothing.md), [1029](1029-a-workspaces-new-secret-from-your-list.md), [1030](1030-a-claim-of-yours-stays-in-your-list.md), [1088](1088-settings-written-as-something-changes.md) and [1128](1128-a-server-joins-sealed-at-once-and-the-welcome-keeps-asking.md).
<!-- /made -->

**Status: built.** The owner: *"I'm a person with three different devices. I have several workspaces. If I
join or create a new workspace, I have to add it manually to every single device. I want devices to be
able to decide which workspaces they belong to, but is there a good way to simplify this joining process
across devices/servers? Is there a way to communicate which workspaces my personal identity is connected
to?"* Given a first proposal (servers added too; each computer choosing to offer, copy or ignore), they
narrowed it: *"Just workspaces, not servers, should follow a user with their user settings. Don't
automatically join, just give the list and make it easy to join when deciding to. Build it."*

## What was there

- **Being in a workspace is a person's, not a computer's.** A device is in where it signs with a key
  its person vouched for and the policy has that person in ([policy](../wiki/Policy-in-full.md), *Which devices
  are in*; [0072](0072-ranks-devices-and-changes-not-kept.md)). Each computer of yours has such a key
  ([0035](0035-identities-and-signing-keys.md)), so once you are in, another computer of yours needs no
  invite. It needs only to know the workspace and to reach a device to copy from.
- **Copying with no invite was built.** `copyFromDevice` (`peers/join.ts`, [0170](0170-signing-in-to-a-server-from-a-browser.md))
  makes a copy for another computer of a person already in, given the workspace's id, secret, genesis,
  branch and records, and a device of it to copy from. Seats use it, from their server's copy. Your
  settings' store uses it over the network, from another computer of yours ([0205](0205-your-settings-kept-in-step.md)).
- **But nothing told your other computers what you are in.** Each was joined by hand: an invite link made
  for yourself, or pairing words ([0171](0171-pairing-words.md)), once for each workspace and each
  computer.
- **Your settings' store** (0205) is a workspace with one member, you, kept in step among your computers,
  carried with your identity (the `kuraa-id:` line, and so pairing words), on no list of workspaces.

## Decided

### Your workspaces follow you in your settings' store

Each workspace you are in is listed in your store (`you.ts`, `yourWorkspaces.ts`):

| Setting | Holds (sealed) |
| --- | --- |
| `workspace:<id>` | what a copy is made by (the workspace's id, secret, genesis, branch, what it was forked from, its records) and its name; or null where you are out of it |
| `holder:<id>/<device key>` | the name of a computer of yours that holds it (by its device's key in that workspace); or null where it was taken off that computer |

Apart, each a setting of its own, so that two computers adding themselves at the same time both stay:
merged as every setting is, the later change winning (0205). Read apart from your settings, never given to
a page.

**Written by each computer for what it holds**, as a workspace opens there, as the store opens or changes,
and every five minutes (a new secret after a removal, [0068](0068-people-and-their-computers.md); a new
name; you taken out):

- a workspace that syncs and has you in it: its entry written where it differs (its records taken again
  only with the rest), and this computer as a holder;
- **Remove this device from this workspace…**: this computer taken off the entry, which stays;
- **you out of it** (you left, or were taken out: its policy no longer has you): the entry marked out,
  and this computer off it. Your other computers are out already, by the policy, and say so as before.

The list is only a pointer. Whether you are in is still the policy's to say: a computer that copies from
an entry for a workspace you have since left is simply not let in.

**The computers you have now** list what they hold the first time they run this Kuraa, so the list starts
full.

### Sealed with a key from your identity

The entries are sealed (AES-256-GCM, each bound to its setting's name, as 0206's credentials are) with a
key made from **your identity's secret key** (HKDF-SHA256, `kuraa-your-workspaces`, `seal/1`). Every
computer of yours holds that key, since it vouches for its own signing key with it; a seat and a server
hold none. So a copy of your store anywhere else (your personal backup, [0115](0115-a-personal-backup.md);
a server or seat holding it, 0205's part 3) cannot read which workspaces you are in, nor find their
devices by their secrets.

Not 0206's sealing key: that one is made the first time a credential is shared, so computers that never
shared one have none, or would each make their own and read none of the others' entries. This one is the
same on every computer of yours with nothing to carry. Your identity's key replaced (`kel.ts`, by its
recovery key): the entries sealed under the old one no longer open, and each computer that holds a
workspace seals its entry again within minutes.

### Offered, never copied unasked

The workspace menu lists, apart below your workspaces, each one you are in that **another computer of
yours holds and this one does not**: *Open “Grant” here… (on MacBook and iPhone)*. Chosen, it asks
first (*Copy “Grant” to this computer? It is copied from MacBook or iPhone, one of which must be on, and
syncs here from then on.*), then copies it and opens it. Nothing is copied without that.

- Only where workspaces may be added here (`canAdd`); the owner's alone (`GET /hub/api/yours`,
  `POST /hub/api/yours/<workspace id>`).
- A workspace taken off this computer is offered here again, since you are still in it. Taking it off is
  this computer's choice; whether it comes back is yours, each time you open the menu.
- One no computer of yours holds (taken off each) is not offered: there is no one to copy it from.
- The same on every kind of device, the phone as much as the desktop: no special cases.
- **Listed in Settings › You too** (the owner, 2026-12-05: *"add the list to Settings › You too"*), as
  *Your workspaces*: each with the devices that hold it and a **Copy here…** that closes Settings and asks
  and copies as the menu's item does (`YourWorkspacesSetting.vue`). Where none is offered, it says every one
  is here already; where the menu offers none (`canAdd`, or no settings of yours here), it is not shown. The
  welcome offers them as well ([0387](0387-welcome-offers-your-workspaces.md)).
- *Since [0461](0461-your-workspaces-say-how-far-heard.md):* offered also on the page with no workspace and in
  Add a workspace, and every list says under it how far this device has heard from your others.

### Copied from your own computers

**Open here** is `Hub.copyFrom` with the entry as its source, the device to copy from being one of **your
own computers** that hold it: `copyFromDevice` now takes others beside `from` (`also`), the first to let
this one in being copied from, the latest to have listed itself tried first. A computer of yours shows its
person's vouch in its hello, as always, and is sent what you read (`Policy.mayRead`).

A copy's first fetch is taken as it comes from the device it copies from (0170). Here that is your own
computer, which holds everything you read in any case: no stranger's device makes your first copy. One of
your computers that holds it must be on; a copy that reaches none says so after two minutes.

### New workspaces sync from the start

A workspace on one computer alone has no secret and does not sync (0048), so your other computers could
not copy it. **A workspace made where your settings are kept now syncs from the moment it is made** (as the
first invitation would have started it), and is listed at once. One made before this, never shared, is
listed once it syncs: once someone is invited to it. *Since [0588](0588-workspaces-made-before-0376-sync-too.md):*
one Kuraa made in its folder starts syncing as it opens, and is listed then.

### Not servers, and not in your identity

*Since [0442](0442-your-servers-take-your-new-workspaces.md):* a server paired with you (by the words
`kuraa-host server pair` shows) is listed in your store too, sealed as these entries are, and any computer of
yours hands it a workspace, ticked as one is made; it is still not one of your computers, and reads none of
your store.

- **Servers do not follow you.** A server in a workspace as itself (an always-on device with no person,
  [0099](0099-servers.md)) is not one of your computers, cannot read your store, and is added by the
  owner's invite link for a server, as before. Seats (a browser signed in to a server) copy each workspace
  of yours the server holds, as before (0170). *Since [0467](0467-a-seat-asks-your-computers-for-your-workspaces.md):*
  a seat cannot open this list, but asks your computers for it, as you confirm with your passkey, and copies one
  from them.
- **Not carried in your identity, nor shown to anyone.** 0205 weighed carrying settings with the identity
  and chose the store: an identity has no way of spreading by itself, and its key can change. Here there
  is one reason more: anyone shown your identity (each workspace you are in holds it) would learn which
  other workspaces you are in.

## What it changes for safety

- **Your identity's line is worth more.** It already carries the store's secret (0205) and 0206's sealing
  key. A computer that takes it now gets your workspaces as well, a step each. That is the purpose; it is
  also why pairing words stay short-lived and spent on a wrong guess (0171).
- **A lost computer.** **Lost or stolen…** revokes its key in every workspace and in your store, and each
  makes a new secret (0068). The entries it held carry the old secrets, which find nothing once the new
  ones are made. It held those workspaces itself in any case.
- **Nothing a workspace's policy decides changes.** No one new is let in, and what a device is sent is what
  it was. The list only spares typing.

## As built

- `you.ts`: `readWorkspaces`, `changeWorkspaces`, the two kinds of setting; `youStore.ts`: `workspaces()`,
  `changeWorkspaces()`, committed as *Change which workspaces your computers know of*.
- `yourWorkspaces.ts`: the key (`workspacesKey`); what to write for what is held (`noting`); what is
  offered (`offered`); what a copy is made by (`copySource`); `YourWorkspaces`, the hub's side (noting
  one at a time, a computer taken off, offered, the source).
- `hub.ts`: `heldHere` (each workspace that syncs, and whether its policy has you), noted as each opens,
  as the store changes, every five minutes; `remove` takes this computer off; `create` turns syncing on
  where your settings are kept; `offered`, `openYours`; the two routes.
- `peers/join.ts`: `copyFromDevice`'s `also`, a refusal from one of several leaving the others to try.
- The client: `HubApi.yours()`, `openYours()`; the workspace menu's items (`workspace-yours:<id>`); asked,
  copied, opened (`workspaceActions.ts`).
- The proof: `yourWorkspaces.test.ts` (entries sealed and offered; two computers adding themselves at once;
  taken off, marked out, sealed again under a new key; two hubs as two computers of one person, a
  workspace made on one offered on the other and copied there with no invite, taken off the first and
  offered back to it from the second), and `workspaceMenu.test.ts`.

## Not decided

- **Hiding one.** A workspace taken off this computer is offered again. If that proves a nuisance, a
  *Not on this computer* kept on the device can come.
  *Done in [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md).*
- **Records in the entry**: signed, every member's to hold, and growing with the workspace's membership.
  If a workspace's grow large, the entry can carry only its genesis and let the first copy fetch the rest
  from the device it copies from, once `copyFromDevice` can.
  *Settled by [1088](1088-settings-written-as-something-changes.md): without those that carry keys; the rest stay, as a backup holds none.*
- ~~**Workspaces made before this and never shared** are listed only once they sync.~~ Settled by
  [0588](0588-workspaces-made-before-0376-sync-too.md): those Kuraa made start syncing as they open.
