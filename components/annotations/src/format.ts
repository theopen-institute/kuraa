// Annotations as files (docs/decisions/0082-annotations.md): what both halves of
// the annotations feature share. Each person's annotations on a document are a
// W3C AnnotationPage of their own, in a folder beside it:
//
//   interviews/p01.md.annotations/@<identity ID>.jsonld
//
//   {
//     "@context": "http://www.w3.org/ns/anno.jsonld",
//     "id": "@<identity ID>.jsonld",
//     "type": "AnnotationPage",
//     "items": [
//       {"body": …, "created": …, "creator": …, "id": "urn:uuid:…", "modified": …, "motivation": "commenting", "target": …, "type": "Annotation"}
//     ]
//   }
//
// One annotation to a line, sorted by id, keys in one order: every device writes
// the same bytes for the same annotations, and git shows one added as a line
// added. A passage is named by two selectors of the same text: its quote (with
// up to 32 characters before and after it) and its position, counted as the
// model counts, in Unicode code points of the file's text. The quote is the
// truth; the position says where to look first. Annotations of kinds this
// version does not know are kept, and written back as they were.
import type { Json } from '@kuraa-writer/feature-kit';
import type { FileArea } from '@kuraa-writer/format-kit';

/** The folder beside a document, and each person's file's extension. */
export const SUFFIX = '.annotations';
export const EXTENSION = '.jsonld';
export const CONTEXT = 'http://www.w3.org/ns/anno.jsonld';
/** How much of the text before and after a passage its quote keeps. */
const CONTEXT_CHARS = 32;

/** One annotation, as JSON-LD: kept whole, whatever it holds. */
export type Item = { [key: string]: Json };

export interface TextQuote {
  type: 'TextQuoteSelector';
  exact: string;
  prefix?: string;
  suffix?: string;
}
export interface TextPosition {
  type: 'TextPositionSelector';
  start: number;
  end: number;
}

/**
 * What an annotation is about: a passage (its quote, and its place in code points), an area of a picture (1152), the
 * document, or another annotation.
 */
export type About =
  | { kind: 'passage'; exact: string; prefix: string; suffix: string; start: number | null; end: number | null }
  | { kind: 'area'; area: FileArea }
  | { kind: 'document' }
  | { kind: 'annotation'; id: string };

const isObject = (v: unknown): v is { [key: string]: Json } => !!v && typeof v === 'object' && !Array.isArray(v);

/** The annotations in a file's text: what is not one is passed over; a file that is not JSON has none. */
export function readPage(text: string | null): Item[] {
  if (!text) return [];
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return [];
  }
  const items = isObject(v) ? v.items : null;
  if (!Array.isArray(items)) return [];
  return items.filter((i): i is Item => isObject(i) && typeof i.id === 'string' && i.id.length > 0);
}

/**
 * Whether a file's text is a page of annotations as it stands (or nothing at all). One that is
 * not (cut short, edited by hand, left with a conflict by another program) is not taken for an
 * empty one (0136): merged or written over so, every annotation in it would go, on every device.
 */
export function isPage(text: string | null): boolean {
  if (!text?.trim()) return true;
  try {
    const v: unknown = JSON.parse(text);
    return isObject(v) && Array.isArray(v.items);
  } catch {
    return false;
  }
}

/** JSON with keys in one order (the annotation's own first, the rest by name), nested objects by name. */
function canonical(v: Json, top = false): Json {
  if (Array.isArray(v)) return v.map((x) => canonical(x));
  if (!isObject(v)) return v;
  const first = top ? ['id', 'type', 'motivation', 'created', 'modified', 'creator', 'body', 'target'] : [];
  const keys = [...first.filter((k) => k in v), ...Object.keys(v).filter((k) => !first.includes(k)).sort()];
  return Object.fromEntries(keys.map((k) => [k, canonical(v[k]!)]));
}

/** A person's file's text for these annotations, or null for none (no file). */
export function writePage(items: Item[], person: string): string | null {
  if (!items.length) return null;
  const lines = [...items].sort((a, b) => (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0)).map((i) => `    ${JSON.stringify(canonical(i, true))}`);
  return `{\n  "@context": "${CONTEXT}",\n  "id": "@${person}${EXTENSION}",\n  "type": "AnnotationPage",\n  "items": [\n${lines.join(',\n')}\n  ]\n}\n`;
}

/** What an annotation sent back from an import carries (0415, step 3): the key of the workspace it was sent from. */
export const SENT_FROM = 'kuraa:sentFrom';

