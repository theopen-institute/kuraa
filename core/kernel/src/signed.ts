// What an identity's log, its vouches and the keys of a person's devices sign, as text (0339): built here once, for
// the host (peers/kel.ts, peers/records.ts: Node's hashing and hypercore-crypto) and for the browser (apps/web
// identity.ts, browserBox.ts: WebCrypto and noble), so that what is signed is the same on every device by how it is
// built, not by a test comparing two copies.
// Each side hashes and signs these texts its own way. Changing one is a protocol break.
//
// A signed text is its fields joined by NUL (0361): unambiguous by construction only if no field holds a NUL, and no
// item of a list joined by commas holds a comma. signedText and signedList refuse those, so a text that could be
// read two ways is never signed; what is read from elsewhere is refused for them earlier, by its shape (each field a
// key, a number or a name without NUL).

/** Fields joined into a signed text: none may hold the separator (NUL), so the fields are read back one way only. */
export function signedText(...fields: (string | number)[]): string {
  for (const f of fields) if (typeof f === 'string' && f.includes('\0')) throw new Error('A signed field may not hold a NUL character');
  return fields.join('\0');
}

/** A list, as one field of a signed text: its items joined by commas, none holding one (or a NUL). */
export function signedList(items: readonly string[]): string {
  for (const i of items) if (i.includes(',') || i.includes('\0')) throw new Error('An item of a signed list may not hold a comma or a NUL character');
  return items.join(',');
}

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
  /**
   * The backup key of the recovery key it commits to (0702, 0073): an X25519 key derived from it (backupKeyOf), its
   * public half, hex; where said (since the break).
   */
  backup?: string;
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
  /** The backup key of the recovery key it commits to (0702, 0073), as an inception's; where said. */
  backup?: string;
  /** `key`'s signature over the rest, hex. */
  sig: string;
}

/**
 * An event that hands an identity to a new key, made by its key now (0454: a change of the one place that holds it):
 * the recovery key's commitment kept as it was, so the recovery key still takes the identity back from whoever moved it.
 * Signed by the key it leaves (`from`, the identity's key now) and by the key it moves to, which so shows it is held.
 */
export interface Move {
  v: 1;
  t: 'mov';
  id: string;
  seq: number;
  prior: string;
  /** The identity's key before it: the event before's key, whose signature this is. */
  from: string;
  /** The key it moves to. From now on, the identity's key. */
  key: string;
  /** The hash of the key that may replace it: the event before's, unchanged. */
  next: string;
  /** The signing keys that are still the person's, as a rotation lists them: what the key before vouched for after this counts for nothing. Sorted. */
  keep: string[];
  at: number;
  /** `from`'s signature over the rest, hex. */
  sig: string;
  /** `key`'s signature over the rest, hex. */
  keySig: string;
}

export type KeyEvent = Inception | Rotation | Move;

/** An event as it is signed (without its signatures). */
export type UnsignedEvent = Omit<Inception, 'sig'> | Omit<Rotation, 'sig'> | Omit<Move, 'sig' | 'keySig'>;

/** The text an event's key signs (a move's, both its keys). */
export function eventBody(e: UnsignedEvent): string {
  // The backup key only where said (0702): an event from before is signed as it was.
  const backup = e.t !== 'mov' && e.backup !== undefined ? ['backup', e.backup] : [];
  if (e.t === 'icp') return signedText('kuraa-identity', e.v, e.t, e.key, e.next, e.at, ...backup);
  if (e.t === 'mov') return signedText('kuraa-identity', e.v, e.t, e.id, e.seq, e.prior, e.from, e.key, e.next, signedList(e.keep), e.at);
  return signedText('kuraa-identity', e.v, e.t, e.id, e.seq, e.prior, e.key, e.next, signedList(e.keep), e.at, ...backup);
}

/** What is hashed for the digest a key is committed to by, before it is revealed. */
export const nextDigestText = (key: string) => signedText('kuraa-next', key);

/** What is hashed for an event's hash, signature and all: what the event after it names as `prior`. */
export const eventHashText = (e: KeyEvent) => `${eventBody(e)}\0${e.t === 'mov' ? signedText(e.sig, e.keySig) : signedText(e.sig)}`;

/** What is hashed for an identity's ID: its inception. */
export const identityIdText = (icp: Inception) => `kuraa-identity-id\0${eventBody(icp)}`;

/**
 * What a person's identity (its key, for its ID) and a signing key both sign to say the key is theirs (in every
 * workspace); `held`: by a server (0174), another message, so the mark is in what the identity signs. With `box`, the
 * device's box key (X25519, hex; 0454), its statement since the break (0702): the key is one of its person's devices,
 * and that is where to seal to it (0073); only such a statement counts from rules 17 on. Never both.
 */
