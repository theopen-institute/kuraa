// The notes app's entry (0601): the notes host (@kuraa-writer/host/notes: the sync core and its own few parts, not
// Kuraa's host) on one notes workspace, synced with its devices, serving nothing. The app owns the folder: it reads and
// writes the notes itself, and the host commits what it writes (watching the folder), syncs, and writes what other
// devices made, which the app sees by watching the folder too. The Markdown format is given it here: the core holds no
// format (0601 §2). A host of one workspace, made here or joined by an invite link; an identity of its own until it asks to be one of its person's devices (0454).
//
// Its settings, from the app as NAME=value arguments (the build's entry puts them in the environment):
//   KURAA_NOTES_DIR    the notes' folder (made, or joined into, where it is not there yet)
//   KURAA_NOTES_DATA   the app's own folder: its person and signing key, its DHT nodes and relay key, apart from
//                      Kuraa's (~/.kuraa), so that the two apps on one computer are two devices; and its log (host.log)
//   KURAA_INVITE       an invite link: the workspace joined by it, where the folder is not there yet
//   KURAA_BOOTSTRAP    host:port,…: the DHT nodes to start from (tests' own network); else the public DHT's
//   KURAA_COMMIT_MS    how long a change rests before it is committed, in ms (2000), for tests
//
// It says, a JSON object a line, on Bare's channel to the app (bare-kit's worklet) or on its output (a process of
// Bare's own): {ready, ms, you: {name, vouched}} once syncing, ms from its first line; {status: {devices, online,
// synced}} as its devices come and go (synced: {name, at}, the device that last held all its work, or null); {invite}
// when asked for one; {changed: paths} when it wrote what other devices made, and only then; {paused: why} when saving
// pauses (why: words for the app) or goes again (null); {notKept: [{path, commit, at, text}]}, its person's changes other
// devices did not keep (1154), at the start and as they change, where there are or were any; {saved: {path, text}} once a note the app saved is
// written (text: what was written, merged with what came meanwhile where the file had changed), or {saveFailed: {path,
// error}}; {log}; {failed}; {suspended} once suspended (Bare's suspend: a phone's app going to the background);
// {round, back} once a round woken in the background is done (Bare's wakeup, 0327). It hears, the same way:
// {"save":{"path":"a.md","base":"…","text":"…"}}, a note to write (base: the text the app last read of it, null for a
// new one: never written over what came since, NotesHost.save); {"invite":{"hours":N}};
// {"memory":true}, its memory said ({memory}); {"memory":"low"|"critical"}, memory short on the device (0401: what can be
// made again let go of); {"network":"changed"}, the network changed under it (0985: its devices looked up again);
// {"close":true}, saving first; {"yours":true}: to be one of its person's
// devices (0454), four words said ({yoursWords}) for the device holding their identity, then, once vouched for,
// {yours: {name}} and the worklet ends, to be started again with its new key ({yoursFailed} where refused).
// First: libgit2's thread starts while the rest is evaluated (0358).
import '@kuraa-writer/host/early';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { deviceStart } from '@kuraa-writer/host/device-start';
import { jsonLines } from '@kuraa-writer/host/json-lines';
import type { NotesHost } from '@kuraa-writer/host/notes';

const began = Date.now();
const env = process.env;

const bare = (globalThis as {
  Bare?: { IPC?: { write(data: Uint8Array): void; on?(event: 'data', fn: (data: Uint8Array) => void): void }; on?(event: 'suspend' | 'resume' | 'wakeup', fn: (deadline?: number) => void): void };
}).Bare;
const ipc = bare?.IPC;

function tell(o: Record<string, unknown>): void {
  const text = `${JSON.stringify(o)}\n`;
  if (ipc) ipc.write(Buffer.from(text));
  else process.stdout.write(text);
}
/** A line of its log: to the app ({log}) and its log file, by the start's console (below). */
const say = (m: string) => console.log(m);

