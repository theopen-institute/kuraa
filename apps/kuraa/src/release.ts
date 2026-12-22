// kuraa as released (dev/scripts/build-server.mjs builds this into one file, kuraa-host.mjs, with the
// web client beside it; decisions 0052, 0099). One program, two roles: a host, as host-cli.ts
// here, serving the web client it came with; or, with `server`, a server (cli.ts here):
// headless, in workspaces as itself. And, for either:
//
//   kuraa install [--to ~/.kuraa/server] [--service [--no-auto-update]] [-- <flags>]
//                       put this release in a folder of its own, from which it updates
//                       itself; --service: and a service that runs it with --auto-update
//                       and the flags after --, restarting it when it stops. As a server:
//                       -- server --public-address kuraa.example.org --peer-port 443
//                       --no-auto-update: the service does not update itself (kuraa
//                       update does), for a server kept on one version; else it takes each
//                       release as it comes out, whatever protocol it speaks (0284)
//   kuraa update   put the latest release in place, for the next start
//   kuraa --version
//   kuraa help [<command>]   every command of the program, or how one works (help.ts here, and the host's
//                                 cli-topics.ts); `kuraa <command> --help` the same
//   kuraa [server] --auto-update [...]   updating itself (selfupdate.ts, here)
//
// Its names (the archive kuraa-server-<version>-<platform>-<arch>.tar.gz, kuraa-host.mjs, ~/.kuraa/server, the
// service org.kuraa.server) are what installed computers look for and run: they stay. (The archives of Macs and
// Windows became mac-… and windows-… in 0852, before any server ran there.)
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { PROTOCOL, closest, helpFor, helpWanted, hostTopics, onNewerRelease, onNewerVersion, setKuraaVersion, startSigner, useSigner } from '@kuraa-writer/host';
import type { ReleasedHost } from './host-released.js';
import { releaseTopics, serverTopics } from './help.js';
import { autoUpdate, currentVersion, defaultServerRoot, installServer, installedRoot, leavesDevicesBehind, markRunning, protocolOf, runsAsService, uncountStart, updateFrom, type ServerBuild } from './selfupdate.js';
import { roleOf } from './roles.js';
import { runServerCli } from './cli.js';
import { runServerDeviceProcess, SERVER_DEVICE_COMMAND } from '@kuraa-writer/server';

declare const __KURAA_SERVER__: ServerBuild;
const build = __KURAA_SERVER__;
const here = dirname(fileURLToPath(import.meta.url));
const [command] = process.argv.slice(2);

// The signer, a program of its own beside this one (0743, step 3: native/<platform>-<arch>/kuraa-signer), holds every
// key this host signs with, read from their files by it, not here. Started before anything is read; where this
// platform's is not carried, or does not start, the host's own signs, as before, and says so.
{
  const bin = join(here, 'native', `${process.platform}-${process.arch}`, process.platform === 'win32' ? 'kuraa-signer.exe' : 'kuraa-signer');
  // eslint-disable-next-line kuraa/read-not-absent -- the host signs itself, as before
  if (existsSync(bin)) {
    try {
      useSigner(startSigner(bin, { log: (m) => console.error(m) }));
    } catch (e) {
      console.error(`[signer] ${(e as Error).message}: this host's keys are held by the host itself`);
    }
  }
}

// A person's server device, in a process of its own (0795): started by the server alone, with its own signer (above),
// told what to start over the IPC channel it was started with.
if (command === SERVER_DEVICE_COMMAND) {
  await setKuraaVersion(build.version);
  process.exit(await runServerDeviceProcess());
}

function done(lines: string[], code = 0): never {
  for (const l of lines) console.log(l);
  process.exit(code);
}

