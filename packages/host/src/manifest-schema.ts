// A component's manifest ("kuraa" in its package.json) as a schema (0344; its shape 0403's): checked with zod, its
// words for the author, and published as JSON Schema (scripts/json-schemas.mjs) so an author's editor checks it as they
// write it. Everything a host needs to know of a component before any of its code runs is in it: its modules and its
// data, where its host part runs, what it brings by kind and id, the points it requires, uses and provides (each
// `major.minor`), and what it may do. What the schema cannot say (an id of Kuraa's own taken by a package from
// elsewhere, a point this host offers at another version) is checked after it.
import { z } from 'zod';
import { FEATURE_ID, pointOwner, pointsServed, publisherOf, retiredInto, servedBy, serves, versionParts, type FeatureScope, type PointsServed, type PointVersion } from '@kuraa-writer/feature-kit';
import * as hostKit from '@kuraa-writer/host-kit';
import type { HostFeature } from '@kuraa-writer/host-kit';
import * as pageKit from '@kuraa-writer/page-kit';
import * as themeKit from '@kuraa-writer/theme-kit';
import * as languageKit from '@kuraa-writer/language-kit';
import * as platformKit from '@kuraa-writer/platform-kit';
import * as formatKit from '@kuraa-writer/format-kit';
import * as prosemirrorKit from '@kuraa-writer/prosemirror-kit';
import * as runKit from '@kuraa-writer/run-kit';

const { HOST_PATTERN } = hostKit;

/**
 * What this host serves of its own points (the core's and the device's): each kit's newest versions (`POINTS`), the
 * older majors it still serves (`SERVED`) and the translations that serve them (`TRANSLATIONS`), one table for each kit
 * (0434 §2, §4). The host and the page speak the newest inside; a component naming an older major is given and read
 * through the translations (translations.ts).
 */
export const CORE_POINTS: PointsServed = pointsServed([hostKit, pageKit, themeKit, languageKit, platformKit, formatKit, prosemirrorKit, runKit]);

/** The points this host offers of its own, each at its newest version: the kits' tables (0434). */
export const OFFERED: { readonly [point: string]: PointVersion } = CORE_POINTS.offered;

/**
 * What a component may bring, by kind: each kind the points it is brought under, and the half that brings it (`either`:
 * a feature, whose host part is only for work in the background, 0417 §4: one with a page part alone is known by its
 * manifest; its host part under `kuraa.host`, its page part under `kuraa.page`).
 */
export const BRINGS = {
  features: { points: ['kuraa.host', 'kuraa.page'], half: 'either', label: 'features' },
  // A format's types (defineFormat, with a shown type's service: 0428 §6), or a feature's own file types (its `types`),
  // which come with its host part's contract.
  formats: { points: ['kuraa.format', 'kuraa.host'], half: 'host', label: 'formats' },
  // A run component's devices: the bridge until 0427's Devices merge. What runs code is a feature's (0427 §6).
  blocks: { points: ['kuraa.block'], half: 'page', label: 'block renderers' },
} as const satisfies { [kind: string]: { points: readonly string[]; half: 'host' | 'page' | 'either'; label: string } };
export type BringsKind = keyof typeof BRINGS;

/** Where a host half may run: Node (computers, servers), Bare (phones). Unsaid, Node alone. */
export const RUNTIMES = ['node', 'bare'] as const;
export type Runtime = (typeof RUNTIMES)[number];

/**
 * What a component may do to the workspace and the person, apart from points (0417 §9), each checked as it does it:
 * change a file's text, its header, add files, move them, delete them, open documents live (0423 §4: `kuraa.rooms`, a
 * document seen and changed with every component's state in it), read the export styles of the person's other workspaces
 * on this computer (0471, step 4: `otherWorkspaces`), tell the person something, and reach the network (a feature's
 * parts, through their `fetch`, only to the hosts it declares: `hosts`, and its credentials').
 */
