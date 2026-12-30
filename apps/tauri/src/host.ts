// The desktop app's hub, in the Node the Tauri app carries (decision 0127): what
// the Electron app's main process does with the host, without its windows. The
// shell (src-tauri/src/desktop.rs) starts it, and asks it things over stdin, one
// JSON line each ({ id, op, ... }); it answers on stdout, on lines starting
// `@kuraa <tag> ` ({ id, ok } or { id, error }; or { event }, unasked), the tag the
// shell made for this start and gave it in KURAA_SHELL_TAG (0966: a log line, or
// what a program it starts writes, never taken for one). Every other line it
// writes is its log, each line of which it writes so that none begins as one of
// those (deviceEntry.ts, keepConsole), and also keeps in a file (log.ts's rules, as
// the Electron app does: decision 0053).
//
//   start      this app's hub, started if it is not running: { url, token, root }
//   once       a code good once and for a minute that a page at the hub's address trades for its access code (0976):
//              Open in Browser's, so the browser's command line carries no lasting code: { url, code }
//   stop       the hub stopped (it writes and commits pending edits): joining another host, or leaving
//   inspect    a folder, before it is added: { dir, repoRoot, entries }
//   add        a folder added to the workspaces (made a repository if `init`), the hub started: { id, path }
//   identity   git's name and email, for a folder or in general
//   join       whether a host takes an access code: an error to show, or null
//   log        a line from the shell, for the log
//   updateHold whether to hold a release (its `version`, `protocol`, `min`; `anyway`: the person said Update Anyway)
//              for the servers of the workspaces it would no longer sync with that do not update themselves (0293,
//              update-hold.ts): { hold, servers: [{ workspace, server, release }] }, the week's hold kept here
//   workspaceFolders  the folders of the workspaces of every hub running here: files dragged out are carried only from
//              within them (0469, 0613 §4.10)
//   device     what the device says of its power and network (0389: the platform's `device` facts), told by the
//              shell as they change, and once at start: the hub's budget made from them (unanswered)
//   budget     what the device may spend now (0389): { battery, data, online }, the facts with this device's choices
//   looks      whether the app looks for updates on its own (0964): { on }, off where anyone signed in here turned it
//              off in Settings (each person's hub keeps their own choice; the app is everyone's, so one is enough)
//   lookNow    the person asked for updates (Check for Updates…): each hub reads Kuraa's catalogue of components now
//              (0944), whether or not it looks on its own (unanswered)
//   memory     memory short on the device (0401: a Mac's memory-pressure source), { level: 'low' | 'critical' }:
//              what can be made again let go of (unanswered)
//   notice     the person told something while Kuraa is not in front (0391: an update ready), where they want it
//   answer     the app's answer to a call of the host's to its platform (0391): { answer, ok } or { answer, error }
//   quit       the hub stopped, and this process gone
//
// It asks the app's platform too (0391: the platform for the host, as KURAA_PLATFORM says the app offers it):
// `{ call, service, method, args }`, answered by `answer`.
// Unasked: `newer` (a device runs a newer kuraa: the shell looks for an update); `data` (data may be spent again, 0389:
// an update not downloaded while it was saved is downloaded now); `saved`
// (quitting, every workspace's edits are written and committed: what is left may be cut short, 0131).
// Its stdin closing (the shell gone) stops it as `quit` does, gone within a minute however far that has got (0613 L9).
// Its hubs hold the data folder (`hub.lock`): a start while one before is still closing waits for it to go.
//
// It takes the Electron app's flags (main.ts), which the shell passes on as it
// was given them: --open, --join and --token say what to show first (`hello`);
// the others set what runs, as there. Its data is the Electron app's, in the same
// folder (preferences.json, workspaces.json), so moving from that app to this one
// keeps everything: the shell says where, in KURAA_USER_DATA, as it has worked it
// out (code.rs, data_folder: one rule, in one language, 0613 2G), and where the
// log is kept, in KURAA_LOGS. KURAA_TIMINGS shortens the host's timings (tests).
// It brings no git program of its own (0288).
// First: libgit2's thread starts while the rest is evaluated (0358).
import '@kuraa-writer/host/early';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { appBegan, startLine, deviceEntry, deviceStart, DevicePeople, FIRST, defaultWorkspacesFolder, endChildGroups, gitIdentity, gitInUse, gitProgramFlag, inspectFolder, onNewerRelease, optionFlags, onNewerVersion, readSecretFile, kuraaHome, setKuraaVersion, SettingsStore, useGitProgram, type CloseOptions, type DeviceHubFor, type HostTimings, type PersonStart, type RunningHub, type Settings } from '@kuraa-writer/host';
import { jsonLines } from '@kuraa-writer/host/json-lines';
import { nodeFeatures, nodeManifests, standardFeatures, standardFormatManifests, standardFormatServices, standardManifests, standardTypes } from '@kuraa-writer/own-components/node';
import { standardLanguages } from '@kuraa-writer/language-en';
import { personHub, personWindow } from './person-windows.js';
import { updateHold } from './update-hold.js';

