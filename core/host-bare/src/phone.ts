// Kuraa's host in the iOS app (0221's step 8, 0275): the hub, as the desktop app runs it, its folders in the app's own,
// the page served on loopback. Once it serves, where it is and its access code go to the app over Bare's channel to it
// (Bare.IPC), which shows the page; and on a line of their own, for a run outside an app. From the app, on the same
// channel, a JSON object a line: what the device says of its power and network (`device`, 0389), as it changes, which
// the hub's budget is made from. Its settings, from the app
// as NAME=value arguments (the build's entry puts them in the environment):
//   KURAA_APP_DIR      the app's own folder, kept from its person (iOS: Application Support): the list of workspaces,
//                      settings, your identity and keys, what the DHT and relays need
//   KURAA_WORKSPACES_DIR  where workspaces are made and joined (iOS: Documents, which the Files app shows)
//   KURAA_WORKSPACES_SHOWN  what the Files app calls that folder (iOS: On My iPhone › Kuraa), said in place of its path
//   KURAA_APP_VERSION  the app's release: shown in Settings, and said to the workspaces' other devices
//   KURAA_STARTED_AGAIN  why the app started its host again, where it did (1015): said in the log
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
import { codeBegan } from '@kuraa-writer/host/early';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { bareFeatures, bareManifests, standardFeatures, standardFormatManifests, standardFormatServices, standardManifests, standardTypes } from '@kuraa-writer/own-components/bare';
import { standardLanguages } from '@kuraa-writer/language-en';
import { appBegan, startLine, deviceEntry, deviceStart, DevicePeople, FIRST, gitProgramFlag, newHubToken, portFree, refuseDownloads, setKuraaVersion, SettingsStore, type DeviceEntry, type DeviceHubFor, type HostTimings, type PersonStart } from '@kuraa-writer/host';
import { jsonLines } from '@kuraa-writer/host/json-lines';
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

/** A line to the app: a JSON object (where the page is, why it failed, a line of its log, that it is suspended). */
function tell(o: object): void {
  ipc?.write(Buffer.from(`${JSON.stringify(o)}\n`));
}

/**
 * The device's hubs, with what they share (deviceEntry.ts): what the device saves (0389), its memory (0401), and what
 * the app offers its host of the platform (0391), as it said starting the worklet (KURAA_PLATFORM), each call a line to
 * the app (`{ call, service, method, args }`), answered on a line of its own (`{ answer, ok }`); none outside an app.
 * Made in `main`, once the app's folder is known.
 */
let entry: DeviceEntry | null = null;

// The start every device's host passes through (deviceStart.ts, 1000 S1). What the host and everything in it say on the
// console (its own log lines, `say` below, and every library's): in its log in the app's folder (put aside once large),
// and to the app, which logs it where Console.app and Xcode see it (an app's worklet has no console anyone sees). An
// error nothing caught, from here, before the start, its longest stretch of work (1000 B6): said, everything saved that
// can be, and the host goes on, as the desktop app's does (lastresort.ts); Bare would otherwise end the app at the first.
const begun = deviceStart({
  log: {
    ...(env.KURAA_APP_DIR ? { file: join(env.KURAA_APP_DIR, 'host.log') } : {}),
    ...(ipc ? { also: (log: string, level: string) => tell({ log, level }) } : {}),
  },
  errors: { say: (m) => console.log(`[kuraa] ${m}`), stop: () => void entry?.device.stop() },
});
const { logFile } = begun;

// How its start went (0981): when the app began, as it says, and how long after the host's code had been read.
appBegan(env.KURAA_APP_STARTED);
{
  // What came before it (1091): the app asking for its host, and the first of its code run.
  const asked = Number(env.KURAA_HOST_ASKED);
  for (const line of [asked > 0 ? startLine('the host asked for', asked) : null, startLine('the first of its code run', codeBegan), startLine('the host’s code read')]) if (line) console.log(line);
}

/** What the app says before then: the device's facts, from before the hub starts. */
const early: unknown[] = [];