export const MAY = ['workspace.edit', 'workspace.header', 'workspace.create', 'workspace.move', 'workspace.delete', 'workspace.live', 'workspaces.styles', 'notify', 'network'] as const;

/** A point's id: a word, then dot-separated words (kuraa.page, files.rows, platform.menuBar, acme.wordcloud.shapes). */
export const POINT_ID = /^[a-z][a-z0-9-]*(?:\.[a-zA-Z][a-zA-Z0-9-]*)+$/;
const VERSION = /^(\d+)\.(\d+)$/;

const part = (name: string, what: string) => z.string({ error: `its "${name}" is the path of a file in its package` }).min(1, { error: `its "${name}" is the path of a file in its package` }).optional().describe(what);
const LANGUAGES = 'its "languages" are the paths of files in its package: ["./fr.json"]';
const EXPORT_STYLES = 'its "exportStyles" are the paths of folders in its package, each a style\'s, holding its style.yml: ["./styles/manuscript"]';
const LABEL = 'its "label" is its name for people, up to 60 characters';
const DESCRIPTION = 'its "description" is a sentence on what it does, for Settings, up to 300 characters';
const ON_BY_DEFAULT = 'its "onByDefault" is true or false: whether a feature is on where nothing says otherwise (a workspace, you or this device, by its "scope")';
/** Where a feature is switched on (0417 §10): a workspace (the default), a person, a device. */
export const SCOPES = ['workspace', 'person', 'device'] as const satisfies readonly FeatureScope[];
const SCOPE = `its "scope" is where the feature it brings is switched on: ${SCOPES.map((x) => `"${x}"`).join(', ')}`;
const ID = `its id ("kuraa": { "id" }) is lower-case letters, digits and dashes: its publisher's, a dot, and its own (acme.cloud)`;
const RUNTIMES_SAID = `its "runtimes" are where its host half runs: some of ${RUNTIMES.map((r) => `"${r}"`).join(', ')}`;
const ids = (kind: string) => {
  const say = `its "brings" › "${kind}" are ids: ["acme.cloud"]`;
  return z.array(z.string({ error: say }).regex(FEATURE_ID, { error: say }), { error: say }).min(1, { error: say }).optional();
};
const points = (field: string, example: string) => {
  const say = `its "${field}" are points, each its version as major.minor: { ${example} }`;
  return z
    .record(z.string().regex(POINT_ID, { error: say }), z.string({ error: say }).regex(VERSION, { error: say }), { error: say })
    .optional();
};

/** Feature 4's page half (defineClientFeature), gone with feature 5.0 (0417 step 4): refused by name, saying what took its place. */
const FEATURE_4 = 'kuraa.feature';
const FEATURE_4_GONE =
  'it names "kuraa.feature", feature 4’s page half, which Kuraa no longer offers (0417): a page part (definePage) requires "kuraa.page" ("requires": { "kuraa.page": "6.0" }) and names each point it contributes to ("shell.surfaces", "shell.menus", "editor.plugins", "shell.views", …)';
/** The sidebar's views, the shell's point since 0424: refused by name, saying what it is now. */
const SIDEBAR_VIEWS = 'sidebar.views';
const SIDEBAR_VIEWS_GONE =
  'it names "sidebar.views", which is the shell\'s now (0424): "shell.views" ("requires": { "shell.views": "1.0" }), its token SHELL_VIEWS from @kuraa-writer/page-kit';
/** A run component's syncs, gone with 0422: refused by name, saying what took their place. */
const SYNCS = 'kuraa.run.syncs';
const SYNCS_GONE =
  'it brings syncs ("kuraa.run.syncs"), which Kuraa no longer takes (0422): the core does the copying, and a feature describes a kind of personal backup by contributing to "kuraa.backup-kinds" from its host module (contribute(BACKUPS, { id, label, … }); "uses": { "kuraa.backup-kinds": "1.0" })';