const { values: flags } = parseArgs({
  args: process.argv.slice(2),
  options: {
    open: { type: 'string' }, join: { type: 'string' }, token: { type: 'string' }, 'token-file': { type: 'string' },
    engine: { type: 'string', multiple: true }, env: { type: 'string' }, format: { type: 'string', multiple: true }, feature: { type: 'string', multiple: true },
    component: { type: 'string', multiple: true }, 'without-components': { type: 'boolean' }, 'allow-unsandboxed': { type: 'boolean' },
    workspaces: { type: 'string' },
    option: { type: 'string', multiple: true },
    'r-image': { type: 'string', multiple: true },
    podman: { type: 'string' },
  },
  strict: false,
  allowPositionals: true,
});
const list = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined);
const text = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

/** The app's data folder, as the shell has worked it out (code.rs, data_folder): only the shell starts this. */
function dataFolder(): string {
  const given = process.env.KURAA_USER_DATA;
  if (given) return resolve(given);
  console.error('[desktop] KURAA_USER_DATA, the app’s data folder, is not set: the app starts its host with it');
  process.exit(2);
}
const DATA = dataFolder();

/**
 * The tag the shell made for this start (0966), which only its lines to the shell carry: known to this process alone,
 * taken out of its environment so that no program it starts (git, a renderer), writing to the same output, has it to
 * write a line the shell would take for one of this process's.
 */
function shellTag(): string {
  const tag = process.env.KURAA_SHELL_TAG;
  delete process.env.KURAA_SHELL_TAG;
  if (tag && /^[0-9a-f]{32,}$/.test(tag)) return tag;
  console.error('[desktop] KURAA_SHELL_TAG, the tag of its lines to the app, is not set: the app starts its host with it');
  process.exit(2);
}
const TAG = shellTag();

/** A line to the shell: its tag, then the message, one line (JSON escapes every line break in it). */
function tell(message: object): void {
  process.stdout.write(`@kuraa ${TAG} ${JSON.stringify(message)}\n`);
}

/**
 * The start every device's host passes through (deviceStart.ts, 1000 S1). What the console says, kept in the log file too
 * (as the Electron app's log.ts): where the shell says (KURAA_LOGS: on a Mac, where the system keeps apps' logs, as
 * Electron's app.getPath('logs')), else with the data. An error nothing caught, from here: said, every workspace's
 * edits saved that can be, and the app goes on; errors coming too fast quit, saving first.
 */
