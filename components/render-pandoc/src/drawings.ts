// Blocks drawn by block renderers (0196, step 12), the host's for this render: each fenced block of a language and
// text given shown as its drawing, an image in a paragraph of its own, where pandoc has the block. Pandoc reads a
// block written as a chunk (```{mermaid}, Quarto's) as no block at all, so those of a language drawn are first written
// as a class (```{.mermaid}).
import { renderDrawingText, type RenderDrawing } from '@kuraa-writer/run-kit';

/** A document's text with its blocks written as chunks of the languages drawn (```{mermaid …}) written as classes (```{.mermaid}). */
export function chunksAsClasses(text: string, drawings: RenderDrawing[] | undefined): string {
  if (!drawings?.length) return text;
  const languages = new Set(drawings.map((d) => d.language));
  return text.replace(/^([ \t]*)(`{3,}|~{3,})[ \t]*\{[ \t]*([A-Za-z0-9_+.-]+)(?=[\s,}])[^}\n]*\}[ \t]*$/gm, (line, indent: string, fence: string, language: string) =>
    (languages.has(language.toLowerCase()) ? `${indent}${fence}{.${language.toLowerCase()}}` : line));
}

type Block = { t?: string; c?: unknown };

/**
 * The tree's code blocks drawn: each whose first class and text are a drawing's, the image at `at(drawing)` in its
 * place (changed in place). The number placed.
 */
export function placeDrawings(tree: unknown, drawings: RenderDrawing[] | undefined, at: (d: RenderDrawing) => string): number {
  if (!drawings?.length) return 0;
  const byKey = new Map(drawings.map((d) => [`${d.language}\n${d.text}`, d]));
  let placed = 0;
  const visit = (v: unknown): void => {
    if (!v || typeof v !== 'object') return;
    if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) {
        const n = v[i] as Block;
        if (n && n.t === 'CodeBlock' && Array.isArray(n.c)) {
          const [attr, text] = n.c as [[string, string[], unknown], string];
          const language = attr?.[1]?.[0]?.toLowerCase();
          const d = language ? byKey.get(`${language}\n${renderDrawingText(String(text))}`) : undefined;
          if (d) {
            v[i] = { t: 'Para', c: [{ t: 'Image', c: [['', ['kuraa-drawing'], []], [], [at(d), '']] }] };
            placed++;
            continue;
          }
        }
        visit(n);
      }
      return;
    }
    for (const x of Object.values(v)) visit(x);
  };
  visit(tree);
  return placed;
}
