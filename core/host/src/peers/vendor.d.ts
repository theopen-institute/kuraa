// The little of Hyperswarm, protomux and friends that the peer layer uses.
// They ship no types of their own.

declare module 'hyperswarm' {
  import type { Duplex } from 'node:stream';
  import type { EventEmitter } from 'node:events';
  export interface KeyPair { publicKey: Buffer; secretKey: Buffer }
  export interface SwarmConnection extends Duplex { remotePublicKey: Buffer; publicKey: Buffer }
  export interface PeerInfo {
    publicKey: Buffer;
    topics: Buffer[];
    /** Never connect to it again (true), from this swarm. */
    ban(banned: boolean): void;
  }
  /** `flushed` and `refresh`: false where its last look (or announce) failed. */
  export interface Discovery { flushed(): Promise<boolean>; destroy(): Promise<void>; /** Look the topic up (and announce it) again now, or wait for the look going. */ refresh(): Promise<boolean | undefined> }
  export default class Hyperswarm extends EventEmitter {
    constructor(opts?: {
      keyPair?: KeyPair;
      bootstrap?: unknown[];
      /** A DHT node to use (shared with other swarms), instead of one of its own. Destroying the swarm destroys it. */
      dht?: unknown;
      firewall?: (remotePublicKey: Buffer) => boolean;
      maxPeers?: number;
      /**
       * A blind relay's key to connect through, when a direct connection cannot be
       * made (`force`: the last try failed in a way relaying helps with), or null.
       * Asked with `force` true or false as it dials; with none as it answers a
       * device that came (its DHT server's handshake), the key then named in its
       * answer, which that device goes through too (0850).
       */
      relayThrough?: (force: boolean | undefined) => Buffer | null;
    });
    keyPair: KeyPair;
    destroyed: boolean;
    connections: Set<SwarmConnection>;
    /** Connections it dialled: tried, and opened. */
    stats: { connects: { client: { attempted: number; opened: number } } };
    /** Its DHT node: `randomized` once it has learned this computer's router changes ports per connection. */
    dht: { randomized: boolean; firewalled: boolean; on(event: 'network-change' | 'network-update', fn: () => void): unknown };
    join(topic: Buffer, opts?: { server?: boolean; client?: boolean }): Discovery;
    leave(topic: Buffer): Promise<void>;
    joinPeer(publicKey: Buffer): void;
    /** Accept connections to its key, without a topic. */
    listen(): Promise<void>;
    /** Stop dialling a device by itself (a connection to it stays). */
    leavePeer(publicKey: Buffer): void;
    flush(): Promise<void>;
    /** `force`: its topics left without taking back its notices on the DHT (no round trips), and its DHT node destroyed at once. */
    destroy(opts?: { force?: boolean }): Promise<void>;
    /** Its connections closed, its discovery and the DHT node suspended: an app going to the background. */
    suspend(): Promise<void>;
    /** The DHT node and discovery again, and connecting to peers. */
    resume(o?: { log?: (message: string) => void }): Promise<void>;
    on(event: 'connection', fn: (conn: SwarmConnection, info: PeerInfo) => void): this;
  }
}

declare module 'protomux' {
  import type { Duplex } from 'node:stream';
  export interface Encoding<T> { preencode(state: unknown, v: T): void; encode(state: unknown, v: T): void; decode(state: unknown): T }
  export interface Message<T> { send(v: T): boolean }
  export interface Channel {
    open(handshake?: unknown): void;
    close(): void;
    addMessage<T>(opts: { encoding: Encoding<T>; onmessage(v: T): void }): Message<T>;
    opened: boolean;
    closed: boolean;
  }
  export default class Protomux {
    static from(stream: Duplex): Protomux;
    createChannel(opts: { protocol: string; id?: Buffer | null; unique?: boolean; onopen?(): void; onclose?(): void; ondestroy?(): void; ondrain?(): void }): Channel | null;
    pair(opts: { protocol: string; id?: Buffer | null }, fn: (id: Buffer | null) => void): void;
    unpair(opts: { protocol: string; id?: Buffer | null }): void;
    /** Batch what is sent until uncork, into one frame. */
    cork(): void;
    uncork(): void;
  }
}

