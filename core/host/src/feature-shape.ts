// What a component's host half must be (0162), checked as the host is given it: its own shape, as the contract says it
// (@kuraa-writer/host-kit), and what it shares with the others given (an id, a companion suffix); then each named for
// people by its component's manifest (0417 §4). Out of features.ts (0613 2F).
import { z } from 'zod';
import { COMPANION_SUFFIX, CREDENTIAL_NAME, DOWNLOAD_ID, FEATURE_ID, HOST_PATTERN, extendingProblem, type HostFeature } from '@kuraa-writer/host-kit';
import { isStandardSchema, noticeKindOf, requiresLoop, type FeatureCategory, type FeatureScope, type NoticeKindDeclared, type PointsServed, type PointVersion } from '@kuraa-writer/feature-kit';
import { CORE_POINTS, manifestSchema, scopeOf, serves, type Manifest, type OptionsSchema } from './manifest-schema.js';

/** A function, as the contract has one: what it is said in `error` if not. */
const fn = (error: string) => z.custom<(...args: never[]) => unknown>((v) => typeof v === 'function', { error });

/**
 * One feature's own shape, as the contract says it (0162): each message what follows the feature's name, said as
 * `the feature "marks"` (or `a feature`, without a good id). What depends on other features (an id or a suffix
 * taken) is checked by checkFeatures; what requires what, by its manifest (0403).
 */
const notFeature = { error: ' is not a Kuraa feature: it should be made with defineHost().' };
const idIs = { error: " needs an id of lower-case letters, digits and dashes, starting with a letter (from elsewhere: its publisher's, a dot, and its own, as acme.wordcloud)." };
const namesAre = { error: ': the names of files it writes are plain file names (no folders, not @ files).' };
const suffixIs = { error: (iss: { input?: unknown }) => `: "${String(iss.input)}" is not a companion suffix (a dot, then letters, digits, dots and dashes).` };
const roomNeeds = ': its room needs seed() and write().';
const extensionIs = { error: ': its room\'s files need an extension (".json").' };

const formatAt = { error: ': the format of what it keeps (format) is a whole number from 1.' };
const deviceDataIs = { error: ': its device data (deviceData) says the most bytes a device’s may hold, a whole number above 0 ({ maxBytes }).' };
const credentialIs = { error: ': each of its credentials (credentials) has a name (lower-case letters, digits and dashes), a label for what is entered, and check().' };
const credentialServerDeviceIs = { error: ': a credential\'s serverDevice (serverDevice) is true or false: whether a server device may keep it (0427 §5).' };
const downloadIs = { error: ': each of its downloads (downloads) has an id (lower-case letters, digits and dashes), a label, a description, a version, the bytes it downloads (downloadBytes), and present(), fetch() and remove().' };
const credentialHostsAre = { error: ': a credential\'s hosts (hosts) are host names in lower case, `*.` before one for any below it.' };
export const FeatureShape = z.looseObject({
  // The version it was written for is its manifest's (0403), checked as its package is loaded: nothing in it says one.
  id: z.string(idIs).regex(FEATURE_ID, idIs),
  names: z.array(z.string(namesAre).regex(/^(?!@)(?!\.\.?$)[^/]+$/, namesAre), namesAre).optional(),
  companions: z.array(z.string(suffixIs).regex(COMPANION_SUFFIX, suffixIs), suffixIs).optional(),
  room: z.looseObject({
    companion: z.unknown().optional(),
    extension: z.string(extensionIs).regex(/^\.[A-Za-z0-9][A-Za-z0-9._-]{0,20}$/, extensionIs),
    seed: fn(roomNeeds),
    write: fn(roomNeeds),
  }, { error: roomNeeds }).optional(),
  workspace: fn(': its part for a workspace (workspace) is a function of its context.').optional(),
  person: fn(': its part for the person (person) is a function of their context.').optional(),
  offForPerson: fn(': what it takes back once off for the person (offForPerson) is a function of its context.').optional(),
  server: fn(': its part for a server (server) is a function of its context.').optional(),
  format: z.number(formatAt).int(formatAt).positive(formatAt).optional(),
  migrate: fn(': what it does with what it kept at an older format (migrate) is a function.').optional(),
  // What its settings are (0417 §4): a schema that speaks Standard Schema, as a route's body is.
  settings: z.custom((v) => isStandardSchema(v), { error: ': its settings (settings) are a schema that speaks Standard Schema (zod, valibot, arktype).' }).optional(),
  deviceData: z.object({ maxBytes: z.number(deviceDataIs).int(deviceDataIs).positive(deviceDataIs) }, deviceDataIs).optional(),
  // What it asks the person for (0417's credentials step), declared as a device declares one.
  credentials: z.array(z.looseObject({
    name: z.string(credentialIs).regex(CREDENTIAL_NAME, credentialIs),
    label: z.string(credentialIs).min(1, credentialIs),
    check: fn(credentialIs.error),
    hosts: z.array(z.string(credentialHostsAre).regex(HOST_PATTERN, credentialHostsAre), credentialHostsAre).optional(),
    serverDevice: z.boolean(credentialServerDeviceIs).optional(),
  }, credentialIs), credentialIs).optional(),
  // What it fetches when first needed (0427 §5), declared as a renderer declares one (0135).
  downloads: z.array(z.looseObject({
    id: z.string(downloadIs).regex(DOWNLOAD_ID, downloadIs),
    label: z.string(downloadIs).min(1, downloadIs),
    description: z.string(downloadIs),
    version: z.string(downloadIs).min(1, downloadIs),
    downloadBytes: z.number(downloadIs).nonnegative(downloadIs),
    present: fn(downloadIs.error),
    fetch: fn(downloadIs.error),
    remove: fn(downloadIs.error),
    // Files of it pages may load (0475: kuraa.host.downloads 1.1).
    served: fn(downloadIs.error).optional(),
    // Data alone, fetched where code may not be (0812: kuraa.host.downloads 1.2).
    data: z.boolean(downloadIs).optional(),
  }, downloadIs), downloadIs).optional(),
}, notFeature).superRefine((f, ctx) => {
  if (f.migrate && f.format === undefined) ctx.addIssue({ code: 'custom', message: ': it migrates what it kept (migrate) but says no format (format).' });
  const twice = (f.credentials ?? []).map((c) => c.name).find((n, i, all) => all.indexOf(n) !== i);
  if (twice) ctx.addIssue({ code: 'custom', message: `: it declares two credentials called "${twice}".` });
  const twiceFetched = (f.downloads ?? []).map((d) => d.id).find((n, i, all) => all.indexOf(n) !== i);
  if (twiceFetched) ctx.addIssue({ code: 'custom', message: `: it declares two downloads called "${twiceFetched}".` });
  if (f.room && !(f.companions ?? []).includes(f.room.companion as string)) ctx.addIssue({ code: 'custom', message: `: its room is kept in "${String(f.room.companion)}", which is not one of its companions.` });
  // Contributions to points (0146); its own points its manifest says (0403).
  const problem = extendingProblem(f as unknown as HostFeature);
  if (problem) ctx.addIssue({ code: 'custom', message: `: ${problem}.` });
});

