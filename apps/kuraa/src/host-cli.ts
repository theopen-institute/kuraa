// kuraa                              your workspaces, as the desktop app: new ones go in the
//                                          Preferences' folder (default ~/Kuraa Workspaces), the list
//                                          and settings with the app's data (--settings moves them)
// kuraa --workspaces <folder> [...]   the same, with new workspaces in <folder> (its list in it)
// kuraa --dir <workspace> [--init]    one folder; nothing is added from the app
// Either way the server is a hub (hub.ts): each workspace at /w/<id>, its list at /hub/api. What it says is kept in
// its data folder too (the settings' folder: logs/host.log), and one kuraa at a time serves from that folder (1000 S1).
//   serving:      [--port 4321] [--host 127.0.0.1] [--token-file F | --token T] [--static dir] [--settings file]
//                 (the access code: KURAA_TOKEN, or --token-file, a file only you may read, `-` for standard input;
//                 --token's can be read by other users of the computer in its list of processes)
//                 [--allow-origin <origin>]...   pages served elsewhere that may use it (origins.ts)
//
// Listening only on this computer (the default), whoever has the access code is
// its owner (decision 0047): Preferences, Open a folder…, their identity and the
// personal backup are in the app. With --host naming a network address, they are not.
//
// The owner's settings (settings.ts; Preferences in the app) can also be given as
// flags, which win over them for as long as the host runs:
//   running code: [--engine r | --engine none] [--env podman]
//                 [--allow-write] [--allow-network] [--no-allow-installs] [--data-dir path]
//                 [--render-where-code-runs]   Markdown rendered in Podman too, not by the built-in pandoc (0107)
//                 [--memory 4g] [--cpus 2] [--disk 2g]
//   devices:      [--bootstrap host:port]...   servers to find other computers through (shared workspaces always sync)
//                 [--relay <key>]...           relays to go through to computers that cannot be reached directly
//                                              (kuraa relay runs one; members offer each other theirs anyway)
//   a server's:   [--peer-port N] [--public-address host[:port]]   take devices' connections over TCP, for
//                                              networks that block UDP; told to members, and put in invite links
//                 [--dht-port N]               its DHT node on a fixed port, for members to start from
//                 [--no-serve-dht]             never serve the public DHT (a public address does, by default)
//                 (see @kuraa-writer/host's peers/cli.ts for invite, join, devices, backup, fork)
//   saving:       [--flush-ms N] [--commit-ms N]
//   updating:     [--auto-update]   a release (apps/kuraa's release.ts) updates itself and restarts (0052);
//                                   whatever protocol it speaks (0284); --auto-update-all, once
//                                   for a protocol change at once, is the same now
//
// Flags only, because they choose what code runs with your rights (0046, 0047):
//   --component <path or package>...   more components, of any kind: a package with a manifest (0196, 0403);
//                                      Kuraa's own always load (@kuraa-writer/own-components/node, made from their
//                                      manifests, 0841: under Node its providers too, what runs code among them)
//   --without-components               none from elsewhere: neither those named nor the Components folder's (0196)
//   --component-dev <folder>...        a component you are making: loaded again, every workspace opened again with it,
//                                      as its build changes (with its build's --watch); one that fails is listed
// The Components folder, beside the settings (components/), is loaded as the hub starts: one there that fails is
// listed in Settings › Components, saying why, and the hub starts without it (0196, step 8).
//   --allow-unsandboxed                an environment that is not sandboxed
// A device's components' options (1000 M1), which win over those set in Settings › Components:
//   --option <component>.<option>=<value>...   one each, a list's once for each word (engine-r.images=docker.io/…);
//                                      a program's (env-podman.podman=/opt/podman/bin/podman) only so
//   --r-image <image>..., --podman <path>   the same as --option engine-r.images=…, env-podman.podman=… (until 0.39)
// A flag only, for now (0136: not yet a setting):
//   --max-sessions N                   the most code sessions at once (default 8)
//   --max-run MINUTES                  the longest a run of a chunk may take (default 60; 0: no longest, 0137)
//   --allow-longer-runs                a workspace may ask for longer runs (.kuraa/run.json, "longestRun")
//   --run-for nobody|own|members       whom this host runs code for besides its own people (0368; default nobody)
//   --render-for nobody|own|members    whom it renders for without running code (0368; default own: its person's devices)

