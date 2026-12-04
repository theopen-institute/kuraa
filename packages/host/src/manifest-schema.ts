// A component's manifest ("kuraa" in its package.json, 0196) as a schema (0344): checked with zod, its words for the
// author as they were, and published as JSON Schema (scripts/json-schemas.mjs) so an author's editor checks it as they
// write it. What the schema cannot say (an id of Kuraa's own taken by a package from elsewhere, a contract this host
// does not speak) is checked after it, from the same table.
import { z } from 'zod';
import { FEATURE_API_MINOR, FEATURE_API_VERSION, FEATURE_ID, publisherOf } from '@kuraa/feature-kit/host';
import { STYLE_API_MINOR, STYLE_API_VERSION, THEME_API_MINOR, THEME_API_VERSION } from '@kuraa/feature-kit/theme';
import { LANGUAGE_API_MINOR, LANGUAGE_API_VERSION } from '@kuraa/feature-kit/language';
import { PLATFORM_API_MINOR, PLATFORM_API_VERSION } from '@kuraa/feature-kit/platform';
import { RUN_API_MINOR, RUN_API_VERSION, RUN_KINDS as RUN_KIND_VERSIONS } from '@kuraa/run-kit';
import { BLOCK_API_MINOR, BLOCK_API_VERSION, FORMAT_API_MINOR, FORMAT_API_VERSION } from '@kuraa/editor-kit';

/** The contracts a manifest may name, each this host's version of it, and what it is called. */
export const CONTRACTS: { [contract: string]: { major: number; minor: number; label: string } } = {
  feature: { major: FEATURE_API_VERSION, minor: FEATURE_API_MINOR, label: 'feature API' },
  run: { major: RUN_API_VERSION, minor: RUN_API_MINOR, label: 'run component API' },
  // Each kind of run component by its own version (0326): "run.devices": "1.0".
  ...Object.fromEntries(Object.entries(RUN_KIND_VERSIONS).map(([kind, v]) => [`run.${kind}`, { ...v, label: `run.${kind} API` }])),
  format: { major: FORMAT_API_VERSION, minor: FORMAT_API_MINOR, label: 'format API' },
  block: { major: BLOCK_API_VERSION, minor: BLOCK_API_MINOR, label: 'block renderer API' },
  theme: { major: THEME_API_VERSION, minor: THEME_API_MINOR, label: 'theme format' },
  style: { major: STYLE_API_VERSION, minor: STYLE_API_MINOR, label: 'style tokens' },
  language: { major: LANGUAGE_API_VERSION, minor: LANGUAGE_API_MINOR, label: 'language pack format' },
  // What the device offers (0369): its services, as the app it runs in reports them.
  platform: { major: PLATFORM_API_VERSION, minor: PLATFORM_API_MINOR, label: 'platform API' },
};

const VERSION = /^(\d+)\.(\d+)$/;
const part = (name: string, what: string) => z.string({ error: `its "${name}" is the path of a file in its package` }).min(1, { error: `its "${name}" is the path of a file in its package` }).optional().describe(what);
const LANGUAGES = 'its "languages" are the paths of files in its package: ["./fr.json"]';
const LABEL = 'its "label" is its name for people, up to 60 characters';
const ID = `its id ("kuraa": { "id" }) is lower-case letters, digits and dashes: its publisher's, a dot, and its own (acme.cloud)`;

/** The manifest, as an author writes it. */
export const manifestSchema = z
  .looseObject({
    id: z.string({ error: ID }).regex(FEATURE_ID, { error: ID }).describe("Its id: its publisher's, a dot, and its own (acme.cloud)."),
    host: part('host', 'Its module for the host, relative to the package (./dist/host.js).'),
    client: part('client', 'Its module for the page, relative to the package (./dist/client.js).'),
    theme: part('theme', 'Its theme: a JSON file of the page’s colours and fonts, relative to the package. Data, never run.'),
    style: part('style', 'Its style: a CSS file, relative to the package. Shown only to those who choose it.'),
    languages: z.array(z.string({ error: LANGUAGES }).min(1, { error: LANGUAGES }), { error: LANGUAGES }).min(1, { error: LANGUAGES }).optional().describe('Its language packs: JSON files of messages, each a language (./fr.json).'),
    label: z.string({ error: LABEL }).max(60, { error: LABEL }).refine((s) => !!s.trim(), { error: LABEL }).optional().describe('What people call it, up to 60 characters.'),
    contracts: z.record(z.string(), z.unknown(), { error: 'its "contracts" are an object, each a version: { "feature": "2.0" }' }).optional().describe('The contracts it was written for, each as major.minor: { "feature": "4.3" }.'),
  }, { error: 'its "kuraa" field in package.json is not an object' })
  .refine((m) => m.host !== undefined || m.client !== undefined || m.theme !== undefined || m.style !== undefined || m.languages !== undefined, {
    error: 'it names nothing it brings: "host", "client", "theme", "style", "languages"',
  });

/** What is wrong with a manifest, in words for its author, or null. `packageName`: its package's (`@kuraa/…` may take an id of Kuraa's own). */
export function manifestProblem(m: unknown, packageName: string | null): string | null {
  const parsed = manifestSchema.safeParse(m);
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'its "kuraa" field in package.json is not a manifest';
  const v = parsed.data;
  if (publisherOf(v.id) === null && !packageName?.startsWith('@kuraa/')) return `its id "${v.id}" is one of Kuraa's own, with no publisher: one from elsewhere is its publisher's, a dot, and its own (acme.${v.id})`;
  for (const [name, version] of Object.entries(v.contracts ?? {})) {
    const c = CONTRACTS[name];
    if (!c) return `it was written for a contract this host does not have ("${name}"; it has ${Object.keys(CONTRACTS).join(', ')})`;
    const at = typeof version === 'string' ? VERSION.exec(version) : null;
    if (!at) return `its version of the ${c.label} is major.minor ("${String(version)}")`;
    if (Number(at[1]) !== c.major || Number(at[2]) > c.minor) {
      return `it was written for version ${version} of the ${c.label}; this host speaks version ${c.major}.${c.minor}${Number(at[1]) === c.major ? ': it needs a newer Kuraa' : ''}`;
    }
  }
  return null;
}

/**
 * The manifest as JSON Schema, for authors' editors: the schema's fields, and the contracts this host speaks (each a
 * major.minor). What it cannot say (an id of Kuraa's own, a version newer than this host's) the host still says.
 */
export function manifestJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(manifestSchema, { target: 'draft-2020-12', unrepresentable: 'any' }) as Record<string, unknown> & { properties: Record<string, Record<string, unknown>> };
  schema.properties.contracts = {
    ...schema.properties.contracts,
    propertyNames: { enum: Object.keys(CONTRACTS) },
    additionalProperties: { type: 'string', pattern: VERSION.source },
  };
  return {
    title: 'A Kuraa component’s manifest ("kuraa" in its package.json)',
    ...schema,
    anyOf: ['host', 'client', 'theme', 'style', 'languages'].map((k) => ({ required: [k] })),
  };
}
