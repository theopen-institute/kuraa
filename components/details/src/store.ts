// What the client half knows of the workspace's documents' details (0094):
// asked of the host half as it comes into use, and again when that says one
// changed; for the file tree's marks and the panel's suggestions.
import { shallowRef } from 'vue';
import { KURAA_DOCUMENTS, type FeatureSettings, type PageContext } from '@kuraa-writer/page-kit';
import type { Property } from '@kuraa-writer/sets/contract';
import type { DetailsFields } from './contract.js';
import { colourOf, DEFAULT_STATUSES, readColours, type Details } from './details.js';
import { DOCUMENTS } from './routes.js';
import { chosenNames, fieldNames, ownFields, reservedField } from './settings.js';
import { S } from './strings.js';

export const known = shallowRef<Record<string, Details>>({});
let asked = 0;

export async function load(ctx: PageContext): Promise<void> {
  const n = ++asked;
  try {
    const r = await ctx.route(DOCUMENTS);
    if (n !== asked) return;
    known.value = r.documents;
    ctx.files.marksChanged();
  } catch {
    // Off, or the host away: what was known stays.
  }
}

export function forget(): void {
  asked++;
  known.value = {};
}

/** A document's details as just set here, before the host has them. */
export function remember(ctx: PageContext, path: string, d: Details): void {
  known.value = { ...known.value, [path]: d };
  ctx.files.marksChanged();
}

/** What is given to several documents: a label or a status set (null: taken away), keywords added and taken away. */
export interface DetailsChange { label?: string | null; status?: string | null; add?: string[]; remove?: string[] }

/**
 * Details given to documents, open or not (1131, 1159), each with the rest of what it has, as the host has it now; how
 * many it changed. One that cannot be written stops the rest, and is said by the caller.
 */
export async function setAll(ctx: PageContext, paths: readonly string[], change: DetailsChange): Promise<number> {
  const { documents } = await ctx.route(DOCUMENTS);
  let changed = 0;
  for (const p of paths) {
    const had: Details = documents[p] ?? { synopsis: null, label: null, status: null, keywords: [] };
    const now: Details = {
      ...had,
      ...(change.label !== undefined && { label: change.label }),
      ...(change.status !== undefined && { status: change.status }),
      keywords: [...new Set([...had.keywords, ...(change.add ?? [])])].filter((k) => !change.remove?.includes(k)),
    };
    const fields = Object.fromEntries((['label', 'status', 'keywords'] as const).filter((k) => JSON.stringify(now[k]) !== JSON.stringify(had[k])).map((k) => [k, k === 'keywords' && !now.keywords.length ? null : now[k]]));
    if (!Object.keys(fields).length) continue;
    await ctx.service(KURAA_DOCUMENTS).setHeader(p, fields);
    remember(ctx, p, now);
    changed++;
  }
  return changed;
}

/** A keyword given to documents (1131), after those each has; how many had it not. */
export const giveKeyword = (ctx: PageContext, keyword: string, paths: readonly string[]): Promise<number> => setAll(ctx, paths, { add: [keyword] });

/** Values used in the workspace, most used first: for suggestions. */
export function used(pick: (d: Details) => (string | null)[]): string[] {
  const counts = new Map<string, number>();
  for (const d of Object.values(known.value)) for (const v of pick(d)) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([v]) => v);
}

/** The workspace's settings as they are now; none while they are not known yet. */
function settingsOf(ctx: PageContext): FeatureSettings {
  try {
    return ctx.status().settings ?? {};
  } catch {
    return {};
  }
}

/** The statuses offered: the workspace's, else a draft's usual stages. */
export function statusesOf(ctx: PageContext): string[] {
  const s = settingsOf(ctx).statuses;
  const list = Array.isArray(s) ? s.filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.trim()) : [];
  return list.length ? list : DEFAULT_STATUSES;
}

/** The colours the workspace chose for keywords (0210). */
export const keywordColours = (ctx: PageContext): Record<string, string> => readColours(settingsOf(ctx).keywordColours);

/** The colours the workspace chose for labels (1118). */
export const labelColours = (ctx: PageContext): Record<string, string> => readColours(settingsOf(ctx).labelColours);

/** What the label and the status are called here (1118): the workspace's names for them, else their own. */
export const namesOf = (ctx: PageContext): { label: string; status: string } => ({ label: S.label, status: S.status, ...chosenNames(settingsOf(ctx)) });

/** The workspace's own fields (0210), every document's. */
export const fieldsOf = (ctx: PageContext): Property[] => ownFields(settingsOf(ctx));

/** What other components ask of the details (1118): the fields' names, the statuses, the colours. */
export const detailsFields = (ctx: PageContext): DetailsFields => ({
  names: () => fieldNames(settingsOf(ctx)),
  statuses: () => statusesOf(ctx),
  labelColour: (label) => colourOf(label, labelColours(ctx)),
  keywordColour: (keyword) => colourOf(keyword, keywordColours(ctx)),
  own: () => fieldsOf(ctx),
  async add(fields) {
    const had = fieldsOf(ctx);
    const more = fields.filter((f) => !reservedField(f.key) && !had.some((h) => h.key === f.key));
    if (!more.length) return true;
    if (!ctx.status().mayChange) return false;
    const now = settingsOf(ctx);
    await ctx.settings.save({ ...now, fields: [...(Array.isArray(now.fields) ? now.fields : []), ...more] as FeatureSettings[string] });
    return true;
  },
});