const begun = deviceStart({
  log: { file: join(process.env.KURAA_LOGS || join(DATA, 'logs'), 'kuraa.log') },
  errors: { say: (m) => console.error(`[kuraa] ${m}`), stop: () => void quit() },
});
const { logFile } = begun;
const VERSION = process.env.KURAA_APP_VERSION || null;
console.log(`[desktop] kuraa ${VERSION ?? '(from the repository)'} on ${process.platform} ${process.arch}`);
// How its start went (0981): when the app began, as it says, and how long after the host's code had been read.
appBegan(process.env.KURAA_APP_STARTED);
{
  const read = startLine('the host’s code read');
  if (read) console.log(`[desktop] ${read}`);
}

// --format and --feature are taken and do nothing (0201): every format and feature the host has is on.
for (const flag of ['format', 'feature'] as const) if (list(flags[flag])) console.log(`[desktop] --${flag} no longer turns anything off: every one the host has is on`);

/** The settings flags set, which win over the preferences, and which the Preferences dialog shows as such. */
function flagSettings(): Partial<Settings> {
  const engines = list(flags.engine);
  return {
    ...(engines ? { runCode: engines.some((e) => e !== 'none') } : {}),
    ...(text(flags.env) ? { environment: text(flags.env) } : {}),
    ...(text(flags.workspaces) ? { workspaces: resolve(text(flags.workspaces)!) } : {}),
    // KURAA_GIT wins over the setting to have the git program beside libgit2 (0283).
    ...gitProgramFlag(),
  };
}
// Its preferences: the hub's settings, where the Electron app keeps them.
const settings = new SettingsStore(join(DATA, 'preferences.json'), flagSettings());
useGitProgram(settings.current.gitProgram);
// Which git: the release's smoke test reads it, to know the app it built loads libgit2 where it carries it.
console.log(`[desktop] git: ${gitInUse()}`);

/** Automated tests may shorten the host's timings (KURAA_TIMINGS): they win over the preferences. */
function testTimings(): Partial<HostTimings> {
  try {
    return JSON.parse(process.env.KURAA_TIMINGS ?? '{}') as Partial<HostTimings>;
  } catch {
    return {};
  }
}

/** Where the hub's address is kept from one start to the next (0244). */
const ADDRESS = join(DATA, 'hub-address.json');

/**
 * The people kept on this computer (0402), each in a folder of their own in ~/.kuraa (0705), listed in
 * ~/.kuraa/people.json; none where the person is given (KURAA_PERSON: the tests, `pnpm try`), who is then the only one.
 */
const PEOPLE = process.env.KURAA_PERSON ? undefined : new DevicePeople(join(kuraaHome(), 'people.json'), [DATA]);

/** A person's window as the shell is told it: the device's first person's by the tag they always had (0705). */
const windowOf = (folder: string) => personWindow(folder, PEOPLE ? PEOPLE.isFirst(folder) : folder === FIRST);

/**
 * The app's data folder held by this process's hubs (0613 L9: `hub.lock`), taken as the first starts: a hub of a start
 * before, still closing after its shell went (it has SHELL_GONE_MS), is waited for, so that two never work on one
 * person's workspaces at once. One still there well after it should have gone is started beside, as before, and said.
 * The `kuraa` host, on the same folder (a Mac's default for both), is not closing: refused at once, saying so, and asked
 * again as the app next asks for its hub (1000 S1).
 */
class DataInUse extends Error {}
let dataHeld: Promise<void> | null = null;
function holdData(): Promise<void> {
  dataHeld ??= begun.hold(join(DATA, 'hub.lock'), { as: 'app', waitMs: (by) => (by.as === 'kuraa' ? 0 : SHELL_GONE_MS + 15_000), say: (m) => console.log(`[desktop] ${m}`) }).then(
    (by) => {
      if (by?.as === 'kuraa') {
        dataHeld = null;
        throw new DataInUse(`The kuraa command is running on this computer (process ${by.pid}) and uses the same data. Stop it, then open Kuraa again.`);
      }
      if (by) console.error(`[desktop] the hub of process ${by.pid} has still not closed: started beside it`);
    },
    (e: Error) => console.error(`[desktop] the data folder could not be held: ${e.message}`),
  );
  return dataHeld;
}

