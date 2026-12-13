---
status: done
area: servers
---
# 0587 · A credential copied to a seat from your computers

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [0702](0702-one-holder-and-devices.md).
<!-- /made -->

Adds to [0583](0583-a-browser-opens-your-workspaces-itself.md) (a browser on a server opens your settings' sealed part
itself) and [0539](0539-a-browser-on-a-server-says-what-is-sealed.md) (a seat says what is sealed), for the credentials
a seat keeps of its own ([0382](0382-a-seat-keeps-its-persons-backup.md): a backup's token; [0385](0385-a-seat-keeps-its-persons-devices.md):
a tablet's pairing).

**Status: built.**

> Asked by the owner (2026-12-09), of 0583's *"add credentials on the seat itself (kept for that server only) for what
> you need there"*: *"Is it possible for a browser to request this from another device?"* Told yes, as a copy, with the
> exposure of typing it there; offered a *Copy from your computers* button. The owner: *"do 2 and then 3"*.

## Why

A seat keeps some credentials of its own, for what runs there: your backups' tokens, your tablets' pairings. Where your
computers already share one (0440), you had to find it and type it again in the browser. With 0583 the browser opens
your settings key, and with it what your computers share: it can hand the seat the one you ask for.

## Decided

In Settings, in a browser signed in to a server, a credential the seat keeps and does not yet hold, which your
computers share, shows **Copy from your computers** above the box to add one (*Your computers share one: copy it here
instead of adding it again.*). Pressed, it asks first:

> *Copy your … from your computers to this server? It is kept here for this server only, where whoever runs the server
> can read it, as one you add here is. Your computers keep theirs.*

Then the browser opens your settings key, with your passkey as 0583 does, asks the seat for that credential sealed
(`GET /hub/api/you/sealed?credential=<name>`: by its name only, never the others), opens it, and gives it to the seat
(`POST /api/credentials/copied { name, credential, account }`), which keeps it as one added there is.

- **A copy, kept for that server only.** Never put back in your settings from the seat; changed or removed on your
  computers, the seat's stays as it was, and is changed or removed there.
- **Not checked again.** What your computers share is what the feature's check made of it, not what was typed; your
  computers do not check one they take from each other either.
- **Only what a seat keeps.** A feature's key the seat does not keep (Header art's Unsplash key, 0539) stays unopened:
  the seat refuses it, and the button is not shown for it. A backup's token your computers share for a site the seat
  has none for is listed in the seat too, so it can be copied.
- **Only in a seat.** A computer refuses the route: your computers share theirs themselves.
- **Where nothing is sealed to this browser yet** (no computer of yours on since you signed in there), it says so, and
  adding one by hand stays.

## What the server learns

The credential copied, as it would by your typing it there: that is what keeping it on the seat means (0382, 0385). No
other credential: the seat gives the browser only the one asked for, sealed, and is given only that one, opened.

## Not decided

- Whether a server may use your shared credentials while you are signed in, without a copy kept (0583).

## Tests

`packages/host/test/broker-hooks.test.ts`: in a seat, one copied is kept as given and given to the feature's parts;
one the seat does not keep, or not shaped as your computers share it, refused; no seat, refused.
`packages/host/test/seat-yours.test.ts`: a token Ada's laptop shares is given her browser sealed, by its name only, and
opens there with her settings key.