/** The host once started: null until then, and where its start failed. */
let running: NotesHost | null = null;

// The start every device's host passes through (deviceStart.ts, 1000 S1), as Kuraa's on a computer and a phone: what it
// and everything in it say, to the app ({log}) and kept in its log in the app's own folder too (host.log, put aside once
// large), never on its output, which is its channel to the app where it runs as a program of its own. An error nothing
// caught, from here, before the join and the start (1000 B6): said, what changed committed, and the app goes on; Bare
// would otherwise end it at the first. Errors coming too fast end it, what changed committed first, the app told
// ({failed}). Memory short and the network changed, as the app says them, heard (`heard`), told its host.
const begun = deviceStart({
  log: { ...(env.KURAA_NOTES_DATA ? { file: join(env.KURAA_NOTES_DATA, 'host.log') } : {}), also: (line) => tell({ log: line }), console: false },
  errors: {
    say,
    stop: () => void (async () => {
      await running?.close().catch(() => undefined);
      tell({ failed: 'too many unexpected errors' });
      setTimeout(() => process.exit(1), 500);
    })(),
  },
});
begun.saves(async () => void (await running?.commitChanged()));
begun.onNetwork(() => running?.networkChanged());

/** The process's memory in MB, where the runtime says (for the spike's measurements). */
function memory(): Record<string, number> | null {
  try {
    const m = process.memoryUsage() as unknown as Record<string, number>;
    return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, Math.round(v / 1e5) / 10]));
  } catch {
    return null;
  }
}

/** What the app is told of its devices: how many it knows, how many are connected now. */
/**
 * How syncing stands: its other devices, those connected, and the one that last held all this device's work (0551:
 * looked at each minute while connected, and as a device goes, so a round in the background counts), with when.
 */
async function status(h: NotesHost): Promise<{ devices: number; online: number; synced: { name: string; at: number } | null } | null> {
  const peers = h.peers;
  if (!peers) return null;
  const s = await peers.status();
  let synced: { name: string; at: number } | null = null;
  for (const d of s.devices) if (d.lastSynced && (!synced || d.lastSynced > synced.at)) synced = { name: d.name, at: d.lastSynced };
  return { devices: s.devices.length, online: s.devices.filter((d) => d.online).length, synced };
}

interface Heard {
  save?: { path: string; base: string | null; text: string };
  invite?: { hours?: number };
  yours?: boolean;
  memory?: boolean;
  close?: boolean;
}

/** While the app asks to be one of its person's devices: what stops the words it shows. */
let asking: Promise<unknown> | null = null;
let words: string | null = null;

async function heard(h: NotesHost, o: Heard): Promise<void> {
  if (o.memory) tell({ memory: memory() });
  if (o.save) {
    const { path, base, text } = o.save;
    try {
      tell({ saved: { path, text: await h.save(path, typeof base === 'string' ? base : null, text) } });
    } catch (e) {
      tell({ saveFailed: { path, error: (e as Error).message } });
    }
  }
  if (o.invite) {
    if (!h.peers) throw new Error('not syncing: no invite link');
    tell({ invite: await h.peers.inviteLink({ hours: o.invite.hours ?? 24, once: true }) });
  }
  if (o.yours && asking) {
    // Asked again (its dialog shown again): the same words, while they stand.
    if (words) tell({ yoursWords: words });
  } else if (o.yours) {
    // Words shown ({yoursWords}) until typed on the device holding the person's identity; then, its key new, the host
    // closes ({yours: {name}}), and the app starts it again. Refused or ended: {yoursFailed}.
    const { askToBeYours, personFile } = await import('@kuraa-writer/host/notes');
    asking = askToBeYours(h, {
      file: personFile(),
      name: env.KURAA_DEVICE_NAME ?? 'Notes',
      bootstrap: env.KURAA_BOOTSTRAP ? env.KURAA_BOOTSTRAP.split(',') : undefined,
      words: (code) => tell({ yoursWords: (words = code) }),
    });
    let made: { name: string };
    try {
      made = (await asking) as { name: string };
    } catch (e) {
      tell({ yoursFailed: (e as Error).message });
      return;
    } finally {
      asking = null;
      words = null;
    }
    await h.close();
    tell({ yours: made });
    process.exit(0);
  }
  if (o.close) {
    await h.close();
    tell({ closed: true });
    process.exit(0);
  }
}

