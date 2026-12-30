---
status: done
area: servers
changes: [0382]
---
# 0385 · A seat keeps its person's devices

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0427](0427-run-kits-kinds-become-brokers-points.md) and [0950](0950-who-uses-a-server-from-a-browser.md).
<!-- /made -->

> Settles what [0181](0181-devices.md) and [0206](0206-credentials-and-the-version-timing.md) said of seats
> ([0170](0170-signing-in-to-a-server-from-a-browser.md)), which the code had not done; widens
> [0382](0382-a-seat-keeps-its-persons-backup.md)'s *a seat keeps its backups' tokens alone* to its devices' pairings
> too. `PROTOCOL` is unchanged. The run and feature contracts are unchanged.

**Status: built.** Someone using Kuraa in a browser, signed in to a server, can pair their reMarkable in their seat
and use the Devices view there as on a computer of theirs: browse the tablet's library and open what is on it, send a
document to it, see the marks made on what was sent, bring a notebook in or link one. A user had said it did not seem
possible. It was not: asked *"Is it currently possible to view remarkable documents while logged in to a seat at the
browser?"*, and shown that it was not, the owner answered *"yes, write the record and build it"*.

## Why

The records already said a seat could. 0181: *"On a server seat the pairing is kept on the server, which can read it,
and the subpanel says so where it is made."* 0206: *"for someone who only uses a browser, credentials are the seat's
own."* But the same paragraph of 0181 kept pairing *"only where the host manages its person"*, and a seat's host does
not (0047: it is open to the network, through its server). So a seat's Devices view had no devices (the core's
`devices` service was given only where `managePerson`), and a pairing was refused (`keepsHere`). 0382 opened the door
for a seat's backup tokens alone.

A seat is *a computer of its person's on the server* (0174), and someone who only uses a browser has no other. A
reMarkable reached from there is reached with their own pairing, given by them, as on the desktop app.

## What is decided

- **Each seat may keep its person's devices** (`Seats` `devices`, on unless the server is started with
  `--no-seat-devices`; the devices are taken out of a seat's run components where it is off). Each of the seat's
  workspaces' hosts is given `seatDevices`, and with it the core's `devices` service.
- **The pairing is its own, in the seat's folder** (`seats/<id>/credentials/devices/<device>.json`, beside 0382's
  tokens), with what the device's component remembers beside it (`…/devices/cache/<device>/`) and what the Devices
  feature keeps for the person (`…/devices/<name>.json`, its `kept` files). Never with the server's own person's, nor
  another seat's. One place says where (`personFolderOf`): beside the person's key where the host manages its person,
  the seat's folder where a seat keeps its person's devices, none elsewhere.
- **The features' part for the person runs in the seat** (0298's person parts), for the person whose seat it is, by
  that folder: the Devices view's list of paired devices, a device's changes told to their pages. Their cache is the
  seat's too (`…/cache/features/<feature>/`), not the server's.
- **No reference library's key, and no voice's.** The seat's person parts are given the `devices` service alone: the
  Library's part and the tablet's marks written to Zotero (0251) have no libraries there, as before. Settings ›
  Components lists, in a seat, its devices and its backups' sites, nothing more.
- **Shared with no other computer of theirs** (0206): a seat keeps no sealed settings; *Use on all my computers* is not
  offered, and a pairing from their computers does not reach the seat. They pair the tablet in the seat, with a
  one-time code, as on a second computer.
- **Said where it is added.** Settings says, in a seat, that a credential is kept on the server and that whoever runs
  the server can read it (`onServer`, for 0382's tokens too, which were said to be kept *on this computer alone*).
- **Linked notebooks kept in step from the seat** (0191): one the person links from their seat is recorded in the
  seat's folder (the Devices feature's `kept` file) and kept in step there while the seat runs, as one linked on a
  computer of theirs is there. One linked from their computer stays that computer's to keep in step. The links'
  routes for keeping in step (`/api/outside-links/sync`, `take-over`) answer in the seat as on a computer.
- **Let go of as the seat stops** (`letGoOfDevices`, as its hub closes): its connections closed, nothing heard from the
  tablet while nobody uses the seat; opened again from what is kept when they next do.

## The cost

**The pairing sits on the server's disk**, beside the seat's signing key and its backup tokens. A reMarkable device
token does not expire and reaches everything on the tablet (0181). Whoever runs the server, or gets a copy of its
folder, can read the person's tablet with it until they remove Kuraa from the devices connected to their reMarkable
account. Said where it is added; the operator can turn it off for every seat.

## Bounds

- **A seat runs while it is used** (it stops 15 minutes after its last page closes, 0170). A linked notebook follows the
  tablet while the person is in the browser, and when their own computer, if they have one, runs.
- **Marks to Zotero stay a computer's** (0251's *Always on: a server* is still open): a seat has no reference
  libraries.
- **reMarkable counts the seat as one more device** of the account, as it does each computer paired.

## Not done here

- **A pairing shared from your computers into a seat.** It would need the seat to open sealed settings (0206), which a
  seat never may, even one that keeps your settings. *Decided against: a seat never opens sealed settings.*
- **Reference libraries in a seat.** The same shape would serve (a key kept in the seat's folder); left until asked.
  *Known limit.*
