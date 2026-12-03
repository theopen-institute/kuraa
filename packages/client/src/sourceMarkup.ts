// The Source view's markup (decision 0274, step 6): a document's Markdown in the face and column of the rich view, its
// syntax dimmed, never hidden and always editable, and the markers that begin a line (a heading's #, a list's - or 1.,
// a quotation's >) hung in the left margin, so the text's edge stays straight as it does on a page. The header (YAML
// front matter) is read as YAML, not as Markdown, whose `---` under a line would make it a heading.
import { RangeSetBuilder, type Extension } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { syntaxHighlighting, syntaxTree } from '@codemirror/language';
import { markdown } from '@codemirror/lang-markdown';
import { yamlFrontmatter } from '@codemirror/lang-yaml';
import { tags as t, tagHighlighter } from '@lezer/highlight';

/** Markdown's own characters (`#`, `*`, `` ` ``, `[`, `](`, `>`, `-`), a code block's language and a link's label, a rule: dimmed. */
const markupHighlighter = tagHighlighter([
  { tag: [t.processingInstruction, t.labelName, t.contentSeparator], class: 'tok-mark' },
  { tag: t.url, class: 'tok-url' },
  { tag: t.monospace, class: 'tok-code' },
]);

/** The markers hung in the margin: each a line's first, after its indentation. */
const HUNG = new Set(['HeaderMark', 'ListMark', 'QuoteMark']);
const hung = Decoration.mark({ class: 'cm-hung' });

/** The markers that begin a line in the part of the document shown, each with the space after it. */
function hungMarkers(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const { doc } = view.state;
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(view.state).iterate({
      from,
      to,
      enter(node) {
        if (!HUNG.has(node.name)) return;
        const line = doc.lineAt(node.from);
        // Only what begins its line: a heading's closing #s, or a second > in a nested quote, stay where they are.
        if (doc.sliceString(line.from, node.from).trim()) return;
        // An empty heading or item (`#` alone) has nothing to hang it beside.
        const end = doc.sliceString(node.to, node.to + 1) === ' ' ? node.to + 1 : node.to;
        if (end >= line.to) return;
        builder.add(node.from, end, hung);
      },
    });
  }
  return builder.finish();
}

const hangMarkers = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  constructor(view: EditorView) {
    this.decorations = hungMarkers(view);
  }
  update(u: ViewUpdate) {
    if (u.docChanged || u.viewportChanged || syntaxTree(u.startState) !== syntaxTree(u.state)) this.decorations = hungMarkers(u.view);
  }
}, { decorations: (v) => v.decorations });

/**
 * The Source view's Markdown: its language (the header as YAML), its markup dimmed, markers hung, and each line's
 * direction its own (0274, step 3), so a line in Hebrew runs right to left beside one in English.
 */
export function sourceMarkup(): Extension {
  return [
    yamlFrontmatter({ content: markdown() }),
    syntaxHighlighting(markupHighlighter),
    hangMarkers,
    EditorView.perLineTextDirection.of(true),
  ];
}
