// An OpenDocument text's comments, kept as it is converted (1116), as a Word document's are (./comments.ts). pandoc
// passes over them, so they are taken out of the file's text before it reads it, and marked there where they are:
//
//   <office:annotation office:name="A">…</office:annotation>   ⟦c:N⟧, what it says kept apart, with its author and date
//   <office:annotation-end office:name="A"/>                   ⟦/c:N⟧; one without an end is on no words
//   loext:parent-name="A", loext:resolved="true"               a reply to A; resolved (LibreOffice's)
//
// What each says is put at the text's end, after a paragraph saying whose it is (⟦k:N⟧), for pandoc to read with the
// rest; there it is made the div a Word document's is, written as Markdown and taken out after (takeComments).
import type { ConvertedComment } from '@kuraa-writer/run-kit';
import { commentMarks } from '@kuraa-writer/run-kit';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

type Comment = Omit<ConvertedComment, 'body'>;
type Block = { t: string; c?: unknown };

const TEXT = 'content.xml';
/** The most the text may unpack to. */
const MOST = 64 * 1024 * 1024;
const COMMENT = /<office:annotation(?=[\s>])([^>]*)>([\s\S]*?)<\/office:annotation>/g;
const END = /<office:annotation-end\b([^>]*?)\/?>(?:<\/office:annotation-end>)?/g;

const unescape = (s: string) => s.replace(/&(amp|lt|gt|quot|apos);/g, (_, e: 'amp' | 'lt' | 'gt' | 'quot' | 'apos') => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[e]);
const attr = (attrs: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(attrs)?.[1] ?? null;
const said = (xml: string, name: string) => unescape(new RegExp(`<${name}\\b[^>]*>([^<]*)</${name}>`).exec(xml)?.[1] ?? '').trim() || null;

/** The file with its comments marked in its text, for pandoc to read, and the comments, without what they say yet; null where it has none, or is not one it reads. */
export function markOdtComments(bytes: Uint8Array): { bytes: Uint8Array; comments: Comment[] } | null {
  let xml: string;
  try {
    const part = unzipSync(bytes, { filter: (f) => f.name === TEXT && f.originalSize <= MOST })[TEXT];
    if (!part) return null;
    xml = strFromU8(part);
  } catch {
    return null;
  }
  if (!xml.includes('<office:annotation')) return null;
  // What was deleted, its changes tracked, is not in the text: nor are the comments on it.
  xml = xml.replace(/<text:tracked-changes\b[\s\S]*?<\/text:tracked-changes>/, (deleted) => deleted.replace(COMMENT, '').replace(END, ''));

  const ended = new Set([...xml.matchAll(END)].map((m) => attr(m[1]!, 'office:name')));
  const ids = new Map<string, string>();
  const parents = new Map<string, string>();
  const comments: Comment[] = [];
  const bodies: string[] = [];
  xml = xml.replace(COMMENT, (_, attrs: string, inner: string) => {
    const id = String(comments.length);
    const name = attr(attrs, 'office:name');
    const parent = attr(attrs, 'loext:parent-name');
    if (name) ids.set(name, id);
    if (parent) parents.set(id, parent);
    comments.push({ id, author: said(inner, 'dc:creator'), date: said(inner, 'dc:date'), ...(attr(attrs, 'loext:resolved') === 'true' ? { resolved: true } : {}) });
    bodies.push(`<text:p>⟦k:${id}⟧</text:p>${inner.replace(/<(dc:creator|dc:date|meta:creator-initials|meta:date-string)\b[^>]*?(?:\/>|>[^<]*<\/\1>)/g, '')}`);
    const { start, end } = commentMarks(id);
    return name && ended.has(name) ? start : start + end;
  });
  xml = xml.replace(END, (_, attrs: string) => {
    const id = ids.get(attr(attrs, 'office:name') ?? '');
    return id === undefined ? '' : commentMarks(id).end;
  });
  if (!comments.length) return null;
  const at = xml.lastIndexOf('</office:text>');
  if (at < 0) return null;
  const parts = unzipSync(bytes);
  parts[TEXT] = strToU8(xml.slice(0, at) + bodies.join('') + xml.slice(at));

  // A reply answers the comment its thread begins with; the thread is resolved as that one is.
  const first = (id: string): string => {
    const seen = new Set<string>();
    for (let up = parents.get(id); up !== undefined && ids.has(up) && !seen.has(id); up = parents.get(id)) {
      seen.add(id);
      id = ids.get(up)!;
    }
    return id;
  };
  return {
    bytes: zipSync(parts, { level: 1 }),
    comments: comments.map(({ resolved, ...c }) => (first(c.id) === c.id ? { ...c, ...(resolved ? { resolved } : {}) } : { ...c, replyTo: first(c.id) })),
  };
}

/** In pandoc's tree of the marked file, what each comment says made a div of its own at the end (`takeComments`). */
export function odtCommentDivs(doc: { blocks: Block[] }): void {
  const whose = (b: Block) => (b.t === 'Para' ? /^⟦k:(\d+)⟧$/.exec((b.c as Block[]).map((x) => (typeof x.c === 'string' ? x.c : '')).join(''))?.[1] : undefined);
  const from = doc.blocks.findIndex((b) => whose(b) !== undefined);
  if (from < 0) return;
  const divs: { id: string; blocks: Block[] }[] = [];
  for (const b of doc.blocks.splice(from)) {
    const id = whose(b);
    if (id !== undefined) divs.push({ id, blocks: [] });
    else divs.at(-1)!.blocks.push(b);
  }
  for (const { id, blocks } of divs) doc.blocks.push({ t: 'Div', c: [[`kuraa-comment-${id}`, ['kuraa-comment'], []], blocks] });
}
