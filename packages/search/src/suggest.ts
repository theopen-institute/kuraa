// Suggestions in the search field (0217): as a property's key is typed, the keys it may be (`sta` → `status:`), and
// after its colon, the values in use (`status:` → First draft, Final draft), periods for a date, yes or no for a
// checkbox, the workspace's folders for `in:` and its types for `type:`. While nothing is typed, what a search can be
// narrowed by. Each is the query with it taken and where the cursor goes, for the field's `set`.
//
// Pure functions over the query, where the cursor is, and what the host says the workspace has (GET properties).
import { BUILT_IN, builtIn, HEADER_PREFIX, HISTORY, PERIODS } from './keys.js';
import type { PropertyInfo, PropertyList } from './properties.js';
import { S } from './strings.js';

export interface Suggestion {
  /** What it is shown as: a key with its colon, or a value. */
  label: string;
  /** A word about it: what a built-in is, in how many files a value is. */
  detail: string;
  /** The query with it taken, and where the cursor is then. */
  query: string;
  caret: number;
}

/** The most suggestions shown at once. */
export const MAX_SUGGESTIONS = 8;

/** The query's parts between spaces, a part in quotes whole (closed or still being typed). */
const TOKEN = /(?:[^\s"“„«]+|"[^"]*"?|“[^”]*”?|„[^“”]*[“”]?|«[^»]*»?)+/g;

/** The part of the query the cursor is in or at the end of; null where it is between parts. */
export function tokenAt(q: string, caret: number): { start: number; end: number; text: string } | null {
  for (const m of q.matchAll(TOKEN)) {
    const start = m.index;
    const end = start + m[0].length;
    if (start <= caret && caret <= end) return { start, end, text: m[0] };
  }
  return null;
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** A value as typed after a key: in quotes where it has a space or a quote. */
const typed = (v: string) => (/[\s"“”„«»]/.test(v) ? `"${v.replace(/"/g, '')}"` : v);

/** What other components add (0218), where the host says (one from before them says nothing). */
const addedOf = (list: PropertyList) => list.added ?? [];

/**
 * The built-ins, what other components add (0218) and the fields not named as either, as keys to offer: built-ins
 * first, then the added, then fields, most used first. `count`: in how many files have an added one.
 */
function keys(list: PropertyList): { key: string; detail: string; count?: number }[] {
  const added = addedOf(list);
  const named = new Set<string>([...BUILT_IN, ...added.map((a) => a.key)]);
  return [
    ...BUILT_IN.map((k) => ({ key: k, detail: S.builtIn[k] ?? '' })),
    ...added.map((a) => ({ key: a.key, detail: a.count ? `${a.about} · ${S.files(a.count)}` : a.about, count: a.count })),
    ...list.fields.map((f) => ({ key: named.has(f.key.toLowerCase()) ? `${HEADER_PREFIX}${f.key}` : f.key, detail: S.files(f.count) })),
  ];
}

/** What can follow a key's colon: values with how many files have each, or words with what they mean. */
function valuesFor(key: string, list: PropertyList): { value: string; detail: string }[] {
  const named = builtIn(key);
  const field = (k: string): PropertyInfo | undefined => list.fields.find((f) => f.key.toLowerCase() === k.toLowerCase());
  const counted = (vs: readonly { value: string; count: number }[]) => vs.map((v) => ({ value: v.value, detail: v.count ? S.files(v.count) : '' }));
  const dates = () => PERIODS.map((p) => ({ value: p, detail: S.period[p] ?? '' }));
  switch (named) {
    case 'tag': {
      const all = new Map<string, { value: string; count: number }>();
      for (const k of ['keywords', 'tags']) {
        for (const v of field(k)?.values ?? []) {
          const had = all.get(plain(v.value));
          if (had) had.count += v.count;
          else all.set(plain(v.value), { ...v });
        }
      }
      return counted([...all.values()].sort((a, b) => b.count - a.count));
    }
    case 'in':
      return list.folders.map((f) => ({ value: f, detail: '' }));
    case 'type':
      return list.types.map((t) => ({ value: t.id, detail: `${t.label} · ${S.files(t.count)}` }));
    case 'has':
      return keys(list).map((k) => ({ value: k.key, detail: k.detail }));
    case 'created':
    case 'modified':
      return dates();
    case null:
      break;
    default:
      // words, title, and who: typed, not chosen.
      return [];
  }
  // Another component's (0218), before a field of the same name (reached as header.<key>).
  const f = (!key.startsWith(HEADER_PREFIX) && addedOf(list).find((a) => a.key === key.toLowerCase())) || field(key.startsWith(HEADER_PREFIX) ? key.slice(HEADER_PREFIX.length) : key);
  if (!f) return [];
  if (f.kind === 'date') return dates();
  if (f.kind === 'checkbox') return [{ value: 'yes', detail: S.checked }, { value: 'no', detail: S.unchecked }];
  return counted(f.values);
}

/**
 * Suggestions for what is typed where the cursor is: keys as one is typed (two letters at least, or one after `-`),
 * values after a key's colon. None where the part is not a key or a condition, or where what is typed is all there is
 * to take.
 */
export function suggest(q: string, caret: number, list: PropertyList): Suggestion[] {
  const t = tokenAt(q, caret);
  if (!t) return [];
  const minus = t.text.startsWith('-') ? '-' : '';
  const body = t.text.slice(minus.length);
  const take = (text: string, space: boolean): Pick<Suggestion, 'query' | 'caret'> => {
    const after = q.slice(t.end);
    const gap = space && !/^\s/.test(after) ? ' ' : '';
    return { query: q.slice(0, t.start) + text + gap + after, caret: t.start + text.length + (space ? 1 : 0) };
  };
  const colon = body.indexOf(':');
  if (colon < 0) {
    if (body.length < (minus ? 1 : 2)) return [];
    const want = plain(body);
    return keys(list)
      .filter((k) => plain(k.key).startsWith(want) || (k.key.startsWith(HEADER_PREFIX) && plain(k.key.slice(HEADER_PREFIX.length)).startsWith(want)))
      .slice(0, MAX_SUGGESTIONS)
      .map((k) => ({ label: `${k.key}:`, detail: k.detail, ...take(`${minus}${k.key}:`, false) }));
  }
  const key = body.slice(0, colon);
  const known = builtIn(key) !== null || key.startsWith(HEADER_PREFIX) || [...addedOf(list), ...list.fields].some((f) => f.key.toLowerCase() === key.toLowerCase());
  if (!known) return [];
  const rest = body.slice(colon + 1);
  const op = /^(<=|>=|<|>)/.exec(rest)?.[1] ?? '';
  const partial = rest.slice(op.length).replace(/^["“„«]|["”“»]$/g, '');
  const want = plain(partial);
  const values = valuesFor(key, list);
  const found = want ? [...values.filter((v) => plain(v.value).startsWith(want)), ...values.filter((v) => !plain(v.value).startsWith(want) && plain(v.value).includes(want))] : values;
  // What is typed is all there is: nothing to take.
  if (found.length === 1 && plain(found[0]!.value) === want) return [];
  return found.slice(0, MAX_SUGGESTIONS).map((v) => ({ label: v.value, detail: v.detail, ...take(`${minus}${key}:${op}${typed(v.value)}`, true) }));
}

/** While nothing is typed: what a search can be narrowed by, each key taken with its colon (its values then suggested). */
export function narrowBy(list: PropertyList): Suggestion[] {
  return keys(list)
    // Of the history, when it last changed and who changed it; another component's property where some file has it.
    .filter((k) => (!(HISTORY as readonly string[]).includes(k.key) || k.key === 'modified' || k.key === 'by') && k.count !== 0)
    .map((k) => ({ label: `${k.key}:`, detail: k.detail, query: `${k.key}:`, caret: k.key.length + 1 }));
}
