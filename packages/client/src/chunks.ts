// The runnable chunks an editor finds in its document (0423 §4, the editor's half of runs: its runner is the core's,
// `kuraa.code` 1.1): each by its type's hints, its header read as its format reads it, its code as it reads now. Their
// hashes, which runs name them by, are the runner's to make.
import type { NodeViewHint } from '@kuraa-writer/kernel';
import type { CodeChunkFound } from '@kuraa-writer/feature-kit/client';
import type { Node as PMNode } from 'prosemirror-model';

type RunHint = Extract<NodeViewHint, { kind: 'code' }>;

/**
 * A runnable block's header read as its format reads it (`run.parseHeader`: knitr's, R Markdown's); a format that
 * says nothing: its first word the engine, no label.
 */
function parseHeader(header: string, hint: RunHint): { engine: string; label: string | null } {
  if (hint.run?.parseHeader) return hint.run.parseHeader(header);
  return { engine: (/^[A-Za-z][\w-]*/.exec(header.trim())?.[0] ?? '').toLowerCase(), label: null };
}

/** A runnable block's header, engine and label, without reading its code. */
function headerOf(node: PMNode, hint: RunHint): { header: string; engine: string; label: string | null } {
  const header = hint.header ? String(node.attrs[hint.header.attr] ?? '') : '';
  const parsed = parseHeader(header, hint);
  const engine = parsed.engine || String(node.attrs[hint.run!.engineAttr] ?? '').toLowerCase();
  return { header: header || engine, engine, label: parsed.label };
}

/** The engine a runnable block names (`r`), cheaply: for deciding whether it can run. */
export const engineOf = (node: PMNode, hint: RunHint): string => headerOf(node, hint).engine;

export function chunkOf(node: PMNode, hint: RunHint, pos: number, index: number): CodeChunkFound {
  return { pos, index, ...headerOf(node, hint), code: node.textContent };
}

/** Every runnable block in a document, in order. */
export function collectChunks(doc: PMNode, hints: Record<string, NodeViewHint>): CodeChunkFound[] {
  const out: CodeChunkFound[] = [];
  doc.descendants((node, pos) => {
    const hint = hints[node.type.name];
    if (hint?.kind === 'code' && hint.run) out.push(chunkOf(node, hint, pos, out.length));
    return !node.isTextblock;
  });
  return out;
}
