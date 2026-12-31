// A component's manifest ("kuraa" in its package.json) as a schema (0344; its shape 0403's): checked with zod, its
// words for the author, and published as JSON Schema (dev/scripts/json-schemas.mjs) so an author's editor checks it as they
// write it. Everything a host needs to know of a component before any of its code runs is in it: its modules and its
// data, where its host part runs, what it brings by kind and id, the points it requires, uses and provides (each
// `major.minor`), and what it may do. What the schema cannot say (an id of Kuraa's own taken by a package from
// elsewhere, a point this host offers at another version) is checked after it.
import { z } from 'zod';
import { acknowledgmentProblem, ACKNOWLEDGMENT_GROUPS } from '@kuraa-writer/kernel/acknowledgments';
import { FEATURE_CATEGORIES, SETTINGS_TOPICS, FEATURE_ID, NOTICE_KIND_ID, POINT_ID, coreNoticeKind, noticeKindOf, pointOwner, pointsServed, publisherOf, retiredInto, servedBy, serves, versionParts, type FeatureScope, type PointsServed, type PointVersion } from '@kuraa-writer/feature-kit';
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
  // A server's (1001): its host part under `kuraa.server` alone.
  features: { points: ['kuraa.host', 'kuraa.page', 'kuraa.server'], half: 'either', label: 'features' },
  // A format's types (defineFormat, with a shown type's service: 0428 §6), or a feature's own file types (its `types`),
  // which come with its host part's contract.
  formats: { points: ['kuraa.format', 'kuraa.host'], half: 'host', label: 'formats' },
  // A format's block renderers (`kuraa.block`), its page half's. What runs code is a feature's (0427 §6), and a kind of
  // device a provider's of Devices (0427 §4): neither is a kind here.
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
 * on this computer (0471, step 4: `otherWorkspaces`), read and change the person's workspaces on this device (0629:
 * `kuraa.workspaces`), tell the person something, read their notifications (1114: `kuraa.page.notifications`), and reach the network (a feature's
 * parts, through their `fetch`, only to the hosts it declares: `hosts`, and its credentials'); a server's part, answer
 * its web side with no one signed in, and its people's computers (1001: `server.web`, `server.requests`).
 */
export const MAY = ['workspace.edit', 'workspace.header', 'workspace.create', 'workspace.move', 'workspace.delete', 'workspace.live', 'workspaces.styles', 'workspaces.own', 'workspaces.read', 'workspaces.edit', 'you.styles', 'notify', 'notifications.read', 'network', 'server.web', 'server.requests'] as const;

const VERSION = /^(\d+)\.(\d+)$/;

const part = (name: string, what: string) => z.string({ error: `its "${name}" is the path of a file in its package` }).min(1, { error: `its "${name}" is the path of a file in its package` }).optional().describe(what);
const LANGUAGES = 'its "languages" are the paths of files in its package: ["./fr.json"]';
const EXPORT_STYLES = 'its "exportStyles" are the paths of folders in its package, each a style\'s, holding its style.yml: ["./styles/manuscript"]';
const LABEL = 'its "label" is its name for people, up to 60 characters';
const ACKNOWLEDGES = `its "acknowledges" are the open-source projects it rests on, each { name, licence, url, about, group } (group one of ${ACKNOWLEDGMENT_GROUPS.join(', ')})`;
const acknowledged = z
  .object({ name: z.string({ error: ACKNOWLEDGES }), licence: z.string({ error: ACKNOWLEDGES }), url: z.string({ error: ACKNOWLEDGES }), about: z.string({ error: ACKNOWLEDGES }), group: z.enum(ACKNOWLEDGMENT_GROUPS, { error: ACKNOWLEDGES }) }, { error: ACKNOWLEDGES })
  .refine((a) => acknowledgmentProblem(a) === null, { error: (iss) => acknowledgmentProblem(iss.input) ?? ACKNOWLEDGES });
const DESCRIPTION = 'its "description" is a sentence on what it does, for Settings, up to 300 characters';
const ON_BY_DEFAULT = 'its "onByDefault" is true or false: whether a feature is on where nothing says otherwise (a workspace, you or this device, by its "scope")';
/** Where a feature is switched on (0417 §10): a workspace (the default), a person, a device, a server (1001). */
export const SCOPES = ['workspace', 'person', 'device', 'server'] as const satisfies readonly FeatureScope[];
const SCOPE = `its "scope" is where the feature it brings is switched on: ${SCOPES.map((x) => `"${x}"`).join(', ')}`;
const CATEGORY = `its "category" is what the feature it brings does for the writer: one of ${FEATURE_CATEGORIES.map((x) => `"${x}"`).join(', ')}`;
const LISTED_WITH = 'its "listedWith" is the id of the feature it is listed with: lower-case letters, digits and dashes, as an id is';
const SETTINGS_TOPIC = `its "settingsTopic" is the topic of Settings its settings are under: ${SETTINGS_TOPICS.map((x) => `"${x}"`).join(', ')}`;
/** The most kinds of notice a component declares. */
export const NOTICE_KINDS_MOST = 20;
const NOTICE_KINDS_SAID = `its "notices" › "kinds" are the kinds of notice its features say, ${NOTICE_KINDS_MOST} at most, each { "id", "label" }, with "off": true where it is off until turned on: the id its feature's, or that, a dot and a word ("acme.cloud", "acme.cloud.synced"); the label what its switch is called, up to 60 characters`;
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

const HOSTS = 'its "hosts" are the hosts it reaches besides its credentials\' own, each a host name in lower case ("api.example.org", "*.example.org" for any below it)';
const HEADER = 'its "header" says which header fields its feature keeps for itself ("own") and which a restored version keeps ("kept"), each a list of names';
/** A list of header fields' names, in `header`. */
const fieldList = (name: string) => {
  const say = `its "header.${name}" is a list of header fields' names`;
  return z.array(z.string({ error: say }).min(1, { error: say }), { error: say }).optional();
};

/** What an option may be (1001 §4): a JSON Schema's simple types, and a list of words (1000 M1: an engine's images). */
export const OPTION_TYPES = ['string', 'number', 'integer', 'boolean', 'array'] as const;
/** An option's name: a word in camel case (keyFile). */
export const OPTION_NAME = /^[a-z][A-Za-z0-9]{0,39}$/;
/** The most items a list option holds, and the most characters each. */
export const OPTION_LIST_MOST = 100;
const OPTIONS = 'its "options" are a JSON Schema of an object, each option a string, number, integer, boolean or list of strings: { "type": "object", "properties": { "keyId": { "type": "string", "description": "…" } }, "required": ["keyId"] }';
const OPTION = 'each of its "options" › "properties" is named in camel case (keyFile) and is { "type": "string" | "number" | "integer" | "boolean" }, or a list of strings ({ "type": "array", "items": { "type": "string" } }), with a "description", and where it is one a "default" of its type, "enum", "minimum", "maximum", "minLength", "maxLength" or "pattern" (a list\'s "items" may say the last three); a secret is a string, the path of a file holding it ("secret": "file"), with no default; a program run with the device\'s owner\'s rights is a string, its path ("program": true), with no default';
/** What a value set for an option may be: a string, a number, true or false, or a list of strings. */
export type OptionValue = string | number | boolean | string[];
/** Whether a value is of an option's type (1001 §4). */
export const ofOptionType = (type: (typeof OPTION_TYPES)[number], v: unknown): boolean =>
  type === 'array' ? Array.isArray(v) && v.length <= OPTION_LIST_MOST && v.every((x) => typeof x === 'string')
    : type === 'string' ? typeof v === 'string' : type === 'boolean' ? typeof v === 'boolean' : typeof v === 'number' && Number.isFinite(v) && (type === 'number' || Number.isInteger(v));
const isPattern = (p: string) => {
  try {
    new RegExp(p, 'u');
    return true;
  } catch {
    return false;
  }
};
/** What a list option's items are: strings, as a string option may say them. */
const itemsSchema = z.strictObject(
  {
    type: z.literal('string', { error: OPTION }),
    minLength: z.number({ error: OPTION }).int({ error: OPTION }).min(0, { error: OPTION }).optional(),
    maxLength: z.number({ error: OPTION }).int({ error: OPTION }).min(0, { error: OPTION }).optional(),
    pattern: z.string({ error: OPTION }).refine(isPattern, { error: OPTION }).optional(),
  },
  { error: OPTION },
);
const optionSchema = z
  .strictObject(
    {
      type: z.enum(OPTION_TYPES, { error: OPTION }),
      title: z.string({ error: OPTION }).min(1, { error: OPTION }).max(80, { error: OPTION }).optional(),
      description: z.string({ error: OPTION }).min(1, { error: OPTION }).max(300, { error: OPTION }).optional(),
      default: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())], { error: OPTION }).optional(),
      enum: z.array(z.union([z.string(), z.number()]), { error: OPTION }).min(1, { error: OPTION }).optional(),
      minimum: z.number({ error: OPTION }).optional(),
      maximum: z.number({ error: OPTION }).optional(),
      minLength: z.number({ error: OPTION }).int({ error: OPTION }).min(0, { error: OPTION }).optional(),
      maxLength: z.number({ error: OPTION }).int({ error: OPTION }).min(0, { error: OPTION }).optional(),
      pattern: z.string({ error: OPTION }).refine(isPattern, { error: OPTION }).optional(),
      items: itemsSchema.optional(),
      secret: z.enum(['file'], { error: OPTION }).optional().describe('Kuraa’s own word: its value is the path of a file holding the secret (a key), read by the part; never the secret itself, which no setting holds.'),
      program: z.literal(true, { error: OPTION }).optional().describe('Kuraa’s own word (1000 M1): its value is the path of a program run with the device’s owner’s rights (an environment’s container runner): given where Kuraa starts (`--option`), never set from a page nor kept from one.'),
    },
    { error: OPTION },
  )
  .refine((o) => o.default === undefined || ofOptionType(o.type, o.default), { error: OPTION })
  .refine((o) => (o.type === 'array') === (o.items !== undefined), { error: OPTION })
  .refine((o) => o.type !== 'array' || (o.enum === undefined && o.pattern === undefined && o.minLength === undefined && o.maxLength === undefined && o.minimum === undefined && o.maximum === undefined), { error: OPTION })
  .refine((o) => !o.secret || (o.type === 'string' && o.default === undefined), { error: OPTION })
  .refine((o) => !o.program || (o.type === 'string' && o.default === undefined && !o.secret), { error: OPTION });