import { existsSync, mkdirSync } from 'node:fs';
import { nodeFeatures, nodeManifests, standardFeatures, standardFormatManifests, standardFormatServices, standardManifests, standardTypes } from '@kuraa-writer/own-components/node';
import { standardLanguages } from '@kuraa-writer/language-en';
import { dirname, join, resolve } from 'node:path';
import { closest, componentsCommand, defaultDataDir, deviceStart, EMPTY_TOKEN, gitInUse, gitProgramFlag, gitWarning, helpFor, helpWanted, hostTopics, optionFlags, OWNER_OFF, parseOrExplain, personFile, readSecretFile, seenOnCommandLine, SettingsStore, setUpdatesItself, startHub, startTip, defaultWorkspacesFolder, youDir, type Settings } from '@kuraa-writer/host';
import { PEER_COMMANDS, peerCommand } from '@kuraa-writer/host/peer-commands';
import { releasedHost } from './host-released.js';

const PROGRAM = 'kuraa';
const argv = process.argv.slice(2);
const topics = hostTopics(PROGRAM);
const released = releasedHost();

// Help (cli-help.ts): `help`, `help <command>`, `<command> --help`. A release answers it before this (the server
// package's release.ts, with the server's commands and its own); from the repository, here.
const wanted = helpWanted(argv);
if (wanted) {
  const h = helpFor(wanted, PROGRAM, topics, {
    intro: [`${PROGRAM}: Kuraa's host, serving your workspaces to the app in a browser and syncing them with your other devices.`],
    outro: ['Run from the repository: pnpm host <command> is kuraa, and pnpm server is a server (pnpm server help). A release has both in one program (kuraa server), and install and update.'],
  });
  (h.ok ? process.stdout : process.stderr).write(h.text);
  process.exit(h.ok ? 0 : 2);
}
if (argv[0] === '--version' || argv[0] === '-v' || argv[0] === 'version') {
  console.log('kuraa from the repository: no release (git log -1 says which commit)');
  process.exit(0);
}

if (argv[0] === 'components' || PEER_COMMANDS.includes(argv[0] ?? '')) {
  try {
    if (argv[0] === 'components') {
      await componentsCommand(argv.slice(1), {
        program: PROGRAM, topics, settingsFile: join(defaultDataDir(), 'settings.json'), person: personFile(), say: (m) => console.log(m),
        hosts: { types: standardTypes, formatServices: standardFormatServices, features: [...standardFeatures, ...nodeFeatures], manifests: [...standardManifests, ...nodeManifests, ...standardFormatManifests], languages: standardLanguages },
      });
    } else await peerCommand(argv);
    process.exit(0);
  } catch (e) {
    const m = (e as Error).message;
    console.error(`[kuraa] ${m}`);
    // Typed wrong: how it is typed, and where to read more.
    if (/^Usage:/.test(m)) console.error(`[kuraa] ${PROGRAM} help ${argv[0]} says how it works.`);
    else if (/^Not a git repository/.test(m)) console.error(`[kuraa] Run it in a workspace's folder, or name one with --dir <folder>.`);
    process.exit(/^Usage:/.test(m) ? 2 : 1);
  }
}

// A word that is no command: the nearest one, if one is near, and where they are listed.
if (argv[0] !== undefined && !argv[0].startsWith('-')) {
  const word = argv[0];
  const lines = [`${PROGRAM} has no command "${word}".`];
  if (word === 'server') lines.push('Run from the repository, a server is pnpm server (pnpm server help); a release runs one as kuraa server.');
  else if (word === 'install' || word === 'update') lines.push(`${word} is a release's: run from the repository, update with git pull, pnpm install and pnpm web:build.`);
  else {
    const near = closest(word, [...PEER_COMMANDS, 'components', 'server', 'help']);
    if (near) lines.push(`Did you mean "${near}"? (${PROGRAM} help ${near})`);
  }
  lines.push(`${PROGRAM} help lists the commands; with no command, ${PROGRAM} serves your workspaces.`);
  for (const l of lines) console.error(`[kuraa] ${l}`);
  process.exit(2);
}

