// Data written by a newer Kuraa (decision 0644): said so, never "damaged", and never a reason to move anything aside.
// In the sync core's leaf (src/base, 0792 R2).
//
// An older Kuraa meets newer data where a person has run a newer one (an edge build, a release since gone back from)
// and then this one: what the newer one wrote in `~/.kuraa` is in a form this code does not know. Calling it damaged,
// and saying to move a key aside, would make this computer a new device to every workspace for want of an update. So:
//
// - Each file holding a key says the form it is in (`format`, KEY_FORMAT), from now on. One of a form after this
//   code's, or one this code cannot use that has a field it does not know (0576's `keyStore`, read by 0.25.2), is a
//   newer Kuraa's: NewerData. Damaged only where it does not parse, or its key does not check out.
// - `~/.kuraa/format.json` names what a Kuraa wrote there that one from before would misread (as a workspace's
//   `.kuraa/format.json` does, 0208): a hub finding a name it does not know opens nothing (hub.ts), before any file of
//   it is read, and says so once; the app looks for its update at once (versions.ts, heardNewerData).
import { join } from 'node:path';
import { readIfThere, writeAtomic } from './files.js';

/** The code a NewerData error carries: the page's words for it are by its kind, `newer-data` (error-kinds.ts). */
export const NEWER_DATA = 'KURAA_NEWER_DATA';

/** What is said, in place of opening data a newer Kuraa wrote. */
export const NEWER_DATA_SAID = 'A newer Kuraa last opened your workspaces. Update this one to open them. Nothing is lost.';

/** Data in a form a newer Kuraa wrote: nothing is wrong with it, this Kuraa is older. */
export class NewerData extends Error {
  readonly code = NEWER_DATA;
  constructor(readonly file?: string) {
    super(file ? `A newer Kuraa wrote ${file}. Update Kuraa to open it. Nothing is lost.` : NEWER_DATA_SAID);
  }
}

/** Whether an error says the data is a newer Kuraa's (NewerData, here or passed on by its code). */
export const isNewerData = (e: unknown): boolean => (e as { code?: unknown } | null)?.code === NEWER_DATA;

/**
 * The form of every file holding a key or an identity (keys.ts, storedKeys.ts, person.ts, sealing.ts), written in it as
 * `format`. Raised when one of them is written so that this code, reading it, would misread it; a Kuraa that finds a
 * higher one says the file is a newer Kuraa's. 1: its secret in the file (`secretKey`, a ring's `current`), or its
 * name in the system's key store (`keyStore`, 0576).
 */
export const KEY_FORMAT = 1;

/**
 * Whether what a file holding a key says was written by a newer Kuraa: its `format` after `KEY_FORMAT` (or not a
 * number); or, where this code cannot use it (`usable` false), a field this code does not know beside the rest.
 */
export function writtenByNewer(v: Record<string, unknown>, o: { fields: readonly string[]; usable: boolean }): boolean {
  if ('format' in v && !(Number.isInteger(v.format) && (v.format as number) <= KEY_FORMAT)) return true;
  if (o.usable) return false;
  return Object.keys(v).some((k) => k !== 'format' && !o.fields.includes(k));
}

/** The file in `~/.kuraa` naming what was written there that a Kuraa from before would misread. */
export const DATA_FORMAT_FILE = 'format.json';

/**
 * What the core writes in `~/.kuraa` that a Kuraa from before would misread, each by its name: the decision that added
 * it. Names, not a number, as in a workspace's (0208): two branches each adding one never claim the same.
 */
export const CORE_DATA_FORMAT: Readonly<Record<string, string>> = {
  // A device's keys in the system's key store, their files naming them (0576): a Kuraa from before reads no key.
  'keys-in-store': '0576',
  // What Kuraa keeps in each workspace's git folder sorted into folders, and its id and secret out of git's config
  // (1066): one from before would take a workspace for one shared with no one, and begin it anew.
  'state-sorted': '1066',
};

/**
 * The names `~/.kuraa` (`dir`) says it needs; none where there is no file or it says none; null where it cannot be read
 * (a disk's error, not JSON), which is never written over (0832): a newer Kuraa's names would be lost for good.
 */
async function namesIn(dir: string): Promise<string[] | null> {
  let text: string | null;
  try {
    text = await readIfThere(join(dir, DATA_FORMAT_FILE));
  } catch {
    return null;
  }
  if (text === null) return [];
  try {
    const v = JSON.parse(text) as { requires?: unknown };
    return Array.isArray(v.requires) ? v.requires.filter((n): n is string => typeof n === 'string') : [];
  } catch {
    return null;
  }
}

/**
 * The names `~/.kuraa` (`dir`) needs that this Kuraa does not know: a newer one's data, where there are any. Never
 * refused for a file it cannot read (none said).
 */
export async function unknownDataFormat(dir: string): Promise<string[]> {
  return ((await namesIn(dir)) ?? []).filter((n) => !Object.hasOwn(CORE_DATA_FORMAT, n));
}

/**
 * The names this Kuraa may write in `~/.kuraa` (`dir`) said there, before it writes anything needing them: their union
 * with those there, written only where that adds one.
 */
export async function markDataFormat(dir: string): Promise<void> {
  const there = await namesIn(dir);
  if (there === null) throw new Error(`${join(dir, DATA_FORMAT_FILE)} could not be read: not written over`);
  const all = [...new Set([...there, ...Object.keys(CORE_DATA_FORMAT)])].sort();
  if (all.length === there.length && all.every((n) => there.includes(n))) return;
  await writeAtomic(join(dir, DATA_FORMAT_FILE), `${JSON.stringify({ requires: all }, null, 2)}\n`, { mode: 0o600 });
}
