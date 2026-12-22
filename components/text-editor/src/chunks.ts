// The runnable chunks an editor finds in its document (0423 §4, the editor's half of runs: its runner is Running code's,
// `code.runner`, 1000 M2): each as its type reads it (0428 §3: `semantics.code`, a block that runs, its engine, label and
// header as its format reads them), its code as it reads now. Their hashes, which runs name them by, are the runner's
// to make.
import type { DocumentSemantics } from '@kuraa-writer/format-kit';
import type { CodeChunkFound } from '@kuraa-writer/code/contract';
import type { Node as PMNode } from 'prosemirror-model';

/** What a type says of a block of code (`semantics.code`). */
export type CodeReader = NonNullable<DocumentSemantics['code']>;
/** A block that runs, as its type reads it. */
export type CodeRun = NonNullable<NonNullable<ReturnType<CodeReader>>['run']>;

/** A runnable block as a chunk: its header, engine and label as its format reads them, and its code. */
export function chunkOf(node: PMNode, run: CodeRun, pos: number, index: number): CodeChunkFound {
  return { pos, index, header: run.raw, engine: run.engine, label: run.label, code: node.textContent };
}

/** Every runnable block in a document, in order, as its type reads them (`code`: none where it gives none). */
export function collectChunks(doc: PMNode, code: CodeReader | undefined): CodeChunkFound[] {
  const out: CodeChunkFound[] = [];
  if (!code) return out;
  doc.descendants((node, pos) => {
    const run = code(node)?.run;
    if (run) out.push(chunkOf(node, run, pos, out.length));
    return !node.isTextblock;
  });
  return out;
}
