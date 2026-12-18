// Suggestions in the search field (0217): as a property's key is typed, the keys it may be (`sta` → `status:`), and
// after its colon, the values in use (`status:` → First draft, Final draft), periods for a date, yes or no for a
// checkbox, the workspace's folders for `in:` and its types for `type:`. While nothing is typed, what a search can be
// narrowed by. Each is the query with it taken and where the cursor goes, for the field's `set`.
//
// Pure functions over the query, where the cursor is, and what the host says the workspace has (GET properties).
import { BUILT_IN, builtIn, HEADER_PREFIX, HISTORY, PERIODS } from './keys.js';
import type { PropertyInfo, PropertyList } from './properties.js';
import { patternParts } from './patterns.js';
import { asTyped, tokens, unquoted } from './quotes.js';
import { S } from './strings.js';

export interface Suggestion {
  /** What it is shown as: a property by its name with a colon (Importance to Mateo:), or a value. */
  label: string;
  /** The key it puts in the field, where it is shown by another name (`importance-to-mateo`). */
  key?: string;
  /** A word about it: what a built-in is, in how many files a value is. */
  detail: string;
  /** The query with it taken, and where the cursor is then. */
  query: string;
  caret: number;
}

/** The most suggestions shown at once. */
export const MAX_SUGGESTIONS = 8;

/** The part of the query the cursor is in or at the end of (quotes.ts: a part in quotes whole); null where it is between parts. */
export function tokenAt(q: string, caret: number): { start: number; end: number; text: string } | null {
  return tokens(q).find((t) => t.start <= caret && caret <= t.end) ?? null;
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * What a property is called where it is shown, not typed: a built-in by Search's word for it (`created-by`: created by),
 * another component's by its key, a field by what its sets call it (`importance-to-mateo`: Importance to Mateo), else by
 * its key as written. `header.<key>`, a field named as a built-in, is shown as typed.
 */
export function nameOf(key: string, list: PropertyList | null): string {
  const named = builtIn(key);
  if (named) return S.builtInName[named] ?? named;
  if (!list || key.startsWith(HEADER_PREFIX)) return key;
  const k = key.toLowerCase();
  if (addedOf(list).some((a) => a.key === k)) return key;
  return list.fields.find((f) => f.key.toLowerCase() === k)?.name ?? key;
}

/** Whether what is typed begins a key, its name, or a word of its name (`mat`: Importance to Mateo). */
const begins = (want: string, key: string, name: string) => {
  const n = plain(name);
  return plain(key).startsWith(want) || n.startsWith(want) || n.split(/\s+/).some((w) => w.startsWith(want));
};

/** What other components add (0218), where the host says (one from before them says nothing). */
const addedOf = (list: PropertyList) => list.added ?? [];

/** A field's key as plain words, where its sets give it no name (`header.type`: Type, `in-process`: In process). */
const asWords = (key: string) => {
  const words = key.replace(/[-_.\s]+/g, ' ').trim();
  return words ? words[0]!.toUpperCase() + words.slice(1) : key;
};

/**
 * The built-ins, what other components add (0218) and the fields not named as either, as keys to offer: built-ins
 * first, then the added, then fields, most used first. `count`: in how many files have an added one. `plain` and
 * `about`: as Narrow by lists it (0900), a field by its name or its key in plain words, and no counts.
 */
function keys(list: PropertyList): { key: string; name: string; detail: string; plain: string; about: string; count?: number }[] {
  const added = addedOf(list);
  const named = new Set<string>([...BUILT_IN, ...added.map((a) => a.key)]);
  return [
    ...BUILT_IN.map((k) => ({ key: k, name: S.builtInName[k] ?? k, detail: S.builtIn[k] ?? '', plain: S.builtInName[k] ?? k, about: S.builtIn[k] ?? '' })),
    ...added.map((a) => ({ key: a.key, name: a.key, detail: a.count ? `${a.about} · ${S.files(a.count)}` : a.about, plain: a.key, about: a.about, count: a.count })),
    ...list.fields.map((f) => {
      const key = named.has(f.key.toLowerCase()) ? `${HEADER_PREFIX}${f.key}` : f.key;
      // A field named as a built-in: said to be the header's, beside the built-in of that name.
      return { key, name: key === f.key ? (f.name ?? key) : key, detail: S.files(f.count), plain: f.name ?? asWords(f.key), about: key === f.key ? '' : S.headerField };
    }),
  ];
}

/** A key as suggested: by its name, with the key it puts in the field where that differs. */
const shown = (k: { key: string; name: string }) => ({ label: `${k.name}:`, ...(k.name !== k.key ? { key: k.key } : {}) });

/** What can follow a key's colon: values with how many files have each, or words with what they mean. */
function valuesFor(key: string, list: PropertyList): { value: string; name?: string; detail: string }[] {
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
      return keys(list).map((k) => ({ value: k.key, ...(k.name !== k.key ? { name: k.name } : {}), detail: k.detail }));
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
 * to take; none in a pattern between slashes (0593), which is a regular expression, not keys.
 */
export function suggest(q: string, caret: number, list: PropertyList): Suggestion[] {
  if (patternParts(q).some((p) => p.start < caret && caret <= p.end)) return [];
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
      .filter((k) => begins(want, k.key, k.name) || (k.key.startsWith(HEADER_PREFIX) && plain(k.key.slice(HEADER_PREFIX.length)).startsWith(want)))
      .slice(0, MAX_SUGGESTIONS)
      .map((k) => ({ ...shown(k), detail: k.detail, ...take(`${minus}${k.key}:`, false) }));
  }
  const key = body.slice(0, colon);
  const known = builtIn(key) !== null || key.startsWith(HEADER_PREFIX) || [...addedOf(list), ...list.fields].some((f) => f.key.toLowerCase() === key.toLowerCase());
  if (!known) return [];
  const rest = body.slice(colon + 1);
  const op = /^(<=|>=|<|>)/.exec(rest)?.[1] ?? '';
  const partial = unquoted(rest.slice(op.length));
  const want = plain(partial);
  const values = valuesFor(key, list);
  // A value that begins with what is typed first (a property, `has:`, by its name too), then one that holds it.
  const first = (v: { value: string; name?: string }) => plain(v.value).startsWith(want) || (!!v.name && begins(want, v.value, v.name));
  const found = want ? [...values.filter(first), ...values.filter((v) => !first(v) && plain(v.value).includes(want))] : values;
  // What is typed is all there is: nothing to take.
  if (found.length === 1 && plain(found[0]!.value) === want) return [];
  return found
    .slice(0, MAX_SUGGESTIONS)
    .map((v) => ({ label: v.name ?? v.value, ...(v.name ? { key: v.value } : {}), detail: v.detail, ...take(`${minus}${key}:${op}${asTyped(v.value)}`, true) }));
}

/**
 * While nothing is typed: what a search can be narrowed by, each key taken with its colon (its values then suggested).
 * Each by its plain name and what it is, no counts (0900): in how many files a field is said nothing worth a line.
 */
export function narrowBy(list: PropertyList): Suggestion[] {
  return keys(list)
    // Of the history, when it last changed and who changed it; another component's property where some file has it.
    .filter((k) => (!(HISTORY as readonly string[]).includes(k.key) || k.key === 'modified' || k.key === 'by') && k.count !== 0)
    .map((k) => ({ ...shown({ key: k.key, name: k.plain }), detail: k.about, query: `${k.key}:`, caret: k.key.length + 1 }));
}
