// The threads of a Word document's comments, as Word keeps them, for the renderers that read and write Word documents
// with pandoc, which knows none: it writes each reply as a comment of its own and marks none resolved. Word keeps a
// comment and its replies side by side in word/comments.xml, and says apart, in word/commentsExtended.xml, which
// answers which and which are done, by the id of each one's last paragraph:
//
//   <w:comment w:id="1" …><w:p w14:paraId="4B550001">…                            word/comments.xml
//   <w15:commentEx w15:paraId="4B550001" w15:paraIdParent="4B550000" w15:done="0"/>   word/commentsExtended.xml
//
// Both work on the file's parts, unzipped by the caller. A tag is read up to the next `<` or `>`, so that a file from
// anywhere, however made, is read in one pass.

/** The parts of a Word document its comments' threads are in. */
export const WORD_THREAD_PARTS = { comments: 'word/comments.xml', extended: 'word/commentsExtended.xml' } as const;

/**
 * A thread of a Word document: the ids Word knows its comments by (`w:id`), the comment first, then its replies; and
 * whether it is resolved.
 */
export interface WordThread {
  ids: string[];
  resolved: boolean;
}

const COMMENTS_OR_PARAGRAPHS = /<(w:comment|w:p)\b([^<>]*)/g;
const ENTRIES = /<w15:commentEx\b([^<>]*)/g;
/** An attribute's value in a tag's text. */
const attribute = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
const text = (part: Uint8Array | undefined) => (part ? new TextDecoder().decode(part) : null);

/**
 * The threads of the comments a Word document's parts hold, in the order Word keeps them. None where it says nothing of
 * them, or not as Word does: its comments are each on their own then. A reply to a reply is the thread's.
 */
export function readWordThreads(parts: { readonly [name: string]: Uint8Array }): WordThread[] {
  const comments = text(parts[WORD_THREAD_PARTS.comments]);
  const extended = text(parts[WORD_THREAD_PARTS.extended]);
  if (!comments || !extended) return [];
  const commentOf = new Map<string, string>();
  const ids = new Set<string>();
  let id: string | undefined;
  for (const [, tag, attributes] of comments.matchAll(COMMENTS_OR_PARAGRAPHS)) {
    if (tag === 'w:comment') {
      id = attribute(attributes!, 'w:id');
      if (id !== undefined) ids.add(id);
      continue;
    }
    const paragraph = attribute(attributes!, 'w14:paraId')?.toUpperCase();
    if (paragraph && id !== undefined) commentOf.set(paragraph, id);
  }
  const named = (tag: string, name: string) => commentOf.get(attribute(tag, name)?.toUpperCase() ?? '');
  const answers = new Map<string, string>();
  const done = new Set<string>();
  for (const [, tag] of extended.matchAll(ENTRIES)) {
    const one = named(tag!, 'w15:paraId');
    const other = named(tag!, 'w15:paraIdParent');
    if (one === undefined) continue;
    if (other !== undefined) answers.set(one, other);
    if (/^(1|true|on)$/.test(attribute(tag!, 'w15:done') ?? '')) done.add(one);
  }
  // The comment each thread begins with, found once for all on the way to it (one that answers itself begins its own).
  const first = new Map<string, string>();
  const threads = new Map<string, WordThread>();
  for (const one of ids) {
    const way = new Set<string>();
    let at = one;
    while (!first.has(at) && !way.has(at)) {
      way.add(at);
      at = answers.get(at) ?? at;
    }
    const begins = first.get(at) ?? at;
    for (const x of way) first.set(x, begins);
    const thread = threads.get(begins) ?? { ids: [begins], resolved: done.has(begins) };
    threads.set(begins, thread);
    if (one !== begins) thread.ids.push(one);
  }
  return [...threads.values()];
}

/** Each comment's last paragraph is given an id from here on: eight hexadecimal digits, below 0x80000000 as Word has them. */
const FIRST_PARAGRAPH = 0x4b550000;
const MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006';

/**
 * The threads of the comments pandoc wrote put into the document's parts, as Word keeps them; whether they were. Not,
 * and the parts as they were, where there is nothing to say (no reply, none resolved), or where they are not as pandoc
 * writes them (a comment not there, or there twice; threads already said).
 */
