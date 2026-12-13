---
status: done
area: servers
---
# 0536 · A quiet console: a gone workspace let go, nothing found said as nothing

> Asked by the owner (2026-12-08), of a browser signed in to a server whose console was full of errors: *"Why does
> console show so many errors?"*, then *"yes, do all of it"*.

**Status: built.** It refines [0047](0047-browser-equals-desktop.md)'s refusals of the owner's routes, as the page
asks them, and [0103](0103-workspaces-out-of-cloud-folders.md)'s workspace list, read again where it is out of date.

## Why

A browser's console shows every answer of 400 or more as an error, whether the page expected it or not. A page signed in
to a server showed a screenful at each load, most of them answers the page expected and took as "none". One was a bug:
a workspace taken off the server (or left) after the page had read the list was asked again and again (its tree, its
devices, its backups, its change feed, how its features stand), as nothing told the page to read the list again.

## What changes

- **A workspace that is gone is let go.** A request to a workspace the hub does not hold (not one still opening, 503)
  is answered 404 with `noWorkspace: true`. The page's API for that workspace tells the hub's, which reads the list
  again a moment later, once for the burst of such answers; the workspace is then no longer on it, and another opens
  in its place (or none, *No workspaces yet*).
- **`GET /hub/api/people` answers `null`** where there is no one to list: a page not the owner's (a server's page in a
  browser), or a host of one person's. Before: 403 or 404. The list's other routes, and every change, are refused as
  before.
- **`GET /api/person` answers `{ person: null }`** where the identity is not the host's to manage (a host open to the
  network). Before: 404. Making, importing or changing it is refused as before. The page takes either as "not here".
- **`GET /api/files?path=…&if-any=1` answers 204** where there is no such file, for reads that may find nothing (the
  workspace's bibliography, `.kuraa/references.json`, read with every document, before it is made). The page's
  `fileText` always asks so, and throws the same "No such file" (404) for a 204 as before; without `if-any`, a 404.

Older hosts' 403 and 404 are still taken as before.

## Not changed

- **What a sync that fails says** (`POST /api/sync`, 409): a real failure, shown as the workspace’s trouble ([0377](0377-sync-with-nothing-to-press.md)).
- **Content the page's policy refuses** (a proxy's script, such as Cloudflare's Web Analytics beacon): the proxy's to
  stop adding.
