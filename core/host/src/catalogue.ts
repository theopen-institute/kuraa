// The catalogue (0944 §2): one JSON file listing every component Kuraa offers and every version of each still offered,
// with a signature beside it by Kuraa's catalogue key. What a host may fetch, and which version of each it runs (§4),
// is read from it; nothing of it is trusted before its signature is checked against a key the host carries, and an
// archive is trusted by its hash in it, not by where it is served from.
//
// Its own key, not the updater's: the catalogue can name another's code, and a key that can do that should not also be
// the one that replaces the app. A host carries the key in use and the one to follow it, so that the key can be changed
// without a release that cannot read the next catalogue.
import { ed25519 } from '@noble/curves/ed25519.js';
import compare from 'semver/functions/compare.js';
import valid from 'semver/functions/valid.js';
import { z } from 'zod';
import { serves, type PointsServed, type PointVersion } from '@kuraa-writer/feature-kit';
import { isCorePoint } from './feature-shape.js';
import { CORE_POINTS, manifestProblem, type Runtime } from './manifest-schema.js';

/** The form of the file this code reads. A catalogue of a newer form is a newer Kuraa's: refused, saying so. */
export const CATALOGUE_FORM = 1;

/**
 * The public halves of Kuraa's catalogue keys (Ed25519, 32 bytes, base64), the one in use first, and the next once one
 * is made (`pnpm component-release --new-key`), so that the key can change without a release that cannot read the
 * next catalogue. The secret half of the one in use is in ~/.tauri/kuraa-catalogue.key and the workflow Component's
 * `catalogue` environment (2026-12-19).
 */
export const CATALOGUE_KEYS: readonly string[] = ['+Zx+YCrPJ7+VIr6gbSPwDENxms2QjAyeV5OkZn0Xcpw='];

/**
 * Where the catalogue is published (0944 §2: GitHub Pages, the owner's choice), and each version's archive beside it
 * (`<id>/<id>-<version>.zip`); its signature at `catalogue.json.sig`.
 */
export const CATALOGUE_BASE = 'https://theopen-institute.github.io/kuraa/components/';
export const CATALOGUE_URL = `${CATALOGUE_BASE}catalogue.json`;

const semver = z.string().refine((v) => valid(v) === v, 'a version (1.4.0)');
const sha256 = z.string().regex(/^[0-9a-f]{64}$/, 'a SHA-256, in hexadecimal');
const https = z.url().refine((u) => u.startsWith('https://'), 'an https address');

/** One version of a component, as offered. */
export const catalogueVersionSchema = z.object({
  version: semver,
  /** Its manifest (the `kuraa` field of its package.json, as built), read as the host reads any component's. */
  manifest: z.record(z.string(), z.unknown()),
  /** Its package's name, as its package.json says it (`@kuraa-writer/khaani`, `@acme/cards`). */
  package: z.string().min(1),
  /** The names it writes into a workspace's .kuraa/format.json (0208), each begun with its id: §7. */
  writes: z.array(z.string()).default([]),
  /** Its built component, a zip file (component-release.ts), by its address, size and hash. */
  archive: z.object({ url: https, size: z.number().int().positive(), sha256 }),
  /** Taken back: fetched by no host, and a host running it goes back to the version before (§2). */
  withdrawn: z.boolean().default(false),
});
export type CatalogueVersion = z.infer<typeof catalogueVersionSchema>;

/** One component, and the versions of it offered. */
export const catalogueComponentSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().default(''),
  author: z.object({ name: z.string().min(1), url: z.url().optional() }),
  /** Its page in the index (§9), a universal link. */
  page: https.optional(),
  versions: z.array(catalogueVersionSchema),
});
export type CatalogueComponent = z.infer<typeof catalogueComponentSchema>;

export const catalogueSchema = z.object({
  catalogue: z.literal(CATALOGUE_FORM),
  /** Only ever higher: a host refuses one lower than the last it read, so an old catalogue cannot be replayed to it. */
  serial: z.number().int().nonnegative(),
  issued: z.iso.datetime(),
  /** Past it, nothing new is fetched by it (§4); what was fetched by it keeps running. */
  expires: z.iso.datetime(),
  components: z.array(catalogueComponentSchema),
});
export type Catalogue = z.infer<typeof catalogueSchema>;

/** A catalogue read: what it holds, and whether it is past its time. */
export interface CatalogueRead {
  catalogue: Catalogue;
  expired: boolean;
}

const fromBase64 = (s: string): Uint8Array => Uint8Array.from(Buffer.from(s, 'base64'));

