// Links the host resolved before a render (0182: a document by its id, `doc:k7f3q2`): in pandoc's tree, a link
// whose address is one of them goes where it says (a section of a book joined from several: `#…`), or is its words
// alone (a document not in what is rendered, or not found); one whose text is its address (`<doc:k7f3q2>`) reads
// as the text it gives (the document's title). Every other link is left as it is.
import type { RenderLinks } from '@kuraa-writer/run-kit';

type Inline = { t?: string; c?: unknown };

/** Text as pandoc's inlines: words and the spaces between them. */
function inlinesOf(text: string): Inline[] {
  const out: Inline[] = [];
  text.split(/(\s+)/).forEach((part) => {
    if (!part) return;
    out.push(/^\s+$/.test(part) ? { t: 'Space' } : { t: 'Str', c: part });
  });
  return out;
}

/** What inlines say, where they are words alone (an autolink's text is its address, as words); null where they are more. */
function plain(inlines: unknown): string | null {
  if (!Array.isArray(inlines)) return null;
  let out = '';
  for (const n of inlines as Inline[]) {
    if (n.t === 'Str') out += String(n.c);
    else if (n.t === 'Space') out += ' ';
    else return null;
  }
  return out;
}

/** The tree with the links resolved (changed in place, and returned); the number resolved. */
export function resolveLinks<T>(tree: T, links: RenderLinks | undefined): { tree: T; resolved: number } {
  if (!links || !Object.keys(links).length) return { tree, resolved: 0 };
  let resolved = 0;
  const visit = (v: unknown): void => {
    if (!v || typeof v !== 'object') return;
    if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) {
        const n = v[i] as Inline;
        // An autolink of a scheme pandoc does not know (`<doc:k7f3q2>`) is read by it as raw HTML: the link it is.
        const raw = n && n.t === 'RawInline' && Array.isArray(n.c) && n.c[0] === 'html' ? /^<([^<>\s]+)>$/.exec(String(n.c[1]))?.[1] : undefined;
        if (raw && links[raw]) {
          n.t = 'Link';
          n.c = [['', ['uri'], []], [{ t: 'Str', c: raw }], [raw, '']];
        }
        if (n && n.t === 'Link' && Array.isArray(n.c)) {
          const [attr, inner, target] = n.c as [unknown, Inline[], [string, string]];
          const to = links[target?.[0] ?? ''];
          if (to) {
            resolved++;
            const words = to.text !== null && plain(inner) === target[0] ? inlinesOf(to.text) : inner;
            if (to.to === null) {
              // Its words alone, in its place.
              v.splice(i, 1, ...words);
              i += words.length - 1;
              for (const w of words) visit(w);
              continue;
            }
            n.c = [attr, words, [to.to, target[1] ?? '']];
          }
        }
        visit(n);
      }
      return;
    }
    for (const x of Object.values(v)) visit(x);
  };
  visit(tree);
  return { tree, resolved };
}