/** Each JSON line from the app, in turn: each line decoded whole (jsonLines), so a character split between chunks is kept. */
function listen(h: NotesHost): void {
  const take = jsonLines((o) => void (begun.heard(o) ? undefined : heard(h, o as Heard).catch((e: Error) => tell({ error: e.message }))), {
    notJson: (text) => say(`not a line of JSON: ${text.slice(0, 80)}`),
    tooLong: (bytes) => say(`a line of ${bytes} bytes, too long to take: dropped`),
  });
  if (ipc?.on) ipc.on('data', take);
  else process.stdin.on('data', take);
}

/** Its start (main), as going away and a round in the background wait for it: null where it failed. */
let started: (h: NotesHost | null) => void = () => undefined;
const starting = new Promise<NotesHost | null>((r) => (started = r));

// Listened for from before the host starts (and before a join where the app was given an invitation), not once it has
// (1000 B6, as the phone's host since 0984): an app left in its first seconds was not heard, so nothing was let go of,
// the app was never told it could be stopped, and a host that finished starting in the background kept its devices
// with nobody to let them go. The start is finished first (the app told only then, so the system leaves it the time),
// then what changed committed and its devices let go of, unless the app is back by then.
// Each time the app comes back: a suspend or a round under way when it does leaves the host as it is, the app's again.
let back = 0;
// The app going to the background (it suspends the worklet): what changed committed, its devices let go of, then the
// app told ({suspended}), which lets the system stop it; back, its devices reached again.
bare?.on?.('suspend', () => {
  const was = back;
  void starting
    .then((h) => (h && back === was ? h.suspend() : undefined))
    .catch((e: Error) => say(`could not suspend: ${e.message}`))
    .finally(() => tell({ suspended: true }));
});
bare?.on?.('resume', () => {
  back++;
  // Not started yet: nothing was let go of (the suspend above passes over a start the app came back during).
  void running?.resume().catch((e: Error) => say(`could not resume: ${e.message}`));
});
// Woken in the background by the app, which the system gave a little time to sync (0327): its devices reached and
// waited on until each has the other's work, then what changed committed and they let go of again, before Bare's
// deadline (in ms), when it idles; the app told ({round}), which ends its time. As the phone's host does. Woken while it
// starts: the round once it has started, in what is left of the time.
let rounding = false;
bare?.on?.('wakeup', (deadline) => {
  if (rounding) return;
  rounding = true;
  const was = back;
  const end = Date.now() + Math.max(1000, (deadline && deadline > 0 ? deadline : 25_000) - 5_000);
  say(`woken to sync, for ${end - Date.now()} ms`);
  void (async () => {
    const h = await starting;
    if (!h) return;
    try {
      const r = await h.round(Math.max(1000, end - Date.now()));
      say(`synced: ${r.settled ? 'in step' : 'not in step'} with ${r.met} devices, in ${r.ms} ms`);
    } catch (e) {
      say(`could not sync: ${(e as Error).message}`);
    }
    if (back === was) await h.suspend();
  })().catch((e: Error) => say(`could not sync: ${e.message}`)).finally(() => {
    rounding = false;
    tell({ round: true, back: back !== was });
  });
});