/**
 * A person's hub, as this app has it (the rest as every device's: deviceEntry.ts): once the data folder is held.
 * The port and access code it had last time, so a browser it was opened in finds it again (0244); the same for
 * everyone on the computer, whose page then only loads again as they switch (0402). Someone signed in beside the
 * window's person (0479): an address of their own, kept in their data, so a page of theirs finds it again.
 */
async function hubFor(person: PersonStart): Promise<DeviceHubFor> {
  await holdData();
  // Each person's preferences and list in their own folder of the app's data (0705; the app's own preferences.json, the
  // device's), but where one person is given (KURAA_PERSON); their workspaces in a folder by their name beside the first
  // person's (0402).
  const first = person.first === true;
  const prefs = person.data === DATA ? settings : new SettingsStore(join(person.data, 'preferences.json'), flagSettings());
  // --workspaces keeps the list in that folder; otherwise it lives with the app's own data, so it survives choosing another folder.
  const custom = text(flags.workspaces);
  const engines = list(flags.engine);
  return {
    address: { keptIn: person.alongside ? join(person.data, 'hub-address.json') : ADDRESS },
    hub: {
      ...(custom ? { root: first ? custom : `${custom} (${person.label()})` } : { registry: join(person.data, 'workspaces.json') }),
      // In the home folder, never Documents: iCloud keeps Documents on many Macs (0103). Another person's by their name,
      // as it is once the welcome has made them one.
      defaultRoot: first ? defaultWorkspacesFolder() : () => `${defaultWorkspacesFolder()} (${person.label()})`,
      settings: prefs,
      // What a report holds (0936): the log now and the one put aside; and a stop the app did not make, reported.
      ...(logFile ? { logs: [logFile, logFile.replace(/\.log$/, '.old.log')], reportStops: true } : {}),
      // The web client, served by the hub: the window shows it from there (0127).
      staticDir: join(import.meta.dirname, 'web'),
      // The Components folder (0196, step 8), in the app's data: each loaded as the hub starts, one that fails listed in
      // Settings › Components rather than stopping the app; none of them, nor those named, with --without-components.
      componentsDir: join(DATA, 'components'),
      withoutComponents: flags['without-components'] === true,
      // The device's components' options given with the app (1000 M1), checked as the hub starts.
      componentOptions: optionFlags({ option: list(flags.option), rImage: list(flags['r-image']), podman: text(flags.podman) }),
      // What only flags set: more components, the sandbox, engines named; and tests' timings.
      hosts: {
        // Kuraa's formats (0634: the host has none of its own), their services and manifests.
        types: standardTypes,
        formatServices: standardFormatServices,
        features: [...standardFeatures, ...nodeFeatures],
        manifests: [...standardManifests, ...nodeManifests, ...standardFormatManifests],
        languages: standardLanguages,
        run: {
          ...(engines ? { engines } : {}),
          components: list(flags.component) ?? [],
          allowUnsandboxed: flags['allow-unsandboxed'] === true,
        },
        timings: testTimings(),
      },
      log: (m: string) => console.log(`[hub] ${m}`),
    },
  };
}

/**
 * This app's hubs: the signed-in person's (0402), one at a time, and those signed in beside them (0479); what the
 * device saves (0389) and its memory (0401), told by the shell, kept across their stops and starts; the app's platform
 * for them (0391), each call a line to the shell, answered on stdin.
 */
const entry = deviceEntry({
  begun,
  people: PEOPLE,
  data: DATA,
  tell,
  platform: process.env.KURAA_PLATFORM,
  hubFor,
  started: (_, h) => console.log(`[desktop] hub ${h.url} on ${h.hub.root}`),
  registryOf: (data) => join(data, 'workspaces.json'),
  changed: () => peopleChanged(),
  show: (folder) => tell({ event: 'show-person', folder }),
  log: (m) => console.log(`[desktop] ${m}`),
});
const { device, budget, memory } = entry;
const fromApp = entry.platform;