/**
 * A person's annotations on a document imported from another workspace, as they go back to the document there (0415,
 * step 3): their comments, replies and highlights, and what they resolved (codings stay: their codes are the workspace's
 * codebook's), each with its id, named as the document there, and marked as sent from `from`; those sent from it before
 * and gone from `mine` taken away; the rest of their file there as it was. Undefined: nothing to change, or a file that
 * is no page as it stands (0136), left as it is.
 */
export function sentBack(o: { person: string; mine: string | null; there: string | null; from: string; document: string }): string | null | undefined {
  if (!isPage(o.mine) || !isPage(o.there)) return undefined;
  const items = new Map(readPage(o.there).map((i) => [String(i.id), i]));
  const going = readPage(o.mine).filter((i) => ['comment', 'reply', 'highlight'].includes(kindOf(i)) || resolvingOf(i));
  const ids = new Set(going.map((i) => String(i.id)));
  for (const [id, i] of [...items]) if (i[SENT_FROM] === o.from && !ids.has(id)) items.delete(id);
  for (const i of going) {
    const about = aboutOf(i);
    // A reply names the annotation it is on; anything else, the document it is beside (the whole of it by its name
    // alone, a passage of it by an object that names it).
    const named = `../${o.document}`;
    const target = about?.kind === 'annotation' ? i.target! : isObject(i.target) ? { ...i.target, source: named, ...quotedOnly(i.target.selector) } : typeof i.target === 'string' ? named : i.target!;
    items.set(String(i.id), ownedBy({ ...i, target, [SENT_FROM]: o.from }, o.person));
  }
  // None left: no file.
  const text = items.size ? writePage([...items.values()], o.person) : null;
  return text === (o.there?.trim() ? o.there : null) ? undefined : text;
}

/**
 * A passage's selectors without its place: a TextPositionSelector counts in the copy's text (its header is not the
 * document's), so there the passage is found by its quote and what is around it. A selector of a place alone (a point)
 * is kept: there is nothing else to find it by.
 */
function quotedOnly(selector: Json | undefined): { selector?: Json[] } {
  const all = Array.isArray(selector) ? selector : selector === undefined ? [] : [selector];
  const quoted = all.filter((s) => !(isObject(s) && s.type === 'TextPositionSelector'));
  if (!quoted.length || quoted.length === all.length) return {};
  return { selector: quoted };
}

/** Whose page a file's text says it is (its id), if it says. */
function pageOwner(text: string): string | null {
  try {
    const id = (JSON.parse(text) as { id?: unknown }).id;
    return typeof id === 'string' ? (/^@([0-9a-f]{64})/.exec(id)?.[1] ?? null) : null;
  } catch {
    return null;
  }
}

/**
 * Merge two versions of a person's file made from the same base (their two
 * devices), by id: added on either side, kept; removed on one side and unchanged
 * on the other, removed; changed on both, the later `modified` (equal: the one
 * whose line sorts later); changed on one and removed on the other, kept as
 * changed. Never conflicts, and depends only on its arguments.
 */
export function mergePages(base: string, a: string, b: string): string {
  const key = (i: Item) => JSON.stringify(canonical(i, true));
  const byId = (text: string) => new Map(readPage(text).map((i) => [String(i.id), i]));
  const o = byId(base);
  const x = byId(a);
  const y = byId(b);
  const out: Item[] = [];
  for (const id of new Set([...x.keys(), ...y.keys(), ...o.keys()])) {
    const was = o.get(id);
    const ix = x.get(id);
    const iy = y.get(id);
    if (!ix && !iy) continue;
    if (!ix || !iy) {
      const kept = (ix ?? iy)!;
      if (was && key(was) === key(kept)) continue;
      out.push(kept);
      continue;
    }
    if (key(ix) === key(iy)) out.push(ix);
    else if (was && key(was) === key(ix)) out.push(iy);
    else if (was && key(was) === key(iy)) out.push(ix);
    else {
      const mx = String(ix.modified ?? '');
      const my = String(iy.modified ?? '');
      out.push(mx !== my ? (mx > my ? ix : iy) : key(ix) > key(iy) ? ix : iy);
    }
  }
  const person = pageOwner(a) ?? pageOwner(b) ?? pageOwner(base) ?? '';
  return writePage(out, person) ?? '';
}

/** A JavaScript offset in a text as the model counts places: Unicode code points. */
export function toCodePoints(text: string, offset: number): number {
  let n = 0;
  for (let i = 0; i < offset && i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0xdc00 || c > 0xdfff || i === 0 || text.charCodeAt(i - 1) < 0xd800 || text.charCodeAt(i - 1) > 0xdbff) n++;
  }
  return n;
}

