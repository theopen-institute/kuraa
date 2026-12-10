// The notes app's host (0601): one workspace, synced with its devices, serving nothing. The app owns the folder: it reads
// and writes the notes itself, and the host commits what it writes (outsideCommitMs, 0373), syncs, and writes what other
// devices made, which the app sees by watching the folder. No rooms are opened (no live editing), no components loaded,
// no port listened on. Spike: a host of one workspace joined by an invite link, not yet a device of its person (0601).
//
// Its settings, from the app as NAME=value arguments (the build's entry puts them in the environment):
//   KURAA_NOTES_DIR    the notes' folder (made, or joined into, where it is not there yet)
//   KURAA_NOTES_DATA   the app's own folder: its person and signing key, its DHT nodes and relay key, apart from
//                      Kuraa's (~/.kuraa), so that the two apps on one computer are two devices
//   KURAA_INVITE       an invite link: the workspace joined by it, where the folder is not there yet
//   KURAA_BOOTSTRAP    host:port,…: the DHT nodes to start from (tests' own network); else the public DHT's
//   KURAA_HOST_TIMINGS JSON: how soon it commits (HostTimings), for tests
//
// It says, a JSON object a line, on Bare's channel to the app (bare-kit's worklet) or on its output (a process of
// Bare's own): {ready, ms} once syncing, ms from its first line; {status} as its devices come and go; {invite} when
// asked for one; {log}; {failed}. It hears, the same way: {"invite":{"hours":N}}; {"close":true}, saving first.
// First: libgit2's thread starts while the rest is evaluated (0358).
import '@kuraa-writer/host/early';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { HostTimings, KeptHost } from '@kuraa-writer/host';

const began = Date.now();
const env = process.env;

const bare = (globalThis as {
  Bare?: { IPC?: { write(data: Uint8Array): void; on?(event: 'data', fn: (data: Uint8Array) => void): void } };
}).Bare;
const ipc = bare?.IPC;

function tell(o: Record<string, unknown>): void {
  const text = `${JSON.stringify(o)}\n`;
  if (ipc) ipc.write(Buffer.from(text));
  else process.stdout.write(text);
}
const say = (m: string) => tell({ log: m });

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
async function status(h: KeptHost): Promise<{ devices: number; online: number } | null> {
  const peers = h.host.peers;
  if (!peers) return null;
  const s = await peers.status();
  return { devices: s.devices.length, online: s.devices.filter((d) => d.online).length };
}

async function heard(h: KeptHost, o: { invite?: { hours?: number }; close?: boolean }): Promise<void> {
  if (o.invite) {
    if (!h.host.peers) throw new Error('not syncing: no invite link');
    tell({ invite: await h.host.peers.inviteLink({ hours: o.invite.hours ?? 24, once: true }) });
  }
  if (o.close) {
    await h.close();
    tell({ closed: true });
    process.exit(0);
  }
}

/** Each JSON line from the app, in turn. */
function listen(h: KeptHost): void {
  let buffered = '';
  const take = (chunk: Uint8Array | string) => {
    buffered += typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8');
    for (let nl = buffered.indexOf('\n'); nl >= 0; nl = buffered.indexOf('\n')) {
      const text = buffered.slice(0, nl).trim();
      buffered = buffered.slice(nl + 1);
      if (!text) continue;
      let o: unknown;
      try {
        o = JSON.parse(text);
      } catch {
        say(`not a line of JSON: ${text.slice(0, 80)}`);
        continue;
      }
      heard(h, o as Parameters<typeof heard>[1]).catch((e: Error) => tell({ error: e.message }));
    }
  };
  if (ipc?.on) ipc.on('data', take);
  else process.stdin.on('data', take);
}

async function main(): Promise<void> {
  const dir = env.KURAA_NOTES_DIR;
  const data = env.KURAA_NOTES_DATA;
  if (!dir || !data) throw new Error('KURAA_NOTES_DIR (the notes) and KURAA_NOTES_DATA (the app’s own folder) are both needed');
  mkdirSync(data, { recursive: true });
  // Apart from Kuraa's ~/.kuraa: the notes app is a device of its own, on the same computer or not.
  env.KURAA_PERSON ??= join(data, 'person.json');
  env.KURAA_DHT_NODES ??= join(data, 'dht-nodes.json');
  env.KURAA_RELAY_KEY ??= join(data, 'relay.json');
  const { initWorkspace, joinWorkspace, personKeys, startHost } = await import('@kuraa-writer/host');
  const bootstrap = env.KURAA_BOOTSTRAP ? env.KURAA_BOOTSTRAP.split(',') : undefined;
  const timings = env.KURAA_HOST_TIMINGS ? (JSON.parse(env.KURAA_HOST_TIMINGS) as Partial<HostTimings>) : undefined;
  const keys = await personKeys();
  const file = keys.personFile();
  const person = (await keys.readPerson(file)) ?? (await keys.createPerson(env.KURAA_PERSON_NAME ?? 'Notes', file));
  const signing = await keys.signingKey(keys.signingFile(file));
  // Joined where the folder is not there yet; else made a workspace where it is not one yet (the app may have made the
  // folder, and its first notes, before its host first started).
  if (!existsSync(dir) && env.KURAA_INVITE) {
    await joinWorkspace({ dir, invitation: env.KURAA_INVITE, name: env.KURAA_DEVICE_NAME ?? 'notes', person, signing, bootstrap, log: say });
  } else if (!existsSync(join(dir, '.git'))) {
    mkdirSync(dir, { recursive: true });
    await initWorkspace(dir, env.KURAA_WORKSPACE_NAME ?? 'Notes', { notes: true });
  }
  const h = await startHost({
    dir,
    listens: false,
    ...(timings ? { timings } : {}),
    peers: { person, signing, bootstrap },
    log: say,
  });
  // startHost has started the peer layer (Host.start awaits it).
  tell({ ready: true, ms: Date.now() - began, peers: !!h.host.peers, memory: memory() });
  listen(h);
  let last = '';
  const look = async () => {
    const s = await status(h).catch(() => null);
    const now = JSON.stringify(s);
    if (now !== last) tell({ status: s });
    last = now;
  };
  void look();
  setInterval(() => void look(), 2000).unref?.();
}

main().catch((e: Error) => {
  tell({ failed: e.stack ?? e.message });
  // The channel given a moment to carry it before the worklet ends.
  setTimeout(() => process.exit(1), 500);
});
