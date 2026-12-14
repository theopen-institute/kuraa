---
status: done
area: servers
changes: [0052, 0079]
---
# 0762 · The command is kuraa

**Status: decided by the owner (2026-12-14), built.** The owner found *"calling the server app kuraa-host is a bit
long"* and asked whether it could be just `kuraa`. It can: the program is the host and, with `server`, a server
([0099](0099-servers.md)), so the plain name fits both roles better than one of them; and since
[0079](0079-host-not-server.md), `kuraa-host server` said the role twice. Nothing else on a computer goes by `kuraa`,
its Linux service already did, and its log lines begin `[kuraa]`. Asked, the owner wanted it on the shell's `PATH` too,
as typing `~/.kuraa/server/kuraa-host server pair` was most of the length.

## What it is

- **Its command is `kuraa`.** `install` writes `kuraa` (for the shell) and `kuraa.cmd` (for Windows) in the server's
  folder, beside `kuraa-host` and `kuraa-host.cmd`, which it still writes until 0.33, for scripts and habits that say
  them. The shell's names the launcher by its whole path, as it may be run through a link.
- **On the `PATH`.** Installed in `~/.kuraa/server` on Linux or macOS, it links `~/.local/bin/kuraa` to its command,
  unless something of that name is there (someone's own, left as it is, and said). That folder is where Linux's shells
  look for a person's own commands (Ubuntu's and Debian's take it at login once it exists); where it is not on the
  `PATH`, install says the line that puts it there. Installed `--to` another folder, or on Windows, nothing is linked,
  and it says to add the folder to the `PATH`.
- **A server installed before** is given `kuraa`, `kuraa.cmd` and the link by the first version of this to run well on
  it (when it marks itself the version to go back to, as it already rewrote an older launcher there), and says so in
  its log. This is not one of the host's carries ([0754](0754-transitions-marked-to-go.md)): the folder is the
  release's own, kept by its self-update, not a person's device state.
- **What it says is `kuraa`:** every command's help and messages, the app's words that name a command to run on a
  server (pairing, joining, a relay's key), and the wiki. Older records keep the name they were written with.

## What stays

The names an installed computer looks for, as 0079 kept them: the launcher `kuraa-host.mjs` (the service runs it, and
an older launcher starts each version through its `kuraa-host.mjs`, so a new name there would stop older servers'
next update), the archive `kuraa-server-<version>…tar.gz`, `~/.kuraa/server` and the service `org.kuraa.server`. The
one line typed once, `node kuraa-server-*/kuraa-host.mjs install`, keeps the file's name.

## Steps

1. The command `kuraa`, its link, and installed servers given both; help, messages, the app's words and the wiki
   saying it. Built.
2. At 0.33, `kuraa-host` and `kuraa-host.cmd` no longer written, and the giving to servers installed before dropped
   (both marked `TRANSITION(0762, until 0.33)`).