/** A run component's code (0326's one point for engines, environments, tools and renderers), gone with 0427 §6: refused by name, saying what took its place. */
const CODE = 'kuraa.run.code';
const CODE_KINDS = ['engines', 'environments', 'tools', 'renderers'] as const;
const CODE_GONE =
  'it brings engines, environments, tools or renderers as a run component ("kuraa.run.code"), which Kuraa no longer takes (0427): a feature contributes each to the core\'s point for it from its host module (contribute(ENGINES, …), the points from @kuraa-writer/run-kit; "scope": "device", "brings": { "features": [its id] }, "requires": { "kuraa.host": "6.0", "kuraa.run.engines": "1.0" }, or "kuraa.run.environments", "kuraa.run.tools", "kuraa.run.renderers")';
/** A run component's format services, gone with format 4.0 (0428 §6): refused by name, saying what took their place. */
const FORMAT_SERVICES = 'kuraa.run.formats';
const FORMAT_SERVICES_GONE =
  'it brings format services ("kuraa.run.formats"), which Kuraa no longer takes from a run component (0428): a shown type\'s service is its format\'s, given in its host half (defineFormat({ type, service }) from @kuraa-writer/format-kit/host; "requires": { "kuraa.format": "4.0" }, "brings": { "formats": [its type\'s id] })';
/** A run component's devices (0181's `kuraa.run.devices`), gone with 0427 §4: refused by name, saying what took their place. */
const DEVICES = 'kuraa.run.devices';
const DEVICES_GONE =
  'it brings devices as a run component ("kuraa.run.devices"), which Kuraa no longer takes (0427): a kind of device is a provider\'s of the Devices feature, a person\'s feature contributing it from its person part (contribute(DEVICE_KINDS, …) from @kuraa-writer/devices/contract) with its pairing its own credential; "scope": "person", "brings": { "features": [its id] }, "requires": { "kuraa.host": "6.0", "kuraa.host.person": "1.0", "kuraa.host.credentials": "1.0", "devices.kinds": "1.0" }';

const HOSTS = 'its "hosts" are the hosts it reaches besides its credentials\' own, each a host name in lower case ("api.example.org", "*.example.org" for any below it)';
const HEADER = 'its "header" says which header fields its feature keeps for itself ("own") and which a restored version keeps ("kept"), each a list of names';
/** A list of header fields' names, in `header`. */
const fieldList = (name: string) => {
  const say = `its "header.${name}" is a list of header fields' names`;
  return z.array(z.string({ error: say }).min(1, { error: say }), { error: say }).optional();
};