export const vouchText = (key: string, person: string, name: string, held = false, box?: string) =>
  box !== undefined ? signedText('kuraa-device', key, person, name, box) : signedText(held ? 'kuraa-vouch-held' : 'kuraa-vouch', key, person, name);

/**
 * A device's statement (0713): what a person's identity signs, once a computer, to say a signing key is one of its
 * person's devices: its box key, its person's name, and what it is among their devices (its key name and the server
 * device it signs in through, 0550's, '' where none), numbered by the identity (`n`, a positive integer: its time as it
 * signs, past any it signed before for that key). Of an identity's statements for a key, the one under its latest key
 * counts, then the higher number, never a clock: one passed on again brings nothing back. The key's own word beside it
 * stays 0702's `kuraa-device` text (vouchText with a box), which no rename or number changes.
 */
export const statementText = (key: string, person: string, name: string, box: string, keyName: string | undefined, server: string | undefined, n: number) =>
  signedText('kuraa-device-2', key, person, name, box, keyName ?? '', server ?? '', String(n));

/**
 * What a computer's signing key signs to say its X-Wing key (0755: ML-KEM-768 with X25519, hex) is where to seal to it
 * against a quantum computer: its own word, which alone names nothing (0708), carried in its identity's statement.
 */
export const xwingKeyText = (key: string, xwing: string) => signedText('kuraa-xwing-key', key, xwing);
/**
 * What the key a device has already signs as it asks to be yours again (1040): the key it asks with and its box key, so
 * whoever answers vouches for the key kept only for a device that holds it.
 */
export const keptKeyText = (kept: string, signing: string, box: string) => signedText('kuraa-kept-key', kept, signing, box);

/**
 * What the key a workspace's folder had before it took the device's one key signs (1040, carries/device-one-key.ts): the
 * device's key now, and the device it says so to, so the other end hears it as the device it was, though it missed a
 * secret made anew meanwhile.
 */
export const deviceWasText = (was: string, now: string, to: string) => signedText('kuraa-device-was', was, now, to);

/**
 * What a person's identity signs to name a device's X-Wing key (0755), as its statement names its box key (0708): the
 * device's signing key, the person, the X-Wing key, a number (`n`, as a statement's, 0713: the latest counts), and the
 * device's own word for it (xwingKeyText, its signature), which the identity's signer checks before it signs, so that it
 * names no X-Wing key the device did not say.
 */
export const xwingStatementText = (key: string, person: string, xwing: string, n: number, keyProof: string) =>
  signedText('kuraa-xwing', key, person, xwing, String(n), keyProof);

/**
 * What a person's identity signs to name the person's own sealing key (1041): an X-Wing key of the person's, apart from
 * the identity's key, to which what is sealed for them is sealed once; numbered (`n`, as a statement's, 0713: under the
 * identity's latest key the higher counts). Nothing is sealed to a key no such statement names.
 *
 * `without`: the signing keys of theirs revoked, which this key is made without (sorted; none, no field): it is never
 * sealed to one of them, whatever a workspace's records say yet, and a statement that leaves out a key a workspace
 * knows revoked for the person names no key there (the reviews of 1041: the order records came in let a device removed
 * be sealed the key made anew, or what was sealed after its removal). And a key still theirs that runs on a server (a
 * server keeping the identity lists its own device for them): never sealed their own key, and sealed to by its own
 * (who.ts, sealedByOwn). So a key listed is not thereby a device removed: the revocation says that.
 */
export const personKeyText = (person: string, xwing: string, n: number, without: readonly string[] = []) =>
  signedText('kuraa-person-key', person, xwing, String(n), ...(without.length ? [without.join(',')] : []));

/**
 * A device's own word for its binding (1041): what the device's key signs beside the signing key's, where the binding
 * names the device, so that another device of its person's carries it into a workspace and no one else binds the
 * device to a key of their choosing.
 */
export const bindingDeviceText = (device: string, key: string, n: number) => signedText('kuraa-signs-device', device, key, String(n));

/**
 * A device's binding in a workspace (0713): what a computer's signing key signs to say this workspace's device key
 * signs with it, with the device's log in the base and its name ('' where none), numbered by the device (`n`, one more
 * than the highest of its own it holds). The higher number counts, never a clock; no proof is reused for another log
 * or name. Before, `kuraa-signs` named the device key alone.
 */
