// Kuraa's host under Bare, started as a phone's app starts it (0221, 0265): a workspace made, or joined by an invite
// link, and served on loopback. Its settings are in its environment; an app passes them as NAME=value arguments, which
// the build's entry (build.mjs) puts there first:
//   KURAA_HOST_DIR       the workspace's folder (made, or joined into, where it is not there yet)
//   KURAA_INVITE         an invite link: the workspace joined by it (peers on)
//   KURAA_PEERS=1        devices synced with, for a workspace made here
//   KURAA_BOOTSTRAP      host:port,…: the DHT nodes to start from (tests' own network); else the public DHT's
//   KURAA_HOST_PORT      where it serves (default: any free port), KURAA_HOST_TOKEN its access code
//   KURAA_HOST_TIMINGS   JSON: how soon it writes and commits (HostTimings), for tests
//   KURAA_PERSON         the person's file (person.ts), and their signing key beside it; made where there is none
//   KURAA_COMPONENTS     components to load, by their packages' folders (comma between): their host halves by Bare's
//                        loader (host-halves.ts, 0364)
// Once serving it says `KURAA_READY <url> <token>` on a line of its own; failing, `KURAA_FAILED <why>`.
// First: libgit2's thread starts while the rest is evaluated (0358).
import '@kuraa-writer/host/early';
import { existsSync, mkdirSync } from 'node:fs';
import { standardFormatManifests, standardFormatServices, standardTypes } from '@kuraa-writer/own-components/formats';
import { initWorkspace, joinWorkspace, personKeys, startHost, type HostTimings } from '@kuraa-writer/host';
import { useBareHostHalves } from './host-halves.js';

const env = process.env;

async function main(): Promise<void> {
  useBareHostHalves();
  const dir = env.KURAA_HOST_DIR;
  if (!dir) throw new Error('KURAA_HOST_DIR, the workspace’s folder, is not set');
  const bootstrap = env.KURAA_BOOTSTRAP ? env.KURAA_BOOTSTRAP.split(',') : undefined;
  const timings = env.KURAA_HOST_TIMINGS ? (JSON.parse(env.KURAA_HOST_TIMINGS) as Partial<HostTimings>) : undefined;
  const say = (m: string) => console.log(m);
  const keys = await personKeys();
  const file = keys.personFile();
  const person = (await keys.readPerson(file)) ?? (await keys.createPerson(env.KURAA_PERSON_NAME ?? 'Phone', file));
  const signing = await keys.signingKey(keys.signingFile(file));
  const peers = !!env.KURAA_INVITE || env.KURAA_PEERS === '1';
  if (!existsSync(dir)) {
    if (env.KURAA_INVITE) await joinWorkspace({ dir, invitation: env.KURAA_INVITE, name: env.KURAA_DEVICE_NAME ?? 'phone', person, signing, bootstrap, log: say });
    else {
      mkdirSync(dir, { recursive: true });
      await initWorkspace(dir, env.KURAA_WORKSPACE_NAME);
    }
  }
  const h = await startHost({
    dir,
    // Kuraa's formats (0634: the host has none of its own), their services and manifests (what each service may do).
    types: standardTypes,
    formatServices: standardFormatServices,
    manifests: standardFormatManifests,
    port: Number(env.KURAA_HOST_PORT ?? 0),
    token: env.KURAA_HOST_TOKEN,
    ...(timings ? { timings } : {}),
    ...(peers ? { peers: { person, signing, bootstrap } } : {}),
    ...(env.KURAA_COMPONENTS ? { run: { engines: [], components: env.KURAA_COMPONENTS.split(',') } } : {}),
    log: say,
  });
  say(`KURAA_READY ${h.url} ${h.token}`);
}

main().catch((e: Error) => {
  console.error(`KURAA_FAILED ${e.stack ?? e.message}`);
  process.exit(1);
});
