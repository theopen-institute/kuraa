---
status: done
area: process
---
# 0265 · The host under Bare, in the tests

[0221](0221-a-host-on-phones.md)'s step 7 asks for the host's tests to run under Bare, so that the phone's host is
the desktop's, checked at each change. [0263](0263-devices-sync-with-a-phone.md) showed why: three differences between
Node's streams and Bare's stopped a phone syncing, and only running the host under Bare by hand found them.

The host's tests are Vitest's, which runs on Node alone; they start the host in their own process and look into it.
They cannot run under Bare as they are. So the host is run under Bare beside them: packed as an app packs it, started
in a process of its own, and asked from the tests as a phone's page and its other devices ask it.

## `packages/host-bare`

- **`src/main.ts`**, the host's entry under Bare, as a phone's app starts it: a workspace made, or joined by an invite
  link, and served on loopback; its settings in its environment, which an app passes as `NAME=value` arguments. It says
  `KURAA_READY <url> <token>` once it serves.
- **`src/fills.ts`**, what Bare's modules lack of Node's that the host, or what it bundles, uses (0221's step 0 found
  the list): `zlib.crc32`, `crypto.randomInt` and `hkdfSync` (no longer: the host's crypto interface makes them itself, [0321](0321-the-hosts-node-only-edges-named.md)), a file handle's `readFile` and `writeFile`, made of what
  Bare has; starting a program answered as Node answers for a program that is not there (`ENOENT`: a phone starts none,
  and the host says *not on this device* where it would; since [0321](0321-the-hosts-node-only-edges-named.md) the
  host's own module for starting programs says so, and these fills are gone); and what a phone's host never reaches
  (`crypto.createPublicKey`, a server's updates; `module.register`, components from elsewhere; `util.parseArgs`, the
  command line) said where it is asked for.
- **`build.mjs`**: the host bundled by esbuild as CommonJS, the fills put in for Node's names only where Bare's module
  has none, then packed by `bare-pack` into one bundle with Node's module names mapped to Bare's
  (`bare-node-runtime`'s map, Bare's choice taken in each), the native addons beside it (an iOS app links them as
  frameworks: `bare-link`, as the spike did). A dependency that makes its own `require` (`ws`, built elsewhere, calls
  one by another name) is given one that requires each of Node's modules statically, so the packer maps those too.
- **`test/bare.test.ts`**: the packed host started with Bare's runtime (`bare-runtime`, not its launcher, which passes
  no signal on), with libgit2 alone, and asked: a workspace made, a file taken and committed, the repository sound to
  the git program; live editing over its WebSocket, written and committed; and a workspace of a host under Node joined
  by an invite link over the tests' own DHT, the two syncing both ways. Skipped where libgit2 is not built (it is in
  CI's `libgit2` job, which runs them).

Bare's packages are pinned (`bare-runtime` 1.39.0, `bare-pack` 3.3.0, `bare-node-runtime` 1.5.6, the addons as
hyperdht has them), none younger than the repository's minimum release age. Bare's modules are hoisted where every
package finds them (`publicHoistPattern: bare-*`): the map names them, as a flat `node_modules` would find them.

## Not yet

- **On a Mac and Windows:** a Mac's since [0323](0323-the-host-on-bare-measured.md) (CI's `libgit2 (macos)`); Windows
  with the desktop app, if it moves to Bare.
  *Done: CI runs the host under Bare on macOS and Windows; the desktop stays on Node ([0358](0358-where-bares-time-goes.md)).*
- **The host's own tests under Bare.** These ask the host from outside, as a phone is asked; what the host's tests
  look into inside it, under Node, they do not. More of them can be asked so as phone work needs them.
- **An iOS build in CI**: the bundle linked as an app links it (`bare-link`), the app built for the simulator. *Done in [0308](0308-testflight-from-the-release.md).*
- **The fills are a first step 4**, not its end: step 4's interfaces (crypto, starting programs) may take their place. *Done in [0321](0321-the-hosts-node-only-edges-named.md).*
