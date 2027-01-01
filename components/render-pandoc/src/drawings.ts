// Blocks drawn by block renderers (0196, step 12), the host's for this render: each fenced block of a language and
// text given shown as its drawing, an image in a paragraph of its own, where pandoc has the block. Pandoc reads a
// block written as a chunk (```{mermaid}, ```{r}: Quarto's) as no block at all, so each is first written as a class
// (```{.mermaid}).
import { renderDrawingText, type RenderDrawing } from '@kuraa-writer/run-kit';

const FENCE = /^([ \t>]*)(`{3,}|~{3,})(.*)$/;
/** A chunk's braces: its language, then its label and options. */
const CHUNK = /^[ \t]*\{[ \t]*([A-Za-z][A-Za-z0-9_+.-]*)(?=[\s,}])[^}]*\}[ \t]*$/;
/** A chunk's options in lines at its top (Quarto's `#| echo: false`, by its language's comments). */
const OPTION = /^[ \t>]*(?:#|\/\/|%%|--)\|/;

/**
 * A document's text with its blocks written as chunks (```{r plot, echo=FALSE}) written as classes (```{.r}), which
 * Pandoc reads as blocks of code: shown, not run (1158). The options at the top of one go, but in a block drawn, whose
 * text is matched as it is. A chunk shown within another block of code is left.
 */
export function chunksAsClasses(text: string, drawings?: RenderDrawing[]): string {
  const drawn = new Set(drawings?.map((d) => d.language));
  let open: string | null = null;
  let options = false;
  return text.split('\n').flatMap((line) => {
    const m = FENCE.exec(line.replace(/\r$/, ''));
    if (open !== null) {
      if (m && m[2]!.startsWith(open) && !m[3]!.trim()) open = null;
      else if (options && OPTION.test(line)) return [];
      options = false;
      return [line];
    }
    // A fence of backticks has none after it: `` ```x``` `` is code within a line.
    if (!m || (m[2]!.startsWith('`') && m[3]!.includes('`'))) return [line];
    open = m[2]!;
    const language = CHUNK.exec(m[3]!)?.[1]?.toLowerCase();
    if (!language) return [line];
    options = !drawn.has(language);
    return [`${m[1]}${m[2]}{.${language}}`];
  }).join('\n');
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
