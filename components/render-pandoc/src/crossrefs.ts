// What a document numbers, numbered in its render as the editor numbers it (0501), on Pandoc's tree before it is
// written: Quarto's labels, `{#fig-…}`, `{#tbl-…}`, `{#eq-…}`, `{#sec-…}` and the theorem-like `{#thm-…}` and kin, and
// references to them, `@fig-harbour`, which Pandoc reads as citations and citeproc would take for unknown keys.
//
// Every format numbers the same way, with words Kuraa writes, not each format's own counters (Typst's figures, Word's
// fields), so a PDF says what the page and a Word file say:
//
//   a figure or a table  its caption begins "Figure 1:", "Table 2:"; a figure within a figure's div "(a)";
//   a block of code      "Listing 1:" and its caption (`lst-cap`) over it (1157);
//   an equation          its number at its right, as two columns (layout.ts makes them a flex row, a Typst grid, a
//                        borderless Word table);
//   a theorem and kin    "Theorem 1 (its name)." before its text, in bold, its text in italic where LaTeX's plain
//                        style has it (a theorem, lemma, corollary, proposition, conjecture: 0498);
//   a reference          "Figure 1", a link to it (words alone in a PDF, as Typst refuses a link to no label);
//   lists                of figures and of tables, where the header asks (`lof`, `lot`), at the document's start,
//                        and where `::: lof` and `::: lot` are (0499), after what they hold (their title);
//   a glossary's term    `@gls-entropy` (0499): the term's words, a link to it.
//
// Each kind is counted through the document, or, where the header asks (Quarto's `crossref: chapters`, a book's Export:
// 1115), within each chapter, as "Figure 2.3": a chapter is a heading of the first level that is numbered. As LaTeX has
// it, one that is not (`{-}`) goes on from the chapter before it, and before the first there is no chapter to name.

/** A glossary term's label (0499), as format-pandoc's crossrefs.ts makes it (a test keeps them the same). */
export function glossaryId(term: string): string {
  const slug = term.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  return `gls-${slug || 'term'}`;
}
//
// The kinds, as format-pandoc's crossrefs.ts has them (the editor's), kept the same by a test.
type Attr = [string, string[], [string, string][]];
interface El { t: string; c?: unknown }
type Inline = El;
type Block = El;

export const KINDS: Readonly<Record<string, string>> = Object.freeze({
  fig: 'Figure',
  tbl: 'Table',
  eq: 'Equation',
  lst: 'Listing',
  sec: 'Section',
  thm: 'Theorem',
  lem: 'Lemma',
  cor: 'Corollary',
  prp: 'Proposition',
  cnj: 'Conjecture',
  def: 'Definition',
  exm: 'Example',
  exr: 'Exercise',
  sol: 'Solution',
  rem: 'Remark',
  alg: 'Algorithm',
  gls: 'Glossary',
});
const THEOREMS = new Set(['thm', 'lem', 'cor', 'prp', 'cnj', 'def', 'exm', 'exr', 'sol', 'rem', 'alg']);
/** Those whose div's last paragraph is its caption. */
const CAPTIONED = new Set(['fig', 'tbl', 'lst']);
/** Those set in italic, as LaTeX's plain theorem style sets them; a definition, example, exercise upright. */
const ITALIC = new Set(['thm', 'lem', 'cor', 'prp', 'cnj']);

const kindOf = (id: string): string | null => {
  const m = /^([a-z]+)-./.exec(id);
  return m && Object.prototype.hasOwnProperty.call(KINDS, m[1]!) ? m[1]! : null;
};

/** Words as Pandoc's inlines: "Figure 1:" as Str, Space, Str. */
const words = (text: string): Inline[] => text.split(/(\s+)/).filter(Boolean).map((w) => (/^\s+$/.test(w) ? { t: 'Space' } : { t: 'Str', c: w }));
const plainText = (inlines: Inline[]): string => inlines.map((i) => (i.t === 'Str' ? String(i.c) : i.t === 'Space' || i.t === 'SoftBreak' ? ' ' : Array.isArray(i.c) ? plainText((i.c as unknown[]).filter((x): x is Inline[] => Array.isArray(x) && x.every((y) => y && typeof y === 'object' && 't' in (y as object))).flat()) : '')).join('');

/** One numbered thing. */
interface Numbered { id: string; kind: string; number: string; sub: boolean; caption: Inline[] }