/**
 * A catalogue's bytes and signature read (§2, §4): its signature by one of `keys`, then its form, then its serial no
 * lower than the last read here (`lastSerial`: the same one read again is fine). Throws, saying why, where any fails:
 * nothing of a catalogue that fails is used.
 */
export function readCatalogue(bytes: Uint8Array, signature: string, o: { keys?: readonly string[]; lastSerial?: number; now?: Date } = {}): CatalogueRead {
  const keys = o.keys ?? CATALOGUE_KEYS;
  if (!keys.length) throw new Error('this Kuraa carries no catalogue key yet');
  let sig: Uint8Array;
  try {
    sig = fromBase64(signature.trim());
  } catch {
    throw new Error('the catalogue’s signature is not base64');
  }
  if (!keys.some((k) => verifies(sig, bytes, k))) throw new Error('the catalogue is not signed by Kuraa’s key');
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error('the catalogue is not JSON');
  }
  const form = (json as { catalogue?: unknown } | null)?.catalogue;
  if (typeof form === 'number' && form > CATALOGUE_FORM) throw new Error('the catalogue is of a newer form: it needs a newer Kuraa');
  const parsed = catalogueSchema.safeParse(json);
  if (!parsed.success) throw new Error(`the catalogue is not as it should be: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  const catalogue = parsed.data;
  if (o.lastSerial !== undefined && catalogue.serial < o.lastSerial) throw new Error(`the catalogue is older (${catalogue.serial}) than one already read here (${o.lastSerial})`);
  const ids = new Set<string>();
  for (const c of catalogue.components) {
    if (ids.has(c.id)) throw new Error(`the catalogue lists ${c.id} twice`);
    ids.add(c.id);
    const versions = new Set<string>();
    for (const v of c.versions) {
      if (versions.has(v.version)) throw new Error(`the catalogue lists ${c.id} ${v.version} twice`);
      versions.add(v.version);
      if ((v.manifest as { id?: unknown }).id !== c.id) throw new Error(`the catalogue’s ${c.id} ${v.version} has a manifest of another id`);
    }
  }
  return { catalogue, expired: Date.parse(catalogue.expires) <= (o.now ?? new Date()).getTime() };
}

function verifies(sig: Uint8Array, bytes: Uint8Array, key: string): boolean {
  try {
    return ed25519.verify(sig, bytes, fromBase64(key), { zip215: false });
  } catch {
    return false;
  }
}

/** Why a version may not run on this host, or null where it may (§4): its manifest read as the host reads any. */
export function versionProblem(v: CatalogueVersion, runtime: Runtime, points: PointsServed = CORE_POINTS): string | null {
  if (v.withdrawn) return 'it was withdrawn';
  // Listed in Kuraa's catalogue, signed with its key: its ids of Kuraa's own (no dot) are Kuraa's.
  const problem = manifestProblem(v.manifest, true, points);
  if (problem) return problem;
  const m = v.manifest as { host?: unknown; runtimes?: unknown };
  // A host half runs only where its runtimes say (none said: Node alone, as the host reads a manifest).
  if (m.host !== undefined) {
    const runtimes = Array.isArray(m.runtimes) ? m.runtimes : ['node'];
    if (!runtimes.includes(runtime)) return `its host half does not run on ${runtime === 'bare' ? 'this device' : 'Node'}`;
  }
  return null;
}

/**
 * The points each component here provides (its manifest's `provides`), by its id: the set a version is chosen over
 * (1000 K10), each component's the one it runs.
 */
export type Provided = ReadonlyMap<string, { readonly [point: string]: string }>;

const objectOf = (v: unknown): { [k: string]: unknown } => (v && typeof v === 'object' && !Array.isArray(v) ? (v as { [k: string]: unknown }) : {});

/** The points the components of these manifests provide, by id (`Provided`). */
export function providedOf(manifests: readonly unknown[] = []): Map<string, { [point: string]: string }> {
  const out = new Map<string, { [point: string]: string }>();
  for (const m of manifests) {
    const { id, provides } = objectOf(m);
    if (typeof id === 'string') out.set(id, Object.fromEntries(Object.entries(objectOf(provides)).filter((e): e is [string, string] => typeof e[1] === 'string')));
  }
  return out;
}

/**
 * Why a version of the component `id` may not run among the rest of the set (1000 K10), or null where it may: each
 * point of another component's it requires provided there at its major and a minor no older (its own count too), as one
 * needing a newer `kuraa.host` is refused; and each point the one here provides still provided at that major, as a
 * component's point never takes a new major (1000, Not decided 4).
 */
export function setProblem(v: CatalogueVersion, id: string, set: Provided, points: PointsServed = CORE_POINTS): string | null {
  const m = objectOf(v.manifest);
  const own = objectOf(m.provides);
  for (const [point, asked] of Object.entries(objectOf(m.requires))) {
    if (typeof asked !== 'string' || isCorePoint(point, points)) continue;
    const by = typeof own[point] === 'string' ? [own[point]] : [...set].filter(([other]) => other !== id).flatMap(([, p]) => (typeof p[point] === 'string' ? [p[point]] : []));
    if (!by.some((o) => serves(o as PointVersion, asked))) return `it needs ${point} ${asked}, which nothing here provides${by.length ? ` (here: ${by.join(', ')})` : ''}`;
  }
  for (const [point, had] of Object.entries(set.get(id) ?? {})) {
    const now = own[point];
    if (typeof now !== 'string' || !serves(now as PointVersion, had)) return `it no longer provides ${point} ${had}, as the one here does`;
  }
  return null;
}

/** What a host has of a component already: the version it carries, and the versions that failed their trial here. */
export interface Have {
  carried?: string | null;
  bad?: ReadonlySet<string>;
  /** The set it is chosen over (1000 K10): what each component here provides, this one's the one it runs now. */
  set?: Provided;
}

/**
 * The version of a component to run (§4): the newest offered that this host may run and that did not fail here, where it
 * is newer than the one carried; null where the carried one (or none) is to run. The carried copy is the floor: an
 * offered version no newer than it is never taken in its place.
 */
export function chooseVersion(c: CatalogueComponent, runtime: Runtime, have: Have = {}, points: PointsServed = CORE_POINTS): CatalogueVersion | null {
  const runnable = c.versions
    .filter((v) => !have.bad?.has(v.version) && versionProblem(v, runtime, points) === null && (!have.set || setProblem(v, c.id, have.set, points) === null))
    .sort((a, b) => compare(b.version, a.version));
  const best = runnable[0];
  if (!best) return null;
  if (have.carried && valid(have.carried) && compare(best.version, have.carried) <= 0) return null;
  return best;
}

/**
 * The versions to run of the components here (§4) chosen over the set (1000 K10): each with what the others would
 * provide, those chosen among them, so that one needing a point a newer version of another brings is chosen with that
 * one, and not where it is not. `have`: what the host has of each (`set` left to this); the components it has none of
 * passed over.
 */
export function chooseVersions(components: readonly CatalogueComponent[], runtime: Runtime, have: (id: string) => Have | null, set: Provided, points: PointsServed = CORE_POINTS): Map<string, CatalogueVersion> {
  const chosen = new Map<string, CatalogueVersion>();
  // Again while a choice changes what the set provides, at most once for each component.
  for (let round = 0; round <= components.length; round++) {
    const now: Provided = new Map([...set].map(([id, p]) => [id, chosen.has(id) ? providedOf([chosen.get(id)!.manifest]).get(id) ?? {} : p]));
    let changed = false;
    for (const c of components) {
      const h = have(c.id);
      if (!h) continue;
      const best = chooseVersion(c, runtime, { ...h, set: new Map([...now].map(([id, p]) => [id, id === c.id ? set.get(id) ?? {} : p])) }, points);
      if (best?.version === chosen.get(c.id)?.version) continue;
      changed = true;
      if (best) chosen.set(c.id, best);
      else chosen.delete(c.id);
    }
    if (!changed) break;
  }
  return chosen;
}

/**
 * Each component here (`here`: its id and the version this host has of it, carried or added) with a newer version in the
 * catalogue (0944 §4, for Settings): the one this host would run, or, where it may run none, the newest listed and why
 * not. Components the host has none of are not said. Chosen over the set (`set`, 1000 K10) where it is given.
 */
export function offeredFor(catalogue: Catalogue, here: ReadonlyMap<string, string>, runtime: Runtime, points: PointsServed = CORE_POINTS, set?: Provided): { [id: string]: { version: string; problem?: string } } {
  const out: { [id: string]: { version: string; problem?: string } } = {};
  const known = (id: string) => {
    const have = here.get(id);
    return have && valid(have) ? have : null;
  };
  const chosen = chooseVersions(catalogue.components, runtime, (id) => (known(id) ? { carried: known(id) } : null), set ?? new Map(), points);
  for (const c of catalogue.components) {
    const have = known(c.id);
    if (!have) continue;
    const best = chosen.get(c.id);
    if (best) {
      out[c.id] = { version: best.version };
      continue;
    }
    const newest = c.versions.filter((v) => !v.withdrawn && compare(v.version, have) > 0).sort((a, b) => compare(b.version, a.version))[0];
    if (newest) out[c.id] = { version: newest.version, problem: versionProblem(newest, runtime, points) ?? (set ? setProblem(newest, c.id, set, points) : null) ?? 'it may not run here' };
  }
  return out;
}
