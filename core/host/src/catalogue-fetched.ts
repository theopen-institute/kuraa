// Kuraa's own components fetched from its catalogue (0944 §4, step 4): each version fetched once, checked against what
// the catalogue says of it (its size, its hash, its package's name, version and manifest), and kept whole in the
// Components folder's `.catalogue/components/<id>/<version>/`, never changed after; which of them runs is chosen as the
// host starts (chosenFetched), the carried copy the floor. A version that fails its trial is marked bad here and not
// chosen again; the trial is a version's first start, ended well by a minute's running or a host closed as it should be.
import { mkdir, readdir, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import compare from 'semver/functions/compare.js';
import valid from 'semver/functions/valid.js';
import type { PointsServed } from '@kuraa-writer/feature-kit';
import { hashing } from './base/crypto.js';
import { absent, isThereFollowing, writeAtomic } from './base/files.js';
import { chooseVersions, type Catalogue, type CatalogueVersion, type Provided } from './catalogue.js';
import { CATALOGUE_DIR } from './catalogue-store.js';
import { packageOf, stagingFolder, unpackZip, ZIP_MOST_BYTES } from './component-sources.js';
import type { Runtime } from './manifest-schema.js';

/** Where a component's fetched versions are kept, and one version's folder. */
const componentDir = (componentsDir: string, id: string) => join(componentsDir, CATALOGUE_DIR, 'components', encodeURIComponent(id));
export const fetchedDir = (componentsDir: string, id: string, version: string) => join(componentDir(componentsDir, id), version);
const badFile = (componentsDir: string) => join(componentsDir, CATALOGUE_DIR, 'bad.json');

/** The versions fetched here of a component, newest first. */
export async function fetchedVersions(componentsDir: string, id: string): Promise<string[]> {
  const names = await readdir(componentDir(componentsDir, id)).catch((e) => absent(e, [] as string[]));
  return names.filter((n) => valid(n) === n && isThereFollowing(join(componentDir(componentsDir, id), n, 'package.json'))).sort((a, b) => compare(b, a));
}

/** The versions that failed their trial here, by component: never chosen again on this device. */
export async function badVersions(componentsDir: string): Promise<Map<string, Map<string, string>>> {
  let v: unknown;
  try {
    v = JSON.parse(await readFile(badFile(componentsDir), 'utf8'));
  } catch (e) {
    return absent(e, new Map());
  }
  const out = new Map<string, Map<string, string>>();
  if (v && typeof v === 'object') {
    for (const [id, versions] of Object.entries(v as Record<string, unknown>)) {
      if (!versions || typeof versions !== 'object') continue;
      out.set(id, new Map(Object.entries(versions as Record<string, unknown>).map(([ver, why]) => [ver, typeof why === 'string' ? why : ''])));
    }
  }
  return out;
}

/** A version marked bad here, with why. */
export async function markBad(componentsDir: string, id: string, version: string, why: string): Promise<void> {
  const bad = await badVersions(componentsDir);
  const of = bad.get(id) ?? new Map<string, string>();
  of.set(version, why);
  bad.set(id, of);
  await mkdir(join(componentsDir, CATALOGUE_DIR), { recursive: true });
  await writeAtomic(badFile(componentsDir), `${JSON.stringify(Object.fromEntries([...bad].map(([i, m]) => [i, Object.fromEntries(m)])), null, 2)}\n`);
}

/**
 * The version of each carried component to run in its place (§4): the newest fetched here that the catalogue kept here
 * lists and does not withdraw, that this host may run, that did not fail here, that is newer than the one carried, and
 * whose points of other components the set provides (`set`, 1000 K10: what each here provides, chosen together).
 * An expired catalogue still chooses among what was fetched by it. Where none is: the carried copy (not in the map).
 */
export async function chosenFetched(componentsDir: string, catalogue: Catalogue | null, carried: ReadonlyMap<string, string>, runtime: Runtime, points?: PointsServed, set: Provided = new Map()): Promise<Map<string, { version: string; dir: string }>> {
  const out = new Map<string, { version: string; dir: string }>();
  if (!catalogue) return out;
  const bad = await badVersions(componentsDir);
  const fetched = new Map<string, Set<string>>();
  for (const c of catalogue.components) if (carried.has(c.id)) fetched.set(c.id, new Set(await fetchedVersions(componentsDir, c.id)));
  const components = catalogue.components.map((c) => ({ ...c, versions: c.versions.filter((v) => fetched.get(c.id)?.has(v.version)) }));
  for (const [id, best] of chooseVersions(components, runtime, (id) => haveOf(carried, bad, id), set, points)) out.set(id, { version: best.version, dir: fetchedDir(componentsDir, id, best.version) });
  return out;
}

/** What the host has of a carried component (`Have`): none where it carries none, at a version semver reads. */
function haveOf(carried: ReadonlyMap<string, string>, bad: Map<string, Map<string, string>>, id: string) {
  const have = carried.get(id);
  return have === undefined || valid(have) !== have ? null : { carried: have, bad: new Set(bad.get(id)?.keys()) };
}

/** The versions to fetch (§4): for each carried component, the one this host would run (chosen over `set`), where it is not here yet. */
export async function toFetch(componentsDir: string, catalogue: Catalogue, carried: ReadonlyMap<string, string>, runtime: Runtime, points?: PointsServed, set: Provided = new Map()): Promise<{ id: string; version: CatalogueVersion }[]> {
  const bad = await badVersions(componentsDir);
  const out: { id: string; version: CatalogueVersion }[] = [];
  for (const [id, best] of chooseVersions(catalogue.components, runtime, (id) => haveOf(carried, bad, id), set, points)) {
    if (!(await fetchedVersions(componentsDir, id)).includes(best.version)) out.push({ id, version: best });
  }
  return out;
}

/**
 * One version fetched and kept (§2): its archive no larger than it says, its hash the one listed, unpacked in a staging
 * folder, its package's name, version and manifest those the catalogue lists, then moved into its place whole. Throws,
 * saying why, where any of it fails; nothing is kept then.
 */
export async function fetchVersion(componentsDir: string, id: string, v: CatalogueVersion, f: typeof fetch = fetch): Promise<string> {
  const to = fetchedDir(componentsDir, id, v.version);
  if (isThereFollowing(join(to, 'package.json'))) return to;
  if (v.archive.size > ZIP_MOST_BYTES) throw new Error(`${id} ${v.version} is larger than Kuraa fetches`);
  const r = await f(v.archive.url, { signal: AbortSignal.timeout(10 * 60_000), redirect: 'follow' });
  if (!r.ok) throw new Error(`${v.archive.url} answered ${r.status}`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes.byteLength !== v.archive.size) throw new Error(`${id} ${v.version} is not the size the catalogue says`);
  if (hashing('sha256').update(bytes).digest('hex') !== v.archive.sha256) throw new Error(`${id} ${v.version} is not what the catalogue lists (its hash differs)`);
  const staging = await stagingFolder(componentsDir);
  try {
    const at = await unpackZip(bytes, staging);
    const pkg = await packageOf(at);
    if (pkg.name !== v.package || pkg.version !== v.version) throw new Error(`${id} ${v.version}'s package is ${String(pkg.name)} ${String(pkg.version)}, not as the catalogue lists it`);
    if (!isDeepStrictEqual(pkg.kuraa, v.manifest)) throw new Error(`${id} ${v.version}'s manifest is not the one the catalogue lists`);
    await mkdir(componentDir(componentsDir, id), { recursive: true });
    await rm(to, { recursive: true, force: true });
    await rename(at, to);
    return to;
  } finally {
    await rm(staging, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** The versions of each component no longer needed taken away: all but those `keep` names and the newest beside them. */
export async function pruneFetched(componentsDir: string, keep: ReadonlyMap<string, readonly string[]>): Promise<void> {
  const root = join(componentsDir, CATALOGUE_DIR, 'components');
  for (const name of await readdir(root).catch((e) => absent(e, [] as string[]))) {
    const id = decodeURIComponent(name);
    const kept = new Set(keep.get(id) ?? []);
    const versions = await fetchedVersions(componentsDir, id);
    if (versions[0]) kept.add(versions[0]);
    for (const v of versions) if (!kept.has(v)) await rm(fetchedDir(componentsDir, id, v), { recursive: true, force: true });
  }
}

/** The versions on trial in a start (§4): each a version run here for the first time, by the process running it. */
export interface Trial {
  versions: { [id: string]: string };
  since: number;
}

/** Each process's trial in a file of its own: several hubs of one device (its people's) share the folder. */
const trialsDir = (componentsDir: string) => join(componentsDir, CATALOGUE_DIR, 'trials');
const trialFile = (componentsDir: string, pid = process.pid) => join(trialsDir(componentsDir), `${pid}.json`);

const running = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    // EPERM: running, as another user's.
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
};

/**
 * The trials left by hosts that stopped (§4): each not ended, its process no longer running, so stopped within its
 * first minute, not closed as it should be. Read and taken away; those of hosts still running left as they are.
 */
export async function trialsLeft(componentsDir: string): Promise<Trial[]> {
  const out: Trial[] = [];
  for (const name of await readdir(trialsDir(componentsDir)).catch((e) => absent(e, [] as string[]))) {
    const pid = Number(name.replace(/\.json$/, ''));
    if (!Number.isInteger(pid) || pid === process.pid || running(pid)) continue;
    const file = join(trialsDir(componentsDir), name);
    try {
      const t = JSON.parse(await readFile(file, 'utf8')) as Trial;
      if (t && typeof t.versions === 'object') out.push(t);
      // eslint-disable-next-line kuraa/read-not-absent -- half written: no trial
    } catch {
      // none
    }
    await rm(file, { force: true });
  }
  return out;
}

/** A trial begun by this process: these versions newly run, beside those it has on trial already. */
export async function beginTrial(componentsDir: string, versions: { [id: string]: string }, now = Date.now()): Promise<void> {
  if (!Object.keys(versions).length) return;
  let mine: Trial | null;
  try {
    mine = JSON.parse(await readFile(trialFile(componentsDir), 'utf8')) as Trial;
  } catch (e) {
    mine = absent(e, null);
  }
  await mkdir(trialsDir(componentsDir), { recursive: true });
  await writeAtomic(trialFile(componentsDir), `${JSON.stringify({ versions: { ...mine?.versions, ...versions }, since: mine?.since ?? now } satisfies Trial)}\n`);
}

/** This process's trial ended well. */
export const endTrial = (componentsDir: string) => rm(trialFile(componentsDir), { force: true });

/** The versions that ran here once and passed: a version run here before is not on trial again. */
const passedFile = (componentsDir: string) => join(componentsDir, CATALOGUE_DIR, 'passed.json');

export async function passedVersions(componentsDir: string): Promise<{ [id: string]: string }> {
  try {
    return JSON.parse(await readFile(passedFile(componentsDir), 'utf8')) as { [id: string]: string };
  } catch (e) {
    return absent(e, {});
  }
}

export async function markPassed(componentsDir: string, versions: { [id: string]: string }): Promise<void> {
  if (!Object.keys(versions).length) return;
  const passed = { ...(await passedVersions(componentsDir)), ...versions };
  await mkdir(join(componentsDir, CATALOGUE_DIR), { recursive: true });
  await writeAtomic(passedFile(componentsDir), `${JSON.stringify(passed, null, 2)}\n`);
}
