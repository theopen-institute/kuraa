// An Obsidian vault planned as a folder (0197): its folders as they are
// (folders first, then notes and files, each by name, as Obsidian lists them);
// each note a document titled by its name (or its `title` property), keeping
// its properties in its header and given a permanent id (0182), its text made
// pandoc's (./markdown.ts); a file a note shows or links to among that note's
// own files (0109), copied to each note that does; every other file where it
// was. No conversion by pandoc is needed: a note is Markdown already.
import { parse } from 'yaml';
import { DOCUMENT_ID_FIELD, formerFieldName, newDocumentId, slugify } from '@kuraa-writer/feature-kit/workspace';
import type { Planned, PlannedFolder, PlanInput, PlanResult } from '@kuraa-writer/import/contract';
import { blockHeadings, convertNote, type Named } from './markdown.js';
import { IMAGE, Vault, baseName, dirName, extName, isHidden, isNote, stemOf } from './vault.js';
import { S } from './strings.js';

const HEADER = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;

/** A note's properties (its YAML header) and its text; `bad` where the header could not be read. */
export function splitProperties(text: string): { fields: Record<string, unknown>; body: string; bad: boolean } {
  const m = HEADER.exec(text);
  if (!m) return { fields: {}, body: text, bad: false };
  try {
    const v = parse(m[1]!) as unknown;
    if (v === null || v === undefined) return { fields: {}, body: text.slice(m[0].length), bad: false };
    if (typeof v !== 'object' || Array.isArray(v)) throw new Error('not a map');
    return { fields: v as Record<string, unknown>, body: text.slice(m[0].length), bad: false };
  } catch {
    // Kept where it can be seen, as code, rather than lost.
    return { fields: {}, body: `\`\`\`yaml\n${m[1]}\n\`\`\`\n\n${text.slice(m[0].length)}`, bad: true };
  }
}

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

export async function planVault(input: PlanInput, newId: () => string = newDocumentId): Promise<PlanResult> {
  const files = new Map([...input.files].filter(([p]) => !isHidden(p)));
  const paths = [...files.keys()];
  const notes = paths.filter(isNote).sort(byName);
  if (!notes.length) return { ok: false, message: S.notOne };
  const vault = new Vault(paths);
  const decoder = new TextDecoder();
  const left: string[] = [];

  // Every note's properties, title and id first: a link to it needs them.
  const read = new Map(notes.map((n) => [n, splitProperties(decoder.decode(files.get(n)))]));
  const titleOf = new Map<string, string>();
  const ids = new Map<string, string>();
  for (const n of notes) {
    const own = read.get(n)!.fields.title;
    titleOf.set(n, typeof own === 'string' && own.trim() ? own.trim() : stemOf(n));
    ids.set(n, newId());
  }

  // Each note's text, and the files it shows among its own.
  const used = new Set<string>();
  const media = new Map<string, Map<string, string>>();
  const fileIn = (note: string, path: string): string => {
    const mine = media.get(note) ?? new Map<string, string>();
    media.set(note, mine);
    if (!mine.has(path)) {
      const ext = extName(path);
      mine.set(path, `⟦f${mine.size}⟧/${slugify(stemOf(path)) || 'file'}${ext}`);
    }
    used.add(path);
    return mine.get(path)!;
  };
  /** Each note's blocks with ids, by the heading they are under: read the first time one is linked to. */
  const blocks = new Map<string, Map<string, string>>();
  const headingOf = (note: string) => (block: string) => {
    if (!blocks.has(note)) blocks.set(note, blockHeadings(read.get(note)!.body));
    return blocks.get(note)!.get(block) ?? null;
  };
  let unresolved = 0;
  let embedded = 0;
  const bodies = new Map<string, string>();
  for (const n of notes) {
    const r = read.get(n)!;
    if (r.bad) left.push(S.badHeader(n));
    const c = convertNote(r.body, {
      resolve: (target): Named => {
        const p = target ? vault.resolve(target, n) : n;
        if (!p) return null;
        if (isNote(p)) return { kind: 'note', id: ids.get(p)!, title: titleOf.get(p)!, headingOf: headingOf(p) };
        return { kind: 'file', name: fileIn(n, p), image: IMAGE.test(extName(p)) };
      },
    });
    bodies.set(n, c.body);
    unresolved += c.unresolved;
    embedded += c.embedded;
  }

  // The folders, as the vault has them.
  const dirs = new Set<string>();
  for (const p of paths) for (let d = dirName(p); d && !dirs.has(d); d = dirName(d)) dirs.add(d);
  const folder = (dir: string): Planned[] => {
    const out: Planned[] = [];
    for (const sub of [...dirs].filter((d) => dirName(d) === dir).sort(byName)) {
      const items = folder(sub);
      // A folder only of files the notes show (an attachments folder) is not kept: they are with the notes now.
      if (items.length) out.push({ kind: 'folder', title: baseName(sub), items });
    }
    for (const p of paths.filter((x) => dirName(x) === dir).sort(byName)) {
      if (isNote(p)) {
        // An id the note had (by the field's name now, or before 0207) is given way to the one it is given here.
        const { title: _title, [DOCUMENT_ID_FIELD]: _id, [formerFieldName(DOCUMENT_ID_FIELD) ?? DOCUMENT_ID_FIELD]: _former, ...fields } = read.get(p)!.fields;
        const mine = media.get(p);
        out.push({
          kind: 'document',
          title: titleOf.get(p)!,
          header: { [DOCUMENT_ID_FIELD]: ids.get(p), ...fields },
          body: bodies.get(p)!,
          media: mine ? [...mine].map(([path, name]) => ({ name, bytes: files.get(path)! })) : [],
        });
      } else if (!used.has(p)) {
        if (['.canvas', '.base'].includes(extName(p))) left.push(S.canvas(p));
        const ext = extName(p);
        out.push({ kind: 'file', title: ext ? baseName(p).slice(0, -ext.length) : baseName(p), extension: ext, bytes: files.get(p)! });
      }
    }
    return out;
  };
  const root: PlannedFolder = { kind: 'folder', title: input.name, items: folder('') };
  if (unresolved) left.push(S.unresolved(unresolved));
  if (embedded) left.push(S.embedded(embedded));
  return { ok: true, folder: root, left };
}