/**
 * Who is signed in (0479): the window's person, those beside them with their hubs' addresses and the pages their
 * windows load (none while theirs is closed, memory short), and those kept here who may sign in beside them (their keys
 * here); each with their tag and window, ready-made (person-windows.ts). For the shell: a window for each, the Accounts
 * menu, the menu bar icon's list. None where the device keeps one person alone.
 */
async function signedIn(): Promise<object | null> {
  if (!PEOPLE) return null;
  const list = await PEOPLE.list();
  const name = (folder: string) => list.find((p) => p.folder === folder)?.name ?? null;
  const window = PEOPLE.signedIn();
  const also = PEOPLE.alsoSignedIn();
  return {
    window: { ...windowOf(window), name: name(window) },
    beside: also.map((folder) => {
      const h = device.alongside.get(folder);
      // Someone new (step 5) who has not said who they are yet: signed out without being asked how.
      return { ...windowOf(folder), name: name(folder), ...(h ? personHub(h) : {}), ...(PEOPLE.isSomeone(folder) ? {} : { new: true }) };
    }),
    kept: list.filter((p) => p.keys && !p.signedIn && p.name).map((p) => ({ ...windowOf(p.folder), name: p.name })),
  };
}

/** Told the shell, once for changes close together. */
let peopleTelling: ReturnType<typeof setTimeout> | null = null;
function peopleChanged(): void {
  if (peopleTelling) return;
  peopleTelling = setTimeout(() => {
    peopleTelling = null;
    void signedIn().then((p) => p && tell({ event: 'people', ...p }), (e: Error) => console.error(`[desktop] who is signed in: ${e.message}`));
  }, 50);
}

/** This app's hub, started if it is not running (or the one starting). */
const ensureHub = (): Promise<RunningHub> => device.ensure();

/** The hub stopped: it flushes and commits open rooms; one still starting is stopped once it has. */
const stopHub = (o: CloseOptions = {}): Promise<void> => device.stop(o);

/**
 * How long the hub is given to stop once the shell has gone (its end of stdin closed: 0613 L9), with no one left to cut
 * it short as the shell's Quit Now does: then this process goes, whatever it is still doing.
 */
const SHELL_GONE_MS = 60_000;

/** This process gone: what it started apart (git's, Podman's groups) ended, the data folder let go of. */
async function leave(code: number): Promise<never> {
  const ended = endChildGroups();
  if (ended) console.log(`[desktop] ended ${ended} program${ended === 1 ? '' : 's'} still running`);
  await begun.letGo();
  process.exit(code);
}

let quitting: Promise<never> | null = null;
let deadline: ReturnType<typeof setTimeout> | null = null;
/**
 * Stop the hub (writing and committing what is pending), and go; the shell told once everything is saved (0131), and
 * each workspace's step (0412). `within`: gone by then however far stopping has got.
 */
function quit(within?: number): Promise<never> {
  if (within !== undefined && !deadline) {
    deadline = setTimeout(() => {
      console.error(`[desktop] the hub had not stopped ${within / 1000} s after the shell went: gone without it`);
      void leave(1);
    }, within);
  }
  quitting ??= stopHub({ quitting: true, saved: () => tell({ event: 'saved' }), step: (s) => tell({ event: 'closing', ...s }) })
    .catch((e: Error) => console.error(`[desktop] stopping the hub: ${e.message}`))
    .then(() => leave(0));
  return quitting;
}

type Request = { id?: number; op?: string; [k: string]: unknown };

/** The access code in the file named (0973), out of the list of processes; one that can't be read is said in the log, and the host joined asks for its code. */
const tokenFromFile = async (): Promise<string> => {
  const file = text(flags['token-file']);
  return file ? readSecretFile(file, '--token-file').catch((e: Error) => {
    console.error(`[desktop] ${e.message}`);
    return '';
  }) : '';
};

