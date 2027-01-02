// A note's text from Obsidian's Markdown into pandoc's (0197). Most of it is
// the same; what Obsidian adds is made what Kuraa reads:
//
//   [[Note]]                       [doc:k7f3q2](doc:k7f3q2), the note's title shown as it is now (0182)
//   [[Note|words]]                 [words](doc:k7f3q2)
//   [[Note#Heading]]               [Note > Heading](doc:k7f3q2#heading), to the heading as pandoc names it
//   [[#Heading]]                   the same, in the note itself
//   [[Note#^block]]                to the heading the block is under (Kuraa has no blocks' ids), else the note (1167)
//   ![[image.png|300]]             ![](…/image.png){width=300px}, the image among the note's files (0109)
//   ![[report.pdf]], [[report.pdf]] a link to the file, among the note's files
//   ![[Note]]                      on a line of its own, the note included (1157): a box here, its text in an export;
//                                  within a line, or a part of a note, a link
//   [words](Other%20note.md)       [words](doc:…); an image or file by a path, as ![[…]]
//   > [!note] Title                ::: {.callout-note title="Title"} … :::, as Quarto writes a callout
//   ==words==                      [words]{.mark}
//   %%words%%                      <!--words-->, hidden as Obsidian hides it
//   … ^block-id                    taken away
//
// A link to a note or file the vault does not have keeps its words. Nothing in
// fenced code, code spans or math is changed.
import { documentHref } from '@kuraa-writer/feature-kit/workspace';
import { pandocIdentifier } from '@kuraa-writer/links/contract';
import { baseName } from './vault.js';

/** What a link names: a note (its id and title), a file (its name among the note's files), or nothing in the vault. */
export type Named = { kind: 'note'; id: string; title: string; /** The heading a block of its is under, by the block's id (1167). */ headingOf?: (block: string) => string | null } | { kind: 'file'; name: string; image: boolean } | null;

export interface Resolver {
  /** What a link from this note names (a name, or a path from the note or the vault's top); '' the note itself. */
  resolve(target: string): Named;
}

export interface Converted {
  body: string;
  /** Links and embeds that name nothing in the vault, kept as their words. */
  unresolved: number;
  /** Notes embedded (![[Note]]) but not included, made links: within a line, or a part of one. */
  embedded: number;
}

