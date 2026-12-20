---
status: done
area: servers
---
# 0633 · The server's own code out of the hub, and the command line out of the host

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0838](0838-the-program-an-app-the-server-a-package.md).
<!-- /made -->

> Answers [0613](0613-what-the-core-review-of-10-december-found.md) §4.5 ("The server's own code out of the hub into
> `packages/server`"), by [0418](0418-the-core-the-shell-and-surfaces.md)'s line between the core and what plugs into
> it; carries on [0311](0311-small-moves-out-of-the-core.md) (a server's part of the hub, `ServerRole`). Does the
> command line's half of [0474](0474-what-the-core-still-held-of-components.md) §5; leaves its other half, the host's
> default formats, as it was.

**Status: accepted; built.**

## What it was

0311 gave the server its own part of the hub (`@kuraa-writer/server`'s `hub-server.ts`, `ServerPart`): its routes and
the minute's sweep of workspaces it is out of. What a server did as it started was still the hub's, in branches on
`o.server`: putting right what a stop left (`recoverServer`: a join cut short taken up or taken away, `clearLocks`:
git's locks a stop mid-write left), opening its workspaces three at a time (`openInTurn`), the sweep's clock, and its
git's housekeeping settings set in each workspace as it opened (`openNow`).

And the host package held the command line, `kuraa-host` (`host/src/cli.ts`, with `cli-released.ts`, which only a
release's `release.ts` in `packages/server` fills): the one reason the host depended on `@kuraa-writer/features`,
`run-components` and `language-en`.

## What it is now

### A server's start, the server's

`ServerRole` (host, `hub.ts`) is the seam the hub calls, with no server code of its own:

- `start()`: once the hub has read its list. `ServerPart` puts right what a stop left, opens the list three at a time
  (each listed as opening until its turn has come and gone), and starts its sweep each minute. The hub opens none of a
  server's workspaces itself, and answers once `start()` has settled, as before.
- `prepare(dir)`: before a workspace's host starts in its folder. `ServerPart` sets git's `gc.autoDetach`,
  `pack.threads` and `pack.windowMemory`, as before.
- `stop()`: as the hub closes; the sweep's clock stopped.
- `api(…)`, `attach(hub)`, unchanged. `sweep()` is `ServerPart`'s own now, no longer the interface's.

`ServerHub`, what the part is given of the hub, gains what those need: `open(entry)` (a workspace opened as the hub
opens any), `waiting(id, until)` (listed as opening while it waits its turn), `error(id)`, `add(entry)` (a join cut
short taken up), `closing()`. The host exports `readWorkspaceName` and `sharedWorkspace` for the recovery.

What is still the hub's for a server, as any hub's for whom it is: the options its workspaces' hosts start with (no
person, no file watching, a token of their own), joining by a link for a server, and refusing to make a workspace. They
are how a hub without a person runs, not a server's own work.

### The command line, the server package's

`host/src/cli.ts` is `packages/server/src/host-cli.ts`, and `cli-released.ts` is `host-released.ts` beside it: what a
release says to it is said within one package. `pnpm host`, `pnpm dev`, `pnpm try` and the release run it from there;
the release imports it as `./host-cli.js` (no more `@kuraa-writer/host/cli`). Its commands, flags, help and output are
unchanged.

The peer commands (`invite`, `join`, `devices`, `fork` …: `peers/cli.ts`) stay the host's, as they reach far into its
peer layer; the command line takes them from `@kuraa-writer/host/peer-commands`. The help's machinery (`cli-help.ts`)
and the host's topics (`cli-topics.ts`) stay with them, as the peer commands read both.

The host's source imports no component now: `@kuraa-writer/features`, `run-components` and `language-en` are its
devDependencies, for its tests alone. The lint rule that kept the host's core from components no longer needs to pass
over a file of the command line's.

## What remains of 0474 §5

The host still falls back to `@kuraa-writer/formats` (and `formats/host`) where whoever starts it gives no types. Taking
that default away means every start of a host giving its formats (253 places, 0474 said: the host's tests, the browser
specs, the server's tests, and the four programs), with the formats' manifests given beside their types; a change of
its own. *Done in [0634](0634-the-host-without-kuraas-own-formats.md).*

## Tests

The command line's tests (as a program: serving your workspaces, as a service, refusals) moved with it, to
`packages/server/test/host-cli.test.ts`; the fork test runs the peer command in its own process no more, but in the
test's. The server's own tests (`server.test.ts`: a join cut short and git's locks, its log as it opens, the sweep)
cover the start as the server now does it.
