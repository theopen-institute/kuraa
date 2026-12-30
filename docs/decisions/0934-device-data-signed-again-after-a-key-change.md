---
status: done
area: sync
changes: [0319]
---
# 0934 · Device data signed again after a key change; the page's WebSocket closed on the phone

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1101](1101-a-connection-that-dies-without-a-word-on-the-phone.md).
<!-- /made -->

> Found in the sealed refs trial ([0868](0868-sealed-packs-on-refs-of-their-own.md)), 19 December 2026, in the phone's log.

## Device data signed again

A device's data on a shelf ([0319](0319-device-data.md)) is taken by the
others only as signed by the key that device signs with now. A component publishes again only when its files change.
So data published before a device's key changed (its identity recovered, its key made again) stayed signed by the old
key, and every other device refused it, for good: the Mac's code data in Field Notes, published on 4 December and signed
by the key revoked on the 14th, was refused by the iPhone every few minutes ("passed on code data of laptop not signed
by it; not taken").

**Decided:** as syncing starts, each shelf's own data signed by a key the device signs with no longer is published
again, its files as they were, signed by the key it signs with now (`DeviceData.resignNow`). The others take it as
they take any newer publish. *Built.*

## The page's WebSocket closed on the phone

On the phone's host (Bare), `ws`, which carries the page's WebSockets to its host (the changes feed, the rooms), threw
as a socket closed with nothing buffered: it asks the socket's `_readableState.length`, which Bare's sockets (streamx)
do not keep, so it read with nothing there and wrote the `null` it got. It threw before its receiver ended, so that
WebSocket never closed: three left half closed at each return from the background ("unexpected error: TypeError: Cannot
read properties of null (reading 'byteLength')").

**Decided:** `ws` patched (dev/patches) to write only what it read. *Built.* Dropped once `ws` or Bare's streams agree.
*Replaced in [1101](1101-a-connection-that-dies-without-a-word-on-the-phone.md): the patch did not reach the rooms' own copy of `ws`.*