/** The manifest, as an author writes it. */
export const manifestSchema = z
  .looseObject(
    {
      id: z.string({ error: ID }).regex(FEATURE_ID, { error: ID }).describe("Its id: its publisher's, a dot, and its own (acme.cloud)."),
      label: z.string({ error: LABEL }).max(60, { error: LABEL }).refine((s) => !!s.trim(), { error: LABEL }).optional().describe('What people call it, up to 60 characters.'),
      description: z
        .string({ error: DESCRIPTION })
        .max(300, { error: DESCRIPTION })
        .refine((s) => !!s.trim(), { error: DESCRIPTION })
        .optional()
        .describe('What the feature it brings does, in a sentence, for Settings (0417 §4).'),
      onByDefault: z
        .boolean({ error: ON_BY_DEFAULT })
        .optional()
        .describe('Whether the feature it brings is on where nothing says otherwise (0087): a workspace whose .kuraa/features.json says nothing of it, or, by its "scope", you or this device. What the app is not the same without.'),
      scope: z
        .enum(SCOPES, { error: SCOPE })
        .optional()
        .describe('Where the feature it brings is switched on (0417 §10): "workspace" (the default: by everyone in a workspace, in its .kuraa/features.json), "person" (for you, in every workspace and with none open, in Settings › Components › You), "device" (for this device, in Settings › This device). A device’s feature’s host half only contributes (an engine, an environment, a tool, a renderer: 0427 §6); a person’s has only a part for the person.'),
      host: part('host', 'Its module for the host, relative to the package (./dist/host.js). A feature has one only for work in the background.'),
      page: part('page', 'Its module for the page, relative to the package (./dist/page.js).'),
      theme: part('theme', 'Its theme: a JSON file of the page’s colours and fonts, relative to the package. Data, never run.'),
      style: part('style', 'Its style: a CSS file, relative to the package. Shown only to those who choose it.'),
      languages: z.array(z.string({ error: LANGUAGES }).min(1, { error: LANGUAGES }), { error: LANGUAGES }).min(1, { error: LANGUAGES }).optional().describe('Its language packs: JSON files of messages, each a language (./fr.json).'),
      exportStyles: z
        .array(z.string({ error: EXPORT_STYLES }).min(1, { error: EXPORT_STYLES }), { error: EXPORT_STYLES })
        .min(1, { error: EXPORT_STYLES })
        .optional()
        .describe('Its export styles (0471): folders in its package, each a style (its style.yml and the files it brings, as a workspace keeps one in .kuraa/styles/), the folder named as the style is (./styles/manuscript). Data, never run; offered in the Export panel and copied into a workspace when used.'),
      runtimes: z
        .array(z.enum(RUNTIMES, { error: RUNTIMES_SAID }), { error: RUNTIMES_SAID })
        .min(1, { error: RUNTIMES_SAID })
        .refine((r) => new Set(r).size === r.length, { error: RUNTIMES_SAID })
        .optional()
        .describe('Where its host half can run: "node" (computers and servers), "bare" (phones). Unsaid, Node alone.'),
      brings: z
        .strictObject(Object.fromEntries(Object.keys(BRINGS).map((k) => [k, ids(k)])) as { [K in BringsKind]: ReturnType<typeof ids> }, {
          // What runs code, or a format's service, brought as a run component's was: said where it went (0427 §6, 0428 §6).
          error: (iss: { code?: string; keys?: string[] }) => {
            const keys = iss.code === 'unrecognized_keys' ? (iss.keys ?? []) : [];
            if (keys.some((k) => (CODE_KINDS as readonly string[]).includes(k))) return CODE_GONE;
            if (keys.includes('formatServices')) return FORMAT_SERVICES_GONE;
            if (keys.includes('devices')) return DEVICES_GONE;
            return `its "brings" names what it brings, by kind (${Object.keys(BRINGS).join(', ')}), each a list of ids`;
          },
        })
        .optional()
        .describe('What its code brings, by kind, each a list of ids: { "features": ["acme.cloud"] }.'),
      requires: points('requires', '"kuraa.page": "6.0"').describe('Points it is nothing without, each major.minor: off where one is missing or too old.'),
      uses: points('uses', '"files.rows": "1.0"').describe('Points it uses where they are there, each major.minor: still on where one is missing.'),
      provides: points('provides', '"acme.cloud.shapes": "1.0"').describe('Its own points (extension points and services), each major.minor.'),
      may: z
        .array(z.enum(MAY, { error: `its "may" are what it may do: some of ${MAY.map((m) => `"${m}"`).join(', ')}` }))
        .optional()
        .describe('What it may do to the workspace and the world, apart from points.'),
      hosts: z
        .array(z.string({ error: HOSTS }).regex(HOST_PATTERN, { error: HOSTS }), { error: HOSTS })
        .optional()
        .describe('The hosts it reaches besides its credentials’ own (0417 §9), each a host name in lower case, "*.example.org" for any below it: a feature’s parts reach only these, and only with "network" in "may".'),
      header: z
        .strictObject(
          {
            own: fieldList('own').describe('Header fields it keeps for itself, not the writer’s to fill in: not listed among a document’s fields in Document settings.'),
            kept: fieldList('kept').describe('Header fields a past version restored keeps as the document has them now (a document’s id).'),
          },
          { error: HEADER },
        )
        .optional()
        .describe('What the feature it brings does with documents’ header fields (0182): read without running anything.'),
    },
    { error: 'its "kuraa" field in package.json is not an object' },
  )
  .refine((m) => !('client' in m) && !('contracts' in m), {
    error: 'its manifest is of the old shape: "client" is now "page", and "contracts" are "requires", each a point ("kuraa.page": "6.0"), with "brings" saying what it brings (0403)',
  })
  .refine((m) => !(FEATURE_4 in (m.requires ?? {})) && !(FEATURE_4 in (m.uses ?? {})), { error: FEATURE_4_GONE })
  .refine((m) => ![m.requires, m.uses, m.provides].some((p) => SIDEBAR_VIEWS in (p ?? {})), { error: SIDEBAR_VIEWS_GONE })
  .refine((m) => !(SYNCS in (m.requires ?? {})) && !(SYNCS in (m.uses ?? {})), { error: SYNCS_GONE })
  .refine((m) => !(CODE in (m.requires ?? {})) && !(CODE in (m.uses ?? {})) && !CODE_KINDS.some((k) => k in ((m.brings as object | undefined) ?? {})), { error: CODE_GONE })
  .refine((m) => !(FORMAT_SERVICES in (m.requires ?? {})) && !(FORMAT_SERVICES in (m.uses ?? {})) && !('formatServices' in ((m.brings as object | undefined) ?? {})), { error: FORMAT_SERVICES_GONE })
  .refine((m) => !(DEVICES in (m.requires ?? {})) && !(DEVICES in (m.uses ?? {})) && !('devices' in ((m.brings as object | undefined) ?? {})), { error: DEVICES_GONE })
  .refine((m) => m.host !== undefined || m.page !== undefined || m.theme !== undefined || m.style !== undefined || m.languages !== undefined || m.exportStyles !== undefined, {
    error: 'it names nothing it brings: "host", "page", "theme", "style", "languages", "exportStyles"',
  });