declare module 'compact-encoding' {
  import type { Encoding } from 'protomux';
  /** Where an encoding is: its length measured first (preencode), then a buffer of it written, or read from (0761). */
  export interface State { start: number; end: number; buffer: Uint8Array | null }
  export type Encoder<T> = Encoding<T>;
  const c: {
    buffer: Encoding<Buffer>; string: Encoding<string>; raw: Encoding<Buffer>; json: Encoding<unknown>; uint: Encoding<number>; array<T>(item: Encoding<T>): Encoding<T[]>;
    uint8: Encoding<number>; hex: Encoding<string>; fixed(n: number): Encoding<Buffer>; fixed32: Encoding<Buffer>; fixed64: Encoding<Buffer>;
    state(start?: number, end?: number, buffer?: Uint8Array | null): State;
  };
  export default c;
}

declare module 'hypercore-crypto' {
  const crypto: {
    keyPair(seed?: Buffer): { publicKey: Buffer; secretKey: Buffer };
    hash(data: Buffer | Buffer[]): Buffer;
    randomBytes(n: number): Buffer;
    sign(message: Buffer, secretKey: Buffer): Buffer;
    verify(message: Buffer, signature: Buffer, publicKey: Buffer): boolean;
  };
  export default crypto;
}

/** libsodium's sealed boxes, as the settings key reaches each computer of yours sealed to its box key (0454). */
declare module 'sodium-universal' {
  const sodium: {
    crypto_box_PUBLICKEYBYTES: number;
    crypto_box_SECRETKEYBYTES: number;
    crypto_box_SEALBYTES: number;
    crypto_box_keypair(publicKey: Buffer, secretKey: Buffer): void;
    crypto_box_seal(out: Buffer, message: Buffer, publicKey: Buffer): void;
    crypto_box_seal_open(out: Buffer, sealed: Buffer, publicKey: Buffer, secretKey: Buffer): boolean;
    /** A box key's public half from its secret half (0576: checked as it is read from the key store). */
    crypto_scalarmult_base(publicKey: Buffer, secretKey: Buffer): void;
    /** XChaCha20-Poly1305, as a space's keys seal each other (0073, spaceKeys.ts); decrypt throws where it does not open. */
    crypto_aead_xchacha20poly1305_ietf_KEYBYTES: number;
    crypto_aead_xchacha20poly1305_ietf_NPUBBYTES: number;
    crypto_aead_xchacha20poly1305_ietf_ABYTES: number;
    crypto_aead_xchacha20poly1305_ietf_encrypt(out: Buffer, message: Buffer, ad: Buffer | null, nsec: null, nonce: Buffer, key: Buffer): number;
    crypto_aead_xchacha20poly1305_ietf_decrypt(out: Buffer, nsec: null, sealed: Buffer, ad: Buffer | null, nonce: Buffer, key: Buffer): number;
    /** In place, the tag apart: as a pack log's blocks are sealed in Hypercore's padding (sealedPacks.ts). */
    crypto_aead_xchacha20poly1305_ietf_encrypt_detached(out: Buffer, tag: Buffer, message: Buffer, ad: Buffer | null, nsec: null, nonce: Buffer, key: Buffer): number;
    crypto_aead_xchacha20poly1305_ietf_decrypt_detached(out: Buffer, nsec: null, sealed: Buffer, tag: Buffer, ad: Buffer | null, nonce: Buffer, key: Buffer): boolean | undefined;
    randombytes_buf(out: Buffer): void;
    /** A stream sealed in parts, none dropped, reordered or cut off unseen: as a server device's copy is sealed as its person leaves (0073, step 4b). */
    crypto_secretstream_xchacha20poly1305_STATEBYTES: number;
    crypto_secretstream_xchacha20poly1305_HEADERBYTES: number;
    crypto_secretstream_xchacha20poly1305_KEYBYTES: number;
    crypto_secretstream_xchacha20poly1305_ABYTES: number;
    crypto_secretstream_xchacha20poly1305_TAG_MESSAGE: number;
    crypto_secretstream_xchacha20poly1305_TAG_FINAL: number;
    crypto_secretstream_xchacha20poly1305_init_push(state: Buffer, header: Buffer, key: Buffer): void;
    crypto_secretstream_xchacha20poly1305_push(state: Buffer, out: Buffer, message: Buffer, ad: Buffer | null, tag: number): number;
    crypto_secretstream_xchacha20poly1305_init_pull(state: Buffer, header: Buffer, key: Buffer): void;
    /** Throws where the part does not open; `tag` (one byte) is filled with the part's. */
    crypto_secretstream_xchacha20poly1305_pull(state: Buffer, message: Buffer, tag: Buffer, sealed: Buffer, ad: Buffer | null): number;
  };
  export default sodium;
}