export const bindingText = (device: string, writer: string | undefined, name: string | undefined, n: number) =>
  signedText('kuraa-signs-2', device, writer ?? '', name ?? '', String(n));

/**
 * What a person's identity signs to say what one of its keys is among their devices, where no device says so itself
 * (a browser's present key, 0174): what to call it, and the server device it signs in through (its key; '': none).
 */
export const keyNameText = (key: string, person: string, name: string, server = '') => signedText('kuraa-key-name', key, person, name, server);

/** What a person's identity signs to say a signing key is no longer theirs; and a key itself, as its browser signs out (0454). */
export const revokeKeyText = (key: string) => signedText('kuraa-revoke-key', key);

/**
 * What the owner's identity signs to hand a workspace on (0979): the workspace and the genesis it is pinned to, to whom
 * (their identity's ID; `l:` and a link's ID, whoever joins by that link for one person), which handover of the
 * workspace's it is (1 the first), and the signing key of the device making the operation. Its own act, as a key's
 * revocation is: a device's key alone hands nothing on.
 */
export const handoverText = (workspace: string, genesis: string, to: string, n: number, signer: string) => signedText('kuraa-handover', workspace, genesis, to, n, signer);

/**
 * What a computer's signing key signs to say its box key (X25519, hex) is where to seal to it (0454), and a browser's
 * present key, its own (0583).
 */
export const boxText = (box: string) => signedText('kuraa-box', box);

/**
 * What a computer's signing key signs to say which settings key is sealed with now (0655): its id, the signing key, and
 * the time it is dated by in your settings, so that no one but a computer of yours says it, nor says an old one again.
 */
export const settingsKeyNowText = (id: string, by: string, at: number) => signedText('kuraa-settings-key-now', id, by, at);

/**
 * What a computer's signing key signs for the settings key it sealed to another (0655): to whom (their signing key),
 * to which box of theirs, which key (its id), and what it sealed, so that what a computer opens is a computer of yours'.
 */
export const sealedForText = (to: string, box: string, id: string, sealed: string) => signedText('kuraa-sealed-for', to, box, id, sealed);

/**
 * What a computer's signing key signs to ask your computers for a new settings key (0660): the keys of the devices
 * removed (none for a recovery), the signing key asking, and when, so that no one but a computer of yours asks it so.
 */
export const settingsKeyAnewText = (except: readonly string[], by: string, at: number) => signedText('kuraa-settings-key-anew', signedList(except), by, at);

/**
 * What a computer's signing key signs for a sealed setting it writes (0661): the setting's name (`credential:<name>`,
 * `server:<key>`), whether it is there or taken out and what is sealed, the signing key, and the date it is kept at, so
 * that no server device writes one, puts an old one back, or takes one out.
 */
export const settingEntryText = (name: string, sealed: string | null, by: string, at: number) =>
  signedText('kuraa-setting-sealed', name, sealed === null ? 'gone' : 'there', sealed ?? '', by, at);

/** What a computer's signing key signs to say since when your computers sign the sealed settings they write (0661). */
export const settingsSignedText = (by: string, since: number) => signedText('kuraa-settings-signed', by, since);

/**
 * A setting as it is kept (0673): its name, its value as JSON (null where it was taken away) and the date it is kept at.
 * Hashed (SHA-256, hex) for a change's list of settings (`settingsSaidText`), so that each setting is checked alone.
 */
export const settingText = (name: string, json: string, at: number) => signedText('kuraa-setting', name, json, at);

/**
 * What a key of yours signs for a change to your settings it makes (0673): the key, and the hash of each setting it
 * changed (`settingText`), so that no server device writes one, puts an old one back, or changes one it did not ask for. A
 * computer signs each setting alone; a browser, through its server device, all of one change at once, with its present key.
 */
export const settingsSaidText = (by: string, hashes: readonly string[]) => signedText('kuraa-settings-said', by, signedList(hashes));

/** What a computer's signing key signs to say since when your computers sign every setting they write (0673). */
export const settingsAllSignedText = (by: string, since: number) => signedText('kuraa-settings-all-signed', by, since);

/**
 * What a present key signs for a server device's ask of its person's computers (0467, yoursAsk.ts): the asking device's key,
 * which binds it to that device alone, what is asked ('list' or 'entry'), of which workspace ('' none), when, a nonce.
 */
export const yoursAskText = (device: string, op: string, workspace: string, at: number, nonce: string) => signedText('kuraa-yours-ask', device, op, workspace, at, nonce);