// Flags that are gone (decision 0047): what they turned on now follows from where the server listens.
const GONE: Record<string, string> = {
  '--manage-person': 'your identity is managed from the app whenever the host listens only on this computer',
  '--manage-online': 'the personal backup is managed from the app whenever the host listens only on this computer',
  '--allow-invites': 'people may always invite others from the app',
};
for (const arg of process.argv.slice(2)) {
  if (GONE[arg]) {
    console.error(`[kuraa] ${arg} is no longer needed: ${GONE[arg]}.`);
    process.exit(2);
  }
}

const { values } = parseOrExplain({
  args: argv,
  allowNegative: true,
  options: {
    dir: { type: 'string' },
    settings: { type: 'string' },
    workspaces: { type: 'string' },
    init: { type: 'boolean', default: false },
    format: { type: 'string', multiple: true },
    feature: { type: 'string', multiple: true },
    engine: { type: 'string', multiple: true },
    env: { type: 'string' },
    component: { type: 'string', multiple: true },
    'without-components': { type: 'boolean' },
    'component-dev': { type: 'string', multiple: true },
    'allow-unsandboxed': { type: 'boolean', default: false },
    'max-sessions': { type: 'string' },
    'max-run': { type: 'string' },
    'allow-longer-runs': { type: 'boolean' },
    'allow-write': { type: 'boolean' },
    'allow-network': { type: 'boolean' },
    'allow-installs': { type: 'boolean' },
    'render-where-code-runs': { type: 'boolean' },
    'run-for': { type: 'string' },
    'render-for': { type: 'string' },
    'data-dir': { type: 'string' },
    memory: { type: 'string' },
    cpus: { type: 'string' },
    disk: { type: 'string' },
    option: { type: 'string', multiple: true },
    'r-image': { type: 'string', multiple: true },
    podman: { type: 'string' },
    port: { type: 'string', default: '4321' },
    host: { type: 'string', default: '127.0.0.1' },
    token: { type: 'string' },
    'token-file': { type: 'string' },
    static: { type: 'string' },
    'allow-origin': { type: 'string', multiple: true },
    bootstrap: { type: 'string', multiple: true },
    relay: { type: 'string', multiple: true },
    'peer-port': { type: 'string' },
    'public-address': { type: 'string' },
    'dht-port': { type: 'string' },
    'serve-dht': { type: 'boolean' },
    'flush-ms': { type: 'string' },
    'auto-update': { type: 'boolean', default: false },
    // The same, since 0284: a service written before it still starts.
    'auto-update-all': { type: 'boolean', default: false },
    'commit-ms': { type: 'string' },
  },
}, { program: PROGRAM, command: '', topics, say: (m) => { for (const l of m.split('\n')) console.error(`[kuraa] ${l}`); } });

// Kept with the app's data, apart from the desktop app's (its preferences.json and list): its data folder, the
// settings' (--settings moves both).
const settingsFile = resolve(values.settings ?? join(defaultDataDir(), 'settings.json'));
const dataFolder = dirname(settingsFile);

/** How it stops, once it serves (`stop`, below): until then, at once. */
let stopNow: (why: string) => void = () => process.exit(1);
// The start every device's host passes through (deviceStart.ts, 1000 S1), as the desktop app's and the phone's: what it
// says kept in a log in its data folder too (logs/host.log, put aside once large), what a report holds (0936); and an
// error nothing caught, from here, before its start: said, everything saved that can be, and it goes on (lastresort.ts);
// errors coming too fast stop it, saving first.
const begun = deviceStart({
  log: { file: join(dataFolder, 'logs', 'host.log') },
  errors: { say: (m) => console.error(`[kuraa] ${m}`), stop: () => stopNow('too many errors') },
});

/** A number flag, if given: refused at once rather than failing later as NaN. */
function numberFlag(flag: string, value: string | undefined, o: { min: number; whole: boolean }): number | undefined {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || n < o.min || (o.whole && !Number.isInteger(n))) {
    console.error(`[kuraa] --${flag} takes ${o.whole ? 'a whole number' : 'a number'} of at least ${o.min}, not "${value}"`);
    process.exit(2);
  }
  return n;
}
const port = numberFlag('port', values.port, { min: 0, whole: true })!;
const flushMs = numberFlag('flush-ms', values['flush-ms'], { min: 1, whole: true });
const commitMs = numberFlag('commit-ms', values['commit-ms'], { min: 1, whole: true });