export type Manifest = z.infer<typeof manifestSchema>;

/** Everything a manifest's `brings` names, as [kind, id]. */
export const broughtBy = (m: Pick<Manifest, 'brings'>): [BringsKind, string][] =>
  Object.entries(m.brings ?? {}).flatMap(([kind, list]) => (list ?? []).map((id): [BringsKind, string] => [kind as BringsKind, id]));

/** Whether an offer of a point serves one asked for: the kit's rule (0403). */
export { serves };

/** What is wrong with a manifest, in words for its author, or null. `packageName`: its package's (`@kuraa-writer/…` may take an id of Kuraa's own). */
export function manifestProblem(m: unknown, packageName: string | null, points: PointsServed = CORE_POINTS): string | null {
  const parsed = manifestSchema.safeParse(m);
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'its "kuraa" field in package.json is not a manifest';
  const v = parsed.data;
  const publisher = publisherOf(v.id);
  if (publisher === null && !packageName?.startsWith('@kuraa-writer/')) return `its id "${v.id}" is one of Kuraa's own, with no publisher: one from elsewhere is its publisher's, a dot, and its own (acme.${v.id})`;
  const brought = broughtBy(v);
  // From elsewhere: each id its publisher's, as its manifest's is (Kuraa's own are not for it to take).
  if (publisher !== null) {
    const theirs = brought.map(([, id]) => id).filter((id) => publisherOf(id) !== publisher);
    if (theirs.length) return `(${v.id}) brings ids that are not its publisher's: ${theirs.map((i) => `"${i}"`).join(', ')} (each is ${publisher}.…)`;
    const points = Object.keys(v.provides ?? {}).filter((p) => !p.startsWith(`${publisher}.`) && !p.startsWith('platform.'));
    if (points.length) return `it provides points that are not its publisher's: ${points.map((p) => `"${p}"`).join(', ')} (each is ${publisher}.…, or a device's service, platform.…)`;
  }
  // The editor's own points are its component's (0423 step 4: text-editor's manifest provides them); `editor.footer` the
  // core's still. A device's service (`platform.…`) a component may provide.
  const kuraas = Object.keys(v.provides ?? {}).filter((p) => (p in points.offered && !p.startsWith('platform.')) || /^(kuraa|shell|shown)\./.test(p));
  if (kuraas.length) return `it provides the core's points, which only Kuraa offers: ${kuraas.map((p) => `"${p}"`).join(', ')}`;
  // Each of its own points under its id or one it brings (0146: files.rows is files'), or a device's service.
  const ids = new Set([v.id, ...brought.map(([, id]) => id)]);
  const stray = Object.keys(v.provides ?? {}).filter((p) => !p.startsWith('platform.') && !ids.has(pointOwner(p)));
  if (stray.length) return `it provides points under no id of its own: ${stray.map((p) => `"${p}"`).join(', ')} (each is its id or one it brings, a dot, and a name: ${v.id}.…)`;
  // Its code where what it brings needs it, and only what it has a half for.
  if ((v.host !== undefined || v.page !== undefined) && !brought.length) return `it names a module ("host" or "page") but not what it brings ("brings": { "features": ["${v.id}"] })`;
  for (const [kind, id] of brought) {
    const b = BRINGS[kind] as { half: 'host' | 'page' | 'either'; label: string };
    if (b.half === 'either' ? v.host === undefined && v.page === undefined : v[b.half] === undefined) {
      return b.half === 'either' ? `it brings ${b.label} ("${id}") but names no "host" or "page" module` : `it brings ${b.label} ("${id}"), which its ${b.half} half brings, but names no "${b.half}" module`;
    }
  }
  // What people see of a feature is its manifest's (0417 §4): said only by a component that brings one.
  if (!v.brings?.features?.length && (v.description !== undefined || v.onByDefault !== undefined || v.scope !== undefined)) return 'it says what a feature does ("description", "onByDefault", "scope") but brings none ("brings": { "features": [...] })';
  // The point each kind is brought under, required; and a theme's, a language pack's.
  const asked = new Set(Object.keys(v.requires ?? {}));
  for (const kind of new Set(brought.map(([k]) => k))) {
    const b = BRINGS[kind];
    if (!b.points.some((p) => asked.has(p))) return `it brings ${b.label} but does not require "${b.points[0]}" ("requires": { "${b.points[0]}": "${points.offered[b.points[0]]}" })`;
  }
  // A feature's host part is written for kuraa.host, its page part for kuraa.page (0417 §3, §4), each required where it is.
  if (v.brings?.features?.length) {
    if (v.host !== undefined && !asked.has('kuraa.host')) return `its host part brings features but it does not require "kuraa.host" ("requires": { "kuraa.host": "${points.offered['kuraa.host']}" })`;
    if (v.page !== undefined && !asked.has('kuraa.page')) return `its page part brings features but it does not require "kuraa.page" ("requires": { "kuraa.page": "${points.offered['kuraa.page']}" })`;
  }
  if (v.theme !== undefined && !asked.has('kuraa.theme')) return `it brings a theme but does not require "kuraa.theme" ("requires": { "kuraa.theme": "${points.offered['kuraa.theme']}" })`;
  if (v.exportStyles !== undefined && !asked.has('kuraa.export-style')) return `it brings export styles but does not require "kuraa.export-style" ("requires": { "kuraa.export-style": "${points.offered['kuraa.export-style']}" })`;
  if (v.languages !== undefined && !asked.has('kuraa.language')) return `it brings language packs but does not require "kuraa.language" ("requires": { "kuraa.language": "${points.offered['kuraa.language']}" })`;
  if (v.runtimes !== undefined && v.host === undefined) return 'it says where its host half runs ("runtimes") but names no "host" module';
  // What it requires of this host's own points, at a version this host offers.
  for (const [point, version] of Object.entries(v.requires ?? {})) {
    const offered = points.offered[point];
    if (offered === undefined) {
      // A retired point (0434 §5: `shell.providers`, split into a point per provider), still served at its last major.
      const served = points.served[point];
      if (served) {
        if (!servedBy(undefined, served, version)) return `it requires ${point} ${version}; this Kuraa serves ${point} ${served.join(', ')} alone (it was split into ${retiredInto(points, point)?.join(', ') ?? 'points of its own'})`;
        continue;
      }
      if (/^(kuraa|shell|shown|platform)\./.test(point)) return `it requires "${point}", which this Kuraa does not offer (its own points are ${Object.keys(points.offered).join(', ')})`;
      continue;
    }
    // The newest, or an older major still served through its translations (0434 §2, §4).
    if (!servedBy(offered, points.served[point], version)) {
      const major = Number(VERSION.exec(version)![1]);
      const sameMajor = major === versionParts(offered).major || (points.served[point] ?? []).some((v) => versionParts(v).major === major);
      const served = (points.served[point] ?? []).length ? ` (and serves ${points.served[point]!.join(', ')})` : '';
      return `it requires ${point} ${version}; this Kuraa offers ${point} ${offered}${served}${sameMajor ? ': it needs a newer Kuraa' : ''}`;
    }
  }
  return null;
}