/** A manifest's options (1001 §4): a JSON Schema of an object, each option of a simple type. */
export const optionsSchema = z
  .strictObject(
    {
      type: z.literal('object', { error: OPTIONS }),
      properties: z.record(z.string().regex(OPTION_NAME, { error: OPTION }), optionSchema, { error: OPTIONS }),
      required: z.array(z.string({ error: OPTIONS }), { error: OPTIONS }).optional(),
      additionalProperties: z.literal(false, { error: OPTIONS }).optional(),
    },
    { error: OPTIONS },
  )
  .refine((o) => (o.required ?? []).every((n) => n in o.properties), { error: 'its "options" › "required" names options it has ("properties")' });
export type OptionsSchema = z.infer<typeof optionsSchema>;
export type OptionSchema = z.infer<typeof optionSchema>;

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
        .describe('Where the feature it brings is relevant, and to whom, so where it is switched on (0417 §10, 0592): "workspace" (it changes how a workspace is organised, or what its documents hold for everyone: everyone in it has it or nobody does, switched by whoever may change its .kuraa/features.json), "person" (a way of seeing or working that nobody else notices: each person switches it, for every workspace and with none open), "device" (it works with this device’s hardware or system: switched for this device), "server" (1001: it runs in a server’s own process, beside its hub, and nowhere else: switched by whoever runs the server; its host half has a part for the server alone, and requires "kuraa.server"). Absent, "person", unless its host half keeps a room or companions, which a workspace shares. A device’s feature’s host half only contributes (an engine, an environment, a tool, a renderer: 0427 §6); a person’s has no room and no companions.'),
      category: z
        .enum(FEATURE_CATEGORIES, { error: CATEGORY })
        .optional()
        .describe('What the feature it brings does for the writer (0585, step 4), the group Settings › Components lists it under: "writing", "organising", "research" (references, annotations, coding), "code" (running code and rendering), "reading-aloud", "in-and-out" (bringing in and sending out), "devices" (other devices and copies kept), "system" (the app’s own parts, listed last). Absent, it is listed under Other.'),
      listedWith: z
        .string({ error: LISTED_WITH })
        .regex(FEATURE_ID, { error: LISTED_WITH })
        .optional()
        .describe('The feature it is listed with in Settings › Components (0667), by its id: one people reach the feature it brings only through, of the same "scope" (Library sources, through the Library). It has no row of its own there: its parts are listed with that feature, its settings are on that one\'s page, and it is switched with it. Where that feature is not there, it is listed as any other.'),
      settingsTopic: z
        .string({ error: SETTINGS_TOPIC })
        .regex(/^[a-z][a-z-]{0,39}$/, { error: SETTINGS_TOPIC })
        .optional()
        .describe('The topic of Settings its settings are under (1009), in place of its own page in Settings › Components: "editor" (how writing and its formatting behave), "notifications" (what tells you something happened), "connections" (your accounts and devices elsewhere: their addresses and keys, and what Kuraa may change there), "running-code" (where documents’ code runs and what renders them; only where code can run, else on its page). For settings people look for by what they are about. Absent, or a topic this Kuraa does not have, they are on its page.'),
      notices: z
        .strictObject(
          {
            kinds: z
              .array(
                z.strictObject(
                  {
                    id: z.string({ error: NOTICE_KINDS_SAID }).regex(NOTICE_KIND_ID, { error: NOTICE_KINDS_SAID }),
                    label: z.string({ error: NOTICE_KINDS_SAID }).max(60, { error: NOTICE_KINDS_SAID }).refine((s) => !!s.trim(), { error: NOTICE_KINDS_SAID }),
                    off: z.boolean({ error: NOTICE_KINDS_SAID }).optional(),
                  },
                  { error: NOTICE_KINDS_SAID },
                ),
                { error: NOTICE_KINDS_SAID },
              )
              .min(1, { error: NOTICE_KINDS_SAID })
              .max(NOTICE_KINDS_MOST, { error: NOTICE_KINDS_SAID }),
          },
          { error: NOTICE_KINDS_SAID },
        )
        .optional()
        .describe('The kinds of notice its features say (1113 §4), each the person’s to turn off: { "kinds": [{ "id": "acme.cloud.synced", "label": "A sync finished" }] }. An id is its feature’s, or that, a dot and a word; "off": true for a kind that is off until the person turns it on. A notice of a kind it does not declare is refused. With "may": ["notify"].'),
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
      acknowledges: z
        .array(acknowledged, { error: ACKNOWLEDGES })
        .optional()
        .describe('The open-source projects it rests on (0267), for Settings › Acknowledgments, while it is loaded: a library its page part or host half brings, or a program it runs where it is installed (group "programs"). Data: a page part says its own here (0474), as a host half may in its code.'),
      runtimes: z
        .array(z.enum(RUNTIMES, { error: RUNTIMES_SAID }), { error: RUNTIMES_SAID })
        .min(1, { error: RUNTIMES_SAID })
        .refine((r) => new Set(r).size === r.length, { error: RUNTIMES_SAID })
        .optional()
        .describe('Where its host half can run: "node" (computers and servers), "bare" (phones). Unsaid, Node alone.'),
      brings: z
        .strictObject(Object.fromEntries(Object.keys(BRINGS).map((k) => [k, ids(k)])) as { [K in BringsKind]: ReturnType<typeof ids> }, {
          error: `its "brings" names what it brings, by kind (${Object.keys(BRINGS).join(', ')}), each a list of ids`,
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
      options: optionsSchema
        .optional()
        .describe('Its options (1001 §4, 1000 M1), a server’s feature’s, a device’s or a format’s: a JSON Schema of an object, each option a string, number, integer, boolean or list of strings. A server’s are set by whoever runs the server (`kuraa server components <id> <option>=<value>`) and kept with its settings, read by its part as `ctx.options()`; a device’s (an engine’s, an environment’s) and a format’s by the device’s owner, on its page in Settings › Components or `--option <id>.<option>=<value>` where Kuraa starts, and given to what it contributes to running code, or to the format’s service as `ctx.options()`. A secret is the path of a file holding it ("secret": "file"), never its value; a program run with the owner’s rights its path ("program": true), given only where Kuraa starts.'),
    },
    { error: 'its "kuraa" field in package.json is not an object' },
  )
  .refine((m) => m.host !== undefined || m.page !== undefined || m.theme !== undefined || m.style !== undefined || m.languages !== undefined || m.exportStyles !== undefined, {
    error: 'it names nothing it brings: "host", "page", "theme", "style", "languages", "exportStyles"',
  });