// Help, with every command of the program: the host's, the server's, and this release's own.
const wanted = helpWanted(process.argv.slice(2).filter((a) => a !== '--auto-update' && a !== '--auto-update-all'));
if (wanted) {
  const h = helpFor(wanted, 'kuraa', [...hostTopics('kuraa'), ...serverTopics('kuraa server', 'server'), ...releaseTopics('kuraa')], {
    intro: [`kuraa ${build.version}: Kuraa's host and server, in one program. With no command it is a host, serving your workspaces to the app in a browser; kuraa server runs it as a server, always on and headless, holding workspaces for their members.`],
    outro: ['Its guides: docs/wiki/Running-a-host.md and docs/wiki/Servers.md, on the project’s wiki.'],
  });
  (h.ok ? process.stdout : process.stderr).write(h.text);
  process.exit(h.ok ? 0 : 2);
}

try {
  if (command === '--version' || command === '-v' || command === 'version') done([build.version]);
  if (command === 'install') {
    const args = process.argv.slice(3);
    const split = args.indexOf('--');
    const own = split < 0 ? args : args.slice(0, split);
    // Its own flags alone: one typed wrong is said, not passed over (a service written without what was meant); the
    // service's flags go after --.
    for (let i = 0; i < own.length; i++) {
      const a = own[i]!;
      if (a === '--to') i++;
      else if (a !== '--service' && a !== '--no-auto-update') {
        const near = a.startsWith('-') ? closest(a.replace(/^-+/, ''), ['to', 'service', 'no-auto-update']) : undefined;
        throw new Error([
          `install takes --to <folder>, --service and --no-auto-update, not ${a}.`,
          near ? `Did you mean --${near}?` : 'The flags the service runs it with go after --: kuraa install --service -- server --public-address kuraa.example.org',
          'kuraa help install says more.',
        ].join('\n[kuraa] '));
      }
    }
    const to = own.includes('--to') ? own[own.indexOf('--to') + 1] : undefined;
    if (own.includes('--to') && (!to || to.startsWith('-'))) throw new Error('--to needs a folder: kuraa install --to ~/.kuraa/server');
    if (split >= 0 && !own.includes('--service')) throw new Error('The flags after -- are for a service: add --service (kuraa install --service -- …), or leave them out');
    const updates = own.includes('--no-auto-update') ? 'off' : 'on';
    done(installServer({ here, version: build.version, root: to ?? defaultServerRoot(), service: own.includes('--service'), updates, args: split < 0 ? [] : args.slice(split + 1) }));
  }
  if (command === 'update') {
    const root = installedRoot(here);
    if (!root) throw new Error('This copy is not installed: run kuraa install first (kuraa help install), then ~/.kuraa/server/kuraa update');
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
// Run from an installed folder, as either role: this version kept there while it runs, though kuraa update is run by
// hand beside it, twice, as the version put in place each time (selfupdate.ts, prune). Not marked (a folder not
// written to): said, and it runs.
{
  const root = installedRoot(here);
  if (root) {
    try {
      markRunning(root, build.version);
    } catch (e) {
      console.error(`[kuraa] could not say in ${root} that ${build.version} runs (${(e as Error).message}): kuraa update by hand twice before it restarts may take it away`);
    }
  }
}
const role = roleOf(process.argv.slice(2));
if (role.role === 'server') {
  // A server (0099): the web client it came with is served only behind signing in, where it has a web side (0170).
  await runServerCli(role.args, { autoUpdate: role.autoUpdate, released: { here, build } });
} else {
  // A host, with the web client it came with unless told otherwise (not for a command: invite, devices…).
  if ((command === undefined || command.startsWith('-')) && !process.argv.includes('--static')) process.argv.push('--static', join(here, 'web'));
  // Read by the host's command line (host-cli.ts, its host-released.ts): whether it runs as a service, and how it
  // updates itself.
  const released: ReleasedHost = {
    service: runsAsService(),
    uncountStart: () => uncountStart(here),
    updateItself: ({ log, restart }) => autoUpdate({ here, build, log, restart, newer: (fn) => void onNewerVersion(fn), newerRelease: (fn) => void onNewerRelease(fn) }),
  };
  (globalThis as { kuraaServer?: ReleasedHost }).kuraaServer = released;
  await import('./host-cli.js');
}
