---
status: done
area: servers
changes: [0103]
---
# 0509 · The hub's workspaces answered in its own process

Builds what [0497](0497-libraries-review-2026-12-08.md) weighed and left for later ("The hub's workspaces answered in
its own process, not passed to their ports"). Changes [0103](0103-workspaces-out-of-cloud-folders.md)'s
waiting only in how what waits is handed on.

**Status: built.**

## What it is

The hub ran each workspace's host in its own process, and yet each listened on a loopback port of its own: the hub
passed every request under `/w/<id>/` to it by a second HTTP request, and every WebSocket by a TCP tunnel that wrote the
upgrade out again. Now the hub hands the very request and answer, and the upgrade's socket, to the workspace's host,
its `/w/<id>` taken off the address. A host the hub keeps listens on no port:

- `HostOptions.listens: false` (the hub's workspaces, and the store of your settings, which nothing reached over
  HTTP either). `startHost` then gives a `KeptHost`, with no `url`; `Host.address` is null.
- `Host.answer(req, res)` and `Host.take(req, socket, head)`, given to the session's relay: `Relay.answer` calls
  Hocuspocus's request handler, `Relay.take` gives the upgrade to the `upgrade` listener on Hocuspocus's server, the
  one a request to its port reaches. Hocuspocus's WebSockets are ws's with no server of their own (crossws's node
  adapter: `noServer`), so nothing there needs a server that listens; its `address` falls back to its settings and is
  read only by its start screen and `listen`, which a kept host never calls.
- What a client gone, or an answer cut off, did through the proxy (0136: a clone cancelled stops git's http-backend), a
  host now hears for itself: it has the client's own request and answer.
- Standalone hosts (`kuraa-host` on one folder, the host under Bare's `main.ts`, the tests'), hubs, servers and seats
  listen as before. A seat is reached by the server through its hub's port (http-proxy-3, 0497); its workspaces, like
  any hub's, have none.

Fewer sockets and copies on a phone, and one port per hub, not one per workspace more.

## The three open questions of 0497

1. **A workspace still opening (0103) holds its request's body on Bare.** As before, the body is read while the
   workspace opens: under Bare (bare-http1) a request whose body has ended with no one reading it ends and closes, and
   whoever reads it after never hears it end, which is what hung under the proxy (0275). Once the workspace has
   opened, its host is handed a request made again of what was read (`heldRequest`: a `Readable.from` of the body, with
   the request's method, address, headers and socket), which it reads as any (`for await`, a pipe, `data`). Tried
   under Node (the hub's tests: a file made while its workspace is opened again) and under Bare (host-bare's test:
   a file made, and one read, while the phone's hub opens its workspace). *Settled by [0509](0509-the-hubs-workspaces-in-its-own-process.md).*
2. **Hocuspocus given requests by a server that never listens.** Its server is made as ever, never told to listen:
   `requestHandler` is public, and its upgrade listener is reached by `emit('upgrade', …)` on its server, so rooms, the
   change feed (0204) and the host's routes go the way they went. Nothing in it reads `address()` or waits for
   `listening` but `listen` itself. *Settled by [0509](0509-the-hubs-workspaces-in-its-own-process.md).*
3. **Closing such a server on Bare.** `close()` of a server that never listened closes at once, under Node (an
   `ERR_SERVER_NOT_RUNNING` to a callback, none given) and Bare (bare-tcp's server with no handle closes when asked).
   But a server's closing never ended its upgraded sockets, so a page's WebSocket to a host closed (a workspace
   opened again, taken off the list) stayed open to nothing. The relay now keeps the sockets handed to it and ends each
   once its rooms are let go of (destroyed a second after, if the client has not let go); a page then connects again,
   to the workspace opened again through the hub. Tried under Node (the WebSocket to a workspace opened again ends) and
   under Bare (a workspace taken off the phone's hub with a WebSocket open to it: taken off, and the socket ended). *Settled by [0509](0509-the-hubs-workspaces-in-its-own-process.md).*

The hub still keeps every socket it has handed on, and those waiting for a workspace opening, and ends them as it
closes, as it did its tunnels.

## Not tried

On a phone itself: the Bare tests run Bare on a computer.

## Tried on the phone (iOS Simulator, 2026-12-08)

The iOS app built for the Simulator (iOS 27), two workspaces and your settings open in its hub: the hub's port alone
answers HTTP, as built. But each workspace still listened on a loopback port of its own: the git bridge
(`peers/bridge.ts`), through which the git program fetches from `kuraa://` remotes, which a phone, where no program
starts, never runs. It is not started where no program starts (`programsHere`), so the phone's hub listens on its one
port and, for the workspaces' devices together, the one TCP port they take connections on (tcp.ts).

Switching between the two in the page (the phone's hub, its page in a browser on the Mac): each opened, its files and
a document live; two WebSockets open at once, one to each workspace through the hub's port, each typed into in turn
and written and committed. One failure on the way, of every feature's route with a query under Bare: `queryObject`
(feature-kit) read the names by `URLSearchParams.keys()`, which Bare's (bare-url) does not have, so the words feature's
days, asked on opening each workspace, answered 500. It iterates the query now.
