# 0243 · The audit's small findings, and what changed

> Follows [0225](0225-what-an-audit-of-the-core-found.md) and [0226](0226-what-the-audit-found-next.md): the
> audit's third section, *Low*, and some found since. Changes what a server listens on where IPv6 is off and what
> it tells of who has a place on it ([0170](0170-signing-in-to-a-server-from-a-browser.md),
> [0174](0174-keys-a-server-holds-change-no-one.md)), which full updates the desktop app takes
> ([0145](0145-code-only-updates.md)), how far a server's word that it holds a member's work goes
> ([0121](0121-server-review.md)), and which addresses a member's word has every device dial
> ([0099](0099-servers.md)). No `PROTOCOL` bump.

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

## The desktop app

- **No full update older than what runs.** The version `latest.json` says is not signed; the files are, and their
  signature names the file, which a release names by its version. Whoever controls `latest.json` could offer an older
  release's signed files as a newer version, and the app would go back to it. Now a full update is taken only where
  its signature names the version said, and that version is newer than both the app and any code it downloaded since.
  The owner's choice: a release that goes back ships as a new, higher version.