const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const escapeText = (s: string) => s.replace(/([\\[\]])/g, '\\$1');
const escapeAttr = (s: string) => s.replace(/(["\\])/g, '\\$1');
const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};
/** A wikilink's words where they stand alone (a callout's title): `[[a|b]]` → b, `[[a#h]]` → a > h. */
const wikiWords = (s: string) => s.replace(/!?\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g, (_, t: string, a?: string) => a ?? t.replace(/#\^.*$/, '').replace(/#/g, ' > '));

/** The heading each block with an id is under, by the id (`… ^id`, or on a line after it), as the note is written: none for one before the first. */
export function blockHeadings(text: string): Map<string, string> {
  const out = new Map<string, string>();
  let under: string | null = null;
  byFence(text, (prose) => {
    for (const line of prose.split('\n')) {
      const id = /(?:^|[ \t])\^([A-Za-z0-9-]+)[ \t]*$/.exec(line)?.[1];
      const h = /^ {0,3}#{1,6}[ \t]+(.*?)[ \t]*#*[ \t]*$/.exec(id ? line.slice(0, line.lastIndexOf('^')) : line)?.[1];
      if (h) under = h;
      if (id && under && !out.has(id)) out.set(id, under);
    }
    return prose;
  });
  return out;
}

/** Each run of lines in or out of fenced code, as found at the top of the text. */
function byFence(text: string, fn: (prose: string) => string): string {
  const out: string[] = [];
  let prose: string[] = [];
  let fence: string | null = null;
  for (const line of text.split('\n')) {
    const f = FENCE.exec(line)?.[1];
    if (fence) {
      out.push(line);
      if (f && f[0] === fence[0] && f.length >= fence.length && !line.trim().slice(f.length)) fence = null;
      continue;
    }
    if (f) {
      if (prose.length) out.push(fn(prose.join('\n')));
      prose = [];
      fence = f;
      out.push(line);
      continue;
    }
    prose.push(line);
  }
  if (prose.length) out.push(fn(prose.join('\n')));
  return out.join('\n');
}

/** Callouts (`> [!type]± Title` and the quote's lines after it) as fenced divs, callouts in them too. */
export function callouts(text: string): string {
  const lines = text.split('\n');
  const out: string[] = [];
  let fence: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const f = FENCE.exec(line)?.[1];
    if (f && (!fence || (f[0] === fence[0] && f.length >= fence.length))) fence = fence ? null : f;
    const m = fence ? null : /^>[ \t]?\[!([^\]\s]+)\][+-]?[ \t]*(.*)$/.exec(line);
    if (!m) {
      out.push(line);
      continue;
    }
    const body: string[] = [];
    let j = i + 1;
    for (; j < lines.length && /^>/.test(lines[j]!); j++) body.push(lines[j]!.replace(/^> ?/, ''));
    const inner = callouts(body.join('\n')).replace(/^\s+|\s+$/g, '');
    // The div's fence longer than any inside it.
    const longest = Math.max(2, ...[...inner.matchAll(/^(:{3,})/gm)].map((x) => x[1]!.length));
    const colons = ':'.repeat(longest + 1);
    const title = wikiWords(m[2]!.trim());
    if (out.length && out.at(-1)!.trim()) out.push('');
    out.push(`${colons} {.callout-${m[1]!.toLowerCase()}${title ? ` title="${escapeAttr(title)}"` : ''}}`);
    if (inner) out.push(inner);
    out.push(colons);
    if (j < lines.length && lines[j]!.trim()) out.push('');
    i = j - 1;
  }
  return out.join('\n');
}

/** A note's text from Obsidian's Markdown into pandoc's (see the top of this file). */
export function convertNote(text: string, r: Resolver): Converted {
  let unresolved = 0;
  let embedded = 0;

  /** A wikilink's or embed's inside (`Note#Heading|words`), as Markdown. */
  const wiki = (inside: string, embed: boolean): string => {
    const raw = inside.replace(/\\\|/g, '|');
    const bar = raw.indexOf('|');
    const target = (bar >= 0 ? raw.slice(0, bar) : raw).trim();
    const alias = bar >= 0 ? raw.slice(bar + 1).trim() : null;
    const [name, ...parts] = target.split('#');
    const said = parts.filter((p) => p && !p.startsWith('^')).at(-1)?.trim() ?? null;
    const block = parts.at(-1)?.startsWith('^') ? parts.at(-1)!.slice(1).trim() : null;
    const hit = r.resolve(name!.trim());
    const heading = said ?? (block && hit?.kind === 'note' ? hit.headingOf?.(block) ?? null : null);
    if (hit?.kind === 'note') {
      if (embed) embedded++;
      const href = `${documentHref(hit.id)}${heading ? `#${pandocIdentifier(heading)}` : ''}`;
      const words = alias || (heading ? `${hit.title} > ${heading}` : null);
      return words ? `[${escapeText(words)}](${href})` : `[${href}](${href})`;
    }
    if (hit?.kind === 'file') {
      if (embed && hit.image) {
        const size = alias ? /^(\d+)(?:x(\d+))?$/.exec(alias) : null;
        const attrs = size ? `{width=${size[1]}px${size[2] ? ` height=${size[2]}px` : ''}}` : '';
        return `![${size || !alias ? '' : escapeText(alias)}](${hit.name})${attrs}`;
      }
      return `[${escapeText(alias || baseName(name!.trim()))}](${hit.name})`;
    }
    unresolved++;
    return escapeText(alias || [name!.trim(), heading].filter(Boolean).join(' > '));
  };

  /** A Markdown link's or image's address within the vault, made Kuraa's; null to leave it. */
  const address = (to: string): string | null => {
    if (/^[a-z][a-z0-9+.-]*:/i.test(to) || to.startsWith('#') || to.startsWith('//')) return null;
    const hash = to.indexOf('#');
    const path = decode(hash >= 0 ? to.slice(0, hash) : to);
    const anchor = hash >= 0 ? decode(to.slice(hash + 1)) : '';
    const hit = r.resolve(path);
    if (hit?.kind === 'note') {
      const heading = anchor.startsWith('^') ? hit.headingOf?.(anchor.slice(1)) : anchor;
      return `${documentHref(hit.id)}${heading ? `#${pandocIdentifier(heading)}` : ''}`;
    }
    return hit?.kind === 'file' ? hit.name : null;
  };

  const prose = (s: string): string => {
    // Code spans and math kept as they are, out of the way.
    const kept: string[] = [];
    const keep = (m: string) => `\u0001${kept.push(m) - 1}\u0001`;
    let t = s.replace(/(`+)(?!`)[\s\S]*?[^`]\1(?!`)/g, keep).replace(/\$\$[\s\S]+?\$\$|\$(?=\S)[^$\n]*?\S\$(?!\d)/g, keep);
    // Comments, hidden.
    t = t.replace(/%%([\s\S]*?)%%/g, (_, c: string) => `<!--${c.replace(/--/g, '- -')}-->`);
    t = t.replace(/<!--[\s\S]*?-->/g, keep);
    // Markdown links and images to the vault's notes and files.
    t = t.replace(/(!?)\[((?:[^[\]\n]|\[[^[\]\n]*\])*)\]\((<[^>\n]+>|[^()\s]+(?:\([^()\s]*\)[^()\s]*)*)((?:[ \t]+"[^"\n]*")?)\)/g, (m, bang: string, words: string, to: string, title: string) => {
      const target = to.startsWith('<') ? to.slice(1, -1) : to;
      const now = address(target);
      return now === null ? m : keep(`${bang}[${words}](${now}${title})`);
    });
    // A whole note embedded on a line of its own, included, a paragraph of its own.
    t = t.replace(/^!\[\[([^[\]\n|#]+)\]\][ \t]*$/gm, (m, name: string, at: number, all: string) => {
      const hit = name.trim() ? r.resolve(name.trim()) : null;
      if (hit?.kind !== 'note') return m;
      const before = all.slice(0, at).endsWith('\n\n') || at === 0 ? '' : '\n';
      const after = /^(\n\s*(\n|$)|$)/.test(all.slice(at + m.length)) ? '' : '\n';
      return keep(`${before}{{< include ${documentHref(hit.id)} >}}${after}`);
    });
    // Embeds, then links.
    t = t.replace(/!\[\[([^[\]\n]+?)\]\]/g, (_, inside: string) => keep(wiki(inside, true)));
    t = t.replace(/\[\[([^[\]\n]+?)\]\]/g, (_, inside: string) => keep(wiki(inside, false)));
    // Highlights.
    t = t.replace(/==(?=\S)([^=\n]*?\S)==/g, '[$1]{.mark}');
    // Blocks' ids: at a line's end, or a line of their own.
    t = t.replace(/^[ \t]*\^[A-Za-z0-9-]+[ \t]*$/gm, '').replace(/[ \t]+\^[A-Za-z0-9-]+[ \t]*$/gm, '');
    for (let n = 0; n < 3 && t.includes('\u0001'); n++) t = t.replace(/\u0001(\d+)\u0001/g, (_, i: string) => kept[Number(i)]!);
    return t;
  };

  const body = byFence(callouts(text), prose);
  return { body, unresolved, embedded };
}
