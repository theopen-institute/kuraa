// Your settings, taken by your computers only from you (decision 0673). A server device keeps a copy of your
// settings' store and writes to it: what its browsers say of themselves (their box keys), the workspaces it holds, a
// new key asked for, and, for its pages, your settings themselves. 0661 had your computers take what is sealed only as
// a computer of yours signed it; this takes every setting so:
//
// - Each setting a key of yours writes is signed (`settingsSaidText` over the hash of its name, value and date): by a
//   computer, each alone; by a browser on a server device, a whole change at once, with its present key (0174), the server device asking
//   it as it asks for any change of the person's. A present key is vouched for by your identity as any key of yours,
//   unmarked, so it is among `mine`; a server device's own key is vouched held, and is not.
// - A computer takes a setting only where a key of yours signed it; a credential or a server as 0661 says; the
//   settings key's entries as their own proofs say (settingsKeys.ts); a workspace and its holder, unsigned, only as a
//   server device says what it holds (0583): sealed by a browser of yours with the settings key, which no server device has, never taken
//   out. Unsigned entries are taken only until a time your computers sign every setting from is known
//   (`settings-all-signed`, as 0661's): the computer that first says it signs every one there was, once.
// - Taken only from the store's last word, a server device could still hide a setting: write over it, dated later, or take it
//   out of the file, or put back an older one of yours. So each computer keeps the settings it took (beside its keys,
//   `settings-taken.json`), and takes the later of the store's, where it takes that, and the one it kept. Where the
//   store has none, or an older one, it puts the one it kept back, as it is. A later one not taken is never written
//   over: it may be a computer of yours this one does not know yet, or a Kuraa from before this; so it is passed over
//   here, and the one kept taken, until a key of yours writes the setting again.
// - A setting signed by a key of yours since removed (cut or revoked) is no longer taken from the store; where this
//   computer kept that same setting, taken while the key was yours, it signs it again as its own: a server too (1000 R5),
//   whose fields are each written once, by one computer, and would go one by one with whichever computer wrote them; not
//   a credential, which the computer it was given to seals again (0661). So does the computer
//   a recovery from your recovery key alone was made on (0830), for the keys that recovery let go of, while it holds the
//   backup key after: it kept nothing, and every computer that wrote your settings was lost.
//
// The merge (you.ts) is the file's alone, the same on every device; what is taken is judged by each computer as it
// reads, by the keys it knows to be yours (`mine`) and what it kept.
import crypto from 'hypercore-crypto';
import { hashing } from './base/crypto.js';
import { readFile } from 'node:fs/promises';
import { readIfThere } from './base/files.js';
import { dirname, join } from 'node:path';
import { settingsAllSignedText, settingsSaidText, settingText } from '@kuraa-writer/kernel/signed';
import { stable } from './featureFiles.js';
import { writePrivate } from './base/keys.js';
import { personFile } from './peers/index.js';
import { entrySaid, type Said } from './settingsSigned.js';
import { entriesText, isServerSetting, laterOf, readEntries, readSettingsAllSigned, sealedEntryOf, settingKind, type Kept } from './you.js';
import { signHex, type SigningKey } from './signer.js';

/** Who judges here (0661's `Said`), and, of keys not yours now, those known here surely not to be (held, cut, revoked). */
export interface Judge extends Said {
  /** Held by a server, cut or revoked: surely no key of yours now. */
  gone: Set<string> | null;
  /**
   * Keys a recovery on this computer let go of, a while after it (0830): what they signed while yours, as the store has
   * it, taken over and signed again here.
   */
  leftBehind?: Set<string> | null;
}

const verify = (message: Buffer, sig: string, key: string) => {
  try {
    return crypto.verify(message, Buffer.from(sig, 'hex'), Buffer.from(key, 'hex'));
  } catch {
    return false;
  }
};

/** A setting's hash, as a change's signature lists it (`settingText`); null where its name cannot be signed. */
export function settingHash(name: string, k: Kept): string | null {
  try {
    return hashing('sha256').update(settingText(name, stable(k.value), k.at)).digest('hex');
  } catch {
    return null;
  }
}

/** What a key of yours signs for a change of these settings, as hashes (`settingsSaidText`). */
export const saidMessage = (by: string, hashes: readonly string[]) => Buffer.from(settingsSaidText(by, hashes));