/** A place counted in code points, as a JavaScript offset in a text. */
export function fromCodePoints(text: string, points: number): number {
  let i = 0;
  for (let n = 0; n < points && i < text.length; n++) {
    const c = text.charCodeAt(i);
    i += c >= 0xd800 && c <= 0xdbff && i + 1 < text.length ? 2 : 1;
  }
  return i;
}

/** The selectors naming a passage of a text (JavaScript offsets): its quote with what is around it, and its place in code points. */
export function selectorsFor(text: string, from: number, to: number): Json[] {
  return [
    { type: 'TextQuoteSelector', exact: text.slice(from, to), prefix: text.slice(Math.max(0, from - CONTEXT_CHARS), from), suffix: text.slice(to, to + CONTEXT_CHARS) },
    { type: 'TextPositionSelector', start: toCodePoints(text, from), end: toCodePoints(text, to) },
  ];
}

const MEDIA_FRAGMENTS = 'http://www.w3.org/TR/media-frags/';

/**
 * An area of a picture as an annotation names it (1152): a W3C media fragment, in hundredths of its width and height, so
 * that it is the same place in the picture at any size. A spot has no width and no height.
 * @since annotations.kinds 1.4
 */
export function areaSelector(a: FileArea): { [key: string]: Json } {
  const percent = (n: number) => String(Number((n * 100).toFixed(3)));
  return { type: 'FragmentSelector', conformsTo: MEDIA_FRAGMENTS, value: `xywh=percent:${[a.x, a.y, a.w, a.h].map(percent).join(',')}` };
}

/** The area a media fragment names; null where it names none, or one that is not in the picture. */
function areaIn(value: unknown): FileArea | null {
  const m = typeof value === 'string' ? /^xywh=percent:([\d.]+),([\d.]+),([\d.]+),([\d.]+)$/.exec(value) : null;
  const [x, y, w, h] = m ? m.slice(1).map((n) => Number(n) / 100) : [];
  return x !== undefined && [x, y, w, h].every((n) => n! >= 0 && n! <= 1) ? { x, y: y!, w: w!, h: h! } : null;
}

/** What an annotation is about, from its target (`doc`: the document's name as the file writes it, relative or not). */
export function aboutOf(item: Item): About | null {
  const t = item.target;
  if (typeof t === 'string') return t.startsWith('urn:') ? { kind: 'annotation', id: t } : { kind: 'document' };
  if (!isObject(t)) return null;
  const selectors = Array.isArray(t.selector) ? t.selector : isObject(t.selector) ? [t.selector] : [];
  const quote = selectors.find((s) => isObject(s) && s.type === 'TextQuoteSelector') as TextQuote | undefined;
  const place = selectors.find((s) => isObject(s) && s.type === 'TextPositionSelector') as TextPosition | undefined;
  const part = quote ? undefined : selectors.find((s) => isObject(s) && s.type === 'FragmentSelector' && s.conformsTo === MEDIA_FRAGMENTS);
  const area = areaIn(isObject(part) ? part.value : null);
  if (area) return { kind: 'area', area };
  if (!quote || typeof quote.exact !== 'string') return typeof t.source === 'string' && t.source.startsWith('urn:') ? { kind: 'annotation', id: t.source } : { kind: 'document' };
  const num = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);
  return { kind: 'passage', exact: quote.exact, prefix: typeof quote.prefix === 'string' ? quote.prefix : '', suffix: typeof quote.suffix === 'string' ? quote.suffix : '', start: num(place?.start), end: num(place?.end) };
}

/** How much of `a`'s end and `b`'s start agree, from where they meet. */
const agreeBackwards = (a: string, b: string) => {
  let n = 0;
  while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
  return n;
};
const agreeForwards = (a: string, b: string) => {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
};

/**
 * Where a passage is in a text now (JavaScript offsets): at its place if its
 * quote is still there; else, of the places its quote is, the one whose text
 * around it agrees most with what was around it, then the nearest; null if its
 * quote is nowhere (it is no longer found).
 */