/**
 * What the app says, a JSON object a line: `{ device }`, the device's facts; `{ memory }`, memory short (0401);
 * `{ answer }`, its answer to a call; `{ start, at }`, a step of its start, and when it came.
 */
function heard(o: unknown): void {
  // A step of the app's own start (1091), as it came: said in the log beside the host's.
  if (o && typeof o === 'object' && 'start' in o) {
    const { start, at } = o as { start: unknown; at?: unknown };
    const line = startLine(String(start), Number(at));
    if (line) console.log(line);
    return;
  }
  if (!entry) return void early.push(o);
  // Memory short (0401), and the network changed under the phone (0985: Wi-Fi to cellular, one Wi-Fi to another),
  // online all the while: the start's (deviceStart), told every hub.
  if (begun.heard(o)) return;
  if (o && typeof o === 'object' && 'device' in o) entry.budget.setFacts((o as { device: unknown }).device);
  else entry.platform.answered(o);
}

if (ipc?.on) ipc.on('data', jsonLines(heard));

async function main(): Promise<void> {
  const app = env.KURAA_APP_DIR;
  if (!app) throw new Error('KURAA_APP_DIR, the app’s own folder, is not set');
  mkdirSync(app, { recursive: true });
  // Your identity and its keys, and what the DHT and relays keep, in the app's folder (person.ts, dht.ts and relay.ts
  // read these): a phone's own, as a computer's are in ~/.kuraa, never among the workspaces the Files app shows.
  // The people kept on the phone (0402), each in a folder of their own beneath it, the first one's too (0705), their own
  // data with them. One given (KURAA_PERSON: the tests) is the only one. What else is in the app's folder is the app's:
  // its log, the workspaces of those signed out, where it measured.
  const root = env.KURAA_WORKSPACES_DIR ?? join(app, 'Workspaces');
  const people = env.KURAA_PERSON ? undefined : new DevicePeople(join(app, 'people.json'));
  env.KURAA_DHT_NODES ??= join(app, 'dht-nodes.json');
  env.KURAA_RELAY_KEY ??= join(app, 'relay.json');
  // What it says, to its log in the app's folder too (keepConsole, above): an app's worklet has no console anyone sees.
  const say = (m: string) => console.log(`[kuraa] ${m}`);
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
  // Before any hub: said in hellos, and in Settings, as the desktop app's is.
  await setKuraaVersion(env.KURAA_APP_VERSION || null);
  say(`starting: Kuraa ${env.KURAA_APP_VERSION || '(from the repository)'}, workspaces in ${root}, git ${env.KURAA_GIT ?? 'the program'}`);
  if (env.KURAA_STARTED_AGAIN) say(`started again by the app: ${env.KURAA_STARTED_AGAIN}`);
  let port = Number(env.KURAA_HOST_PORT ?? (ipc ? APP_PORT : 0));
  if (port && !env.KURAA_HOST_PORT && !(await portFree(port))) {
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
  const token = env.KURAA_HOST_TOKEN || newHubToken();
  // The workspaces of everyone signed out out of the Files app's sight, and this person's back where they were (0402);
  // everyone's signed in, the window's and those beside it, left in sight (0479).
  // The device's first person's where they always were (0705: their folder's name new).
  const awayOf = (folder: string) => join(app, 'away', people?.isFirst(folder) || !folder ? 'first' : folder);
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
  /** Whether the app was told where its page is, before the hub was ready: once, as it starts. */
  let pageTold = false;
  /** A person's hub, as a phone has it (the rest as every device's: deviceEntry.ts), their workspaces in sight first. */
  const hubFor = async (person: PersonStart): Promise<DeviceHubFor> => {
    inSight(person);
    return {
      // The window's on the app's port and code, whoever is in it; someone signed in beside them (0479, step 6) on a
      // port and code of their own, kept in their data as the app's are its own, so that their page keeps what it keeps
      // by its address from one start to the next (their port taken meanwhile, any).
      address: person.alongside ? { keptIn: join(person.data, 'hub-address.json') } : { port, token },
      hub: {
        registry: registryOf(person.data),
        // Each other person's workspaces in a folder by their name, in what the Files app shows (0402).
        defaultRoot: person.first ? root : () => join(root, person.label()),
        // A workspace's folder said as the Files app shows it: its path, in the app's container, means nothing to anyone.
        ...(env.KURAA_WORKSPACES_SHOWN ? { filesShows: { dir: root, as: env.KURAA_WORKSPACES_SHOWN } } : {}),
        settings: new SettingsStore(join(person.data, 'settings.json'), flagged),
        // What a report holds (0936): the log now and the one put aside. No stop reported: iOS ends the app as it pleases.
        ...(logFile ? { logs: [logFile, logFile.replace(/\.log$/, '.old.log')] } : {}),
        staticDir: env.KURAA_WEB_DIR,
        // The window's page loads while its hub gets ready (1091): told once, as the app starts its host.
        ...(person.alongside || pageTold ? {} : { pageServed: ({ url }) => {
          pageTold = true;
          tell({ page: url, token });
          if (!ipc) console.log(`KURAA_PAGE ${url} ${token}`);
        } }),
        // None from elsewhere: a phone loads what the app carries (0196's components from a folder are a computer's).
        withoutComponents: true,
        // Rendering and importing (0300): pandoc and Typst, which the app carries, run in its render page.
        renderPage: !!ipc || env.KURAA_RENDER_PAGE === '1',
        // Of the features that run code (0427 §6), the one a phone can use: Markdown rendered, and documents imported
        // (0300), by render-pandoc. Your personal backup (0383) is a feature now (0422), among Kuraa's own: over https,
        // with a token you give it or one your other computers share with it (0206); libgit2 signs in with it, and a phone
        // has no SSH key. Cloud voices (0811): a service's voices, with the person's own key, read aloud as on a computer.
        // Kokoro (0812): its English voices, its model run by the app (`platform.onnx`), downloaded on request.
        hosts: {
          // Kuraa's formats (0634: the host has none of its own), their services and manifests.
          types: standardTypes,
          formatServices: standardFormatServices,
          features: [...standardFeatures, ...bareFeatures],
          manifests: [...standardManifests, ...bareManifests, ...standardFormatManifests],
          languages: standardLanguages,
          ...(env.KURAA_HOST_TIMINGS ? { timings: JSON.parse(env.KURAA_HOST_TIMINGS) as Partial<HostTimings> } : {}),
        },
        log: say,
      },
    };
  };
  // The signed-in person's hub (0402), one at a time, each on the port the first took, so the page only loads again;
  // memory short, the hubs of those beside the window's person closed first (0479).
  const made = deviceEntry({
    begun,
    people,
    data: app,
    tell,
    platform: ipc ? env.KURAA_PLATFORM : undefined,
    hubFor,
    started: (person, h) => {
      if (!person.alongside) port = Number(new URL(h.url).port) || port;
    },
    // Signed out, their workspaces leave Documents, which the Files app shows (inSight).
    outOfSight: true,
    registryOf,
    // Everyone's page in the app's one window, switching between them (0479, step 6).
    oneWindow: true,
    // The pages of everyone signed in, told the app as they change: it answers each (the platform's services),
    // a notification it asks for or takes away its person's alone, so with whose each is (`people`, in the same order).
    changed: () => {
      const pages = device.pages();
      tell({ pages: pages.map((p) => p.url), people: pages.map((p) => p.person) });
    },
    signedOut: outOfSight,
    log: say,
  });
  entry = made;
  for (const o of early.splice(0)) heard(o);
  const { device } = made;
  // Listened for from before the host has started (0984), not once it has: an app left in its first seconds was not
  // heard, so nothing was let go of and the app never told it could be stopped. The start is finished first (the app
  // told only then, so the system leaves it the time), then saved and let go of as ever, unless it is back by then.
  const starting = device.ensure();
  // Each time the app comes back: a round under way when it does leaves the host as it is, the app's again.
  let back = 0;
  // The app going to the background (it suspends the worklet): every workspace saved and committed, its devices let go
  // of and the DHT node quiet, where it listens let go of too (1083), then the app told, which lets the system stop
  // it; back, listened at its address again and every workspace's devices reached.
  let leaving = 0;
  // Gone away and said so, until back: the system stops the app then, which the watch of the thread below is not to
  // take for the thread held.
  let stopped = false;
  bare?.on?.('suspend', () => {
    const started = Date.now();
    const was = back;
    leaving = started;
    say('to the background: saving');
    // Everyone's signed in (0479), the window's and those beside it.
    void starting.then(() => undefined, () => undefined).then(() => (back === was ? Promise.all(device.all().map((h) => h.hub.suspend())) : [])).then(
      () => say(`suspended in ${Date.now() - started} ms`),
      (e: Error) => say(`could not suspend: ${e.message}`),
    ).finally(() => {
      if (leaving === started) leaving = 0;
      if (back === was) stopped = true;
      tell({ suspended: true });
    });
  });
  bare?.on?.('resume', () => {
    back++;
    stopped = false;
    say(leaving ? `back from the background, ${Date.now() - leaving} ms into going away, which is not done` : 'back from the background');
    // Each listens at its address again (1083): the app told once the last does, or that one could not, by which it
    // starts the host again.
    const hubs = device.all();
    void Promise.all(hubs.map((h) => new Promise<boolean>((listens) => {
      h.hub.resume({ listens }).catch((e: Error) => say(`could not resume: ${e.message}`));
    }))).then((ok) => tell({ listening: ok.every((x) => x) }));
  });
  // Woken in the background by the app, which the system gave a little time to sync (0327), or by a push (0400): every
  // workspace's devices reached, waited on until they and it have taken each other's work, and its personal backups
  // synced with (0861), then everything saved and let go of again, all before Bare's deadline (in ms), when it idles.
  // Everyone's signed in (0479), side by side in the time given. The app told how it went, which ends its time.
  let rounding = false;
  bare?.on?.('wakeup', (deadline) => {
    stopped = false;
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
          say(`${whose}synced: ${round.settled} of ${round.workspaces} workspaces in step, with ${round.met} devices, in ${round.ms} ms (the first device let in after ${round.metMs ?? '–'} ms; fetching or serving for ${round.busyMs} ms)${round.backups ? `; ${round.backedUp} of ${round.backups} synced with their backups` : ''}`);
        }));
      } catch (e) {
        say(`could not sync: ${(e as Error).message}`);
      }
      if (back === was) await Promise.all(device.all().map((h) => h.hub.suspend().catch((e: Error) => say(`could not suspend: ${e.message}`))));
    })().finally(() => {
      rounding = false;
      if (back === was) stopped = true;
      tell({ round: true, back: back !== was });
    });
  });
  const started = await starting;
  // The host's thread held a second or more (looked at every 250 ms), said: what keeps the page waiting while it syncs.
  // A gap of half a minute or more is the app suspended, not the thread held.
  let ticked = Date.now();
  setInterval(() => {
    const late = Date.now() - ticked - 250;
    ticked = Date.now();
    // While going away the system may have stopped the app instead: said so, as the two look the same from here.
    if (late >= 1000 && late < 30_000 && !stopped) say(`slow: the host's thread was held for ${late} ms${leaving ? ` (or the app stopped by the system: ${Date.now() - leaving} ms into going away)` : ''}`);
  }, 250);
  tell({ url: started.url, token: started.token });
  say(`serving ${started.url}`);
  // For a run outside an app (the tests): its access code on a line of its own. Never in an app, whose console goes to
  // the system log.
  if (!ipc) console.log(`KURAA_READY ${started.url} ${started.token}`);
}

main().catch((e: Error) => {
  // In its log too (keepConsole).
  console.error(`KURAA_FAILED ${e.stack ?? e.message}`);
  tell({ failed: e.message });
});
