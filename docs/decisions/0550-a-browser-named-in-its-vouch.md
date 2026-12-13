---
status: done
area: people
changes: [0454, 0533]
---
# 0550 · A browser named in its vouch, for every device of yours

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md).
<!-- /made -->

> Asked by the owner (2026-12-08), of Settings › You on their iPhone listing *A device of yours (de8e7645…)* beside
> *On kuraa.mateo.lol · browser on a server*, where their Mac listed nothing of the kind: *"Why is this 'a device of
> yours' just showing up on my phone and not my other devices"*. Offered: the browser's name and the server it signs in
> through put in what your identity signs for its key, so that every device knowing the key knows what it is; *"yes"*.

**Status: built.** It changes where [0454](0454-one-place-holds-your-identity.md)'s *a browser's present key named
among your devices* and [0533](0533-a-server-and-its-browsers-one-row.md)'s *which seat a browser signs in through*
are kept: in the key's vouch, signed by your identity, as well as in your settings (`keyNames`, `browserSeats`).

## Why

Each device lists your devices from what its own workspaces say. A computer or phone says its own name there, with
the key it signs with (`signs`). A browser on a server does not: no device signs with its present key, so its name
and seat were only what the device approving it wrote into your settings, or into that page's own storage where your
settings could not be written then. A device whose settings lacked them (not yet caught up, or never written) listed
the browser as a row of its own by its number, *A device of yours (…)*, and its server's row without it.

## What is decided

**Your identity says what the key is, with its vouch.** Approving a browser in Settings › You › Sign in on a server,
the app sends what it calls it (*Safari on macOS, on kuraa.mateo.lol*); the device holding your identity signs that
name and the seat's key (`kuraa-key-name`: key, identity, name, seat) beside the vouch for the browser's key. The
server keeps them with the sign-in waiting, hands them to the browser with the vouch, and the browser gives them back
with its own signature, as before; the seat says the vouch in each of its workspaces with them (`keyName`, `seat`,
`keyNameProof`, a vouch record's). A record whose name is not signed by the identity key the vouch names is refused,
as is a seat without a name. The browser does not sign the name: what it is called is your identity's word, not its.

**Every device reads it there.** A key no device signs with is named as its vouch says, and placed within the row of
the seat it names (`within`, in what the host says of your keys); your settings' `keyNames` and `browserSeats` are still
written, and read where a vouch says nothing.

**Browsers approved before.** Where your identity is kept, Settings › You names each browser it lists by a name from
your settings or this page alone and no vouch's: the vouch said again, as it was, with the name and the seat it is
shown within (`POST /api/person/keys/name`, in each workspace holding a vouch for the key by your identity's key now),
once each while it is open. A browser approved from another browser holding your identity is not named this way yet.

**Protocol 18.** An older device reads a vouch with a name as unreadable and drops it: it counts that browser as no
one's, and changes the seat makes by its key count nothing there until it is updated. It sees less, never more; no
later rules are needed, and `MIN_PROTOCOL` stays 15.