/**
 * What a feature's host part may not be for its scope (0417 §10), after the feature's name, or null: a device's feature
 * has only its contributions (0427 §6: what runs code on the device, an engine, an environment, a tool, a renderer) and
 * what it rests on, as data; what it does for the person is on the page of the device it is on. A person's has a part
 * for the person alone, nothing of a workspace (its part, its room, its companions).
 */
export function scopeProblem(f: Partial<HostFeature>, scope: FeatureScope): string | null {
  if (scope === 'workspace') return null;
  const workspace = (['workspace', 'room', 'companions'] as const).filter((k) => f[k] !== undefined);
  if (scope === 'device') {
    const more = Object.keys(f).filter((k) => !['id', 'contributes', 'acknowledges'].includes(k) && f[k as keyof HostFeature] !== undefined);
    return more.length ? `: a device's feature ("scope": "device") has no host part but what it contributes ("contributes") and rests on ("acknowledges"), not ${more.map((k) => `"${k}"`).join(', ')}: what it does for the person is on the page of the device it is on.` : null;
  }
  return workspace.length ? `: a person's feature ("scope": "person") has no ${workspace.map((k) => `"${k}"`).join(', ')}: it is on for them in every workspace, and with none open, so its host part is its part for the person ("person") alone.` : null;
}


