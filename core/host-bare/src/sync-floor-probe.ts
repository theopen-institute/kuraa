// The floor under a sync-only host (0601's spike): what the third-party sync stack holds by itself under Bare, with
// nothing of the host's own: libgit2's thread started as the host starts it, a repository opened and its status read,
// the folder watched, a workspace's base (Autobase on RocksDB) opened, and Hyperswarm joined to a topic on the public
// DHT. Says its memory, as JSON on one line, after a few seconds. KURAA_PROBE_DIR: where it keeps what it makes.
import '@kuraa-writer/host/early';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
// The host's own copies (its dependencies, not this package's).
// @ts-expect-error: no types for a path into another package's node_modules
import Hyperswarm from '../../host/node_modules/hyperswarm/index.js';
import { watch } from '../../host/node_modules/chokidar/index.js';
import { libgit } from '@kuraa-writer/git-native';
import { PolicyBase, oddIndexers, type MembersRule } from '@kuraa-writer/host/sync/policy-base';

const began = Date.now();
const DIR = process.env.KURAA_PROBE_DIR!;
const mb = () => Object.fromEntries(Object.entries(process.memoryUsage() as unknown as Record<string, number>).map(([k, v]) => [k, Math.round(v / 1e5) / 10]));

async function main(): Promise<void> {
  const notes = join(DIR, 'notes');
  mkdirSync(notes, { recursive: true });
  const git = libgit();
  if (!git) throw new Error('libgit2 is not built for this computer');
  const repo = await git.openRepository(notes).catch(() => git.initRepository(notes));
  repo.statuses();
  const watcher = watch(notes, { ignoreInitial: true });
  const members: MembersRule = (order) => ({ writers: order.length ? [order[0]!.writer] : [], indexers: oddIndexers(order.length ? [order[0]!.writer] : []) });
  const base = await PolicyBase.open(join(DIR, 'base'), { bootstrap: null, encryptionKey: 'probe', members, ackInterval: 0 });
  await base.append({ op: 'genesis' });
  const swarm = new Hyperswarm();
  const topic = Buffer.alloc(32, 7);
  await swarm.join(topic, { server: true, client: true }).flushed();
  const ready = Date.now() - began;
  await new Promise((r) => setTimeout(r, 3000));
  console.log(JSON.stringify({ ready, memory: mb() }));
  await swarm.destroy();
  await base.close();
  await watcher.close();
  process.exit(0);
}

main().catch((e: Error) => {
  console.error(e.stack ?? e.message);
  process.exit(1);
});