/**
 * What one of a person's devices signs to hand the server keeping their identity (0611) their settings' workspace, for
 * the devices that sign in after it: the server (its key), the account's address, a digest of what it hands over, and
 * when (0709: so a copy of the ask is not taken again, putting back what was handed before).
 */
export const accountYouText = (server: string, email: string, digest: string, at: number) => signedText('kuraa-account-you-2', server, email, digest, at);
/** What a person's identity signs to tell the server keeping it that a device of theirs was removed (0611): the identity's id, the device's signing key. */
export const accountGoneText = (server: string, person: string, key: string) => signedText('kuraa-account-gone', server, person, key);
/** What a device of a person's signs to ask the server keeping their identity which workspaces it gives them (0698): the server, the account's address, when. */
export const accountGivenText = (server: string, email: string, at: number) => signedText('kuraa-account-given', server, email, at);
/**
 * What a device of a person's signs to ask the server keeping their identity one thing of their account's (0702): `what`
 * names it (`passkeys`, listed; `passkey-link`, a link to add one), so a signed ask is good for that alone.
 */
export const accountAskText = (server: string, email: string, what: string, at: number) => signedText('kuraa-account-ask', server, email, what, at);
/**
 * What a server signs of its sign-in page's word for it (0709, `/auth/api/info`): its origin, its key and where it
 * listens, so that no page names a key it does not hold, or where another server listens, as its own.
 */
export const serverInfoText = (origin: string, key: string, at: string) => signedText('kuraa-server-info', origin, key, at);

/**
 * What the device holding a room's session lead signs as it hands it on (0246, 0613 L15), so that a device it reaches
 * through others takes the lead as the holder's: the session, the message's id, from whom, to whom, the commit it is
 * built on ('' none) and how far the room held it (hex; '' none).
 */
export const roomLeadText = (session: string, id: string, from: string, to: string, base: string, at: string) => signedText('kuraa-room-lead', session, id, from, to, base, at);
/** What the device asking for a stalled holder's lead (0246's `pass`) signs: the session, the message's id, the holder passed over, itself. */
export const roomPassText = (session: string, id: string, over: string, to: string) => signedText('kuraa-room-pass', session, id, over, to);
/**
 * What a device signs of each edit it makes in a room (0807), so that a device it reaches through others takes it as its,
 * and as no other's: the workspace, the session, and the room's key and the edit, hashed (SHA-256, hex).
 */
export const roomEditText = (workspace: string, session: string, room: string, edit: string) => signedText('kuraa-room-edit', workspace, session, room, edit);

/**
 * What an identity's backup key (0702, 0073) is derived by from its recovery key: HKDF-SHA256 over the recovery key's
 * Ed25519 seed (its first 32 bytes), no salt, this label as its info, 32 bytes, taken as an X25519 secret key. The
 * same on every device and in the browser, so the backup key needs nothing more saved than the recovery key.
 */
export const BACKUP_KEY_INFO = 'kuraa-backup-key';

/**
 * The backup key's X-Wing half (0806, step 4), derived as the backup key is but with this label: its seed, 32 bytes, as
 * X-Wing takes one. What carriers keep for you is sealed to it, safe from a quantum computer (0755).
 */
export const BACKUP_XWING_INFO = 'kuraa-backup-xwing';

/**
 * What a backup key signs (XEdDSA) to say its X-Wing half (0806, step 4): whose identity, the backup key (X25519, hex),
 * and the X-Wing key (hex). Only the recovery key makes either.
 */
export const backupXwingText = (person: string, backup: string, xwing: string) => signedText('kuraa-backup-xwing', person, backup, xwing);

/**
 * What the device making a space's epoch signs (0073, step 2): the workspace, the space, the epoch (named by its key's
 * hash), the epochs it follows, the keys of those it seals (`<epoch>:<sealed>`), and the signing key that made it.
 */
export const spaceEpochText = (workspace: string, space: string, epoch: string, after: readonly string[], back: readonly string[], by: string) =>
  signedText('kuraa-space-epoch', workspace, space, epoch, signedList(after), signedList(back), by);

/** What the device sealing an epoch's key for a box key signs (0073's lockbox): which epoch, for whom, how sealed, the sealed key, by whom. */
export const spaceLockboxText = (workspace: string, space: string, epoch: string, forKey: string, seal: string, sealed: string, by: string) =>
  signedText('kuraa-space-lockbox', workspace, space, epoch, forKey, seal, sealed, by);

/** What a reader's device signs to bind a space's pack log to itself (0073, step 3): the log's own key is never its own. */
export const packLogText = (workspace: string, space: string, core: string, by: string) => signedText('kuraa-pack-log', workspace, space, core, by);