/**
 * The manifest as JSON Schema, for authors' editors: the schema's fields, and the points this host offers of its own
 * named. What it cannot say (an id of Kuraa's own, a version newer than this host's) the host still says.
 */
export function manifestJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(manifestSchema, { target: 'draft-2020-12', unrepresentable: 'any' }) as Record<string, unknown> & { properties: Record<string, Record<string, unknown>> };
  // Feature 4's page half refused by name (FEATURE_4_GONE), and a run component's syncs (SYNCS_GONE), code (CODE_GONE)
  // format services (FORMAT_SERVICES_GONE) and devices (DEVICES_GONE), in what it requires and uses; the sidebar's views, the shell's now
  // (SIDEBAR_VIEWS_GONE), wherever named.
  const gone = (...names: string[]) => ({ not: { anyOf: names.map((n) => ({ required: [n] })) } });
  schema.properties.requires = {
    ...schema.properties.requires,
    ...gone(FEATURE_4, SIDEBAR_VIEWS, SYNCS, CODE, FORMAT_SERVICES),
    examples: [Object.fromEntries(Object.entries(OFFERED).slice(0, 1))],
  };
  schema.properties.uses = { ...schema.properties.uses, ...gone(FEATURE_4, SIDEBAR_VIEWS, SYNCS, CODE, FORMAT_SERVICES) };
  schema.properties.provides = { ...schema.properties.provides, ...gone(SIDEBAR_VIEWS) };
  return {
    title: 'A Kuraa component’s manifest ("kuraa" in its package.json)',
    ...schema,
    anyOf: ['host', 'page', 'theme', 'style', 'languages', 'exportStyles'].map((k) => ({ required: [k] })),
    not: { anyOf: [{ required: ['client'] }, { required: ['contracts'] }] },
  };
}