export function findPassage(text: string, p: Extract<About, { kind: 'passage' }>): { from: number; to: number } | null {
  if (!p.exact) return findPoint(text, p);
  const at = p.start === null ? null : fromCodePoints(text, p.start);
  if (at !== null && text.startsWith(p.exact, at)) return { from: at, to: at + p.exact.length };
  let best: { from: number; score: number; distance: number } | null = null;
  for (let i = text.indexOf(p.exact); i >= 0; i = text.indexOf(p.exact, i + 1)) {
    const score = agreeBackwards(text.slice(Math.max(0, i - p.prefix.length), i), p.prefix) + agreeForwards(text.slice(i + p.exact.length, i + p.exact.length + p.suffix.length), p.suffix);
    const distance = at === null ? 0 : Math.abs(i - at);
    if (!best || score > best.score || (score === best.score && distance < best.distance)) best = { from: i, score, distance };
  }
  return best ? { from: best.from, to: best.from + p.exact.length } : null;
}

/** How much of what was around a passage is around it where it is in a text now; -1 where it is not found there. */
function agreement(text: string, p: Extract<About, { kind: 'passage' }>): number {
  const at = findPassage(text, p);
  return at ? pointScore(text.slice(0, at.from) + text.slice(at.to), at.from, p) : -1;
}

/**
 * A document split (1159): a person's annotations (`mine`) that go with the text taken from it. Those on a passage found
 * in the new document (`there`, its text) better than in the one split (`here`); and a reply, or what is said of a
 * comment's thread, with the annotation it is of, whoever's (`others`: everyone else's on the one split; `gone`: those
 * on the new document already). Where a passage is as well in both, its annotation stays.
 */
export function takenWith(o: { mine: readonly Item[]; others: readonly Item[]; gone: readonly Item[]; here: string; there: string }): string[] {
  const all = [...o.mine, ...o.others];
  const taken = new Set([...o.gone].map((i) => String(i.id)));
  const about = new Map(all.map((i) => [String(i.id), aboutOf(i)]));
  for (const [id, a] of about) {
    if (a?.kind !== 'passage') continue;
    const there = agreement(o.there, a);
    if (there >= 0 && there > agreement(o.here, a)) taken.add(id);
  }
  // A reply to a reply: as deep as they go.
  for (let n = -1; n !== taken.size;) {
    n = taken.size;
    for (const [id, a] of about) if (a?.kind === 'annotation' && taken.has(a.id)) taken.add(id);
  }
  return o.mine.map((i) => String(i.id)).filter((id) => taken.has(id));
}

/** Whether a passage's annotation moved to a split's new document (`there`) has its text in the one split again (`here`), as well as there: put back. */
export function putBack(item: Item, here: string, there: string): boolean {
  const a = aboutOf(item);
  const now = a?.kind === 'passage' ? agreement(here, a) : -1;
  return now >= 0 && a?.kind === 'passage' && now >= agreement(there, a);
}

/**
 * A point in a text, not a passage (`exact` empty: a TextPositionSelector with
 * its start at its end, which the W3C model allows, though it says nothing of
 * it): a code put between two characters (#, typed at the caret).
 */
export const isPoint = (about: About | null): boolean => about?.kind === 'passage' && about.exact === '';

/** How much of a point's text before and after it is still around a place. */
const pointScore = (text: string, at: number, p: { prefix: string; suffix: string }) =>
  agreeBackwards(text.slice(Math.max(0, at - p.prefix.length), at), p.prefix) + agreeForwards(text.slice(at, at + p.suffix.length), p.suffix);

/**
 * Where a point is in a text now: at its place if what was around it is still
 * there; else where most of what was before and after it is, then the nearest;
 * null where neither is found (it is no longer found). Looked for where the
 * last few characters before it, or the first few after it, are.
 */
function findPoint(text: string, p: Extract<About, { kind: 'passage' }>): { from: number; to: number } | null {
  const at = p.start === null ? null : fromCodePoints(text, p.start);
  const whole = p.prefix.length + p.suffix.length;
  if (!whole) return at !== null && at <= text.length ? { from: at, to: at } : null;
  if (at !== null && at <= text.length && pointScore(text, at, p) === whole) return { from: at, to: at };
  const candidates = new Set<number>();
  const before = p.prefix.slice(-12);
  const after = p.suffix.slice(0, 12);
  if (before) for (let i = text.indexOf(before); i >= 0; i = text.indexOf(before, i + 1)) candidates.add(i + before.length);
  if (after) for (let i = text.indexOf(after); i >= 0; i = text.indexOf(after, i + 1)) candidates.add(i);
  let best: { at: number; score: number; distance: number } | null = null;
  for (const c of candidates) {
    const score = pointScore(text, c, p);
    const distance = at === null ? 0 : Math.abs(c - at);
    if (!best || score > best.score || (score === best.score && distance < best.distance)) best = { at: c, score, distance };
  }
  // Found only where what is around it is mostly still there: a few letters that happen to agree are not it.
  return best && best.score >= Math.min(whole, Math.max(8, Math.ceil(whole / 2))) ? { from: best.at, to: best.at } : null;
}