declare module 'hyperdht/testnet.js' {
  export interface Testnet { bootstrap: unknown[]; nodes: { address(): { port: number } }[]; destroy(): Promise<void> }
  export default function createTestnet(size?: number): Promise<Testnet>;
}

declare module 'hyperdht' {
  import type { Duplex } from 'node:stream';
  import type { EventEmitter } from 'node:events';
  export interface KeyPair { publicKey: Buffer; secretKey: Buffer }
  export interface NoiseSocket extends Duplex {
    remotePublicKey: Buffer;
    publicKey: Buffer;
    rawStream?: { remoteHost?: string };
    /** Noise's handshake hash, the same at both ends of this connection alone: set once it is open. */
    handshakeHash: Buffer | null;
    /** Settled once the handshake is done (false: it failed). */
    opened: Promise<boolean>;
  }
  export interface DhtServer extends EventEmitter {
    listen(keyPair: KeyPair): Promise<void>;
    close(): Promise<void>;
    publicKey: Buffer;
  }
  export default class HyperDHT extends EventEmitter {
    constructor(opts?: { bootstrap?: unknown[]; nodes?: { host: string; port: number }[]; port?: number; ephemeral?: boolean });
    static keyPair(seed?: Buffer): KeyPair;
    ready(): Promise<void>;
    /** This computer's router changes its port for each connection. */
    randomized: boolean;
    /** Others cannot reach this node without its help (a router in the way). */
    firewalled: boolean;
    /** Its address as the DHT's nodes see it (its router's, on the internet): null until they have said. */
    readonly host: string | null;
    readonly port: number;
    /** Whether the DHT's nodes answer it. */
    readonly online: boolean;
    destroyed: boolean;
    /** DHT nodes it knows, to start from next time. */
    toArray(opts?: { limit?: number }): { host: string; port: number }[];
    createServer(opts: { firewall?(remotePublicKey: Buffer): boolean } | undefined, onconnection: (socket: NoiseSocket) => void): DhtServer;
    createRawStream(opts?: unknown): unknown;
    /** A Noise connection to whoever listens under `publicKey`. */
    connect(publicKey: Buffer, opts?: { keyPair?: KeyPair }): NoiseSocket;
    /** Those announcing under a topic (32 bytes), as the DHT's nodes answer: a stream of replies, until it is done or destroyed. */
    lookup(topic: Buffer, opts?: unknown): AsyncIterable<{ peers?: { publicKey: Buffer }[] }> & { destroy(): void; finished(): Promise<void> };
    /** This key pair announced under a topic (signed), until the DHT forgets it (some twenty minutes). */
    announce(topic: Buffer, keyPair: KeyPair, relayAddresses?: unknown[], opts?: unknown): { destroy(): void; finished(): Promise<void> };
    unannounce(topic: Buffer, keyPair: KeyPair, opts?: unknown): Promise<void>;
    destroy(opts?: { force?: boolean }): Promise<void>;
  }
}

declare module 'blind-relay' {
  import type { Duplex } from 'node:stream';
  export class Server {
    constructor(opts: { createStream(opts?: unknown): unknown });
    accept(stream: Duplex, opts: { id: Buffer }): { on(event: 'error', fn: (e: Error) => void): unknown };
    close(): Promise<void>;
  }
}

/** Hypercores kept together on disk (RocksDB), as the policy's base keeps them (0504). */
declare module 'corestore' {
  import type { Duplex } from 'node:stream';
  /** A Hypercore as a pack log uses one (0073, sealedPacks.ts). */
  export interface Core {
    readonly key: Buffer | null;
    readonly length: number;
    readonly writable: boolean;
    ready(): Promise<void>;
    append(blocks: Buffer | Buffer[]): Promise<unknown>;
    /** `wait: false`: null where the block is not here; `timeout` (ms): a peer waited for that long at most. */
    get(index: number, opts?: { wait?: boolean; timeout?: number; raw?: boolean }): Promise<Buffer | null>;
    update(opts?: { wait?: boolean }): Promise<boolean>;
    /** Whether the block (or each of `start`..`end`) is held here. */
    has(start: number, end?: number): Promise<boolean>;
    /** The bytes of all its blocks, held here or not. */
    readonly byteLength: number;
    /** Its blocks `start`..`end` fetched from peers as they come (`end` -1: on as it grows), until destroyed. */
    download(range: { start: number; end: number }): { destroy(): void };
    /** Blocks `start`..`end` (not including it) dropped from this store; the log's length and others' copies stay. */
    clear(start: number, end?: number): Promise<unknown>;
    on(event: 'append', listener: () => void): this;
    off(event: 'append', listener: () => void): this;
    /** A block fetched from a peer came. */
    on(event: 'download', listener: (index: number, byteLength: number) => void): this;
    close(): Promise<void>;
  }
  /** A Hypercore encryption provider (hypercore 11): padding before each block, sealed and opened in place. */
  export interface Encryption {
    padding(core: { key: Buffer | null }, index: number): number;
    encrypt(index: number, block: Buffer, fork: number, core: { key: Buffer | null }): void | Promise<void>;
    decrypt(index: number, block: Buffer, core: { key: Buffer | null }): void | Promise<void>;
  }
  export default class Corestore {
    constructor(dir: string);
    ready(): Promise<void>;
    /** A core by its name (one of this store's own, writable) or its key (another's), sealed by `encryption`. */
    get(o: { name?: string; key?: Buffer; encryption?: Encryption }): Core;
    replicate(stream: Duplex | boolean): Duplex;
    close(): Promise<void>;
  }
}

