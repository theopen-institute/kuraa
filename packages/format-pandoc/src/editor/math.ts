// The TeX a Pandoc document defines outside its math, for the math the editor typesets (0495): its header's
// `header-includes`, as Pandoc puts it into a LaTeX document (`\newcommand{\R}{\mathbb{R}}`). Quarto's other way, a
// `$$` block of definitions in the text, the editor reads itself.
import type { Node as PMNode } from 'prosemirror-model';
import { parse as parseYaml } from 'yaml';

/** The header's text last read, and the definitions it gave: the header is read again only as it changes. */
let last: { header: string; tex: string } = { header: '', tex: '' };

/** The TeX of a header's `header-includes`: a string, or a list of them (raw blocks' `{=latex}` fences taken away). */
export function headerTex(header: string): string {
  if (!header.includes('header-includes')) return '';
  let meta: unknown;
  try {
    meta = parseYaml(header);
  } catch {
    // A header being typed.
    return '';
  }
  const includes = meta && typeof meta === 'object' ? (meta as Record<string, unknown>)['header-includes'] : null;
  const list = Array.isArray(includes) ? includes : [includes];
  return list
    .filter((x): x is string => typeof x === 'string')
    .map((x) => x.replace(/^\s*```\s*\{=(?:latex|tex)\}\s*\n?|\n?\s*```\s*$/g, ''))
    .join('\n');
}

/** What a document's header defines for its math. */
export function texDefinitions(doc: PMNode): string {
  const header = doc.firstChild?.type.name === 'front_matter' ? doc.firstChild.textContent : '';
  if (header !== last.header) last = { header, tex: headerTex(header) };
  return last.tex;
}