/** An annotation's kind, from its motivation: a comment, a reply, a coding, a highlight (0181: kept from a device), or one this version does not show. */
export function kindOf(item: Item): 'comment' | 'reply' | 'coding' | 'highlight' | 'other' {
  return item.motivation === 'commenting' ? 'comment' : item.motivation === 'replying' ? 'reply' : item.motivation === 'classifying' ? 'coding' : item.motivation === 'highlighting' ? 'highlight' : 'other';
}

/**
 * An annotation's drawing (0181, step 3: ink kept from a device): a body that is an SVG image held in the annotation
 * itself, as a `data:` address, to show as an image (which runs nothing); null where it has none.
 */
export function imageOf(item: Item): string | null {
  const bodies = Array.isArray(item.body) ? item.body : [item.body];
  for (const b of bodies) {
    if (isObject(b) && b.type === 'Image' && typeof b.id === 'string' && /^data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+$/.test(b.id)) return b.id;
  }
  return null;
}

/**
 * What an annotation says, as shown: its text; for one with none made on a device (0181: a highlight kept, or ink:
 * made with a pen, not written), where it was made.
 */
export function shownText(item: Item): string {
  const text = textOf(item);
  if (text) return text;
  const g = item.generator;
  const from = isObject(g) && typeof g.name === 'string' && g.name ? g.name : null;
  if (item.motivation === 'highlighting') return from ? `Highlighted on ${from}` : 'Highlighted';
  if (imageOf(item)) return from ? `Written on ${from}` : 'Written by hand';
  return text;
}

/**
 * The class an inline comment's target carries (docs/decisions/0133-inline-comments.md): a comment whose
 * thread is shown in the text, after its passage's block, rather than from a bubble in the margin. A comment
 * still (`commenting`): the W3C model's `styleClass`, which says how its target is to be shown, marks it,
 * so other tools, and versions that do not know it, read it as the comment it is, replies and all.
 */
export const INLINE_CLASS = 'inline-comment';

/** Whether a comment is an inline one: its thread shown in the text. */
export function isInline(item: Item): boolean {
  if (item.motivation !== 'commenting' || !isObject(item.target)) return false;
  const c = item.target.styleClass;
  return c === INLINE_CLASS || (Array.isArray(c) && c.includes(INLINE_CLASS));
}

/**
 * What an annotation says of a comment's thread: resolved (folded away for everyone, and kept), or reopened; null where
 * it says neither. It is its maker's own, on the comment as a reply is, so whoever may comment may say it, in their own
 * file. `moderating` is the W3C model's motivation, its text which of the two.
 * @since annotations.kinds 1.2
 */
export function resolvingOf(item: Item): { id: string; resolved: boolean } | null {
  if (item.motivation !== 'moderating') return null;
  const about = aboutOf(item);
  const says = textOf(item);
  return about?.kind === 'annotation' && (says === 'resolved' || says === 'reopened') ? { id: about.id, resolved: says === 'resolved' } : null;
}

/**
 * The comments (their ids) whose threads are resolved, from everyone's annotations: those whose last word is that they
 * are, so a reply made since opens one again, and two people resolving one at once is one resolved.
 * @since annotations.kinds 1.2
 */
export function resolvedIn(items: Iterable<Item>): Set<string> {
  const last = new Map<string, { at: string; resolved: boolean }>();
  for (const item of items) {
    const about = item.motivation === 'replying' || resolvingOf(item) ? aboutOf(item) : null;
    if (about?.kind !== 'annotation') continue;
    // Said at the same moment: the same one last on every device.
    const at = `${String(item.created ?? '')} ${String(item.id)}`;
    if (at > (last.get(about.id)?.at ?? '')) last.set(about.id, { at, resolved: !!resolvingOf(item)?.resolved });
  }
  return new Set([...last].flatMap(([id, l]) => (l.resolved ? [id] : [])));
}

/** The code a coding names (its body's source, purpose classifying); null if it names none. */
export function codeOf(item: Item): string | null {
  const bodies = Array.isArray(item.body) ? item.body : [item.body];
  for (const b of bodies) if (isObject(b) && typeof b.source === 'string' && (b.purpose === undefined || b.purpose === 'classifying')) return b.source;
  return null;
}