/** Many devices' logs put in one order, the same on each (0504): what policyBase.ts uses of it. */
declare module 'autobase' {
  import type { Duplex } from 'node:stream';
  import type Corestore from 'corestore';
  /** One of the view's hypercores. */
  export interface ViewCore<T> {
    readonly length: number;
    /** What the indexers have signed: never changes again. */
    readonly signedLength: number;
    /**
     * `wait: false`: null where the block is not here, rather than waiting for a peer to send it; `timeout` (ms): a
     * peer waited for that long at most, then a HypercoreError with the code REQUEST_TIMEOUT.
     */
    get(index: number, opts?: { wait?: boolean; timeout?: number }): Promise<T | null>;
    append(value: T): Promise<unknown>;
  }
  /** What a device appended, as `apply` is given it. */
  export interface ApplyNode { value: unknown; from: { key: Buffer }; indexed: boolean }
  /** A writer as the base's system has it (Autobase's own, undocumented: `host.system`). */
  export interface Member { isIndexer: boolean; isRemoved: boolean; length: number }
  export interface ApplyHost {
    addWriter(key: Buffer, opts?: { indexer?: boolean }): Promise<void>;
    removeWriter(key: Buffer): Promise<void>;
    /** Not the last indexer. */
    removeable(key: Buffer): boolean;
    readonly system: { readonly indexers: { key: Buffer }[]; get(key: Buffer): Promise<Member | null> };
  }
  export interface AutobaseOptions<V> {
    open(store: { get(o: { name: string; valueEncoding: 'json' }): V }): V;
    apply(nodes: ApplyNode[], view: V, host: ApplyHost): Promise<void>;
    valueEncoding?: 'json';
    ackInterval?: number;
    encryptionKey?: Buffer;
    fastForward?: boolean;
  }
  export default class Autobase<V = ViewCore<unknown>> {
    constructor(store: Corestore, bootstrap: Buffer | null, opts: AutobaseOptions<V>);
    readonly key: Buffer;
    readonly discoveryKey: Buffer;
    readonly local: { key: Buffer; length: number };
    readonly view: V;
    readonly writable: boolean;
    readonly isIndexer: boolean;
    readonly signedLength: number;
    /** What puts the logs in order (Autobase's own, undocumented): the indexers settling counts on now. */
    readonly linearizer: { readonly indexers: readonly { core: { key: Buffer } }[] } | null;
    ready(): Promise<void>;
    append(value: unknown): Promise<void>;
    update(): Promise<void>;
    ack(): Promise<void>;
    replicate(stream: Duplex | boolean): Duplex;
    close(): Promise<void>;
    on(event: 'update', fn: () => void): this;
    on(event: 'error' | 'warning', fn: (e: Error) => void): this;
    off(event: 'update', fn: () => void): this;
  }
}

declare module '@hyperswarm/secret-stream' {
  import { Duplex } from 'node:stream';
  /** A Noise-encrypted stream over another (a TCP socket): each end proves the key it holds. */
  export default class NoiseSecretStream extends Duplex {
    constructor(isInitiator: boolean, rawStream: Duplex, opts?: { keyPair?: { publicKey: Buffer; secretKey: Buffer }; remotePublicKey?: Buffer; keepAlive?: number; /** What the raw stream already brought. */ data?: Buffer });
    remotePublicKey: Buffer | null;
    publicKey: Buffer;
    opened: Promise<boolean>;
    /** Destroyed after this long without receiving anything. */
    setTimeout(ms: number): void;
  }
}
