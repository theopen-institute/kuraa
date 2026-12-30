---
status: done
area: servers
changes: [0099, 0112, 0638]
---
# 0783 · A server holds a workspace once, and says why one is not in

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0832](0832-no-step-taken-on-a-guess.md) and [1089](1089-only-what-is-checked-is-deleted.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-14), from a tester's report; built.** Once he had added his server, a tester's
Mac app showed its four workspaces twice under *How it stands*: one set *Joining*, the other in, with its devices
connected. The server could not be reached from here to say which copies the four extra were, so this puts right each
way a second copy can come to be, and what the list says of one, whatever made these.

## What was wrong

- **"Joining" said for anything not in.** A workspace the server holds and is not in, and not taken out, was
  *Joining*: so too one that could not open, and one still opening. The server knew which (its list carries `opening`
  and `error`), but how it stands (`status()`) left them out.
- **A second copy beside the first.** A server joined again to a workspace it holds lets go of the old copy (0099),
  found by reading the workspace's id from each copy's repository. A copy whose settings could not be read just then
  was not found, and the join made a second folder beside it.
- **A join cut short taken up beside the copy held.** At its start a server takes up the folders its list does not
  name where a join got as far as a copy (0099): without asking whether it holds that workspace already.
- **Let go of, then back.** The owner's *Let go…* (0638) took the workspace off the list and left its folder; at the
  next start (each self-update is one) the folder was taken up again, as a join cut short.

## Decided

1. **Why one is not in, said** (built). How it stands carries `opening` and `error`; the app says *Opening…*, *Could
   not open: why*, or *Waiting for a member's device to let it in*, and *Taken out* as before; `kuraa server status`
   says the same.
2. **A copy held is found by its open id** (built). A join's look for a copy already held takes an open copy's id as
   its devices have it, before its repository's settings.
3. **A join cut short of a workspace held is taken away** (built), not taken up beside the copy held.
4. **A second copy let go of** (built). Each minute, with its sweep, a server lets go of a copy that is not in, and not
   opening, of a workspace another copy on its list is in, and deletes its folder: the one in holds all it could. A copy
   whose id cannot be read stays, said with why it did not open, for its owner to let go of.
5. **Let go of is gone** (built). The owner's *Let go…* deletes the server's copy too, as its question says (*let go of
   its copy*): a server keeps its history in the folder, and holds nothing else of it.

## Not decided

- Two copies of one workspace both open and in (no way known to make them now): which to keep. *Known limit.*