export type Manifest = z.infer<typeof manifestSchema>;

/** Everything a manifest's `brings` names, as [kind, id]. */
export const broughtBy = (m: Pick<Manifest, 'brings'>): [BringsKind, string][] =>
  Object.entries(m.brings ?? {}).flatMap(([kind, list]) => (list ?? []).map((id): [BringsKind, string] => [kind as BringsKind, id]));

/** Whether an offer of a point serves one asked for: the kit's rule (0403). */
export { serves };

/**
 * What is wrong with a manifest, in words for its author, or null. `own`: whether it came from where Kuraa's own come
 * from (built in, a package of Kuraa's named on the command line, Kuraa's signed catalogue), and so may take an id of
 * Kuraa's own (no dot). Not by what its package calls itself alone, which its author writes (`@kuraa-writer/…`): one
 * from a folder, git or a zip added to the Components folder may not (security audit of 2026-12-20, components-exec L-1).
 */
export function manifestProblem(m: unknown, own: boolean | null, points: PointsServed = CORE_POINTS): string | null {
  const parsed = manifestSchema.safeParse(m);
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'its "kuraa" field in package.json is not a manifest';
  const v = parsed.data;
  const publisher = publisherOf(v.id);
  if (publisher === null && !own) return `its id "${v.id}" is one of Kuraa's own, with no publisher: one from elsewhere is its publisher's, a dot, and its own (acme.${v.id})`;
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
  if (!v.brings?.features?.length && (v.description !== undefined || v.onByDefault !== undefined || v.scope !== undefined || v.category !== undefined || v.listedWith !== undefined || v.settingsTopic !== undefined)) return 'it says what a feature does ("description", "onByDefault", "scope", "category", "listedWith", "settingsTopic") but brings none ("brings": { "features": [...] })';
  // Options (1001 §4) are set by whoever runs a server, for its own features; a device's by its owner (1000 M1: an
  // engine's, an environment's; 1109: a format's). Never a workspace's nor a person's: what they say (an image, a
  // program) is code.
  if (v.options !== undefined && v.scope !== 'server' && v.scope !== 'device' && !v.brings?.formats?.length) return 'it has "options", which only a server\'s or a device\'s feature has ("scope": "server" or "device"), or a format';
  // The kinds of notice it says (1113 §4): each a feature's it brings, said once, none of the core's; and only by a
  // component that may tell the person.
  if (v.notices !== undefined) {
    const features = v.brings?.features ?? [];
    const kinds = v.notices.kinds.map((k) => k.id);
    const cores = kinds.filter(coreNoticeKind);
    if (cores.length) return `its "notices" › "kinds" take kinds of the core's own: ${cores.map((k) => `"${k}"`).join(', ')}`;
    const stray = kinds.filter((k) => !features.some((f) => noticeKindOf(f, k)));
    if (stray.length) return `its "notices" › "kinds" are of no feature it brings: ${stray.map((k) => `"${k}"`).join(', ')} (each is a feature's id, or that, a dot and a word: ${features[0] ?? v.id}.…)`;
    const twice = kinds.filter((k, i) => kinds.indexOf(k) !== i);
    if (twice.length) return `its "notices" › "kinds" say a kind twice: "${twice[0]}"`;
    if (!v.may?.includes('notify')) return 'it declares kinds of notice ("notices") without saying it may tell the person ("may": ["notify"])';
  }
  if (v.listedWith !== undefined && v.brings?.features?.includes(v.listedWith)) return `its "listedWith" names a feature it brings itself ("${v.listedWith}"): it is the feature it is listed with in Settings, another's`;
  // The point each kind is brought under, required; and a theme's, a language pack's.
  const asked = new Set(Object.keys(v.requires ?? {}));
  for (const kind of new Set(brought.map(([k]) => k))) {
    const b = BRINGS[kind];
    if (!b.points.some((p) => asked.has(p))) return `it brings ${b.label} but does not require "${b.points[0]}" ("requires": { "${b.points[0]}": "${points.offered[b.points[0]]}" })`;
  }
  // A feature's host part is written for kuraa.host, its page part for kuraa.page (0417 §3, §4), each required where it is.
  if (v.brings?.features?.length) {
    // A server's host part is written for kuraa.server (1001).
    const hostPoint = v.scope === 'server' ? 'kuraa.server' : 'kuraa.host';
    if (v.host !== undefined && !asked.has(hostPoint)) return `its host part brings features but it does not require "${hostPoint}" ("requires": { "${hostPoint}": "${points.offered[hostPoint]}" })`;
    // A page part beside a host part, bringing block renderers, may be those alone (DAGitty's: 0475): the feature its host
    // part's. One that gives a page part too (definePage) requires kuraa.page, else the page does not use it (featureHost).
    const renderersAlone = v.host !== undefined && !!v.brings?.blocks?.length;
    if (v.page !== undefined && !asked.has('kuraa.page') && !renderersAlone) return `its page part brings features but it does not require "kuraa.page" ("requires": { "kuraa.page": "${points.offered['kuraa.page']}" })`;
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
 * Where a feature is relevant, and to whom (0592): its manifest's `scope` where it says one. Where it says none, a
 * person's, the reading that changes nothing for anyone else, unless its host half keeps a room or companions, which a
 * workspace shares: then the workspace's. A host half given with no manifest at all (a test's) is a workspace's.
 */
export function scopeOf(said: FeatureScope | undefined, half: Partial<HostFeature> | undefined, manifest = true): FeatureScope {
  if (said) return said;
  if (!manifest) return 'workspace';
  return half && (half.room !== undefined || half.companions !== undefined) ? 'workspace' : 'person';
}

/**
 * What a feature's host part may not be for its scope (0417 §10, 0592), after the feature's name, or null: a device's
 * feature has only its contributions (0427 §6: what runs code on the device, an engine, an environment, a tool, a
 * renderer) and what it rests on, as data; what it does for the person is on the page of the device it is on. A
 * person's may have a part for the open workspace (what it reads of it, its routes) and one for the person, but no room
 * and no companions: what everyone in a workspace shares is the workspace's, there for all of them or for none. A
 * server's (1001) has its part for the server alone, which no other scope's has.
 */
export function scopeProblem(f: Partial<HostFeature>, scope: FeatureScope): string | null {
  // A server's (1001): its part for the server and what it rests on alone; and a part for the server is a server's alone.
  if (scope === 'server') {
    const more = Object.keys(f).filter((k) => !['id', 'server', 'acknowledges'].includes(k) && f[k as keyof HostFeature] !== undefined);
    return more.length ? `: a server's feature ("scope": "server") runs in the server's own process alone, and has no host part but its part for the server ("server") and what it rests on ("acknowledges"), not ${more.map((k) => `"${k}"`).join(', ')}.` : null;
  }
  if (f.server !== undefined) return `: it has a part for a server ("server"), which a server's feature alone has ("scope": "server"), not a ${scope}'s.`;
  if (scope === 'workspace') return null;
  if (scope === 'device') {
    const more = Object.keys(f).filter((k) => !['id', 'contributes', 'acknowledges'].includes(k) && f[k as keyof HostFeature] !== undefined);
    return more.length ? `: a device's feature ("scope": "device") has no host part but what it contributes ("contributes") and rests on ("acknowledges"), not ${more.map((k) => `"${k}"`).join(', ')}: what it does for the person is on the page of the device it is on.` : null;
  }
  const shared = (['room', 'companions'] as const).filter((k) => f[k] !== undefined);
  return shared.length ? `: a person's feature ("scope": "person") has no ${shared.map((k) => `"${k}"`).join(', ')}: what everyone in a workspace shares is the workspace's ("scope": "workspace"), there for all of them or for none.` : null;
}


/**
 * The manifest as JSON Schema, for authors' editors: the schema's fields, and the points this host offers of its own
 * named. What it cannot say (an id of Kuraa's own, a version newer than this host's) the host still says.
 */
export function manifestJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(manifestSchema, { target: 'draft-2020-12', unrepresentable: 'any' }) as Record<string, unknown> & { properties: Record<string, Record<string, unknown>> };
  schema.properties.requires = { ...schema.properties.requires, examples: [Object.fromEntries(Object.entries(OFFERED).slice(0, 1))] };
  return {
    title: 'A Kuraa component’s manifest ("kuraa" in its package.json)',
    ...schema,
    anyOf: ['host', 'page', 'theme', 'style', 'languages', 'exportStyles'].map((k) => ({ required: [k] })),
    not: { anyOf: [{ required: ['client'] }, { required: ['contracts'] }] },
  };
}
