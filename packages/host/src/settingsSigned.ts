// What a server device writes, said by your computers (decision 0661). A server device keeps a copy of your settings' store
// and can write to it, though it has no settings key: it cannot seal anything new, but it could put back what was
// sealed before (a credential since changed, a server you left) or take an entry out. So each sealed setting your
// computers write (a credential shared, `credential:<name>`; a server paired, `server:<key>`), and each taken out, is
// signed by the computer that wrote it over its name, what is sealed (or that it is gone) and its date; and a computer
// takes from the store only what a computer of yours signed (this one, or one of `mine`: vouched for, not held by a
// server, not cut nor revoked).
//
// - Entries from before are taken until the time your computers sign from (`settings-signed` in the store, said and
//   signed by the first computer of yours to sign; kept here too, the earliest seen, so that the store cannot move it).
//   An unsigned entry dated from then on is a server device's, or a Kuraa's from before 0661: not taken. Where no time is known
//   yet (the store not yet read since this computer updated), the unsigned are taken, as before.
// - Each computer of yours signs again the unsigned entries from before as it reads your settings (`signAgain`): what is
//   sealed as it is, never opened, dated after them, so that none a server device writes dated before the time wins over them.
// - An entry not taken is neither there nor gone: left as each computer has it (a credential kept here stays, and the
//   computer it was given to seals it again), never taken as taken out.
import crypto from 'hypercore-crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { settingEntryText, settingsSignedText } from '@kuraa-writer/kernel/signed';
import { writePrivate } from './keys.js';
import { personFile } from './peers/person.js';
import { credentialSetting, readSealed, readSealedEntries, readServerEntries, readSettingsSigned, serverSetting, type SealedEntry, type SignEntry } from './you.js';
import { signHex, type SigningKey } from './signer.js';

/** What a computer's signing key signs for a sealed setting it writes (0661). */
export const entryMessage = (name: string, sealed: string | null, by: string, at: number) => Buffer.from(settingEntryText(name, sealed, by, at));

/** What a computer's signing key signs to say since when your computers sign what they seal (0661). */
export const signedSinceMessage = (by: string, since: number) => Buffer.from(settingsSignedText(by, since));

const verify = (message: Buffer, sig: string, key: string) => crypto.verify(message, Buffer.from(sig, 'hex'), Buffer.from(key, 'hex'));

/** Who signs here, and whose keys are yours now (null: not known here, so none but this computer's). */
export interface Said {
  me: string;
  mine: Set<string> | null;
}

const ours = (key: string, s: Said) => key === s.me || !!s.mine?.has(key);

/** How this computer signs the sealed settings it writes. */
export const signer = (signing: SigningKey): SignEntry => {
  const by = signing.publicKey.toString('hex');
  return (name, sealed, at) => ({ by, sig: signHex('device', signing, entryMessage(name, sealed, by, at)) });
};

/**
 * Whether an entry is to be taken: signed over what it holds and its date by a computer of yours; or, unsigned, only
 * while no time your computers sign from is known (`since` null). Once one is, none unsigned, whatever its date (0673):
 * a server device could date one of its own before the time, under a name none of yours used.
 */
export function entrySaid(name: string, e: SealedEntry, s: Said, since: number | null): boolean {
  if (e.by && e.sig) return ours(e.by, s) && verify(entryMessage(name, e.sealed, e.by, e.at), e.sig, e.by);
  return since === null;
}

/** The time your store says your computers sign from, where a computer of yours said it. */
export function storeSince(text: string, s: Said): number | null {
  const m = readSettingsSigned(text);
  return m && ours(m.by, s) && verify(signedSinceMessage(m.by, m.since), m.sig, m.by) ? m.since : null;
}

/** The time this computer signs from: the earliest it has seen, kept here and said in the store; null where none is. */
export function sinceOf(text: string, s: Said, kept: number | null): number | null {
  const there = storeSince(text, s);
  return there === null ? kept : kept === null ? there : Math.min(there, kept);
}

/** The credentials in your store as `readSealed` gives them, only what a computer of yours said (0661). */
export function sealedSaid(text: string, s: Said, since: number | null): ReturnType<typeof readSealed> {
  const all = readSealed(text);
  const entries = readSealedEntries(text);
  const taken = (name: string) => !!entries[name] && entrySaid(credentialSetting(name), entries[name], s, since);
  return { ...all, sealed: Object.fromEntries(Object.entries(all.sealed).filter(([name]) => taken(name))), out: all.out.filter(taken) };
}

/** The servers in your store, sealed, by key: only what a computer of yours said (0661). */
export function serversSaid(text: string, s: Said, since: number | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, e] of Object.entries(readServerEntries(text))) if (e.sealed !== null && entrySaid(serverSetting(key), e, s, since)) out[key] = e.sealed;
  return out;
}

/**
 * The unsigned entries, to be signed again as they are (0661), once: as the time your computers sign from is first said
 * (0673), when all are from before. Credentials and servers, by the name each is kept as, what is sealed (null: taken out).
 */
export function unsignedSealed(text: string): { credentials: Record<string, string | null>; servers: Record<string, string | null> } {
  const pick = (r: Record<string, SealedEntry>) => Object.fromEntries(Object.entries(r).filter(([, e]) => !e.sig).map(([k, e]) => [k, e.sealed]));
  return { credentials: pick(readSealedEntries(text)), servers: pick(readServerEntries(text)) };
}

// Kept here: since when, the earliest seen -----------------------------------------------------------------------------

/** Where this computer keeps the time your computers sign from (0661). */
export const signedFile = (person = personFile()) => join(dirname(person), 'settings-signed.json');

/**
 * Which time: since when your computers sign what they seal (`since`, 0661), or every setting they write (`all`, 0673).
 */
export type SignedField = 'since' | 'all';

async function readKept(person: string): Promise<Record<string, unknown>> {
  const text = await readFile(signedFile(person), 'utf8').catch(() => null);
  if (!text) return {};
  try {
    const v = JSON.parse(text) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** The time kept here, or null where none is (or what is there is not one). */
export async function readSignedSince(person = personFile(), field: SignedField = 'since'): Promise<number | null> {
  const v = (await readKept(person))[field];
  return typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null;
}

/** The time kept here: the earliest of the one kept and `since`. */
export async function keepSignedSince(since: number, person = personFile(), field: SignedField = 'since'): Promise<number> {
  const before = await readSignedSince(person, field);
  const now = before === null ? since : Math.min(before, since);
  if (now !== before) {
    const kept = await readKept(person);
    await writePrivate(signedFile(person), `${JSON.stringify({ ...kept, [field]: now })}\n`);
  }
  return now;
}
