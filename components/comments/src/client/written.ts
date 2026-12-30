// A comment's text as it is shown (1111): **bold**, *italics*, `code` and [links](https://…), and an address by itself;
// the rest, and what is kept, as typed. Made of elements, never of HTML, and a link only to the web or to mail.
const PIECES = [
  /(?<code>`+)(?<coded>[^`]|[^`][\s\S]*?[^`])\k<code>(?!`)/,
  /\[(?<label>[^\]\n]+)\]\((?<to>(?:https?:\/\/|mailto:)[^\s()]*(?:\([^\s()]*\)[^\s()]*)*)\)/,
  /(?<url>https?:\/\/[^\s<>]*[^\s<>.,;:!?'"”’)\]*_])/,
  // Marks against the words they are on, as Markdown has them: not `2 * 3 * 4`, nor `snake_case_name`.
  /(?<![*\\])\*\*(?=\S)(?<strong>(?:(?!\*\*)[\s\S])*?\S)\*\*(?!\*)/,
  /(?<![*\\])\*(?=[^\s*])(?<em>[^*]*?[^\s*])\*(?!\*)/,
  /(?<![\p{L}\p{N}_\\])_(?=[^\s_])(?<em2>[^_]*?[^\s_])_(?![\p{L}\p{N}_])/u,
];

function link(to: string, ...inside: (Node | string)[]): HTMLElement {
  const a = document.createElement('a');
  a.href = to;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.append(...inside);
  return a;
}
function element(tag: 'strong' | 'em' | 'code', ...inside: (Node | string)[]): HTMLElement {
  const e = document.createElement(tag);
  e.append(...inside);
  return e;
}

/** A comment's text, to be put in an element that keeps its lines (`white-space: pre-wrap`). */
export function written(text: string, inLink = false): (Node | string)[] {
  const out: (Node | string)[] = [];
  while (text) {
    // The first piece in the text; of two at one place, the first above.
    let m: RegExpExecArray | null = null;
    for (const piece of PIECES) {
      const at = piece.exec(text);
      if (at && (!m || at.index < m.index)) m = at;
    }
    if (!m) break;
    const { coded, label, to, url, strong, em, em2 } = m.groups!;
    if (m.index) out.push(text.slice(0, m.index));
    if (coded !== undefined) out.push(element('code', coded));
    else if (strong !== undefined) out.push(element('strong', ...written(strong, inLink)));
    else if (em !== undefined || em2 !== undefined) out.push(element('em', ...written((em ?? em2)!, inLink)));
    else if (inLink) out.push(...(label !== undefined ? written(label, true) : [url!]));
    else out.push(label !== undefined ? link(to!, ...written(label, true)) : link(url!, url!));
    text = text.slice(m.index + m[0].length);
  }
  if (text) out.push(text);
  return out;
}