export function writeWordThreads(parts: { [name: string]: Uint8Array }, threads: readonly WordThread[]): boolean {
  if (!threads.some((t) => t.resolved || t.ids.length > 1)) return false;
  const TYPES = '[Content_Types].xml';
  const RELATIONSHIPS = 'word/_rels/document.xml.rels';
  const comments = text(parts[WORD_THREAD_PARTS.comments]);
  const types = text(parts[TYPES]);
  const relationships = text(parts[RELATIONSHIPS]);
  const root = comments ? /<w:comments\b[^<>]*/.exec(comments) : null;
  if (!comments || !root || /\s(?:xmlns:(?:mc|w14)|mc:Ignorable)=/.test(root[0])) return false;
  if (!types?.includes('</Types>') || !relationships?.includes('</Relationships>')) return false;
  if (parts[WORD_THREAD_PARTS.extended] || types.includes('/commentsExtended.xml') || relationships.includes('commentsExtended')) return false;

  // Each comment, and where its last paragraph's tag has its attributes.
  const lastParagraph = new Map<string, number>();
  let id: string | undefined;
  for (const m of comments.matchAll(COMMENTS_OR_PARAGRAPHS)) {
    if (m[1] === 'w:comment') {
      id = attribute(m[2]!, 'w:id');
      if (id === undefined || lastParagraph.has(id)) return false;
      lastParagraph.set(id, -1);
    } else if (id !== undefined) lastParagraph.set(id, m.index + '<w:p'.length);
  }
  const saidOf = new Map(threads.flatMap((t) => t.ids.map((x, i) => [x, { answers: i ? t.ids[0]! : null, resolved: t.resolved }] as const)));
  if ([...lastParagraph.values()].includes(-1) || [...saidOf.keys()].some((x) => !lastParagraph.has(x))) return false;
  const paragraphOf = new Map([...lastParagraph.keys()].map((x, i) => [x, (FIRST_PARAGRAPH + i).toString(16).toUpperCase()]));

  let written = '';
  let from = 0;
  const upTo = (at: number, put: string) => {
    written += comments.slice(from, at) + put;
    from = at;
  };
  upTo(root.index + '<w:comments'.length, ` xmlns:mc="${MC}" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" mc:Ignorable="w14"`);
  for (const [x, at] of lastParagraph) upTo(at, ` w14:paraId="${paragraphOf.get(x)!}"`);
  written += comments.slice(from);
  const entries = [...paragraphOf].map(([x, paragraph]) => {
    const said = saidOf.get(x);
    return `<w15:commentEx w15:paraId="${paragraph}"${said?.answers ? ` w15:paraIdParent="${paragraphOf.get(said.answers)!}"` : ''} w15:done="${said?.resolved ? 1 : 0}"/>`;
  });

  const bytes = (s: string) => new TextEncoder().encode(s);
  parts[WORD_THREAD_PARTS.comments] = bytes(written);
  parts[WORD_THREAD_PARTS.extended] = bytes(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w15:commentsEx xmlns:mc="${MC}" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" mc:Ignorable="w15">${entries.join('')}</w15:commentsEx>`);
  parts[TYPES] = bytes(types.replace('</Types>', `<Override PartName="/${WORD_THREAD_PARTS.extended}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.commentsExtended+xml" /></Types>`));
  parts[RELATIONSHIPS] = bytes(relationships.replace('</Relationships>', '<Relationship Type="http://schemas.microsoft.com/office/2011/relationships/commentsExtended" Id="rIdKuraaCommentThreads" Target="commentsExtended.xml" /></Relationships>'));
  return true;
}

/** When a comment was made (ISO 8601) as Word says it (`w:date`), to the second; null where it is no such time. */
export function wordDate(date: string | undefined): string | null {
  const at = Date.parse(date ?? '');
  const said = Number.isNaN(at) ? '' : new Date(at).toISOString().replace(/\.\d+Z$/, 'Z');
  return /^\d{4}-/.test(said) ? said : null;
}
