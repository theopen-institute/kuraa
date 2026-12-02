# 0243 · The audit's small findings, and what changed

> Follows [0225](0225-what-an-audit-of-the-core-found.md) and [0226](0226-what-the-audit-found-next.md): the
> audit's third section, *Low*, and some found since. Changes what a server listens on where IPv6 is off and what
> it tells of who has a place on it ([0170](0170-signing-in-to-a-server-from-a-browser.md),
> [0174](0174-keys-a-server-holds-change-no-one.md)). No `PROTOCOL` bump.

**Status: built, in steps.** The owner asked for the audit's small findings to be fixed, a few areas at a time, each
step merged on its own. What changes what people notice is here; the rest is in each step's commit, and each real bug
has a test that fails without its fix.

## The server

- **A computer without IPv6 starts a server's web side.** It listened on `::` unless told otherwise, which fails
  where IPv6 is turned off (some containers and small servers), so the server did not start. Where it is off, it
  listens on IPv4 alone (`0.0.0.0`) and says so; `--web-host` still decides where it is given.
- **Whether someone has a place on a server is told only to whoever can recover it.** Anyone could ask
  `/auth/api/recover/seat` about an identity and learn from a 404 whether the server keeps a place for it. Now an
  identity it keeps none for is answered as one it does, with a key of no seat (made from the server's own secret,
  the same each time it is asked); the recovery itself, which needs the identity's recovery key, then says it keeps
  no place for it, as before.
- **What waits on a server is bounded.** Sign-in codes, passkeys' questions, sign-ups waiting and the addresses
  counted against the sign-in limit are kept to 10,000 of each, the one waiting longest let go of first. Each address
  was limited already; many addresses (IPv6 gives anyone thousands) were not.

## Not done

Waiting on a choice, not made here: whether the desktop app should refuse a full update older than the one it runs
(whoever controls `latest.json` can offer an older, signed one); how far a server's word that it holds a device's
work is to be taken; whether members' address hints are to be dialled by every device.
