// What automatic commits say: which document, which parts of it, and who
// edited it: "Edit Field notes: Methods, Results (Ada, Bo)". The parts are the
// headings over the blocks that changed, so a history reads as a list of what
// was worked on rather than of saves.
import type { DocumentType } from '@kuraa-writer/kernel';
import { matches } from '@kuraa-writer/kernel/merge';

/** The trailer that marks a commit the host made on its own (not a named version). */
export const AUTOSAVE_TRAILER = 'Kuraa-Kind: autosave';

/**
 * The trailer naming the document a named version is of (0922): where the autosave took every edit before it, its
 * commit is empty, and a file's history (git's, by what changed there) would not have it; History finds it by this.
 */
export const VERSION_OF_TRAILER = 'Kuraa-Version-Of';

const MAX_PARTS = 3;

/**
 * What someone gave as a name (their own, as their page says it; an email, a colour), as one line
 * (0136): a name goes into the messages of commits the host makes and signs, where a line break
 * in it began a line of its own, read as a trailer (`Kuraa-Refused`, `Kuraa-Policy`, `Kuraa-Kind`).
 */
export function oneLine(s: string): string {
  return s.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim();
}

/**
 * A commit message's own words (a named version's, as someone typed it; one made from names of files
 * and titles), on as many lines as it has, none of which reads as a trailer of the host's (0136):
 * such a line is set in by a space, so it is the words it was and no more. Trailers are read from any
 * line, so every line is looked at, not only the last.
 */
export function ownWords(message: string): string {
  return message
    .replace(/\r\n?|[\p{Zl}\p{Zp}]/gu, '\n')
    .replace(/[^\P{Cc}\n\t]/gu, '')
    .split('\n')
    .map((line) => (/^kuraa-[a-z0-9-]*\s*:/i.test(line) ? ` ${line}` : line))
    .join('\n');
}

/** The headings over the blocks that differ between two versions, in order, each once. */
export function changedParts(type: DocumentType, before: string, after: string): string[] {
  const read = (text: string) => {
    const p = type.parse(text);
    let heading: string | null = null;
    return p.blocks.map((r, i) => {
      const node = i < p.doc.childCount ? p.doc.child(i) : null;
      if (node && type.semantics?.heading?.(node) != null) heading = node.textContent.trim();
      const part = node && type.header?.block?.is(node) ? 'header' : heading;
      return { key: text.slice(r.from, r.to).trimEnd(), part };
    });
  };
  const old = read(before);
  const now = read(after);
  const seen = matches(old, now, (x, y) => x.key === y.key);
  const matched = new Set(seen.filter((j) => j >= 0));
  const parts: string[] = [];
  const add = (p: string | null) => {
    if (p && !parts.includes(p)) parts.push(p);
  };
  now.forEach((b, j) => {
    if (!matched.has(j)) add(b.part);
  });
  old.forEach((b, i) => {
    if (seen[i] === -1) add(b.part);
  });
  return parts;
}

/**
 * The parts an edit's subject names (`describeEdit`'s: "Edit Notes: Methods, Results (Ada)"), in order: what a page is
 * given as a field (1000 K10), so that no component reads the host's words by pattern. Those beyond MAX_PARTS are not
 * named ("and 2 more"); what only features keep beside it ("; Comments") is not a part.
 */
export function partsSaid(subject: string): string[] {
  const m = /^(?:Edit|Create) .*?: (.*?)(?: and \d+ more)?(?:; [^(]*)?(?: \([^)]*\))?$/.exec(subject);
  return (m?.[1]?.split(', ') ?? []).filter(Boolean);
}

/** A commit message for an edit to one file. */
export function describeEdit(type: DocumentType | undefined, path: string, before: string | null, after: string, people: string[], beside: string[] = []): string {
  const file = path.slice(path.lastIndexOf('/') + 1);
  // A title may hold a line break (a quoted one in a header), a name whatever was typed: each one line here (0136).
  const name = oneLine(type?.header?.title?.read(after) ?? '') || file;
  const who = [...new Set(people.map(oneLine).filter(Boolean))];
  const by = who.length ? ` (${who.join(', ')})` : '';
  // Only what features keep beside it changed (0082): what they say of it, for the document.
  if (beside.length && before === after) return `${name}: ${beside.join(', ')}${by}`;
  const verb = before === null ? 'Create' : 'Edit';
  // Parts are headings, as its type says (0428 §3: `semantics.heading`): types without (source files) have none.
  const parts = type?.semantics?.heading && before !== null ? changedParts(type, before, after) : [];
  const shown = parts.length > MAX_PARTS ? `${parts.slice(0, MAX_PARTS).join(', ')} and ${parts.length - MAX_PARTS} more` : parts.join(', ');
  return `${verb} ${name}${shown ? `: ${shown}` : ''}${beside.length ? `; ${beside.join(', ')}` : ''}${by}`;
}
