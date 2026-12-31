// Relays: a way through for two devices that cannot connect directly.
//
// Two computers behind routers that change their port for each connection
// ("randomized" NATs) cannot connect directly at all, and one behind one
// connects slowly. Hyperswarm can connect such devices through a blind relay:
// both connect to it, and it passes their encrypted streams on, seeing nothing
// of them (the connection between the two stays end to end, Noise).
//
// No server is needed for it: every device of a workspace whose own network is
// not of that kind runs a relay, with a key made anew each time it starts (kept
// nowhere), and tells it only to the members it is paired with (in its hello).
// A device that cannot connect to another directly goes through one of the
// relays its members offer. Relays run by someone (`kuraa relay`) can be
// named too (`--relay <key>`): a workspace of two devices has no third to
// relay through. A server's relay keeps its key (0850), and its members name
// it in invite links and in their answers to whoever connects, so that a
// device joining gets through it.
//
// One relay for the process (0071), as there is one DHT node (dht.ts): every
// workspace's node offers the same one, rather than each running its own.
import { randomBytes } from '../base/crypto.js';
import { useDht } from './dht.js';
import { mkdir } from 'node:fs/promises';
import { readIfThere, writeAtomic } from '../base/files.js';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { Server as BlindRelay } from 'blind-relay';
import HyperDHT, { type DhtServer } from 'hyperdht';
import { isHexKey } from './shapes.js';
import type { SecretPair } from '../base/keys.js';

/** A relay key as members tell it: 32 bytes, hex. */
export const isRelayKey = (s: unknown): s is string => isHexKey(s);

/** Connections through a relay at once (0112): two for each pair of devices relayed. */
const MAX_RELAYED = 128;

export class Relay {
  private server: DhtServer | null = null;
  private relay: BlindRelay | null = null;

  /** Whether its key is kept (a relay run on its own, or a server's, 0850), so people may name it: not made anew. */
  readonly kept: boolean;

  /** `keyPair`: kept, with `kept` (a relay run on its own, or a server's); default, made anew. */
  constructor(private readonly dht: HyperDHT, readonly keyPair: SecretPair = HyperDHT.keyPair(), kept = false) {
    this.kept = kept;
  }

  get key(): string {
    return this.keyPair.publicKey.toString('hex');
  }

  async start(): Promise<void> {
    const dht = this.dht;
    const relay = new BlindRelay({ createStream: (opts) => dht.createRawStream({ ...(opts as object), framed: true }) });
    this.relay = relay;
    // Anyone who knows the key may pair through it (both ends need the same token, made by
    // the two devices); members learn it only from each other, and it changes at each start.
    // Those connecting come by their DHT node's key, not a device's, so who they are is not
    // known here: so many at once (0112), so a key that reaches a stranger is no open relay.
    let open = 0;
    this.server = dht.createServer(undefined, (socket) => {
      socket.on('error', () => undefined);
      if (open >= MAX_RELAYED) return void socket.destroy();
      open++;
      socket.once('close', () => void open--);
      relay.accept(socket, { id: socket.remotePublicKey }).on('error', () => socket.destroy());
    });
    await this.server.listen(this.keyPair);
  }

  async close(): Promise<void> {
    await this.server?.close().catch(() => undefined);
    await this.relay?.close().catch(() => undefined);
  }
}

const shared = new Map<string, { started: Promise<Relay>; users: number; dht: HyperDHT }>();

/**
 * The key the process's relay keeps (0850): a server's, so that its members name it in invite links and answers and it
 * goes on working after a restart. Set before the relay is first used; none, a key made anew at each start.
 */
let keptPair: SecretPair | null = null;

/** The process's relay keeps this key from now on (0850: a server, as it starts). */
export function keepRelayKey(pair: SecretPair | null): void {
  keptPair = pair;
}

/**
 * The process's relay on the DHT node for these bootstrap servers (useDht),
 * started on first use and closed when the last user lets go of it. Rejects if
 * it cannot be started (this network does not allow it); a later call tries again.
 * Let go of as the app quits, its notices on the DHT are left to expire (0774, 1132).
 */
export async function useRelay(bootstrap: unknown[] | undefined, o: { port?: number; ephemeral?: boolean } = {}): Promise<{ relay: Relay; release(quitting: boolean): Promise<void> }> {
  const id = bootstrap ? JSON.stringify(bootstrap) : 'public';
  let e = shared.get(id);
  if (!e) {
    const dht = await useDht(bootstrap, o);
    e = shared.get(id);
    if (e) await dht.destroy();
    else {
      const relay = keptPair ? new Relay(dht, keptPair, true) : new Relay(dht);
      const entry = { started: relay.start().then(() => relay), users: 0, dht };
      shared.set(id, entry);
      entry.started.catch(() => {
        if (shared.get(id) === entry) shared.delete(id);
        void relay.close().then(() => dht.destroy());
      });
      e = entry;
    }
  }
  const entry = e;
  entry.users++;
  let relay: Relay;
  try {
    relay = await entry.started;
  } catch (err) {
    entry.users--;
    throw err;
  }
  let released = false;
  return {
    relay,
    release: async (quitting) => {
      if (released) return;
      released = true;
      if (--entry.users > 0) return;
      if (shared.get(id) === entry) shared.delete(id);
      if (quitting) return void (await entry.dht.destroy({ force: true }));
      await relay.close();
      await entry.dht.destroy();
    },
  };
}

/** Where a relay run on its own keeps its key, so the key people named goes on working. */
export function relayKeyFile(): string {
  return process.env.KURAA_RELAY_KEY || join(homedir(), '.kuraa', 'relay.json');
}

/** The kept key of a relay run on its own, made the first time. */
export async function keptRelayKey(file = relayKeyFile()): Promise<SecretPair> {
  // Made only where there is none (0832): one that cannot be read is said, never written over by a new key.
  const text = await readIfThere(file);
  if (text !== null) {
    let seed: unknown;
    try {
      seed = (JSON.parse(text) as { seed?: unknown } | null)?.seed;
    } catch (e) {
      throw new Error(`The relay's key (${file}) could not be read (${(e as Error).message}): look at it, or move it aside for a new key`, { cause: e });
    }
    if (!isHexKey(seed)) throw new Error(`The relay's key (${file}) holds no key: look at it, or move it aside for a new key`);
    return HyperDHT.keyPair(Buffer.from(seed, 'hex'));
  }
  const seed = randomBytes(32);
  await mkdir(dirname(file), { recursive: true });
  await writeAtomic(file, JSON.stringify({ seed: seed.toString('hex') }), { mode: 0o600 });
  return HyperDHT.keyPair(seed);
}