/** What an annotation says: its textual body's text. */
export function textOf(item: Item): string {
  const bodies = Array.isArray(item.body) ? item.body : [item.body];
  for (const b of bodies) if (isObject(b) && typeof b.value === 'string') return b.value;
  return '';
}

/**
 * The name an annotation gives its maker (`creator.name`): what the writer's app filled in, freely, so no proof of
 * who made it. Shown only as authorOf says (0136).
 */
export function creatorOf(item: Item): string {
  const c = item.creator;
  return isObject(c) && typeof c.name === 'string' ? c.name : '';
}

/**
 * Who made an annotation, as shown (0136): the person whose own file it is in (`owner`, from the file's name,
 * `@<identity ID>`, which only they may change: every device's gate refuses anyone else's change to it), by the name
 * the workspace knows them by (`known`). The name written inside proves nothing (Bo may write, in his own file, a
 * comment that names Ada): it is shown only where nobody by the owner's ID is known (a workspace copied by hand from
 * someone else's, a person since taken out of it), as the best there is, and is '' where it names nobody either.
 * `named`: the name inside, where it is another than the one shown (to say so, quietly); else null.
 */
export function authorOf(item: Item, owner: string | null, known: (person: string) => string | null | undefined): { name: string; named: string | null } {
  const inside = creatorOf(item).trim();
  const name = (owner ? known(owner) : null)?.trim();
  if (!name) return { name: inside, named: null };
  return { name, named: inside && inside !== name ? inside : null };
}

/**
 * An annotation as this app writes it into a person's own file (0136): its creator that person, by their identity,
 * whatever the room was given (a room's map is changed only from its person's devices, so this changes nothing but
 * what another program put there). A creator that is no person of Kuraa's (another tool's, or none) is left as it
 * was, as everything this version does not know is kept; the name and colour stay as the writer's app gave them.
 */
export function ownedBy(item: Item, person: string): Item {
  const c = item.creator;
  const id = `urn:kuraa:person:${person}`;
  if (!isObject(c) || typeof c.id !== 'string' || !c.id.startsWith('urn:kuraa:person:') || c.id === id) return item;
  return { ...item, creator: { ...c, id } };
}

/** Its maker's colour as it was when they made it (their cursor's, 0129), as #rrggbb; null where none was kept. */
export function creatorColourOf(item: Item): string | null {
  const c = item.creator;
  return isObject(c) && typeof c.color === 'string' && /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : null;
}

/** What one change to a person's file did, in a few words: "2 comments added, 1 reply removed". */
export function describePages(before: string | null, after: string | null): string | null {
  const was = new Map(readPage(before).map((i) => [String(i.id), i]));
  const now = new Map(readPage(after).map((i) => [String(i.id), i]));
  const count = { comment: [0, 0, 0], reply: [0, 0, 0], coding: [0, 0, 0], highlight: [0, 0, 0], other: [0, 0, 0] } as Record<'comment' | 'reply' | 'coding' | 'highlight' | 'other', number[]>;
  const said = { resolved: 0, reopened: 0 };
  for (const [id, i] of now) {
    const w = was.get(id);
    const r = resolvingOf(i);
    if (r) {
      if (!w) said[r.resolved ? 'resolved' : 'reopened']++;
    } else if (!w) count[kindOf(i)]![0]!++;
    else if (JSON.stringify(canonical(w, true)) !== JSON.stringify(canonical(i, true))) count[kindOf(i)]![2]!++;
  }
  for (const [id, i] of was) if (!now.has(id) && !resolvingOf(i)) count[kindOf(i)]![1]!++;
  const words = { comment: ['comment', 'comments'], reply: ['reply', 'replies'], coding: ['coding', 'codings'], highlight: ['highlight', 'highlights'], other: ['annotation', 'annotations'] } as const;
  const parts: string[] = [];
  for (const k of ['coding', 'comment', 'highlight', 'reply', 'other'] as const) {
    const [added, removed, changed] = count[k];
    const say = (n: number, what: string) => n && parts.push(`${n} ${words[k][n === 1 ? 0 : 1]} ${what}`);
    say(added!, 'added');
    say(changed!, 'changed');
    say(removed!, 'removed');
  }
  for (const what of ['resolved', 'reopened'] as const) if (said[what]) parts.push(`${said[what]} ${words.comment[said[what] === 1 ? 0 : 1]} ${what}`);
  return parts.length ? parts.join(', ') : null;
}
