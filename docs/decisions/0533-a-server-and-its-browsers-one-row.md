---
status: done
area: servers
changes: [0454]
---
# 0533 · A server and its browsers, one row among your devices

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [0702](0702-one-holder-and-devices.md). Changed by [0550](0550-a-browser-named-in-its-vouch.md).
<!-- /made -->

> Asked by the owner (2026-12-08), of Settings › You listing *On kuraa.mateo.lol · browser on a server · seen just now*
> and, beneath it, *Safari on macOS, on kuraa.mateo.lol* with nothing beside it: *"I logged in once on safari. I think it
> may have created two devices? One of them seems not active. If I remove either of them it logs me out of the
> browser"*. Offered: one row per server, its browsers within it, which server a browser signs in through kept as the
> app approves it; *"yes, do this"*.

**Status: built.** It changes how [0454](0454-one-place-holds-your-identity.md)'s *a browser's present key is shown
among your devices*: within its server's row, not a row of its own.

## Why

Signing in from a browser on a server makes two keys of yours, both vouched for by your identity: the seat's
([0170](0170-signing-in-to-a-server-from-a-browser.md)), which the server holds and signs your edits with, and the
browser's own present key ([0174](0174-keys-a-server-holds-change-no-one.md)), kept in the browser and unlocked by its
passkey, which signs only changes to a workspace itself. 0454 listed the second among your devices, by the browser's
name, beside the seat's row. So one sign-in looked like two devices; the browser's, signing nothing in the background,
was never *seen*, and looked dead; and removing either signed the browser out (the seat: every browser there; the
browser's key: that browser, its passkey dropped by the server, 0473 H3), which seemed to say the two were one thing.

## What changes

- **One row per server**: *On kuraa.mateo.lol · browser on a server · Safari on macOS · seen just now*. Its browsers
  are within it: one is named in the row's facts; several are listed beneath it, each with when it was last seen and a
  **Remove…** of its own, which signs that browser out alone. The row is seen when the seat or any of its browsers was.
- **Remove… on the server's row** removes the seat and every browser within it, the dialog naming them (*Safari on
  macOS signs in there, and is signed out with it*): the seat's key revoked first, then each browser's, so their
  passkeys and sessions go too, not only the place they signed in to.
- **Which server a browser signs in through** is kept as the app approves it: a setting of yours, `browserSeats` (the
  browser's present key, and the key of the seat it was approved into), beside 0454's `keyNames`, kept in the page's
  own storage where the host keeps no settings, as `keyNames` is. A browser approved before is placed by its name
  (*Safari on macOS, on kuraa.mateo.lol*) and the seat's (*On kuraa.mateo.lol*), where exactly one seat has that name.
- **A browser whose seat is not among your keys** (the seat not yet known to your workspaces, or two seats one name)
  stays a row of its own, as before.
- **Your identity › keys** still lists every key, one line each: that is where keys, not devices, are shown.

## Not changed

What is signed, vouched or revoked; the server's part; how a browser is approved (0170, 0454, 0473). A browser approved
from a device not keeping your identity (0473 W3) has no key of its own vouched by the identity, so it is not named, as
before.
