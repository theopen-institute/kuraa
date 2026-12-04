// What an identity's log and its vouches sign, as text (0339): built here once, for the host (peers/kel.ts,
// peers/records.ts: Node's hashing and hypercore-crypto) and for the browser (apps/web identity.ts: WebCrypto and
// noble), so that what is signed is the same on every device by how it is built, not by a test comparing two copies.
// Each side hashes and signs these texts its own way. Changing one is a protocol break.

/** An identity's first event (docs/decisions/0066-permissions-without-a-centre.md). */
export interface Inception {
  v: 1;
  t: 'icp';
  /** The identity's first key, hex. */
  key: string;
  /** The hash of the key that may replace it (nextDigest). */
  next: string;
  /** When it was made (ms); 0 for an identity made from a key kept before identities had logs. */
  at: number;
  /** `key`'s signature over the rest, hex. */
  sig: string;
}

/** An event that replaces an identity's key with the one the event before committed to. */
export interface Rotation {
  v: 1;
  t: 'rot';
  /** The identity it changes. */
  id: string;
  /** Its place in the log: the inception is 0. */
  seq: number;
  /** The hash of the event before it (eventHash). */
  prior: string;
  /** The key it reveals: the one the event before committed to. From now on, the identity's key. */
  key: string;
  /** The hash of the key that may replace this one. */
  next: string;
  /** The signing keys that are still the person's: what earlier keys vouched for counts only if listed here. Sorted. */
  keep: string[];
  at: number;
  /** `key`'s signature over the rest, hex. */
  sig: string;
}

export type KeyEvent = Inception | Rotation;

/** An event as it is signed (without its signature). */
export type UnsignedEvent = Omit<Inception, 'sig'> | Omit<Rotation, 'sig'>;

/** The text an event's key signs. */
export function eventBody(e: UnsignedEvent): string {
  if (e.t === 'icp') return ['kuraa-identity', e.v, e.t, e.key, e.next, e.at].join('\0');
  return ['kuraa-identity', e.v, e.t, e.id, e.seq, e.prior, e.key, e.next, e.keep.join(','), e.at].join('\0');
}

/** What is hashed for the digest a key is committed to by, before it is revealed. */
export const nextDigestText = (key: string) => `kuraa-next\0${key}`;

/** What is hashed for an event's hash, signature and all: what the event after it names as `prior`. */
export const eventHashText = (e: KeyEvent) => `${eventBody(e)}\0${e.sig}`;

/** What is hashed for an identity's ID: its inception. */
export const identityIdText = (icp: Inception) => `kuraa-identity-id\0${eventBody(icp)}`;

/**
 * What a person's identity (its key, for its ID) and a signing key both sign to say the key is theirs (in every
 * workspace); `held`: by a server (0174), another message, so the mark is in what the identity signs.
 */
export const vouchText = (key: string, person: string, name: string, held = false) => `${held ? 'kuraa-vouch-held' : 'kuraa-vouch'}\0${key}\0${person}\0${name}`;
