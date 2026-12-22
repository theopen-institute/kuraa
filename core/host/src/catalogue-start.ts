// Kuraa's own components as a host starts (0944 §4, step 4): each carried one for which a newer version was fetched from
// the catalogue, and may run here, run in that version instead. What the carried copy brings is taken out of the host's
// options, and the fetched package loaded in its place as any component is, checked against what remains; one that
// cannot be loaded is marked bad here and the carried copy kept. A version run here for the first time is on trial: a
// host that stops within its first minute with it, not closed as it should be, marks it bad as it next starts (§4).
import valid from 'semver/functions/valid.js';
import { beginTrial, chosenFetched, endTrial, markBad, markPassed, passedVersions, trialsLeft } from './catalogue-fetched.js';
import { providedOf } from './catalogue.js';
import { storedCatalogue, type CatalogueOptions } from './catalogue-store.js';
import { loadComponents, loadedIds, withLoaded, type ComponentOptions } from './component-packages.js';
import { hostHalfRuntime } from './host-halves.js';

/** How long a version newly run is on trial (§4: a host that ends within its first minute with it). */
export const TRIAL_MS = 60_000;

interface Brought {
  id?: unknown;
  version?: unknown;
  brings?: { features?: unknown; formats?: unknown };
}

const listOf = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** Kuraa's own components the options carry (an id with no dot), by the version each is. */
export function carriedOf(o: ComponentOptions): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of (o.manifests ?? []) as Brought[]) {
    if (typeof m.id === 'string' && !m.id.includes('.') && typeof m.version === 'string' && valid(m.version) === m.version) out.set(m.id, m.version);
  }
  return out;
}

/** Options with what a carried component brings taken out, by its manifest: its features, formats, and the rest by its id. */
export function without<T extends ComponentOptions>(o: T, id: string): T {
  const m = ((o.manifests ?? []) as Brought[]).find((x) => x.id === id);
  const features = new Set(listOf(m?.brings?.features));
  const formats = new Set(listOf(m?.brings?.formats));
  return {
    ...o,
    features: o.features?.filter((f) => !features.has(f.id)),
    types: o.types?.filter((t) => !formats.has(t.id)),
    formatServices: o.formatServices?.filter(([type]) => !formats.has(type)),
    manifests: o.manifests?.filter((x) => (x as Brought).id !== id),
    themes: o.themes?.filter((t) => t.id !== id),
    styles: o.styles?.filter((s) => s.id !== id),
    languages: o.languages?.filter((l) => l.id !== id),
    exportStyles: o.exportStyles?.filter((s) => s.component !== id),
    clients: o.clients?.filter((c) => c.id !== id),
  };
}

/** The lists of a host's options a component's parts are in, each in the order its parts are listed. */
const LISTS = ['features', 'manifests', 'themes', 'styles', 'languages', 'exportStyles', 'clients', 'types', 'formatServices', 'components'] as const;

/**
 * `next` (`rest` with a component's fetched version loaded after it) with what it brought at the place the carried
 * copy's had in `before` (1000 K10): the order Settings' sections, the menus, the editor's plugins and a slot's first
 * provider follow (own-components' order.ts), the same on every device, whichever version each runs.
 */
export function inPlace<T extends ComponentOptions>(before: T, rest: T, next: T): T {
  const out = { ...next } as Record<string, unknown>;
  for (const key of LISTS) {
    const was = before[key] as readonly unknown[] | undefined;
    const kept = (rest[key] ?? []) as readonly unknown[];
    const now = next[key] as readonly unknown[] | undefined;
    if (!was || !now || now.length <= kept.length) continue;
    // Where the first of the carried copy's was: as many kept before it as stood before it.
    const at = was.findIndex((x) => !kept.includes(x));
    if (at >= 0) out[key] = [...now.slice(0, at), ...now.slice(kept.length), ...now.slice(at, kept.length)];
  }
  return out as T;
}

/** What starting with the catalogue's versions did: each replaced, and the versions put on trial by this start. */
export interface FromCatalogue<T> {
  hosts: T;
  /** Each carried component run in a fetched version: that version, and the one carried. */
  replaced: Map<string, { version: string; carried: string }>;
  trial: { [id: string]: string };
}

/**
 * The options with each carried component the catalogue offers a newer fetched version of run in that version (§4).
 * Trials left unended by hosts that stopped mark their versions bad first.
 */
export async function withCatalogueComponents<T extends ComponentOptions>(o: T, componentsDir: string, log: (m: string) => void = () => undefined, c: CatalogueOptions = {}): Promise<FromCatalogue<T>> {
  const replaced = new Map<string, { version: string; carried: string }>();
  for (const [id, version] of (await trialsLeft(componentsDir)).flatMap((t) => Object.entries(t.versions))) {
    await markBad(componentsDir, id, version, 'Kuraa stopped within a minute of starting with it');
    log(`the component ${id} ${version} failed its trial: the host stopped within a minute of starting with it; it runs as carried`);
  }
  const read = await storedCatalogue(componentsDir, c);
  const carried = carriedOf(o);
  const chosen = await chosenFetched(componentsDir, read?.catalogue ?? null, carried, hostHalfRuntime(), undefined, providedOf(o.manifests));
  let hosts = o;
  for (const [id, { version, dir }] of chosen) {
    const rest = without(hosts, id);
    const loaded = await loadComponents([dir], { tolerant: true, loaded: loadedIds(rest), manifests: rest.manifests });
    const info = loaded.components[0];
    if (!info || info.problem) {
      const why = info?.problem ?? 'it could not be loaded';
      await markBad(componentsDir, id, version, why);
      log(`the component ${id} ${version} could not be loaded, and runs as carried (${carried.get(id)}): ${why}`);
      continue;
    }
    // Known as Kuraa's own, as the carried copy was: by its manifest, with its version; not among the components added.
    loaded.manifests = loaded.manifests.map((m) => ((m as Brought).id === id ? { ...m, version } : m));
    loaded.components = [];
    hosts = inPlace(hosts, rest, withLoaded(rest, loaded));
    replaced.set(id, { version, carried: carried.get(id)! });
    log(`the component ${id} runs in version ${version}, from the catalogue (carried: ${carried.get(id)})`);
  }
  const passed = await passedVersions(componentsDir);
  const trial = Object.fromEntries([...replaced].filter(([id, r]) => passed[id] !== r.version).map(([id, r]) => [id, r.version]));
  await beginTrial(componentsDir, trial);
  return { hosts, replaced, trial };
}

/** A start's trial ended well: its versions passed, run here again without one. */
export async function trialPassed(componentsDir: string, trial: { [id: string]: string }): Promise<void> {
  if (!Object.keys(trial).length) return;
  await markPassed(componentsDir, trial);
  await endTrial(componentsDir);
}
