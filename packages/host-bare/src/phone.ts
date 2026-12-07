// Kuraa's host in the iOS app (0221's step 8, 0275): the hub, as the desktop app runs it, its folders in the app's own,
// the page served on loopback. Once it serves, where it is and its access code go to the app over Bare's channel to it
// (Bare.IPC), which shows the page; and on a line of their own, for a run outside an app. From the app, on the same
// channel, a JSON object a line: what the device says of its power and network (`device`, 0389), as it changes, which
// the hub's budget is made from. Its settings, from the app
// as NAME=value arguments (the build's entry puts them in the environment):
//   KURAA_APP_DIR      the app's own folder, kept from its person (iOS: Application Support): the list of workspaces,
//                      settings, your identity and keys, what the DHT and relays need
//   KURAA_WORKSPACES_DIR  where workspaces are made and joined (iOS: Documents, which the Files app shows)
//   KURAA_WEB_DIR      the page (apps/web's build), as the app carries it
//   KURAA_BOOTSTRAP    host:port,…: the DHT nodes to start from (tests' own network); else the public DHT's
//   KURAA_HOST_TOKEN   its access code (tests); else one of its own each time it starts
//   KURAA_HOST_PORT    the port it serves on; else, in an app, APP_PORT (one each start), and any outside one
//   KURAA_HOST_TIMINGS JSON: how soon its workspaces write and commit (HostTimings), for tests
//   KURAA_PANDOC_WASM, KURAA_TYPST_WASM, KURAA_TYPST_FONTS  pandoc, Typst and its fonts, as the app carries them (0300)
//   KURAA_BENCH        <files>: the host measured in place of the hub (bench.ts, 0327); KURAA_BENCH_ROUNDS, its rounds
//   KURAA_RENDER_PAGE  1: renders' programs run in the render page (render.html) outside an app too (tests); in an
//                      app, always (0300: V8 there runs no WebAssembly, and Bare has no WASI)
// First: libgit2's thread starts while the rest is evaluated (0358).
import '@kuraa-writer/host/early';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { standardFeatures, standardManifests } from '@kuraa-writer/features';
import { standardLanguages } from '@kuraa-writer/language-en';
import pandocFeature from '@kuraa-writer/render-pandoc';
import pandocPackage from '@kuraa-writer/render-pandoc/package.json' with { type: 'json' };
import { appPlatform, DeviceBudget, DeviceHub, DeviceMemory, DevicePeople, FIRST, gitProgramFlag, lastResort, refuseDownloads, SettingsStore, startHub, youDir, type HostTimings, type PersonStart } from '@kuraa-writer/host';
import { bench } from './bench.js';
import { moveWorkspaces } from './away.js';
import { followMoved } from './folders.js';

const env = process.env;

/** Bare, as an app's worklet has it: its channel to the app, and the app going to the background and back. */
const bare = (globalThis as {
  Bare?: { IPC?: { write(data: Uint8Array): void; on?(event: 'data', fn: (data: Uint8Array) => void): void }; on?(event: 'suspend' | 'resume' | 'wakeup', fn: (ms?: number) => void): void };
}).Bare;
/** The app's side of Bare's channel, in an app (bare-kit's worklet); none in a process of Bare's own. */
const ipc = bare?.IPC;

/**
 * The port the app's host serves on, the same at each start: the page keeps what it keeps (your name, your colour, the
 * workspace you had open) by its address, as any page does, and a new port each start would be a new page that has
 * never seen you. Taken by another app (they share the phone's loopback), any port, said in its log.
 */
const APP_PORT = 47_213;

/** How long a round in the background may take where Bare says no deadline (0327): under the system's ~30 s. */
const ROUND_MS = 25_000;
/** Of a round's time, what is kept for saving and letting go at its end (0323's suspends took well under this). */
const SAVE_MS = 5_000;

/** Whether a port is free on loopback now. */
function free(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once('error', () => resolve(false));
    probe.listen(port, '127.0.0.1', () => probe.close(() => resolve(true)));
  });
}

/**
 * Someone signed in beside the window's person (0479, step 6): their hub's port and access code kept in their data, as
 * the app's are its own, so their page keeps what it keeps by its address from one start to the next. Their port taken
 * meanwhile, any.
 */
async function besideAddress(data: string): Promise<{ port: number; token: string }> {
  let kept: { port?: unknown; token?: unknown } = {};
  try {
    kept = JSON.parse(readFileSync(join(data, 'hub-address.json'), 'utf8')) as typeof kept;
  } catch {
    // None yet: their first start beside the others.
  }
  const token = typeof kept.token === 'string' && kept.token.length >= 16 ? kept.token : randomBytes(18).toString('base64url');
  const port = typeof kept.port === 'number' && Number.isInteger(kept.port) && kept.port > 1024 && kept.port < 65_536 && (await free(kept.port)) ? kept.port : 0;
  return { port, token };
}