const OPS: Record<string, (r: Request) => Promise<unknown>> = {
  hello: async () => ({
    open: text(flags.open) ? resolve(text(flags.open)!) : null,
    join: text(flags.join) ?? null,
    token: text(flags.token) ?? (await tokenFromFile()),
    log: logFile,
    home: homedir(),
  }),
  // Its data in use by the `kuraa` host (1000 S1): answered as such, not as a failure, which on an update's first start
  // would be taken for the update's.
  start: async () => {
    const h = await ensureHub().catch((e: Error) => {
      if (e instanceof DataInUse) return e;
      throw e;
    });
    if (h instanceof DataInUse) return { inUse: h.message };
    return { url: h.url, token: h.token, root: h.hub.root };
  },
  once: async () => {
    const h = await ensureHub();
    return { url: h.url, code: h.hub.onceCode() };
  },
  stop: async () => {
    await stopHub();
    return null;
  },
  inspect: async (r) => {
    const path = text(r.path);
    if (!path || !existsSync(path)) throw new Error(`There is no folder at ${path ?? ''}.`);
    return inspectFolder(path);
  },
  add: async (r) => {
    const path = text(r.path);
    if (!path) throw new Error('No folder given.');
    const h = await ensureHub();
    const w = await h.hub.places.addFolder(path, r.init === true);
    return { id: w.id, path: w.path };
  },
  identity: async (r) => gitIdentity(text(r.folder) ?? homedir()),
  join: async (r) => {
    const url = (text(r.url) ?? '').replace(/\/$/, '');
    const token = text(r.token) ?? '';
    try {
      const res = await fetch(`${url}/api/workspace`, { headers: { authorization: `Bearer ${token}` } });
      if (!res.ok) return res.status === 401 ? 'The host did not accept the access code.' : `The host could not be joined (it answered ${res.status}).`;
      // The window shows the host's own pages (0127): a host that serves none cannot be shown.
      const page = await fetch(`${url}/`);
      if (!page.ok || !(page.headers.get('content-type') ?? '').includes('text/html')) return `${url} does not serve Kuraa's pages, so the app cannot show it.`;
    } catch (e) {
      return `Cannot reach ${url}: ${(e as Error).message}`;
    }
    return null;
  },
  log: async (r) => {
    console.log(String(r.text ?? ''));
    return null;
  },
  // Whether to hold a release for the servers it would leave behind (0293), decided here (0613 §4.9): the shell shows it.
  updateHold: async (r) =>
    updateHold(
      {
        file: join(DATA, 'update-held.json'),
        leftBehind: async (release) => {
          const h = await device.whenRunning();
          return h ? h.hub.nodes.serversLeftBehind(release) : [];
        },
        log: (line) => console.log(line),
      },
      { version: text(r.version) ?? '', protocol: r.protocol, min: r.min, anyway: r.anyway === true },
    ),
  // The workspaces' folders, of every hub running here (the window's person's and those beside them): the shell carries
  // files dragged out of a page only from within them (0469, 0613 §4.10).
  workspaceFolders: async () => [device.current, ...device.alongside.values()].flatMap((h) => h?.hub.list().map((w) => w.path) ?? []),
  device: async (r) => {
    budget.setFacts(r.facts);
    return null;
  },
  budget: async () => budget.budget(),
  // Whether the app looks for updates on its own (0964): not where anyone signed in here turned that off; no hub
  // running, as the app's own preferences say.
  looks: async () => {
    await device.whenRunning();
    const hubs = [device.current, ...device.alongside.values()].flatMap((h) => (h ? [h.hub] : []));
    return { on: hubs.length ? hubs.every((h) => h.device.looksForUpdates()) : settings.current.lookForUpdates !== false };
  },
  // Check for Updates…: the components' catalogue read now too (0944), asked for, so even where looking is off.
  lookNow: async () => {
    for (const h of [device.current, ...device.alongside.values()]) {
      void h?.hub.components.readCatalogue(true).catch((e: Error) => console.log(`[desktop] the catalogue, asked for: ${e.message}`));
    }
    return null;
  },
  memory: async (r) => {
    memory.short(r.level);
    return null;
  },
  // Who is signed in (0479), as the shell is told it as it changes.
  people: async () => signedIn(),
  // Someone kept here signed in beside the others (0479: the Accounts menu's New Window As): their hub's address and code.
  signInAlso: async (r) => {
    const folder = text(r.folder) ?? '';
    const h = await device.signInAlso(folder);
    return { ...windowOf(folder), ...personHub(h) };
  },
  // Someone new signed in beside the others (step 5: the Accounts menu's Someone New…): their hub, for its welcome.
  signInNew: async () => {
    const { folder, hub: h } = await device.signInNew();
    return { ...windowOf(folder), ...personHub(h) };
  },
  // The Accounts menu's Sign Out: the person of the window in front signed out, their workspaces and keys kept (Settings ›
  // You's Sign out… is where they are removed too). Someone beside the others (`folder`), their hub alone closed; else
  // the window's person, the app's hub then started for whoever uses it next (the shell loads its page again).
  signOut: async (r) => {
    const folder = text(r.folder);
    if (folder === undefined) await device.switchTo(null);
    else await device.signOutAlso(folder);
    return null;
  },
  // Someone new's window closed before they said who they are (0675): signed out, as there is nothing of theirs to keep.
  // Refused where they have been made meanwhile: their window is then hidden, as anyone's is.
  signOutNew: async (r) => {
    await device.signOutNew(text(r.folder) ?? '');
    return null;
  },
  // Whose window is in front (0479): their hub kept while memory is short, and started again where it was closed.
  front: async (r) => {
    if (!PEOPLE) return null;
    const h = await device.front(text(r.folder) ?? '');
    return h ? personHub(h) : null;
  },
  notice: async (r) => {
    device.current?.hub.notice(r.notice);
    return null;
  },
  answer: async (r) => {
    fromApp.answered(r);
    return null;
  },
  quit: () => quit(),
};