async function main(): Promise<void> {
  const dir = env.KURAA_NOTES_DIR;
  const data = env.KURAA_NOTES_DATA;
  if (!dir || !data) throw new Error('KURAA_NOTES_DIR (the notes) and KURAA_NOTES_DATA (the app’s own folder) are both needed');
  mkdirSync(data, { recursive: true });
  // Apart from Kuraa's ~/.kuraa: the notes app is a device of its own, on the same computer or not.
  env.KURAA_PERSON ??= join(data, 'person.json');
  env.KURAA_DHT_NODES ??= join(data, 'dht-nodes.json');
  env.KURAA_RELAY_KEY ??= join(data, 'relay.json');
  const [notesHost, { pandocMarkdown }] = await Promise.all([import('@kuraa-writer/host/notes'), import('@kuraa-writer/format-pandoc')]);
  const { initWorkspace, joinWorkspace, NOTES, startNotesHost } = notesHost;
  const bootstrap = env.KURAA_BOOTSTRAP ? env.KURAA_BOOTSTRAP.split(',') : undefined;
  const file = notesHost.personFile();
  const keys = new notesHost.PersonKeys(file);
  const person = (await notesHost.readPerson(file)) ?? (await notesHost.createPerson(env.KURAA_PERSON_NAME ?? 'Notes', file));
  const signing = await notesHost.signingKey(notesHost.signingFile(file));
  // Joined where the folder is not there yet; else made a workspace where it is not one yet (the app may have made the
  // folder, and its first notes, before its host first started).
  if (!existsSync(dir) && env.KURAA_INVITE) {
    await joinWorkspace({ dir, invitation: env.KURAA_INVITE, name: env.KURAA_DEVICE_NAME ?? 'notes', person, signing, bootstrap, keys, log: say });
  } else if (!existsSync(join(dir, '.git'))) {
    mkdirSync(dir, { recursive: true });
    await initWorkspace(dir, env.KURAA_WORKSPACE_NAME ?? 'Notes', { kind: NOTES });
  }
  const h = await startNotesHost({
    dir,
    types: [pandocMarkdown],
    peers: { person, signing, bootstrap: bootstrap as never },
    keys,
    identity: { name: person.name, email: '' },
    // Memory short on the device, as its app says (the start's).
    memory: begun.memory,
    ...(env.KURAA_COMMIT_MS ? { commitMs: Number(env.KURAA_COMMIT_MS) } : {}),
    changed: (paths) => tell({ changed: paths }),
    paused: (why) => tell({ paused: why }),
    log: say,
  });
  // startNotesHost has started the peer layer.
  running = h;
  started(h);
  // Whose it is: its person's name, and whether it is one of their devices (vouched for, 0454) or an identity of its own.
  const you = { name: person.name, vouched: !!(await notesHost.vouchedHere(file)) };
  tell({ ready: true, ms: Date.now() - began, peers: !!h.peers, you, memory: memory() });
  listen(h);
  let last = '';
  let readAt: string | null = null;
  let notKept = '[]';
  const look = async () => {
    // Changes of its person's not kept (1154): read again once the history has moved.
    const head = await h.git.head().catch(() => null);
    if (head !== readAt) {
      readAt = head;
      const lost = await h.yoursNotKept().catch((e: Error) => (say(`changes not kept could not be read: ${e.message}`), null));
      if (lost && JSON.stringify(lost) !== notKept) {
        notKept = JSON.stringify(lost);
        tell({ notKept: lost });
      }
    }
    const s = await status(h).catch(() => null);
    const now = JSON.stringify(s);
    if (now !== last) tell({ status: s });
    last = now;
  };
  void look();
  setInterval(() => void look(), 2000).unref?.();
}

main().catch((e: Error) => {
  started(null);
  // Its message, then where: V8's stack begins with the message, JavaScriptCore's has only the frames.
  tell({ failed: e.stack?.startsWith(String(e)) ? e.stack : `${String(e)}\n${e.stack ?? ''}` });
  // The channel given a moment to carry it before the worklet ends.
  setTimeout(() => process.exit(1), 500);
});
