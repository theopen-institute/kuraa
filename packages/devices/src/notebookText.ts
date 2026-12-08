// A linked notebook's typed text written back from its document (decision 0252, step
// 5): the document's body read as the notebook's paragraphs, and what changed since
// the text was last in step made edits of the notebook's characters, by their ids.
//
// - The body is read as bringing a notebook in writes it (the reMarkable component's
//   notebook.ts): pages between rules (`---`), a paragraph a block or a list's line, in
//   its style (`# ` a heading, `**…**` bold, `- ` a bullet, `    - ` one within it,
//   `- [ ] ` / `- [x] ` a checkbox, `1. ` numbered, else plain), Markdown's escapes
//   undone; its drawings (images in the document's own folder) are the notebook's and
//   skipped. What a notebook cannot hold (words in italics, bold or struck through
//   within a line, a link, code, math, a citation, HTML, a table, a quotation, another
//   image, a footnote) is said, and nothing is sent until it is taken out.
// - A paragraph is matched with the text last in step by its style and words (the
//   merge's own matching: hunksBy), then a changed one character by character, so
//   that every character not changed keeps its id there, and the handwriting hung
//   from it stays where it is. Empty paragraphs, which the document does not show,
//   are let be (0392: but for the text typed in the Devices view, which shows them). A
//   paragraph added goes in after the one before it (its newline first, so that the
//   paragraphs around keep their own; after the words typed at its end, if any); one
//   taken away goes with the newline before it, which keeps its style (the first, with
//   the newline after it, its style given to what is first now), so that the next
//   keeps its own.
import { hunksBy } from '@kuraa-writer/feature-kit/workspace';

export type Style = 'plain' | 'heading' | 'bold' | 'bullet' | 'bullet2' | 'check' | 'checked' | 'numbered';
export interface Paragraph { style: Style; text: string }
/** Typed text edited, as a device's `PageTextEdit` takes it (run contract 2.1). */
export interface TextEdit { inserts: { after: string | null; text: string }[]; deletes: string[]; styles: { paragraph: string; style: Style }[] }

