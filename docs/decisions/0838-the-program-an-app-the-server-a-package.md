---
status: done
area: servers
changes: [0099, 0633]
---
# 0838 · The program an app, the server a package

**Status: decided by the owner (2026-12-16), built.** Asked why the server is not an app, and offered this split: *"Yes"*.

## What it was

[0099](0099-servers.md) put what a server does "in a package of its own, `packages/server`": a role on the host, made
to be built on. Since then the package has also become the program itself:

- `release.ts`, the entry of the one `kuraa` command ([0762](0762-the-command-is-kuraa.md)), which picks the role: a
  host or, with `server`, a server, or a server device's process ([0795](0795-each-server-device-in-a-process-of-its-own.md));
- `host-cli.ts` and `host-released.ts`, the host's command line, moved there out of the host by
  [0633](0633-the-servers-own-code-out-of-the-hub.md);
- `cli.ts` and `main.ts`, the server's command line;
- `help.ts`, `roles.ts` and `selfupdate.ts`: the commands' help, the role told from the arguments, and installing and
  updating a release ([0052](0052-the-server-updates-itself.md)).

`scripts/build-server.mjs` bundles that entry into the released archives, and nothing imports any of it as a library.
That is what `apps/` holds, the programs a device runs, each with its entry and its build. `packages/` holds what
they are built from.

## What it is now

- **`apps/kuraa`** (`@kuraa-writer/kuraa`) is the program: the eight files above and their tests (`help`, `host-cli`,
  `roles`, `selfupdate`). It is named after the command, not after the server, because it is a host as much as a server.
- **`packages/server`** is the server role: starting a server and what it holds, its people and pairing, accounts,
  server devices and their processes, the web side, TLS, the wake relay. Its entry also gives the program what the
  program asks of it beyond the server's start and its commands: the settings its command line reads, a new recovery
  key for the accounts, and a server device's process (`runServerDeviceProcess`, `SERVER_DEVICE_COMMAND`).
- **`serverDeviceMain.ts` stays in the package.** It is the entry a server started from its source spawns by tsx for a
  server device (released, the program does that by its first word). The role spawns it by its own path, and moving it
  to `apps/kuraa` would have the package reach into an app.
- `pnpm host` and `pnpm server` run `apps/kuraa/src/host-cli.ts` and `main.ts`, as do `pnpm dev` and `scripts/try.ts`.
  The release is built from `apps/kuraa/src/release.ts`. The lint rules the program's files kept in the package
  (the host's command line imports no client; files written whole; keys used only by the signer) follow them.

No behaviour changes. The commands, the release's archives and what they hold are as they were.