/** Their hub's address kept for the next start (besideAddress). */
function keepAddress(data: string, url: string, token: string): void {
  try {
    mkdirSync(data, { recursive: true });
    writeFileSync(join(data, 'hub-address.json'), `${JSON.stringify({ port: Number(new URL(url).port), token })}\n`);
  } catch {
    // Kept or not, the hub runs; their page is a new one next time.
  }
}

/** A line to the app: a JSON object (where the page is, why it failed, a line of its log, that it is suspended). */
function tell(o: Record<string, unknown>): void {
  ipc?.write(Buffer.from(`${JSON.stringify(o)}\n`));
}

/** Whatever it is given, as a line of text (console's arguments). */
function line(args: unknown[]): string {
  return args.map((a) => {
    if (typeof a === 'string') return a;
    if (a instanceof Error) return a.stack ?? a.message;
    try {
      return JSON.stringify(a) ?? String(a);
    } catch {
      return String(a);
    }
  }).join(' ');
}

// What the host and everything in it say on the console, to the app too, which logs it where Console.app and Xcode see
// it (an app's worklet has no console anyone sees): its own log lines (say, below) and every library's.
if (ipc) {
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    const was = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      was(...args);
      try {
        tell({ log: line(args), level });
      } catch {
        // The channel closed: the app is ending.
      }
    };
  }
}

/** What the device saves (0389): the app tells the device's facts, from before the hub starts. */
const budget = new DeviceBudget();

/** What the device says of its memory (0401): the app tells it when the system warns that memory is short. */
const memory = new DeviceMemory();

/**
 * What the app offers its host of the platform (0391), as it said starting the worklet (KURAA_PLATFORM): each call a
 * line to the app (`{ call, service, method, args }`), answered on a line of its own (`{ answer, ok }`). None outside an
 * app.
 */
const fromApp = appPlatform(ipc ? env.KURAA_PLATFORM : undefined, (call) => tell({ ...call }));

/**
 * What the app says, a JSON object a line: `{ device }`, the device's facts; `{ memory }`, memory short (0401);
 * `{ answer }`, its answer to a call.
 */
function heard(text: string): void {
  let o: unknown;
  try {
    o = JSON.parse(text);
  } catch {
    return;
  }
  if (o && typeof o === 'object' && 'device' in o) budget.setFacts((o as { device: unknown }).device);
  else if (o && typeof o === 'object' && 'memory' in o) memory.short((o as { memory: unknown }).memory);
  else fromApp.answered(o);
}

if (ipc?.on) {
  let said = Buffer.alloc(0);
  ipc.on('data', (data) => {
    said = Buffer.concat([said, data]);
    for (let end = said.indexOf(10); end >= 0; end = said.indexOf(10)) {
      heard(said.subarray(0, end).toString('utf8'));
      said = said.subarray(end + 1);
    }
  });
}

