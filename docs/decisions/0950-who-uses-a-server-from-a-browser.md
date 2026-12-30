---
status: done
area: servers
changes: [0382, 0385, 0699, 0912, 0947]
---
# 0950 · Who uses a server from a browser, and its components set for them all

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0952](0952-accounts-by-who-and-new-accounts.md) and [1072](1072-one-place-for-each-answer.md).
<!-- /made -->

> Changes [0382](0382-a-seat-keeps-its-persons-backup.md) and [0385](0385-a-seat-keeps-its-persons-devices.md) (a switch
> of the server's for each: `--no-device-backups`, `--no-device-credentials`), [0699](0699-what-a-server-sets-for-its-people.md)
> (components set for the people with accounts alone), [0912](0912-a-browser-on-a-server-made-from-your-devices.md)
> (anyone in a workspace it holds may make it their device, with nothing to stop it) and the order of
> [0947](0947-a-servers-settings-saved-as-changed.md)'s cards.

**Status: asked for by the owner (2026-12-20)**, of the server's *Keep people's personal backups*: *"Why does this need
to be a setting? If anything, shouldn't it be a setting in the personal backups component? This seems like blurring
the boundaries between components and core"*, and: *"should there be a setting the entire feature, determining whether
people can use servers like they would a device at all?"* Then *"build and merge"*. Built.

## What it was

A server's settings had a card, *Server devices*, with two boxes of the core's, each one component by another name:
*Keep people's personal backups* loaded Personal backup on server devices, and *Keep people's credentials* loaded the
kinds of device (the reMarkable) and kept their pairings. Both came before a component was a person's to switch (0422)
and before a server set components for its people (0699). And nothing let its owner say who may use it as a device:
anyone in a workspace it held could make it one of theirs (0912), short of running it without a web side, which takes
its published pages, accounts and reports with it.

## Decision

- **Who can use it from a browser**, a setting of its own, in a card named **User Login**, below Accounts: **Anyone in
  its workspaces** (as before, the default), **Its owner and admins**, or **No one**. It is who may make it one of
  their devices from the app (0912) and sign in to that device; people with accounts are the Accounts card's, and
  always may. Narrowed, a device made before is not removed, keys, copies and all: its person is refused as they sign
  in (*This server's owner has turned off using it from a browser for you*), and can remove it from their devices. In
  effect once it restarts, as its other settings.
- **The two boxes go, and their flags.** Personal backup and the reMarkable are on every server device, as on a
  computer, each on or off as its person and the server's owner set it.
- **What a server sets for its people (0699) is for everyone using it**: every server device on it lays the server's
  sets over its person's settings, the server's word for a component over that of the server keeping their identity,
  and, where the person has an account, their own computers as before. On a server device it is the server's own word,
  not their app's. Its card, **For people using it**, is there wherever the server has a web side; its two limits only
  where accounts are on.
- **Carried**: a server whose settings kept a box off (`deviceBackups`, `deviceCredentials`, or `seatBackups`,
  `seatCredentials` from before 0713), or started with either flag, has that component set **Always off** for the
  people using it, where its owner set it no other way, and the box taken out of its settings, once, as it starts. A
  flag still given says it is gone (`TRANSITION(0950, until 0.38)`).
- **Its settings' order and words**: Owner and admins above Workspaces in the server's view; in its settings, Accounts
  above User Login; *Update itself* is **Update automatically**, *Take reports* is **Collect error logs and crash
  reports from users**, and the memory is **Memory for each person (MB)**.

What keeps a server safe running a person's backup or pairing stays the code's, not a setting: https addresses on the
internet alone, nothing on the server's own network, tokens in the person's own folder.

## Not decided

- **A flag for who can use it** (`--devices-for`), as its other settings have: for later, if an operator asks.
  *Known limit.*