const cpus = numberFlag('cpus', values.cpus, { min: 0.1, whole: false });

// The access code, if given: an empty one (KURAA_TOKEN= left empty in a service's file) is refused at once, as git with
// no password and a room with no code would be let in by it.
// Out of the list of processes (security audit of 2026-12-20, L-3): from KURAA_TOKEN, or a file (--token-file); one on
// the command line still taken, and said to be seen.
if (values.token !== undefined && values['token-file'] !== undefined) {
  console.error('[kuraa] --token or --token-file, not both');
  process.exit(2);
}
if (values.token !== undefined) console.error(`[kuraa] ${seenOnCommandLine('--token', 'KURAA_TOKEN, or --token-file <file>,')}`);
const fromFile = values['token-file'] === undefined ? undefined : await readSecretFile(values['token-file'], '--token-file').catch((e: Error) => {
  console.error(`[kuraa] ${e.message}`);
  process.exit(2);
});
const accessCode = values.token ?? fromFile ?? process.env.KURAA_TOKEN;
if (accessCode !== undefined && !accessCode.trim()) {
  console.error(`[kuraa] ${EMPTY_TOKEN}`);
  process.exit(2);
}
const maxSessions = numberFlag('max-sessions', values['max-sessions'], { min: 1, whole: true });
const maxRun = numberFlag('max-run', values['max-run'], { min: 0, whole: false });

// The settings the flags give: they win over the saved ones, and the app says so.
const flags: Partial<Settings> = Object.fromEntries(Object.entries({
  bootstrap: values.bootstrap,
  relays: values.relay,
  runCode: values.engine ? values.engine.some((e) => e !== 'none') : undefined,
  environment: values.env,
  memory: values.memory,
  cpus,
  disk: values.disk,
  allowWrite: values['allow-write'],
  allowNetwork: values['allow-network'],
  allowInstalls: values['allow-installs'],
  renderWhereCodeRuns: values['render-where-code-runs'],
  renderFor: values['render-for'] === undefined ? undefined : ['nobody', 'own', 'members'].includes(values['render-for']) ? values['render-for'] : (console.error(`[kuraa] --render-for takes nobody, own or members, not "${values['render-for']}"`), process.exit(2)),
  runFor: values['run-for'] === undefined ? undefined : ['nobody', 'own', 'members'].includes(values['run-for']) ? values['run-for'] : (console.error(`[kuraa] --run-for takes nobody, own or members, not "${values['run-for']}"`), process.exit(2)),
  dataDir: values['data-dir'] ? resolve(values['data-dir']) : undefined,
  saveSeconds: flushMs !== undefined ? flushMs / 1000 : undefined,
  versionSeconds: commitMs !== undefined ? commitMs / 1000 : undefined,
  workspaces: values.workspaces ? resolve(values.workspaces) : undefined,
  // KURAA_GIT wins over the setting to have the git program beside libgit2 (0283).
  ...gitProgramFlag(),
}).filter(([, v]) => v !== undefined));

// --format and --feature are taken and do nothing (0201): every format and feature a host has is on, each workspace
// turning features on for itself. A service installed with them still starts.
for (const [flag, given] of [['--format', values.format], ['--feature', values.feature]] as const) {
  if (given?.length) console.log(`[kuraa] ${flag} no longer turns anything off: every one this host has is on (docs/decisions/0201)`);
}

const settings = new SettingsStore(settingsFile, flags);


// The web client named: said at once if it is not one, rather than a page that never loads (not refused: the host
// serves the app's API and git all the same).
// eslint-disable-next-line kuraa/read-not-absent -- refused: nothing started
if (values.static && !existsSync(join(values.static, 'index.html'))) {
  console.log(`[kuraa] warning: no web client in ${resolve(values.static)} (it has no index.html), so its page will not load: build it with pnpm web:build, and give --static apps/web/dist`);
}
// A folder to serve that is not there: said at once, with what makes one; with --init, made.
// eslint-disable-next-line kuraa/read-not-absent -- refused: nothing started
if (values.dir && !existsSync(values.dir)) {
  if (!values.init) {
    console.error(`[kuraa] ${resolve(values.dir)} does not exist: give a workspace's folder, or add --init to make a new workspace there`);
    process.exit(2);
  }
  mkdirSync(values.dir, { recursive: true });
  console.log(`[kuraa] made ${resolve(values.dir)}, for a new workspace`);
}

