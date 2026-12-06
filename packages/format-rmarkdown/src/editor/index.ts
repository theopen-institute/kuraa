// The R Markdown editor: the Pandoc editor, plus knitr chunks. A fence with a
// header in braces (```{r label, echo=FALSE}) makes a chunk, by Enter or a
// space; ⌥⌘I inserts an empty R chunk. Running chunks is the editor's (what a chunk runs is the type's
// `semantics.code`, 0428 §3); how a chunk looks is this module's (`views`).
import { createPandocEditor, insertNode } from '@kuraa-writer/format-pandoc/editor-contract';
import type { FormatEditor } from '@kuraa-writer/format-kit/prosemirror';

const chunkAttrs = (header: string) => ({ header, engine: /^\s*([A-Za-z][\w-]*)/.exec(header)?.[1] ?? 'r' });

export const rmarkdownEditor: FormatEditor = {
  label: 'R Markdown editing',
  description: 'Markdown editing, plus fences that make code chunks, ⌥⌘I for a new R chunk, and R Markdown’s header fields.',
  ...createPandocEditor({
    fence(info, schema) {
      const chunk = schema.nodes.code_chunk;
      return chunk && info.startsWith('{') ? { type: chunk, attrs: chunkAttrs(info.slice(1, -1)) } : null;
    },
    keys: (schema) => ({ 'Mod-Alt-i': insertNode(schema.nodes.code_chunk) }),
    // Listed with the client's keys for running chunks (its group has this title).
    help: [
      { group: 'Code chunks', does: 'New R chunk', type: '```{r}', enter: true, keys: ['Mod-Alt-i'], note: 'options in the braces: {r label, echo=FALSE}' },
    ],
    // Code keeps its lines whole and scrolls sideways, as in RStudio.
    views: {
      code_chunk: { kind: 'code', language: 'r', header: { attr: 'header', prefix: '{', suffix: '}' }, wrap: false },
      // Pandoc's code block (its `pandocViews`), its lines kept whole too.
      code_block: { kind: 'code', languageAttr: 'info', wrap: false },
    },
  }),
};