/** A setting signed by this computer alone (0673): its key and signature, dated as it is. */
export function signKept(name: string, k: Kept, signing: SigningKey): Kept {
  const by = signing.publicKey.toString('hex');
  const hash = settingHash(name, k);
  if (!hash) return k;
  const { batch: _b, by: _by, sig: _s, ...plain } = k;
  return { ...plain, by, sig: signHex('device', signing, saidMessage(by, [hash])) };
}

/**
 * Whose word a setting is: a key of yours (`yours`), surely none of yours (`not`: its signature not its key's, or its
 * key gone), a key not known here either way (`unknown`), or none (`unsigned`). Not for `proof` settings.
 */
export type Verdict = 'yours' | 'not' | 'unknown' | 'unsigned';

const ours = (key: string, j: Judge) => key === j.me || !!j.mine?.has(key);

export function verdictOf(name: string, k: Kept, j: Judge): Verdict {
  if (settingKind(name) === 'sealed') {
    const e = sealedEntryOf(name, k);
    if (!e) return 'not';
    if (!e.by || !e.sig) return 'unsigned';
    // Its signature checked as 0661 checks it: by any key (judged next), so as to tell a forged one from an unknown one.
    if (!entrySaid(name, e, { me: e.by, mine: null })) return 'not';
    return ours(e.by, j) ? 'yours' : j.gone?.has(e.by) ? 'not' : 'unknown';
  }
  if (!k.by || !k.sig) return 'unsigned';
  const hash = settingHash(name, k);
  const list = k.batch ?? (hash ? [hash] : []);
  if (!hash || !list.includes(hash) || !verify(saidMessage(k.by, list), k.sig, k.by)) return 'not';
  return ours(k.by, j) ? 'yours' : j.gone?.has(k.by) ? 'not' : 'unknown';
}

/**
 * Whether a setting is taken: signed by a key of yours; or, for a workspace and its holder, unsigned, as a server device
 * says what it holds (0583): sealed by a browser of yours, never null (taken out). No other unsigned one, whatever its
 * date (0673): a server device could date one of its own back, under a name none of yours used.
 */
export function taken(name: string, k: Kept, j: Judge): boolean {
  const v = verdictOf(name, k, j);
  if (v === 'yours') return true;
  return v === 'unsigned' && settingKind(name) === 'held' && k.value !== null;
}

const same = (a: Kept | undefined, b: Kept | undefined) => !!a && !!b && stable(a) === stable(b);

/** What a computer takes of your store, and what it would write back and keep. */
export interface Taking {
  /** The settings taken, of every kind: `proof` ones as the store has them, each judged where it is read. */
  entries: Record<string, Kept>;
  /** Settings to write back into the store: as they are, or, those in `signs`, signed again here. */
  back: Record<string, Kept>;
  /** Of `back`, those this computer signs again, dated as given. */
  signs: Set<string>;
  /** What this computer keeps of what it took: every setting judged, as taken now or as kept before. */
  kept: Record<string, Kept>;
}

/**
 * Your store as this computer takes it (0673): each setting the later of the store's, where taken, and the one kept here,
 * where still taken; what to put back where the store lacks it; and what to keep.
 */
export function take(text: string, keptHere: Record<string, Kept>, j: Judge): Taking {
  const store = readEntries(text);
  const out: Taking = { entries: {}, back: {}, signs: new Set(), kept: { ...keptHere } };
  for (const name of new Set([...Object.keys(store), ...Object.keys(keptHere)])) {
    const s = store[name];
    if (settingKind(name) === 'proof') {
      if (s) out.entries[name] = s;
      delete out.kept[name];
      continue;
    }
    const m = keptHere[name];
    const sTaken = !!s && taken(name, s, j);
    const mTaken = !!m && taken(name, m, j);
    let r = sTaken && mTaken ? laterOf(s, m) : sTaken ? s : mTaken ? m : undefined;
    // Kept here, as the store still has it, signed by a key of yours since removed: signed again here, as it is.
    const keptBy = m && (settingKind(name) !== 'sealed' ? m.by : isServerSetting(name) ? sealedEntryOf(name, m)?.by : undefined);
    if (!r && m && same(s, m) && keptBy && j.gone?.has(keptBy)) {
      r = { ...m, at: m.at + 1 };
      out.back[name] = r;
      out.signs.add(name);
    }
    // Signed by a key a recovery here let go of (0830), its signature its own: taken over, and signed again here, as it
    // is (a sealed one unopened: its signature is over what is sealed).
    const leftBy = s && j.leftBehind?.size ? (settingKind(name) === 'sealed' ? sealedEntryOf(name, s)?.by : s.by) : undefined;
    if (!r && s && leftBy && j.leftBehind!.has(leftBy) && verdictOf(name, s, { me: leftBy, mine: null, gone: null }) === 'yours') {
      r = { ...s, at: s.at + 1 };
      out.back[name] = r;
      out.signs.add(name);
    }
    if (!r) continue;
    out.entries[name] = r;
    out.kept[name] = r;
    if (r === s || out.back[name]) continue;
    // Kept here, and not in the store, or later than the store's (an older one put back, or one written over by
    // rewriting the file): put back as it was, signed as it is. Over a later one not taken, read so here alone.
    if (!s || sTaken || r.at > s.at) out.back[name] = r;
  }
  return out;
}


