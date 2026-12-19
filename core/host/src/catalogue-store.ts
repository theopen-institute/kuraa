// The catalogue as a host keeps it (0944 §2, §4): the last one it read and checked, in the Components folder's
// `.catalogue/` (a folder whose name begins with a dot is never loaded as a component), its bytes and signature as they
// were published, so that it is checked again as it is read back and an older one fetched later is refused by its
// serial. Fetched at most once a day (the hub's), or when asked.
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { absent, writeAtomic } from './base/files.js';
import { CATALOGUE_KEYS, CATALOGUE_URL, readCatalogue, type CatalogueRead } from './catalogue.js';

/** The folder beside the components it is kept in. */
export const CATALOGUE_DIR = '.catalogue';

/** How long a catalogue fetched is not fetched again unless asked (§5: at most once a day). */
export const CATALOGUE_FOR_MS = 24 * 60 * 60_000;

/** The most a catalogue or its signature may be. */
const MOST_BYTES = 4 * 1024 * 1024;

/** How a host stands with the catalogue: the one it has, when it was fetched, and why the last fetch failed. */
export interface CatalogueHeld {
  read: CatalogueRead | null;
  fetched: number | null;
  problem: string | null;
}

export interface CatalogueOptions {
  keys?: readonly string[];
  url?: string;
  now?: Date;
  fetch?: typeof fetch;
}

/** The catalogue kept here, checked again as it is read; null where there is none, or it no longer passes. */
export async function storedCatalogue(componentsDir: string, o: CatalogueOptions = {}): Promise<CatalogueRead | null> {
  const dir = join(componentsDir, CATALOGUE_DIR);
  let bytes: Buffer;
  let sig: string;
  try {
    [bytes, sig] = await Promise.all([readFile(join(dir, 'catalogue.json')), readFile(join(dir, 'catalogue.json.sig'), 'utf8')]);
  } catch (e) {
    return absent(e, null);
  }
  try {
    return readCatalogue(bytes, sig, { keys: o.keys ?? CATALOGUE_KEYS, now: o.now });
  } catch {
    // One that no longer passes (a key no longer carried, half written): none kept, as before the first fetch.
    return null;
  }
}

async function fetched(url: string, f: typeof fetch): Promise<Uint8Array> {
  const r = await f(url, { signal: AbortSignal.timeout(30_000), redirect: 'follow' });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes.length > MOST_BYTES) throw new Error(`${url} is larger than a catalogue may be`);
  return bytes;
}

/**
 * The catalogue fetched, checked (signed by a key this host carries, no older than the one kept) and kept in place of
 * the one before. Where any of it fails, the one kept stays, and why is said.
 */
export async function fetchCatalogue(componentsDir: string, o: CatalogueOptions = {}): Promise<{ read: CatalogueRead | null; problem: string | null }> {
  const keys = o.keys ?? CATALOGUE_KEYS;
  const kept = await storedCatalogue(componentsDir, o);
  if (!keys.length) return { read: kept, problem: 'this Kuraa carries no catalogue key yet' };
  // Another address (KURAA_CATALOGUE_URL: a test's or a trial's), or none at all (`off`: the tests').
  const url = o.url ?? process.env.KURAA_CATALOGUE_URL ?? CATALOGUE_URL;
  if (url === 'off') return { read: kept, problem: null };
  try {
    const f = o.fetch ?? fetch;
    const [bytes, sig] = await Promise.all([fetched(url, f), fetched(`${url}.sig`, f)]);
    const signature = new TextDecoder().decode(sig);
    const read = readCatalogue(bytes, signature, { keys, now: o.now, ...(kept ? { lastSerial: kept.catalogue.serial } : {}) });
    const dir = join(componentsDir, CATALOGUE_DIR);
    await mkdir(dir, { recursive: true });
    // The signature first: a catalogue whose signature is not yet beside it is not read back (storedCatalogue).
    await writeAtomic(join(dir, 'catalogue.json.sig'), signature);
    await writeAtomic(join(dir, 'catalogue.json'), Buffer.from(bytes));
    return { read, problem: null };
  } catch (e) {
    return { read: kept, problem: (e as Error).message };
  }
}