export interface CrossrefOptions {
  format: 'html' | 'epub' | 'pdf' | 'docx';
  /** Lists of figures and of tables at the start (the header's `lof`, `lot`). */
  lof?: boolean;
  lot?: boolean;
  /** Counted within each chapter (the header's `crossref: chapters`: 1115). */
  byChapter?: boolean;
  /** What the header's `crossref:` calls them (1157: `fig-title`, `fig-prefix`, `title-delim`), as the editor reads it. */
  words?: unknown;
}

/** What was done, for the render's notes: references to labels the document has none of. */
export interface CrossrefsDone { unknown: string[]; numbered: number }

/** The trailing `{#tbl-x}` of a table's caption, as Pandoc leaves it in the caption's words: taken out, its label given. */
function captionLabel(blocks: Block[]): string {
  const last = blocks.at(-1);
  if (!last || (last.t !== 'Plain' && last.t !== 'Para')) return '';
  const inl = last.c as Inline[];
  const text = plainText(inl);
  const m = /\s*\{([^{}]*)\}\s*$/.exec(text);
  if (!m) return '';
  const id = /#([^\s{}.#=]+)/.exec(m[1]!)?.[1] ?? '';
  if (!id || kindOf(id) !== 'tbl') return '';
  // Take inlines off the end until what is left no longer holds the braces.
  let cut = inl.length;
  while (cut > 0 && plainText(inl.slice(cut)).trim() !== `{${m[1]!}}`.trim()) cut--;
  if (cut <= 0 && plainText(inl).trim() !== `{${m[1]!}}`) return '';
  inl.splice(cut);
  while (inl.length && (inl.at(-1)!.t === 'Space' || inl.at(-1)!.t === 'SoftBreak')) inl.pop();
  return id;
}

/** A paragraph that is display math and its label, `$$ … $$ {#eq-x}`: the math and the label. */
function labelledMath(b: Block): { math: Inline; id: string } | null {
  if (b.t !== 'Para' && b.t !== 'Plain') return null;
  const inl = b.c as Inline[];
  const first = inl[0];
  if (!first || first.t !== 'Math' || (first.c as [{ t: string }])[0].t !== 'DisplayMath') return null;
  const rest = plainText(inl.slice(1)).trim();
  const m = /^\{([^{}]*)\}$/.exec(rest);
  const id = m ? /#([^\s{}.#=]+)/.exec(m[1]!)?.[1] ?? '' : '';
  return id && kindOf(id) === 'eq' ? { math: first, id } : null;
}

/** The image a figure or a paragraph is, alone, and its attributes. */
function imageIn(blocks: Block[]): { attr: Attr; alt: Inline[] } | null {
  if (blocks.length !== 1 || (blocks[0]!.t !== 'Plain' && blocks[0]!.t !== 'Para')) return null;
  const real = (blocks[0]!.c as Inline[]).filter((i) => i.t !== 'Space' && i.t !== 'SoftBreak');
  return real.length === 1 && real[0]!.t === 'Image' ? { attr: (real[0]!.c as [Attr, Inline[]])[0], alt: (real[0]!.c as [Attr, Inline[]])[1] } : null;
}

/** A caption's or a title's words written again elsewhere (a list, a reference): without its notes, and no place of the index (1159). */
const saidAgain = (words: Inline[]): Inline[] =>
  (JSON.parse(JSON.stringify(words), (_, v: unknown) => {
    const el = v as { t?: string; c?: [Attr, Inline[]] } | null;
    if (el?.t === 'Span' && el.c?.[0][1].includes('index')) el.c[0] = ['', el.c[0][1].filter((x) => x !== 'index'), el.c[0][2].filter(([k]) => k !== 'entry')];
    return v;
  }) as Inline[]).filter((x) => x.t !== 'Note');

/** Words put before a caption's first paragraph (a figure's, a table's: `[short, long blocks]`). */
function prefixCaption(caption: [unknown, Block[]], said: Inline[]): void {
  const blocks = caption[1];
  const first = blocks[0];
  if (first && (first.t === 'Plain' || first.t === 'Para')) (first.c as Inline[]).unshift(...said, { t: 'Space' });
  else blocks.unshift({ t: 'Plain', c: said });
}

/**
 * The tree's labels numbered and its references to them made words, as said at the top. Numbers count each kind
 * through the document, or within each chapter; a section is numbered by its place among the headings that are numbered (`2.1`), one
 * marked as not having no number (1117), as Pandoc counts them: referred to by its title.
 */
