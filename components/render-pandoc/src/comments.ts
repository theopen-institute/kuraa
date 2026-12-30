// A Word document's comments, kept as it is converted (0199). pandoc keeps them
// only reading with --track-changes=all, which keeps the changes Word tracks as
// well, so its document (pandoc's JSON) is made here what --track-changes=accept
// would have made, and each comment marked where it is:
//
//   [words]{.insertion}             its words (accepted)
//   [words]{.deletion}              nothing (accepted)
//   []{.paragraph-insertion}        nothing
//   []{.paragraph-deletion}         the paragraph joined to the next, its mark gone (accepted)
//   [text]{.comment-start …}        ⟦c:N⟧, its text kept apart, with its author and date
//   []{.comment-end …}              ⟦/c:N⟧
//
// Each comment's text is put at the document's end as a div of its own
// (`::: {#kuraa-comment-N .kuraa-comment}`), for pandoc to write as Markdown
// with the rest, and taken out of the Markdown after (takeComments).
//
// pandoc says nothing of Word's threads (which comment answers which, which are
// resolved): they are read from the file itself (threadsIn).
import type { ConvertedComment, WordThread } from '@kuraa-writer/run-kit';
import { commentMarks, readWordThreads, WORD_THREAD_PARTS } from '@kuraa-writer/run-kit';
import { unzipSync } from 'fflate';

type Node = { t: string; c?: unknown };
type Attr = [string, string[], [string, string][]];

/** Whether a .docx has comments: the part Word keeps them in (a zip's names are stored as they are). */
export function docxHasComments(bytes: Uint8Array): boolean {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).includes('word/comments.xml');
}

/** The most a part that says the comments' threads may unpack to. */
const MOST = 32 * 1024 * 1024;

/** The threads of a .docx's comments; none where it says none, or cannot be read so far (each is then on its own). */
export function threadsIn(bytes: Uint8Array): WordThread[] {
  const names: string[] = Object.values(WORD_THREAD_PARTS);
  try {
    return readWordThreads(unzipSync(bytes, { filter: (f) => names.includes(f.name) && f.originalSize <= MOST }));
  } catch {
    return [];
  }
}

const isNode = (v: unknown): v is Node => !!v && typeof v === 'object' && !Array.isArray(v) && typeof (v as Node).t === 'string';
const JOINABLE = new Set(['Para', 'Plain']);

/**
 * The document made as if its changes were accepted, its comments marked (see the top of this file); its comments,
 * without their text yet, each in the thread the file says it is in.
 */
export function keepComments(doc: { blocks: Node[] }, threads: readonly WordThread[] = []): Omit<ConvertedComment, 'body'>[] {
  const comments: (Omit<ConvertedComment, 'body'> & { inlines: unknown })[] = [];
  const byWordId = new Map<string, string>();
  /** Blocks that end where Word deleted the paragraph's mark: joined to the next. */
  const joinNext = new WeakSet<object>();
  let block: Node | null = null;

  const list = (items: unknown[]): unknown[] => {
    const out: unknown[] = [];
    for (const item of items) {
      if (!isNode(item)) {
        out.push(walk(item));
        continue;
      }
      if (item.t === 'Span') {
        const [attr, content] = item.c as [Attr, unknown[]];
        const classes = attr[1];
        const kv = new Map(attr[2]);
        if (classes.includes('insertion')) {
          out.push(...list(content));
          continue;
        }
        if (classes.includes('deletion') || classes.includes('paragraph-insertion')) continue;
        if (classes.includes('paragraph-deletion')) {
          if (block) joinNext.add(block);
          continue;
        }
        if (classes.includes('comment-start')) {
          const id = String(comments.length);
          byWordId.set(kv.get('comment-id') ?? kv.get('id') ?? id, id);
          comments.push({ id, author: kv.get('author')?.trim() || null, date: kv.get('date')?.trim() || null, inlines: list(content) });
          out.push({ t: 'Str', c: commentMarks(id).start });
          continue;
        }
        if (classes.includes('comment-end')) {
          const id = byWordId.get(kv.get('comment-id') ?? kv.get('id') ?? '');
          if (id !== undefined) out.push({ t: 'Str', c: commentMarks(id).end });
          // Where two end together, pandoc gives the second inside the first.
          out.push(...list(content));
          continue;
        }
      }
      const was = block;
      if (JOINABLE.has(item.t) || item.t === 'Header') block = item;
      out.push({ ...item, ...(item.c === undefined ? {} : { c: walk(item.c) }) });
      // The node made is a copy: what joins it follows it.
      if (block === item && joinNext.has(item)) joinNext.add(out.at(-1) as object);
      block = was;
    }
    // Paragraphs whose mark Word deleted, joined to the next one, as accepting the deletion does.
    for (let i = 0; i < out.length - 1; i++) {
      const a = out[i] as Node;
      const b = out[i + 1] as Node;
      if (isNode(a) && joinNext.has(a) && isNode(b) && JOINABLE.has(a.t) && JOINABLE.has(b.t)) {
        const joined = { t: a.t, c: [...(a.c as unknown[]), ...(b.c as unknown[])] };
        if (joinNext.has(b)) joinNext.add(joined);
        out.splice(i, 2, joined);
        i--;
      }
    }
    return out;
  };
  const walk = (v: unknown): unknown => (Array.isArray(v) ? list(v) : v);

  doc.blocks = list(doc.blocks) as Node[];
  // Each comment's text at the end, to be written as Markdown with the rest.
  for (const c of comments) doc.blocks.push({ t: 'Div', c: [[`kuraa-comment-${c.id}`, ['kuraa-comment'], []], [{ t: 'Para', c: c.inlines }]] });
  const replyTo = new Map<string, string>();
  const resolved = new Set<string>();
  for (const t of threads) {
    const [first, ...replies] = t.ids.map((x) => byWordId.get(x));
    // A comment the text does not have: what answers it is on its own.
    if (first === undefined) continue;
    if (t.resolved) resolved.add(first);
    for (const r of replies) if (r !== undefined) replyTo.set(r, first);
  }
  return comments.map(({ id, author, date }) => ({ id, author, date, ...(replyTo.has(id) ? { replyTo: replyTo.get(id)! } : {}), ...(resolved.has(id) ? { resolved: true } : {}) }));
}

/** The comments' text, taken out of the Markdown pandoc wrote (their divs at its end), and the Markdown without them. */
export function takeComments(markdown: string, comments: Omit<ConvertedComment, 'body'>[]): { markdown: string; comments: ConvertedComment[] } {
  const bodies = new Map<string, string>();
  const rest = markdown.replace(/^(:{3,})[ \t]*\{#kuraa-comment-(\d+)[ \t]+\.kuraa-comment\}[ \t]*\n([\s\S]*?)\n\1[ \t]*$\n?/gm, (_, _fence: string, id: string, body: string) => {
    bodies.set(id, body.trim());
    return '';
  });
  return { markdown: `${rest.replace(/\s+$/, '')}\n`, comments: comments.map((c) => ({ ...c, body: bodies.get(c.id) ?? '' })) };
}