const fromShell = jsonLines((said) => {
  if (!said || typeof said !== 'object') return console.error(`[desktop] not understood from the shell: ${JSON.stringify(said).slice(0, 200)}`);
  const r = said as Request;
  const op = OPS[r.op ?? ''];
  if (!op) return tell({ id: r.id, error: `No such request: ${String(r.op)}` });
  op(r).then(
    (ok) => tell({ id: r.id, ok: ok ?? null }),
    (e: Error) => tell({ id: r.id, error: e.message }),
  );
}, {
  notJson: (text) => console.error(`[desktop] not understood from the shell: ${text}`),
  tooLong: (bytes) => console.error(`[desktop] a line from the shell of ${bytes} bytes, too long to take: dropped`),
});
// The shell gone (its end of stdin closed): stopped as quitting does, within a minute, as no one is left to cut it short.
process.stdin.on('data', fromShell).on('end', () => void quit(SHELL_GONE_MS)).on('close', () => void quit(SHELL_GONE_MS));

// Data may be spent again (0389): the shell told, which downloads an update it did not while data was saved.
let dataSaved = budget.budget().data === 'save';
budget.onBudget((b) => {
  if (dataSaved && b.data !== 'save') tell({ event: 'data' });
  dataSaved = b.data === 'save';
});
// Which version this is, said to other devices (0099): one on an older release learns a newer is out.
await setKuraaVersion(VERSION);
// A device of a workspace runs a newer kuraa: this one does not sync with it until updated, so the shell looks now.
void onNewerVersion(() => tell({ event: 'newer' }));
// One runs a newer release, speaking the same protocol (0099): looked for now too, as installed apps would later.
void onNewerRelease(() => tell({ event: 'newer' }));
// Signals stop it as quitting does (a terminal's Ctrl+C, the system shutting down).
process.on('SIGINT', () => void quit());
process.on('SIGTERM', () => void quit());
tell({ event: 'ready' });