async function main(): Promise<void> {
  const app = env.KURAA_APP_DIR;
  if (!app) throw new Error('KURAA_APP_DIR, the app’s own folder, is not set');
  mkdirSync(app, { recursive: true });
  // Your identity and its keys, and what the DHT and relays keep, in the app's folder (person.ts, dht.ts and relay.ts
  // read these): a phone's own, as a computer's are in ~/.kuraa, never among the workspaces the Files app shows.
  // The people kept on the phone (0402): the first one's identity in the app's folder, as before, each other's in a
  // folder of their own beneath it; KURAA_PERSON is set to the signed-in person's as their hub starts. One given (the
  // tests) is the only one.
  const people = env.KURAA_PERSON ? undefined : new DevicePeople(join(app, 'people.json'));
  env.KURAA_DHT_NODES ??= join(app, 'dht-nodes.json');
  env.KURAA_RELAY_KEY ??= join(app, 'relay.json');
  // What it says, to its log in the app's folder too: an app's worklet has no console anyone sees.
  const logFile = join(app, 'host.log');
  const say = (m: string) => {
    console.log(`[kuraa] ${m}`);
    try {
      appendFileSync(logFile, `${new Date().toISOString()} ${m}\n`);
    } catch {
      // Its log is no reason to stop.
    }
  };
  // No renderer or voice fetched (pandoc, Typst, LibreOffice, ONNX Runtime): code, which an app may not fetch to run.
  if (ipc) refuseDownloads('Not on this device: an iPhone app may not download the code this needs.');
  // Measured, in place of the hub (bench.ts, 0327): what it says, to the app, which shows it.
  if (env.KURAA_BENCH) {
    const table = await bench({
      dir: join(app, 'bench'),
      files: Number(env.KURAA_BENCH) || 5000,
      rounds: Number(env.KURAA_BENCH_ROUNDS) || 3,
      say,
      memory: (label) => tell({ memory: label }),
    });
    tell({ bench: table });
    return;
  }
  const root = env.KURAA_WORKSPACES_DIR ?? join(app, 'Workspaces');
  say(`starting: workspaces in ${root}, git ${env.KURAA_GIT ?? 'the program'}`);
  let port = Number(env.KURAA_HOST_PORT ?? (ipc ? APP_PORT : 0));
  if (port && !env.KURAA_HOST_PORT && !(await free(port))) {
    say(`port ${port} is taken: serving on another, where the page has kept nothing`);
    port = 0;
  }
  // Each person's list of workspaces (the first one's in the app's folder, each other's in theirs), followed wherever
  // the app's folders moved, all before any hub reads one.
  const registryOf = (data: string) => join(data, 'host-workspaces.json');
  followMoved((people?.read().people ?? [{ folder: FIRST }]).map((p) => registryOf(DevicePeople.dataOf(app, p.folder))), join(app, 'folders.json'), { app, root }, say);
  const flagged = {
    ...(env.KURAA_BOOTSTRAP ? { bootstrap: env.KURAA_BOOTSTRAP.split(',') } : {}),
    // No git program on a phone (KURAA_GIT=libgit2-alone): Settings shows the setting as given (0283).
    ...gitProgramFlag(),
  };
  // Its own each time it starts, unless one is given (KURAA_HOST_TOKEN: tests, and trying it from a computer); the
  // same for everyone on the phone, whose page then only loads again as they switch (0402).
  const token = env.KURAA_HOST_TOKEN || randomBytes(18).toString('base64url');
  // The workspaces of everyone signed out out of the Files app's sight, and this person's back where they were (0402);
  // everyone's signed in, the window's and those beside it, left in sight (0479).
  const awayOf = (folder: string) => join(app, 'away', folder || 'first');
  const inSight = (person: PersonStart) => {
    if (!people) return;
    const signedIn = new Set([people.signedIn(), ...people.alsoSignedIn(), person.folder]);
    for (const { folder } of people.read().people) {
      if (signedIn.has(folder)) continue;
      const n = moveWorkspaces(registryOf(DevicePeople.dataOf(app, folder)), root, awayOf(folder), say);
      if (n) say(`${n} workspace${n === 1 ? '' : 's'} of someone signed out put out of the Files app's sight`);
    }
    moveWorkspaces(registryOf(person.data), awayOf(person.folder), root, say);
  };
  /** Someone signed out beside the window's person (0479): their workspaces out of sight at once, their hub closed. */
  const outOfSight = (folder: string) => {
    const n = moveWorkspaces(registryOf(DevicePeople.dataOf(app, folder)), root, awayOf(folder), say);
    if (n) say(`${n} workspace${n === 1 ? '' : 's'} of someone signed out put out of the Files app's sight`);
  };
  const startFor = async (person: PersonStart) => {
    inSight(person);
    const beside = person.alongside ? await besideAddress(person.data) : null;
    return startHub({
      registry: registryOf(person.data),
      // Each other person's workspaces in a folder by their name, in what the Files app shows (0402).
      defaultRoot: person.folder === FIRST ? root : () => join(root, person.label()),
      settings: new SettingsStore(join(person.data, 'settings.json'), flagged),
      ...(person.people ? { people: person.people, systemSearch: { file: join(person.data, '.kuraa-system-search.json'), owner: person.folder } } : {}),
      budget,
      memory,
      // The app's platform, for the host (0391): the system's notifications, from a round in the background too.
      platform: fromApp.platform,
      host: '127.0.0.1',
      // The window's on the app's port and code, whoever is in it; someone signed in beside them (0479) on any port,
      // with a code of their own.
      port: beside ? beside.port : port,
      token: beside ? beside.token : token,
      staticDir: env.KURAA_WEB_DIR,
      // None from elsewhere: a phone loads what the app carries (0196's components from a folder are a computer's).
      withoutComponents: true,
      // Rendering and importing (0300): pandoc and Typst, which the app carries, run in its render page.
      renderPage: !!ipc || env.KURAA_RENDER_PAGE === '1',
      you: { dir: youDir(person.file) },
      // Whose hub it is (0479): their identity's file, never a default for the whole process.
      personFile: person.file,
      // Of the features that run code (0427 §6), the one a phone can use: Markdown rendered, and documents imported
      // (0300), by render-pandoc. Your personal backup (0383) is a feature now (0422), among Kuraa's own: over https,
      // with a token you give it or one your other computers share with it (0206); libgit2 signs in with it, and a phone
      // has no SSH key.
      hosts: {
        features: [...standardFeatures, pandocFeature],
        manifests: [...standardManifests, pandocPackage.kuraa],
        languages: standardLanguages,
        ...(env.KURAA_HOST_TIMINGS ? { timings: JSON.parse(env.KURAA_HOST_TIMINGS) as Partial<HostTimings> } : {}),
      },
      log: say,
    });
  };
  // The signed-in person's hub (0402), one at a time, each on the port the first took, so the page only loads again.
  const device = new DeviceHub({
    people,
    data: app,
    // Signed out, their workspaces leave Documents, which the Files app shows (inSight).
    outOfSight: true,
    registryOf,
    start: async (person) => {
      const h = await startFor(person);
      if (!person.alongside) port = Number(new URL(h.url).port) || port;
      else keepAddress(person.data, h.url, h.token);
      return h;
    },
    // Everyone's page in the app's one window, switching between them (0479, step 6).
    oneWindow: true,
    // The pages of everyone signed in, told the app as they change: it answers each (the platform's services).
    changed: () => tell({ pages: device.all().map((h) => h.url) }),
    // Memory short: the hubs of those beside the window's person closed first (0479).
    memory,
    signedOut: outOfSight,
    log: say,
  });
  const started = await device.ensure();
  // An error nothing caught: said, everything saved that can be, and the host goes on, as the desktop app's does
  // (lastresort.ts); Bare would otherwise end the app at the first.
  lastResort({ log: (m) => say(m), save: async () => void (await Promise.all(device.all().map((h) => h.hub.saveAll()))), stop: () => void device.stop() });
  // The app going to the background (it suspends the worklet): every workspace saved and committed, its devices let go
  // of and the DHT node quiet, then the app told, which lets the system stop it; back, every workspace's devices
  // reached again.
  bare?.on?.('suspend', () => {
    const started = Date.now();
    say('to the background: saving');
    // Everyone's signed in (0479), the window's and those beside it.
    void Promise.all(device.all().map((h) => h.hub.suspend())).then(
      () => say(`suspended in ${Date.now() - started} ms`),
      (e: Error) => say(`could not suspend: ${e.message}`),
    ).finally(() => tell({ suspended: true }));
  });
  // Each time the app comes back: a round under way when it does leaves the host as it is, the app's again.
  let back = 0;
  bare?.on?.('resume', () => {
    back++;
    say('back from the background');
    for (const h of device.all()) void h.hub.resume().catch((e: Error) => say(`could not resume: ${e.message}`));
  });
  // Woken in the background by the app, which the system gave a little time to sync (0327), or by a push (0400): every
  // workspace's devices reached, waited on until they and it have taken each other's work, then everything saved and
  // let go of again, all before Bare's deadline (in ms), when it idles. Everyone's signed in (0479), side by side in the
  // time given. The app told how it went, which ends its time.
  let rounding = false;
  bare?.on?.('wakeup', (deadline) => {
    if (rounding) return;
    rounding = true;
    const was = back;
    const within = Math.max(1000, (deadline && deadline > 0 ? deadline : ROUND_MS) - SAVE_MS);
    say(`woken to sync, for ${within} ms`);
    void (async () => {
      try {
        const hubs = device.all();
        if (!hubs.length) throw new Error('no one’s hub is running (someone is switching)');
        await Promise.all(hubs.map(async (h) => {
          const round = await h.hub.round(within);
          const whose = hubs.length > 1 ? `${h.hub.root}: ` : '';
          say(`${whose}synced: ${round.settled} of ${round.workspaces} workspaces in step, with ${round.met} devices, in ${round.ms} ms (the first device let in after ${round.metMs ?? '–'} ms; fetching or serving for ${round.busyMs} ms)`);
        }));
      } catch (e) {
        say(`could not sync: ${(e as Error).message}`);
      }
      if (back === was) await Promise.all(device.all().map((h) => h.hub.suspend().catch((e: Error) => say(`could not suspend: ${e.message}`))));
    })().finally(() => {
      rounding = false;
      tell({ round: true, back: back !== was });
    });
  });
  tell({ url: started.url, token: started.token });
  say(`serving ${started.url}`);
  // For a run outside an app (the tests): its access code on a line of its own. Never in an app, whose console goes to
  // the system log.
  if (!ipc) console.log(`KURAA_READY ${started.url} ${started.token}`);
}

main().catch((e: Error) => {
  console.error(`KURAA_FAILED ${e.stack ?? e.message}`);
  try {
    if (env.KURAA_APP_DIR) appendFileSync(join(env.KURAA_APP_DIR, 'host.log'), `${new Date().toISOString()} failed: ${e.stack ?? e.message}\n`);
  } catch {
    // As above.
  }
  tell({ failed: e.message });
});