/**
 * The store as a change made here is made over it (1109): what this computer takes of it, as its pages show it, never what
 * it passes over; each setting dated no earlier than the store's, so that what is changed is dated after that too.
 */
export function takenText(file: string, keptHere: Record<string, Kept>, j: Judge): string {
  const store = readEntries(file);
  const { entries } = take(file, keptHere, j);
  return entriesText(Object.fromEntries(Object.entries(entries).map(([name, k]) => [name, (store[name]?.at ?? 0) > k.at ? { ...k, at: store[name]!.at } : k])));
}

/**
 * The store's file with what a change made of `over` (takenText, or the file itself) as `after`: only the settings it
 * changed, each dated after what the file has of it, one passed over too, and then signed as `sign` does.
 */
export function changedFile(file: string, over: string, after: string, sign: (name: string, k: Kept) => Kept): string {
  if (after === over) return file;
  const e = readEntries(file);
  const was = readEntries(over);
  for (const [name, k] of Object.entries(readEntries(after))) {
    if (!same(was[name], k)) e[name] = sign(name, { ...k, at: Math.max(k.at, (e[name]?.at ?? 0) + 1) });
  }
  return entriesText(e);
}

// Since when every setting is signed (0673) ------------------------------------------------------------------------------

/** What a computer's signing key signs to say since when your computers sign every setting they write. */
export const allSignedMessage = (by: string, since: number) => Buffer.from(settingsAllSignedText(by, since));

/** The store's time every setting is signed from, where a computer of yours said it; else null. */
export function storeAllSince(text: string, s: Said): number | null {
  const v = readSettingsAllSigned(text);
  return v && ours(v.by, { ...s, gone: null }) && verify(allSignedMessage(v.by, v.since), v.sig, v.by) ? v.since : null;
}

/** The earliest of the store's time and the one kept here. */
export function allSinceOf(text: string, s: Said, kept: number | null): number | null {
  const there = storeAllSince(text, s);
  return there === null ? kept : kept === null ? there : Math.min(there, kept);
}

// Kept here -----------------------------------------------------------------------------------------------------------

/** Where this computer keeps the settings it took (0673). */
export const takenFile = (person = personFile()) => join(dirname(person), 'settings-taken.json');

/**
 * The settings this computer kept, as taken, of whose settings (`owner`, your identity's id): none where none are, or
 * where those kept are another identity's (this computer's was replaced). A file that cannot be read is thrown, never
 * taken for none (0832): what the store says would be trusted alone, and the file written over.
 */
export async function readTaken(owner: string, person = personFile()): Promise<Record<string, Kept>> {
  const file = takenFile(person);
  const text = await readIfThere(file);
  if (text === null || !text.trim()) return {};
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch (e) {
    throw new Error(`The settings this computer took (${file}) could not be read (${(e as Error).message}): look at it, or move it aside`, { cause: e });
  }
  const o = v as { owner?: unknown; entries?: unknown } | null;
  return o && typeof o === 'object' && o.owner === owner && o.entries ? readEntries(JSON.stringify(o.entries)) : {};
}

/** Keep what this computer took of `owner`'s settings, where it changed. */
export async function keepTaken(kept: Record<string, Kept>, owner: string, person = personFile()): Promise<void> {
  const text = stable({ owner, entries: kept });
  // eslint-disable-next-line kuraa/read-not-absent -- only a no-op check
  const was = await readFile(takenFile(person), 'utf8').catch(() => '');
  if (was !== text) await writePrivate(takenFile(person), text);
}
