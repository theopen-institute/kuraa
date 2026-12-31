// What the workspace's settings for Document details say (0210, 1118), read leniently, on the host and on the page alike:
// what its fields are called, and its own fields. Pure functions over the settings as they are kept.
import type { FeatureSettings } from '@kuraa-writer/feature-kit';
import { readProperty, type Property } from '@kuraa-writer/sets/contract';

/** The details' own fields the workspace may call something else (`names`), their keys in the header as they are. */
export const RENAMED = ['label', 'status'] as const;

/** Header fields a workspace's field cannot be: the details' own, and those the core and other components keep (any `kuraa-` one, 0207). */
const RESERVED = new Set(['title', 'synopsis', 'label', 'status', 'keywords', 'target-words', 'document-id']);
export const reservedField = (key: string): boolean => RESERVED.has(key) || key.startsWith('kuraa-') || key.startsWith('file.');

/** The workspace's own fields (0210), every document's: kept as a set's properties are (0142). */
export function ownFields(settings: FeatureSettings): Property[] {
  const v = settings.fields;
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  return v.map(readProperty).filter((p): p is Property => !!p && !reservedField(p.key) && !seen.has(p.key) && !!seen.add(p.key));
}

/** What the workspace calls `label` and `status` (`names`): only those it calls something of its own. */
export function chosenNames(settings: FeatureSettings): { label?: string; status?: string } {
  const v = settings.names;
  const names = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  return Object.fromEntries(RENAMED.map((k) => [k, names[k]]).filter((x): x is [string, string] => typeof x[1] === 'string' && !!x[1].trim()).map(([k, n]) => [k, n.trim()]));
}

/** What header fields are called here, by their keys: the workspace's own, and those of the details' it renamed. */
export const fieldNames = (settings: FeatureSettings): { [key: string]: string } => ({
  ...Object.fromEntries(ownFields(settings).map((p) => [p.key, p.name])),
  ...chosenNames(settings),
});
