// kuraa as released (scripts/build-server.mjs builds this into one file, kuraa-host.mjs, with the
// web client beside it; decisions 0052, 0099). One program, two roles: a host, as cli.ts in
// @kuraa-writer/host, serving the web client it came with; or, with `server`, a server (cli.ts here):
// headless, in workspaces as itself. And, for either:
//
//   kuraa-host install [--to ~/.kuraa/server] [--service [--no-auto-update]] [-- <flags>]
//                       put this release in a folder of its own, from which it updates
//                       itself; --service: and a service that runs it with --auto-update
//                       and the flags after --, restarting it when it stops. As a server:
//                       -- server --public-address kuraa.example.org --peer-port 443
//                       --no-auto-update: the service does not update itself (kuraa-host
//                       update does), for a server kept on one version; else it takes each
//                       release as it comes out, whatever protocol it speaks (0284)
//   kuraa-host update   put the latest release in place, for the next start
//   kuraa-host --version
//   kuraa-host [server] --auto-update [...]   updating itself (selfupdate.ts, here)
//
// Its names (the archive kuraa-server-<version>.tar.gz, kuraa-host.mjs, ~/.kuraa/server, the
// service org.kuraa.server) are what installed computers look for and run: they stay.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROTOCOL, onNewerRelease, onNewerVersion, setKuraaVersion, type ReleasedHost } from '@kuraa-writer/host';
import { autoUpdate, currentVersion, defaultServerRoot, installServer, installedRoot, leavesDevicesBehind, protocolOf, runsAsService, updateFrom, type ServerBuild } from './selfupdate.js';
import { roleOf } from './roles.js';
import { runServerCli } from './cli.js';

declare const __KURAA_SERVER__: ServerBuild;
const build = __KURAA_SERVER__;
const here = dirname(fileURLToPath(import.meta.url));
const [command] = process.argv.slice(2);

function done(lines: string[], code = 0): never {
  for (const l of lines) console.log(l);
  process.exit(code);
}

try {
  if (command === '--version') done([build.version]);
  if (command === 'install') {
    const args = process.argv.slice(3);
    const split = args.indexOf('--');
    const own = split < 0 ? args : args.slice(0, split);
    const to = own.includes('--to') ? own[own.indexOf('--to') + 1] : undefined;
    if (own.includes('--to') && !to) throw new Error('--to needs a folder');
    const updates = own.includes('--no-auto-update') ? 'off' : 'on';
    done(installServer({ here, version: build.version, root: to ?? defaultServerRoot(), service: own.includes('--service'), updates, args: split < 0 ? [] : args.slice(split + 1) }));
  }
  if (command === 'update') {
    const root = installedRoot(here);
    if (!root) throw new Error('This copy is not installed: run kuraa-host install first');
    if (!build.repo) throw new Error('This server was built without a place to look for releases');
    const v = await updateFrom({ root, build });
    // Put in place, whatever protocol it speaks, and said if devices on this one no longer sync with it (0264).
    const dir = v ? join(root, 'versions', v) : null;
    const changes = dir && leavesDevicesBehind(dir) ? [`It changes how devices sync (protocol ${PROTOCOL} → ${protocolOf(dir) ?? 'unsaid'}): devices on older versions will not sync with it until they update.`] : [];
    done(v ? [`kuraa ${v} is in place: restart the server to use it.`, ...changes] : [`kuraa ${currentVersion(root)} is the latest.`]);
  }
} catch (e) {
  done([`[kuraa] ${(e as Error).message}`], 1);
}

// Said to other devices, as either role (0099): one on an older release learns a newer is out.
await setKuraaVersion(build.version);
const role = roleOf(process.argv.slice(2));
if (role.role === 'server') {
  // A server (0099): the web client it came with is served only behind signing in, where it has a web side (0170).
  await runServerCli(role.args, { autoUpdate: role.autoUpdate, released: { here, build } });
} else {
  // A host, with the web client it came with unless told otherwise (not for a command: invite, devices…).
  if ((command === undefined || command.startsWith('-')) && !process.argv.includes('--static')) process.argv.push('--static', join(here, 'web'));
  // Read by the host's cli.ts (its cli-released.ts): whether it runs as a service, and how it updates itself.
  const released: ReleasedHost = {
    service: runsAsService(),
    updateItself: ({ log, restart }) => autoUpdate({ here, build, log, restart, newer: (fn) => void onNewerVersion(fn), newerRelease: (fn) => void onNewerRelease(fn) }),
  };
  (globalThis as { kuraaServer?: ReleasedHost }).kuraaServer = released;
  await import('@kuraa-writer/host/cli');
}