// Its data folder held (hub.lock, the desktop app's too): a second kuraa on it refused, and one beside the app, rather
// than two keeping one list, one settings and one Components folder (a workspace's folder was all either held). One there
// before that has gone is taken over.
const heldBy = await begun.hold(join(dataFolder, 'hub.lock'), { as: 'kuraa' });
if (heldBy) {
  const which = heldBy.as === 'kuraa' ? `another kuraa (process ${heldBy.pid}) serves from ${dataFolder}: stop it` : `the Kuraa app (process ${heldBy.pid}) is running, and uses ${dataFolder}: quit it`;
  console.error(`[kuraa] ${which} first, or give this one a data folder of its own with --settings <folder>/settings.json`);
  // Not this version's failing: an update's first start refused so is not gone back from (the launcher counts only a
  // start that updates itself).
  if (values['auto-update'] || values['auto-update-all']) releasedHost()?.uncountStart();
  process.exit(1);
}

console.log(`[kuraa] starting: ${values.dir ? `the workspace in ${resolve(values.dir)}` : values.workspaces ? `your workspaces in ${resolve(values.workspaces)}` : 'your workspaces'}, on ${values.host}:${port}…`);

// Every server is a hub (docs/decisions/0030-one-kind-of-server.md): of one folder (--dir), or of
// your workspaces, in --workspaces or the settings' folder.
const hub = await startHub({
  ...(values.dir ? { folder: { dir: values.dir, init: values.init } } : values.workspaces ? { root: values.workspaces } : {
    // The list lives beside the settings, so choosing another folder for new workspaces keeps it.
    registry: join(dirname(settingsFile), 'host-workspaces.json'),
  }),
  defaultRoot: defaultWorkspacesFolder(),
  // The device's one key (1040), this hub's alone: beside its list of workspaces, or in the folder it keeps them in (so
  // `pnpm dev` and the app on one computer are two devices, as they ever were); a hub of one folder has that folder's.
  ...(values.dir ? {} : { deviceKeyFile: values.workspaces ? join(values.workspaces, '.device-key.json') : join(dirname(settingsFile), 'device-key.json') }),
  settings,
  port,
  host: values.host!,
  token: accessCode,
  staticDir: values.static,
  // The Components folder (0196, step 8), beside the settings.
  componentsDir: join(dirname(settingsFile), 'components'),
  withoutComponents: values['without-components'],
  // Components an author is making (0196, step 11): loaded again as their build changes.
  componentsDev: values['component-dev'],
  allowOrigins: values['allow-origin'],
  // The device's components' options given here (1000 M1), checked as the hub starts.
  componentOptions: optionFlags({ option: values.option, rImage: values['r-image'], podman: values.podman }),
  // Your settings' workspace (0205), beside your identity: kept here unless KURAA_YOU=off; only read with KURAA_YOU=read
  // (pnpm dev, by default: 0582), as the desktop app keeps it.
  ...(process.env.KURAA_YOU === 'off' ? {} : { you: { dir: youDir(personFile()), ...(process.env.KURAA_YOU === 'read' ? { readOnly: true } : {}) } }),
  // What only flags set: more components, the sandbox, engines named.
  hosts: {
    // Kuraa's formats (0634: the host has none of its own), their services and manifests.
    types: standardTypes,
    formatServices: standardFormatServices,
    features: [...standardFeatures, ...nodeFeatures],
    manifests: [...standardManifests, ...nodeManifests, ...standardFormatManifests],
    languages: standardLanguages,
    run: {
      ...(values.engine ? { engines: values.engine } : {}),
      components: values.component ?? [],
      allowUnsandboxed: values['allow-unsandboxed'],
      ...(maxSessions !== undefined ? { maxSessions } : {}),
      ...(maxRun !== undefined ? { maxRunMs: maxRun * 60_000 } : {}),
      ...(values['allow-longer-runs'] ? { allowLongerRuns: true } : {}),
    },
  },
  // A server's ways in (0053).
  peers: Object.fromEntries(Object.entries({
    peerPort: numberFlag('peer-port', values['peer-port'], { min: 1, whole: true }),
    publicAddress: values['public-address'],
    dhtPort: numberFlag('dht-port', values['dht-port'], { min: 1, whole: true }),
    serveDht: values['serve-dht'],
    // Said as devices connect and go: its output is how whoever runs it sees it working.
    sayConnections: true,
  }).filter(([, v]) => v !== undefined)),
  // What a report holds (0936): its log now and the one put aside.
  ...(begun.logs ? { logs: begun.logs } : {}),
  log: (m) => console.log(`[kuraa] ${m}`),
}).catch((e: Error) => {
  // Why, and what to do about it where that is known (a port taken, one that needs leave).
  console.error(`[kuraa] could not start: ${e.message}`);
  const tip = startTip(e, { '--port': String(port), '--peer-port': values['peer-port'] ?? '' });
  if (tip) console.error(`[kuraa] ${tip}`);
  process.exit(1);
});
// What saving after an error nothing caught saves: every workspace's edits.
begun.saves(() => hub.hub.saveAll());
/** Every edit written and committed, the hub closed, the data folder let go of. */
const close = async () => {
  await hub.close();
  await begun.letGo();
};
if (!values.dir) console.log(`[kuraa] workspaces: ${hub.hub.root}`);
else console.log(`[kuraa] workspace: ${hub.hub.root}`);
console.log(`[kuraa] settings:  ${settingsFile}`);
if (begun.logFile) console.log(`[kuraa] log:       ${begun.logFile}`);
if (!hub.hub.owner) console.log(`[kuraa] ${OWNER_OFF}`);
console.log(`[kuraa] url:       ${hub.url}`);
console.log(`[kuraa] git:       ${gitInUse()}`);
// Said, not refused (0151): libgit2 not here (0346), so no workspace opens until it is.
const gitSays = gitWarning();
if (gitSays) console.log(`[kuraa] warning:   ${gitSays}`);
// As a service its output is a log file, so its access code is not written there: it is in the service's own settings.
const service = released?.service ?? false;
const token = service ? '<token>' : hub.token;
console.log(`[kuraa] token:     ${service ? 'KURAA_TOKEN in the service (not shown in its log)' : token}`);
// Its code in the fragment, which the browser never sends to the host (0972).
if (values.static) console.log(`[kuraa] open:      ${hub.url}/#token=${service ? token : encodeURIComponent(token)}`);
if (values.dir) {
  const [w] = hub.hub.list();
  console.log(`[kuraa] git clone: git clone http://kuraa:${token}@${hub.url.replace(/^https?:\/\//, '')}/w/${w!.id}/git ${w!.id}`);
}