/**
 * A feature as the host has it: named for people, by its manifest (0417 §4), or by its id where none says; switched on
 * where its manifest's `scope` says (0417 §10), for a workspace where none says.
 */
export type KnownFeature = HostFeature & { label: string; description?: string; onByDefault?: boolean; scope: FeatureScope; category?: FeatureCategory; listedWith?: string; settingsTopic?: string; options?: OptionsSchema; noticeKinds?: readonly NoticeKindDeclared[] };

/**
 * The features a host has, from what it is given (0417 §4): each host half, named for people by its component's manifest
 * (`label`, `description`, `onByDefault`, `category`, `listedWith`, `settingsTopic`, the manifest's where it says them; the
 * kinds of notice it declares, `noticeKinds`, 1113 §4: each the feature's whose id it is, or begins with), and each feature a manifest brings with a
 * page half alone, known by its manifest. A host half given without a manifest (a test's) is named by its id, off by
 * default.
 */
export function knownFeatures(features: readonly HostFeature[] = [], manifests: readonly unknown[] = []): KnownFeature[] {
  const named = new Map<string, Manifest>();
  for (const m of manifests) {
    const parsed = manifestSchema.safeParse(m);
    if (parsed.success) for (const id of parsed.data.brings?.features ?? []) named.set(id, parsed.data);
  }
  /** The kinds of notice a manifest declares for one of its features: a kind is the feature's with the longest id it begins with. */
  const kindsOf = (id: string, m: Manifest | undefined): NoticeKindDeclared[] => {
    const features = m?.brings?.features ?? [];
    const owner = (kind: string) => features.filter((f) => noticeKindOf(f, kind)).sort((a, b) => b.length - a.length)[0];
    return (m?.notices?.kinds ?? []).filter((k) => owner(k.id) === id).map((k) => ({ id: k.id, label: k.label, ...(k.off ? { off: true } : {}) }));
  };
  const said = (id: string, m: Manifest | undefined, half?: HostFeature) => ({
    ...(m?.label !== undefined ? { label: m.label } : {}),
    ...(m?.description !== undefined ? { description: m.description } : {}),
    ...(m?.onByDefault !== undefined ? { onByDefault: m.onByDefault } : {}),
    ...(m?.category !== undefined ? { category: m.category } : {}),
    ...(m?.listedWith !== undefined ? { listedWith: m.listedWith } : {}),
    ...(m?.settingsTopic !== undefined ? { settingsTopic: m.settingsTopic } : {}),
    // Its options (1001 §4, 1000 M1): a device's set by its owner, a server's by whoever runs it.
    ...(m?.options !== undefined ? { options: m.options } : {}),
    ...(kindsOf(id, m).length ? { noticeKinds: kindsOf(id, m) } : {}),
    // Where it says none, a person's (0592), unless what it keeps is the workspace's; a host half with no manifest, a test's, a workspace's.
    scope: scopeOf(m?.scope, half, m !== undefined),
  });
  const halves = new Map(features.map((f): [string, KnownFeature] => [f.id, { ...f, label: f.id, ...said(f.id, named.get(f.id), f) }]));
  // In the manifests' order (the order components are listed), each a host half or, with none, its manifest's alone;
  // then any host half given without a manifest.
  const out: KnownFeature[] = [];
  for (const [id, m] of named) {
    const half = halves.get(id);
    if (half) out.push(half);
    else if (m.host === undefined) out.push({ id, label: m.label ?? id, ...said(id, m) });
  }
  return [...out, ...[...halves.values()].filter((f) => !named.has(f.id))];
}

