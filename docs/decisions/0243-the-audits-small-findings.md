---
status: done
area: process
---
# 0243 · The audit's small findings, and what changed

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0624](0624-the-device-apps-glue-said-once.md) and [0977](0977-this-computer-not-dialled-at-another-devices-word.md).
<!-- /made -->

> Follows [0225](0225-what-an-audit-of-the-core-found.md) and [0226](0226-what-the-audit-found-next.md): the
> audit's third section, *Low*, and some found since. Changes what a server listens on where IPv6 is off and what
> it tells of who has a place on it ([0170](0170-signing-in-to-a-server-from-a-browser.md),
> [0174](0174-keys-a-server-holds-change-no-one.md)), which full updates the desktop app takes
> ([0145](0145-code-only-updates.md)), how far a server's word that it holds a member's work goes
> ([0121](0121-server-review.md)), and which addresses a member's word has every device dial
> ([0099](0099-servers.md)), and to whom a hub names its folders ([0047](0047-browser-equals-desktop.md)). No `PROTOCOL`
> bump.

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

## The host

- **One notion of the branch checked out.** Two coexisted: what may be written was judged by git's own files (none
  where an earlier commit is checked out alone), while `branchName()` asked git and said `HEAD` there, so checks for
  no branch after it could never fire. `branchName()` now reads the same files and says none; where a name is needed
  as a key (rooms are kept by branch, a welcome says the branch to check out, the page is told it), `HEAD` is written
  there, explicitly.

## The hub

- **A workspace's folder is told the owner alone.** A hub listening on the network, or a seat's on a server, told
  everyone it let in where each workspace's folder is on its computer (a user's name, how they keep things). Now the
  list, and a workspace made or joined, name its folder only to the hub's owner; the page asks to remove one without
  it.

## The peers

- **A server's word that it holds a member's work counts once this device has seen it.** A member reached only
  through a server is not fetched from while the server holds their latest (0121). The server's word was taken: its
  branch as it said it. Now it counts only once this device has fetched that branch from the server and the member's
  commit is in it. A server saying it holds what it does not changes nothing: the member is fetched from directly.
- **Members' address hints are dialled only where they lead somewhere.** Every device dials the TCP addresses a
  member's hello (or an invite link) names for reaching its servers, so one member could have every device connect to
  whatever it names, on any device's network. Now a public address is dialled; a private or local one (10/8,
  172.16/12, 192.168/16, 100.64/10, link-local, this computer, IPv6's local ranges) only where this device has an
  address on that network; a name is looked up first and held to the same; nothing at an address no one is at
  (multicast, reserved). They are dialled three at a time, at most twenty a minute, and each refused one is said once.



- **No full update older than what runs.** The version `latest.json` says is not signed; the files are, with a comment
  that says the version (Tauri's bundler, for Windows and Linux: `version:`) or names the file, which a release names
  by its version (`tauri signer sign`, for the Mac's). v0.19.3's published files pass the check. Whoever controls `latest.json` could offer an older
  release's signed files as a newer version, and the app would go back to it. Now a full update is taken only where
  its signature names the version said, and that version is newer than both the app and any code it downloaded since.
  The owner's choice: a release that goes back ships as a new, higher version.
- **One data folder, worked out alike by the shell and the host.** On Linux, an `XDG_CONFIG_HOME` set but empty
  made the host keep its data in a folder `kuraa` beside wherever it was started, while the shell kept downloaded code
  in `~/.config/kuraa`. Both now take a variable set but empty as not set, and an `XDG_CONFIG_HOME` that is not an
  absolute path too, as the XDG spec says (`APPDATA` alike on Windows); the host's rule is in `dataFolder.ts`, beside
  the shell's `data_folder_for`.