console.log(`[kuraa] ready${service ? '' : ': Ctrl+C stops it, writing and committing every edit first'}`);

// Write and commit pending edits, then exit. A signal often arrives twice at once
// (from the terminal to the whole process group, and relayed by a supervisor such
// as tsx watch), so repeats are ignored; a second Ctrl+C a moment later forces exit.
let stopping = 0;
const stop = (signal: string) => {
  if (stopping) {
    if (Date.now() - stopping > 1000) {
      console.log(`[kuraa] ${signal} again: exiting without waiting`);
      process.exit(1);
    }
    return;
  }
  stopping = Date.now();
  console.log('[kuraa] stopping: writing and committing pending edits');
  void close().then(
    () => process.exit(0),
    (e: Error) => {
      console.error(`[kuraa] stopping failed: ${e.message}`);
      process.exit(1);
    },
  );
};
// A release updating itself (the server package's selfupdate.ts): it stops, saving everything, for its service to
// start the new version.
if (values['auto-update'] || values['auto-update-all']) {
  if (!released) console.log('[kuraa] --auto-update: this host runs from the repository; update it with git pull');
  else {
    // Said in hellos: a device about to update does not warn of this server, which follows (0293).
    await setUpdatesItself(true);
    released.updateItself({ log: (m) => console.log(`[kuraa] ${m}`), restart: () => stop('update') });
  }
}

stopNow = stop;
process.on('SIGINT', () => stop('SIGINT'));
process.on('SIGTERM', () => stop('SIGTERM'));