/** Markdown's escapes undone (as `escaped` in the component writes them). */
const unescaped = (s: string) => s.replace(/\\([\\`*_[\]<>{}|~#+\-.!()])/g, '$1');

/** What a line holds that a notebook's paragraph cannot, in words; null where it holds none. */
function cannot(line: string): string | null {
  const plain = line.replace(/\\./g, '');
  // Emphasis of any strength (`*x*`, `**x**`, `__x__`), and code.
  if (/(^|[^*])\*+[^*\s]|[^\s*]\*+(?!\*)|(^|\W)_+[^_\s]|`/.test(plain)) return 'words in italics, bold or code within a line';
  if (/~~|~[^\s~]+~|\^[^\s^[]+\^/.test(plain)) return 'words struck through, raised or lowered';
  // A link of any kind (inline, by reference: `[a][b]`, `[a][]`, the reference itself, an autolink), a footnote.
  if (/\[[^\]]*\]\(|\]\[|^\[[^\]]+\]:|<https?:|<[^\s<>@]+@[^\s<>]+>|\[\^|\^\[/.test(plain)) return 'a link or a footnote';
  if (/!\[/.test(plain)) return 'an image of its own';
  if (/\$\$|\$[^\s$](?:[^$]*[^\s$])?\$(?!\d)/.test(plain)) return 'math';
  if (/\[(?:[^\]]*[\s;])?-?@[\w{]/.test(plain)) return 'a citation';
  // A span's attributes: a class (`[words]{.red}`, 0439), a language.
  if (/\]\{/.test(plain)) return 'words styled within a line';
  if (/<\/?[A-Za-z][\w-]*(\s[^<>]*)?\/?>|<!--|&(#\d+|#x[\da-fA-F]+|[A-Za-z]\w*);/.test(plain)) return 'HTML';
  return null;
}

/**
 * The document's body as the notebook's pages of paragraphs (the pages that have something on them, in order), skipping
 * its drawings (images in `files`, the document's own folder); or what a notebook cannot hold, in words.
 */
export function readBody(body: string, files: string): { pages: Paragraph[][] } | { cannot: string[] } {
  const why = new Set<string>();
  const pages: Paragraph[][] = [];
  for (const part of body.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n---[ \t]*\n[ \t]*\n/)) {
    const page: Paragraph[] = [];
    let open: Paragraph | null = null;
    for (const raw of part.split('\n')) {
      const line = raw.replace(/\s+$/, '');
      if (!line.trim()) {
        open = null;
        continue;
      }
      if (line.trim() === '---') {
        why.add('a page added or a rule');
        continue;
      }
      // Its drawings: the notebook's, kept there.
      // Its path in angle brackets where it has spaces (as bringing a notebook in writes it), else bare.
      const image = /^!\[[^\]]*\]\(\s*(?:<([^>]+)>|([^)\s]+))(?:\s+"[^"]*")?\s*\)(\{[^}]*\})?$/.exec(line.trim());
      if (image) {
        const target = image[1] ?? image[2]!;
        let path = target;
        try {
          path = decodeURI(target);
        } catch { /* as it is */ }
        if (!path.startsWith(`${files}/`)) why.add('an image of its own');
        open = null;
        continue;
      }
      if (/^\s*\|/.test(line)) why.add('a table');
      if (/^\s*>/.test(line)) why.add('a quotation');
      if (/^\s*(```|~~~)/.test(line)) why.add('code');
      if (/^#{2,6}\s/.test(line)) why.add('a heading below the first level');
      let m: RegExpExecArray | null;
      let p: Paragraph;
      if ((m = /^# (.*)$/.exec(line))) p = { style: 'heading', text: m[1]! };
      else if ((m = /^ {2,}[-*+] (?:\[[ xX]\] )?(.*)$/.exec(line))) p = { style: 'bullet2', text: m[1]! };
      else if ((m = /^[-*+] \[ \] (.*)$/.exec(line))) p = { style: 'check', text: m[1]! };
      else if ((m = /^[-*+] \[[xX]\] (.*)$/.exec(line))) p = { style: 'checked', text: m[1]! };
      else if ((m = /^[-*+] (.*)$/.exec(line))) p = { style: 'bullet', text: m[1]! };
      else if ((m = /^\d+[.)] (.*)$/.exec(line))) p = { style: 'numbered', text: m[1]! };
      else if ((m = /^\*\*(.+)\*\*$/.exec(line.trim())) && !m[1]!.includes('**')) p = { style: 'bold', text: m[1]! };
      else if (open) {
        // A line of the paragraph above, wrapped.
        const more = cannot(line.trim());
        if (more) why.add(more);
        open.text += ` ${unescaped(line.trim())}`;
        continue;
      } else p = { style: 'plain', text: line.trim() };
      const more = cannot(p.text);
      if (more) why.add(more);
      p.text = unescaped(p.text);
      page.push(p);
      open = p.style === 'plain' || p.style === 'bold' ? p : null;
    }
    pages.push(page);
  }
  return why.size ? { cannot: [...why] } : { pages };
}

/** A page's text as last in step: its characters with their ids, and its paragraphs' styles (one a paragraph, in order). */
export interface Base { chars: string; ids: string[]; styles: Style[] }

/**
 * The edit that makes a page's text (as last in step) say these paragraphs; null where it says them already. Empty
 * paragraphs are let be, as a document does not show them; with `empties` (the page's text typed in the Devices view,
 * 0392, which shows them) they are paragraphs as any other.
 */
export function textEdit(base: Base, want: Paragraph[], { empties = false } = {}): TextEdit | null {
  // The page's paragraphs: where each starts and ends in its characters, and the newline after it (-1: none).
  const paras: { start: number; end: number; style: Style; text: string }[] = [];
  let start = 0;
  for (let i = 0; i <= base.chars.length; i++) {
    if (i < base.chars.length && base.chars[i] !== '\n') continue;
    // The text's end after its last newline: no paragraph.
    if (i === base.chars.length && start === i && i > 0) break;
    paras.push({ start, end: i, style: base.styles[paras.length] ?? 'plain', text: base.chars.slice(start, i) });
    start = i + 1;
  }
  /** The newline before a paragraph (its style's key): `0:0` for the first. */
  const keyOf = (p: { start: number }) => (p.start > 0 ? base.ids[p.start - 1]! : '0:0');
  /** The id of a paragraph's last character, or (empty) of the newline before it; null: the text's start. */
  const lastOf = (p: { start: number; end: number }) => (p.end > p.start ? base.ids[p.end - 1]! : p.start > 0 ? base.ids[p.start - 1]! : null);

  const shown = empties ? paras : paras.filter((p) => p.text.trim() !== '');
  const key = (p: Paragraph) => `${p.style}\u0000${p.text}`;
  const inserts: TextEdit['inserts'] = [];
  const deletes: string[] = [];
  const styles: TextEdit['styles'] = [];
  /**
   * A changed paragraph's last character now, where words were typed after its last one (or into it, empty): the last
   * of them. What is added after the paragraph goes after it, not before it (two inserts after one character: the
   * later goes first).
   */
  const endsNow = new Map<number, string>();

  for (const h of hunksBy(shown.map(key), want.map(key))) {
    const [bs, bl] = h.base;
    const [ws, wl] = h.other;
    const pairs = Math.min(bl, wl);
    // Changed paragraphs: character by character.
    for (let k = 0; k < pairs; k++) {
      const b = shown[bs + k]!;
      const w = want[ws + k]!;
      if (b.style !== w.style) styles.push({ paragraph: keyOf(b), style: w.style });
      for (const c of hunksBy([...b.text], [...w.text])) {
        const [cs, cl] = c.base;
        const [xs, xl] = c.other;
        for (let j = 0; j < cl; j++) deletes.push(base.ids[b.start + cs + j]!);
        if (!xl) continue;
        const after = cs > 0 ? base.ids[b.start + cs - 1]! : b.start > 0 ? base.ids[b.start - 1]! : null;
        const text = [...w.text].slice(xs, xs + xl).join('');
        if (after === lastOf(b)) endsNow.set(b.start, `new:${inserts.length}:${text.length - 1}`);
        inserts.push({ after, text });
      }
    }
    // Paragraphs taken away: their words and the newline after them (the last: the newline before it).
    // The newline before it, which keeps its style, so that the next keeps its own; the first's, the newline after it,
    // and its style (the text's start's) then the style of what is first now.
    for (let k = pairs; k < bl; k++) {
      const b = shown[bs + k]!;
      for (let j = b.start; j < b.end; j++) deletes.push(base.ids[j]!);
      if (b.start > 0) deletes.push(base.ids[b.start - 1]!);
      else if (b.end < base.chars.length) {
        deletes.push(base.ids[b.end]!);
        if (want[0]) styles.push({ paragraph: '0:0', style: want[0].style });
      }
    }
    // Paragraphs added: after the paragraph before them, each its newline first.
    if (wl > pairs) {
      const added = want.slice(ws + pairs, ws + wl);
      const before = pairs > 0 ? shown[bs + pairs - 1] : shown[bs - 1] ?? null;
      const n = inserts.length;
      if (before) {
        inserts.push({ after: endsNow.get(before.start) ?? lastOf(before), text: added.map((p) => `\n${p.text}`).join('') });
        let at = 0;
        for (const p of added) {
          styles.push({ paragraph: `new:${n}:${at}`, style: p.style });
          at += 1 + p.text.length;
        }
      } else {
        // At the text's start: each its words, then its newline; the first takes the start's style, and the
        // paragraph that was first keeps its own by the last newline added.
        inserts.push({ after: null, text: added.map((p) => `${p.text}\n`).join('') });
        styles.push({ paragraph: '0:0', style: added[0]!.style });
        let at = 0;
        added.forEach((p, i) => {
          at += p.text.length;
          const next = added[i + 1]?.style ?? paras[0]?.style ?? 'plain';
          styles.push({ paragraph: `new:${n}:${at}`, style: next });
          at += 1;
        });
      }
    }
  }
  return inserts.length || deletes.length || styles.length ? { inserts, deletes, styles } : null;
}
