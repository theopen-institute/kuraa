import type { Mark, Node as PMNode } from 'prosemirror-model';
import type { DocumentSemantics, DocumentType, HeaderField, NodeViewHint } from '@kuraa-writer/kernel';
import { createPandocType, pandocMarks, pandocNodeViews, PANDOC_VERSION } from '@kuraa-writer/format-pandoc';

// R Markdown: Pandoc markdown plus knitr code chunks and inline R code.
// Built only through the PandocExtension point; nothing is executed.

/** ```{r label, echo=FALSE} — an engine name first, inside braces. */
const CHUNK_INFO = /^\{\s*([A-Za-z][\w-]*)([\s,][^}]*)?\}$/;
/** `r expr` */
const INLINE_R = /^r\s+([\s\S]+)$/;

export const RMARKDOWN_VERSION = 1;

/**
 * knitr's reading of a chunk header: `r label, opt = value` → engine and label (the client's until 0298), and its
 * options, what follows them (`opt = value`; a label given as an option, `label = "x"`, among them).
 */
export function knitrHeader(header: string): { engine: string; label: string | null; options: string } {
  const text = header.trim();
  const engine = /^[A-Za-z][\w-]*/.exec(text)?.[0] ?? '';
  const after = text.slice(engine.length).replace(/^[\s,]+/, '');
  const named = /(?:^|,)\s*label\s*=\s*(["'])(.*?)\1/.exec(after);
  const first = after.split(',')[0]!.trim();
  const positional = !!first && !first.includes('=');
  const label = named ? named[2]! : positional ? first.replace(/^["']|["']$/g, '') : '';
  const options = (positional ? after.slice(after.indexOf(first) + first.length).replace(/^[\s,]+/, '') : after).trim();
  return { engine: engine.toLowerCase(), label: label || null, options };
}

/**
 * What a chunk is (0428 §3, `semantics.code`): its engine, read from its header as knitr reads it (its `engine` where
 * the header names none), the language it is written in; its label and options; and its header as written, which its
 * runs name it by (the editor's chunk finder's, and the host's offers').
 */
export function chunkCode(node: PMNode): ReturnType<NonNullable<DocumentSemantics['code']>> {
  if (node.type.name !== 'code_chunk') return null;
  const header = String(node.attrs.header ?? '');
  const read = header.trim() ? knitrHeader(header) : { engine: '', label: null, options: '' };
  const engine = (read.engine || String(node.attrs.engine ?? '')).toLowerCase();
  return { language: engine || null, run: { engine, label: read.label, options: read.options, raw: header || engine } };
}

/** R Markdown's own header fields (0428 §2: its header's, after Pandoc's), which Document settings offers to add. */
export const rmarkdownHeaderFields: HeaderField[] = [
  {
    key: 'output',
    label: 'Output',
    description: 'What knitting makes. With options (toc: true, …) it is edited as YAML.',
    group: 'R Markdown',
    kind: 'text',
    choices: ['html_document', 'pdf_document', 'word_document', 'html_notebook', 'md_document', 'github_document', 'beamer_presentation', 'ioslides_presentation', 'slidy_presentation', 'powerpoint_presentation'],
  },
  { key: 'params', label: 'Parameters', description: 'Values the document reads as params$name, one name: value per line.', group: 'R Markdown', kind: 'structured', initial: { name: 'value' } },
  { key: 'always_allow_html', label: 'Allow HTML everywhere', description: 'Keep HTML output (widgets, say) when knitting to PDF or Word.', group: 'R Markdown', kind: 'boolean' },
];

export const rmarkdown: DocumentType = createPandocType({
  id: 'rmarkdown',
  // Its schema is Pandoc's with its own nodes on it, so a change to either must invalidate rooms: Pandoc's version is
  // its base's, its own its additions'. Its merge is Pandoc's, at the same version, so it gives no `mergeVersion`
  // (0428 §8).
  version: PANDOC_VERSION * 1000 + RMARKDOWN_VERSION,
  label: 'R Markdown',
  priority: 10,
  extensions: ['.Rmd'],
  match: (path) => /\.rmd$/i.test(path),
  // A page with a line of text and a code chunk.
  icon: { paths: ['M4 1.5h5.5l3 3v10H4z', 'M9.5 1.5v3h3', 'M6 7h4.5', 'M7.25 9.25 6 10.5l1.25 1.25', 'M9.25 9.25l1.25 1.25-1.25 1.25'] },

  nodes: {
    code_chunk: {
      attrs: { engine: { default: 'r' }, header: { default: 'r' }, fence: { default: '```' } },
      content: 'text*',
      marks: '',
      group: 'block',
      code: true,
      defining: true,
      parseDOM: [{ tag: 'pre.code-chunk', preserveWhitespace: 'full' }],
      toDOM: (node) => ['pre', { class: 'code-chunk', 'data-engine': node.attrs.engine }, ['code', 0]],
    },
  },

  marks: {
    code: {
      ...pandocMarks.code,
      attrs: { engine: { default: null } },
    },
  },

  parse: {
    block(node, ctx) {
      if (node.type !== 'code') return undefined;
      const src = ctx.slice(node);
      const m = /^ {0,3}(`{3,})[ \t]*([^\n]*)/.exec(src);
      const info = (m?.[2] ?? '').trim();
      const chunk = CHUNK_INFO.exec(info);
      if (!m || !chunk) return undefined;
      const value = String(node.value ?? '');
      return ctx.schema.nodes.code_chunk!.create(
        { engine: chunk[1], header: info.slice(1, -1), fence: m[1] },
        value ? ctx.schema.text(value) : null,
      );
    },
    inline(node, ctx, marks) {
      if (node.type !== 'inlineCode') return undefined;
      const m = INLINE_R.exec(String(node.value ?? ''));
      if (!m?.[1]) return undefined;
      return [ctx.schema.text(m[1], ctx.schema.marks.code!.create({ engine: 'r' }).addToSet(marks))];
    },
  },

  serialize: {
    block(node) {
      if (node.type.name !== 'code_chunk') return undefined;
      const text = node.textContent;
      let fence = String(node.attrs.fence || '```');
      while (text.includes(fence)) fence += '`';
      // Each line ended, an empty last line too: it is a line of the chunk (0136).
      return `${fence}{${node.attrs.header}}\n${text}${text ? '\n' : ''}${fence}`;
    },
    code(text: string, mark: Mark) {
      if (!mark.attrs.engine) return undefined;
      const ticks = text.includes('`') ? '``' : '`';
      return `${ticks}${mark.attrs.engine} ${text}${ticks}`;
    },
  },

  // A chunk's language and run (0428 §3); Pandoc's for the rest.
  semantics: { code: chunkCode },
  headerFields: rmarkdownHeaderFields,

  // Code keeps its lines whole and scrolls sideways, as in RStudio.
  nodeViews: {
    code_chunk: { kind: 'code', language: 'r', header: { attr: 'header', prefix: '{', suffix: '}' }, run: { engineAttr: 'engine', parseHeader: knitrHeader }, wrap: false },
    code_block: { ...pandocNodeViews.code_block!, wrap: false } as NodeViewHint,
  },
});