/** What a device has with options its owner sets (1000 M1): a device's feature, or (1109) a format, by its own id. */
export interface WithOptions { id: string; label: string; options: OptionsSchema }

export function withOptions(features: readonly HostFeature[] = [], manifests: readonly unknown[] = []): WithOptions[] {
  const out: WithOptions[] = knownFeatures(features, manifests).flatMap((f) => (f.scope === 'device' && f.options ? [{ id: f.id, label: f.label, options: f.options }] : []));
  for (const m of manifests) {
    const { data } = manifestSchema.safeParse(m);
    if (data?.options) for (const id of data.brings?.formats ?? []) out.push({ id, label: data.label ?? id, options: data.options });
  }
  return out;
}

/**
 * What is wrong with one feature's host half, its own shape as the contract says it, in words (`the feature "x": …`);
 * null if nothing. The host checks each as it is given (checkFeatures), and each from a package as it is loaded
 * (component-packages.ts), so that a faulty one is refused alone (1000 K2).
 */
export function featureProblem(entry: unknown): string | null {
  const f = entry as Partial<HostFeature> | null;
  const from = typeof f?.id === 'string' ? `the feature "${f.id}"` : 'a feature';
  const r = FeatureShape.safeParse(entry);
  return r.success ? null : `${from}${r.error.issues[0]?.message ?? notFeature.error}`;
}

/**
 * The core's points, its shell's (0417 §1: `shell.surfaces`), the ⋯ menu's foot and the views of shown files' (offered
 * under their own names: `editor.footer`, `shown.places`) and the device's, which no feature provides (0403): checked as
 * a component loads, and on the page. The editor's own (`editor.plugins`, `editor.embed`, …) are its component's (0423
 * step 4), a feature's points as any other's.
 */
export const isCorePoint = (point: string, served: PointsServed) => point in served.offered || /^(kuraa|shell|shown|platform)\./.test(point);

/**
 * A loop among the features the components' manifests bring (`a`, `b`, `a`), by what each requires (0403): for each
 * point of a component's it requires, the first feature in their order that provides it in a version serving the one
 * named, as the host's features take it; or null. A loop can never be on, and the host refuses it as it is given: a
 * component from elsewhere is checked as it is loaded, against those loaded before it (1000 K2).
 */
export function manifestsLoop(manifests: readonly unknown[], served: PointsServed = CORE_POINTS): string[] | null {
  const features: { id: string; requires: { [point: string]: string }; provides: { [point: string]: string } }[] = [];
  for (const m of manifests) {
    const parsed = manifestSchema.safeParse(m);
    if (!parsed.success) continue;
    for (const id of parsed.data.brings?.features ?? []) features.push({ id, requires: { ...parsed.data.requires }, provides: { ...parsed.data.provides } });
  }
  const providers = (point: string, version: string) => features.filter((f) => f.provides[point] !== undefined && serves(f.provides[point] as PointVersion, version)).map((f) => f.id);
  return requiresLoop(features.map((f) => ({
    id: f.id,
    requires: Object.entries(f.requires).filter(([point]) => !isCorePoint(point, served)).flatMap(([point, version]) => providers(point, version).filter((x) => x !== f.id).slice(0, 1)),
  })));
}

/** Check features handed to the host against the contract: refused, saying why. */
export function checkFeatures(list: unknown[]): HostFeature[] {
  const seen = new Set<string>();
  const suffixes = new Map<string, string>();
  const checked = list.map((entry) => {
    const f = entry as Partial<HostFeature> | null;
    const from = typeof f?.id === 'string' ? `the feature "${f.id}"` : 'a feature';
    const problem = featureProblem(entry);
    if (problem) throw new Error(problem);
    const { id, companions = [] } = entry as HostFeature;
    if (seen.has(id)) throw new Error(`Two features are called "${id}".`);
    seen.add(id);
    for (const s of companions as string[]) {
      const other = suffixes.get(s);
      if (other) throw new Error(`${from}: the companion suffix "${s}" is the feature "${other}"'s already.`);
      suffixes.set(s, id);
    }
    return entry as HostFeature;
  });
  return checked;
}