export function numberCrossrefs(tree: { blocks?: Block[] }, o: CrossrefOptions): CrossrefsDone {
  const found = new Map<string, Numbered>();
  const counts = new Map<string, number>();
  let chapter = 0;
  const next = (kind: string) => {
    const n = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, n);
    return chapter ? `${chapter}.${n}` : String(n);
  };
  const own = o.words && typeof o.words === 'object' ? (o.words as Record<string, unknown>) : {};
  const word = (key: string, otherwise: string) => (typeof own[key] === 'string' ? (own[key] as string) : otherwise);
  const title = (kind: string) => word(`${kind}-title`, KINDS[kind]!);
  const delim = word('title-delim', ':');
  const sections: number[] = [];
  const add = (n: Numbered) => {
    if (!found.has(n.id)) found.set(n.id, n);
    return found.get(n.id)!;
  };
  const label = (n: Numbered, withColon: boolean): Inline[] => {
    const said = n.sub ? `(${n.number.slice(-1)})` : `${title(n.kind)} ${n.number}`;
    return [{ t: 'Strong', c: words(withColon ? `${said}${delim}` : said) }];
  };

  /** The blocks of a list of blocks, numbered, each perhaps made more than one; within a figure's div, `panel`. */
  const blocks = (list: Block[], panel: { number: string; letters: number } | null): Block[] => {
    const out: Block[] = [];
    for (const b of list) out.push(...block(b, panel));
    return out;
  };

  const block = (b: Block, panel: { number: string; letters: number } | null): Block[] => {
    switch (b.t) {
      case 'Header': {
        const [level, attr] = b.c as [number, Attr, Inline[]];
        const labelled = kindOf(attr[0]) === 'sec';
        const caption = (b.c as [number, Attr, Inline[]])[2];
        // Not counted: a preface, or a book's part, which is above its chapters (1116).
        if (attr[1].includes('unnumbered')) {
          if (labelled) add({ id: attr[0], kind: 'sec', number: '', sub: false, caption });
          return [b];
        }
        sections.length = level;
        for (let i = 0; i < level - 1; i++) sections[i] ??= 0;
        sections[level - 1] = (sections[level - 1] ?? 0) + 1;
        if (o.byChapter && level === 1) {
          chapter++;
          counts.clear();
        }
        if (labelled) add({ id: attr[0], kind: 'sec', number: sections.join('.'), sub: false, caption });
        return [b];
      }
      case 'Figure': {
        const c = b.c as [Attr, [unknown, Block[]], Block[]];
        const img = imageIn(c[2]);
        // Pandoc gives the image's label to its figure; either may hold it.
        const id = kindOf(c[0][0]) === 'fig' ? c[0][0] : img && kindOf(img.attr[0]) === 'fig' ? img.attr[0] : '';
        if (!id) {
          c[2] = blocks(c[2], panel);
          return [b];
        }
        c[0] = [id, c[0][1], c[0][2]];
        if (img) img.attr[0] = '';
        const n = add(panel
          ? { id, kind: 'fig', number: `${panel.number}${String.fromCharCode(97 + panel.letters++)}`, sub: true, caption: c[1][1].flatMap((x) => (Array.isArray(x.c) ? (x.c as Inline[]) : [])) }
          : { id, kind: 'fig', number: next('fig'), sub: false, caption: c[1][1].flatMap((x) => (Array.isArray(x.c) ? (x.c as Inline[]) : [])) });
        prefixCaption(c[1], label(n, !n.sub));
        return [b];
      }
      case 'Table': {
        const c = b.c as [Attr, [unknown, Block[]], ...unknown[]];
        const id = kindOf(c[0][0]) === 'tbl' ? c[0][0] : captionLabel(c[1][1]);
        if (!id) return [b];
        c[0] = [id, c[0][1], c[0][2]];
        const n = add({ id, kind: 'tbl', number: next('tbl'), sub: false, caption: c[1][1].flatMap((x) => (Array.isArray(x.c) ? (x.c as Inline[]) : [])) });
        prefixCaption(c[1], label(n, true));
        return [b];
      }
      case 'Para':
      case 'Plain': {
        const eq = labelledMath(b);
        if (!eq) return [b];
        const n = add({ id: eq.id, kind: 'eq', number: next('eq'), sub: false, caption: [] });
        // Two columns, the math and its number at the right, as layout.ts lays columns out in each format.
        return [{
          t: 'Div',
          c: [[eq.id, ['columns', 'kuraa-equation'], []], [
            { t: 'Div', c: [['', ['column'], [['width', '90%']]], [{ t: 'Para', c: [eq.math] }]] },
            { t: 'Div', c: [['', ['column', 'text-right'], [['width', '10%']]], [{ t: 'Para', c: [{ t: 'Str', c: `(${n.number})` }] }]] },
          ]],
        }];
      }
      case 'CodeBlock': {
        const c = b.c as [Attr, string];
        const id = c[0][0];
        if (kindOf(id) !== 'lst') return [b];
        const caption = words(c[0][2].find(([k]) => k === 'lst-cap')?.[1] ?? '');
        const n = add({ id, kind: 'lst', number: next('lst'), sub: false, caption });
        c[0] = ['', c[0][1], c[0][2].filter(([k]) => k !== 'lst-cap')];
        return [{ t: 'Div', c: [[id, ['kuraa-listing'], []], [{ t: 'Para', c: [...label(n, caption.length > 0), ...(caption.length ? [{ t: 'Space' }, ...caption] : [])] }, b]] }];
      }
      case 'Div': {
        const c = b.c as [Attr, Block[]];
        // A glossary's terms (0499): each given its label, to be referred to.
        if (c[0][1].includes('glossary')) {
          for (const list of c[1]) {
            if (list.t !== 'DefinitionList') continue;
            for (const item of list.c as [Inline[], Block[][]][]) {
              const term = plainText(item[0]).trim();
              if (!term) continue;
              const n = add({ id: glossaryId(term), kind: 'gls', number: '', sub: false, caption: JSON.parse(JSON.stringify(item[0])) as Inline[] });
              item[0] = [{ t: 'Span', c: [[n.id, [], []], item[0]] }];
            }
          }
        }
        const id = c[0][0];
        const kind = kindOf(id);
        if (kind && CAPTIONED.has(kind)) {
          // A figure's, table's or listing's div: its last paragraph is its caption; a figure's figures, lettered.
          const number = next(kind);
          const inner = blocks(c[1], kind === 'fig' ? { number, letters: 0 } : panel);
          const last = inner.at(-1);
          const caption = last && (last.t === 'Para' || last.t === 'Plain') ? (last.c as Inline[]) : [];
          const n = add({ id, kind, number, sub: false, caption: [...caption] });
          if (last && (last.t === 'Para' || last.t === 'Plain')) caption.unshift(...label(n, true), { t: 'Space' });
          c[1] = inner;
          return [b];
        }
        if (kind && THEOREMS.has(kind)) {
          // Theorem 1 (its name). Its name is its `name` (0498), else a heading at its start, as Quarto has them.
          const n = add({ id, kind, number: next(kind), sub: false, caption: [] });
          let inner = c[1];
          const named = c[0][2].find(([k]) => k === 'name')?.[1];
          if (named) c[0] = [c[0][0], c[0][1], c[0][2].filter(([k]) => k !== 'name')];
          let name: Inline[] = named ? words(named) : [];
          if (!named && inner[0]?.t === 'Header') {
            name = (inner[0].c as [number, Attr, Inline[]])[2];
            inner = inner.slice(1);
          }
          const said: Inline[] = [{ t: 'Strong', c: [...words(`${title(kind)} ${n.number}`), ...(name.length ? [{ t: 'Space' }, { t: 'Str', c: '(' }, ...name, { t: 'Str', c: ')' }] : []), { t: 'Str', c: '.' }] }];
          n.caption = name;
          inner = blocks(inner, panel);
          if (ITALIC.has(kind)) inner = inner.map((x) => (x.t === 'Para' || x.t === 'Plain' ? { t: x.t, c: [{ t: 'Emph', c: x.c }] } : x));
          const first = inner[0];
          if (first && (first.t === 'Para' || first.t === 'Plain')) (first.c as Inline[]).unshift(...said, { t: 'Space' });
          else inner.unshift({ t: 'Para', c: said });
          c[1] = inner;
          return [b];
        }
        c[1] = blocks(c[1], panel);
        return [b];
      }
      case 'BlockQuote':
        b.c = blocks(b.c as Block[], panel);
        return [b];
      case 'BulletList':
        b.c = (b.c as Block[][]).map((item) => blocks(item, panel));
        return [b];
      case 'OrderedList': {
        const c = b.c as [unknown, Block[][]];
        c[1] = c[1].map((item) => blocks(item, panel));
        return [b];
      }
      default:
        return [b];
    }
  };

  tree.blocks = blocks(tree.blocks ?? [], null);

  // References: a citation all of whose keys are labels is words, each a link to what it refers to.
  const unknown = new Set<string>();
  const refer = (inlines: Inline[]): Inline[] => {
    const out: Inline[] = [];
    for (const i of inlines) {
      if (i.t === 'Cite') {
        const [cites, shown] = i.c as [{ citationId: string; citationPrefix: Inline[]; citationSuffix: Inline[]; citationMode: { t: string } }[], Inline[]];
        if (cites.length && cites.every((x) => kindOf(x.citationId))) {
          cites.forEach((x, k) => {
            if (k) out.push({ t: 'Str', c: ',' }, { t: 'Space' });
            if (x.citationPrefix.length) out.push(...x.citationPrefix, { t: 'Space' });
            const n = found.get(x.citationId);
            if (!n) {
              unknown.add(x.citationId);
              out.push({ t: 'Strong', c: [{ t: 'Str', c: `?@${x.citationId}` }] });
            } else {
              const number = n.sub ? `${n.number.slice(0, -1)} (${n.number.slice(-1)})` : n.number;
              const prefix = word(`${n.kind}-prefix`, KINDS[n.kind]!);
              // What has no number says itself: a glossary's term (0499), a section's title (1117).
              const text = !n.number
                ? saidAgain(n.caption)
                : words(x.citationMode.t === 'SuppressAuthor' || !prefix ? number : `${prefix} ${number}`);
              // Typst refuses a link to a label it does not have, and the labels Pandoc gives it are not all there.
              out.push(o.format === 'pdf' ? { t: 'Span', c: [['', [], []], text] } : { t: 'Link', c: [['', [], []], text, [`#${n.id}`, '']] });
            }
            if (x.citationSuffix.length) out.push(...x.citationSuffix);
          });
          continue;
        }
        i.c = [cites, refer(shown)];
        out.push(i);
        continue;
      }
      out.push(walkInline(i));
    }
    return out;
  };
  const walkInline = (i: Inline): Inline => {
    if (Array.isArray(i.c)) i.c = walk(i.c);
    return i;
  };
  /** Every list of inlines in the tree, its references made words. */
  const walk = (x: unknown): unknown => {
    if (!Array.isArray(x)) {
      if (x && typeof x === 'object' && 't' in x) {
        const el = x as El;
        // Its content as a whole: a paragraph's is its list of inlines.
        if (Array.isArray(el.c)) el.c = walk(el.c);
      }
      return x;
    }
    const isInlines = x.length > 0 && x.every((y) => y && typeof y === 'object' && 't' in (y as object) && INLINE.has((y as El).t));
    return isInlines ? refer(x as Inline[]) : x.map((y) => walk(y));
  };
  tree.blocks = walk(tree.blocks) as Block[];

  // Lists of figures and of tables.
  const listOf = (kind: 'fig' | 'tbl'): Block | null => {
    const items = [...found.values()].filter((n) => n.kind === kind && !n.sub);
    if (!items.length) return null;
    return {
      t: 'BulletList',
      c: items.map((n) => {
        const said = [...words(`${title(kind)} ${n.number}${delim}`), { t: 'Space' }, ...saidAgain(n.caption)];
        return [{ t: 'Plain', c: o.format === 'pdf' ? said : [{ t: 'Link', c: [['', [], []], said, [`#${n.id}`, '']] }] }];
      }),
    };
  };
  const titled = (title: string): Block => ({ t: 'Header', c: [1, ['', ['unnumbered', 'unlisted'], []], words(title)] });
  const lists: Block[] = [];
  for (const [want, kind, title] of [[o.lof, 'fig', 'List of Figures'], [o.lot, 'tbl', 'List of Tables']] as const) {
    const list = want ? listOf(kind) : null;
    if (list) lists.push(titled(title), list);
  }
  if (lists.length) tree.blocks = [...lists, ...(tree.blocks ?? [])];
  // Where `::: lof` and `::: lot` are (0499): after what they hold, their title, else the title the editor shows where
  // no heading is before them.
  const place = (list: Block[]): Block[] => list.map((b, i) => {
    if (b.t !== 'Div') return b;
    const c = b.c as [Attr, Block[]];
    const kind = c[0][1].includes('lof') ? 'fig' : c[0][1].includes('lot') ? 'tbl' : null;
    if (!kind) return { t: 'Div', c: [c[0], place(c[1])] };
    const made = listOf(kind);
    const untitled = !c[1].length && list[i - 1]?.t !== 'Header';
    return { t: 'Div', c: [c[0], [...(untitled ? [titled(kind === 'fig' ? 'List of Figures' : 'List of Tables')] : []), ...c[1], ...(made ? [made] : [])]] };
  });
  tree.blocks = place(tree.blocks ?? []);
  return { unknown: [...unknown], numbered: found.size };
}

/** Pandoc's inline elements, by name. */
const INLINE = new Set(['Str', 'Emph', 'Underline', 'Strong', 'Strikeout', 'Superscript', 'Subscript', 'SmallCaps', 'Quoted', 'Cite', 'Code', 'Space', 'SoftBreak', 'LineBreak', 'Math', 'RawInline', 'Link', 'Image', 'Note', 'Span']);
