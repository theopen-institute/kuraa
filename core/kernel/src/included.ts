// Documents included in another (1157, 1158): the text of each put where its format says it goes
// (`Reference.included`), for what leaves the workspace as one document: an export, a page published, a book.
import { relativeTarget, rewriteReferences, workspacePath } from './references.js';
import type { DocumentType } from './index.js';

/** The most documents put into one: past it (each including the next twice, say) the rest are said as missing. */
const MOST = 1_000;

/** A document not put in: the file named, the document that names it, and whether it is that one, or one it is within. @since feature-kit 7.4 */
export interface NotIncluded {
  file: string;
  by: string;
  loop?: true;
}

/**
 * A document's text with those it includes put in, and those they include in turn: each without its header, as its
 * lines are indented or quoted where it goes, and what it refers to (an image, a link) written from the document it is
 * put in. One that cannot be read, or that would include itself, is left out, and named in `missing`. Changes nothing
 * in the workspace.
 * @since feature-kit 7.4
 */
export async function withIncludes(path: string, text: string, o: {
  typeOf(path: string): Pick<DocumentType, 'references' | 'header'> | undefined;
  read(path: string): Promise<string | null>;
}): Promise<{ text: string; missing: NotIncluded[] }> {
  const missing: NotIncluded[] = [];
  let count = 0;
  const put = async (doc: string, source: string, within: readonly string[]): Promise<string> => {
    const refs = (o.typeOf(doc)?.references?.(source) ?? []).filter((r) => r.included);
    let out = '';
    let done = 0;
    for (const r of refs) {
      const { from, to } = r.included!;
      const at = workspacePath(doc, r.target);
      const loop = !!at && within.includes(at);
      const theirs = at && !loop && count < MOST ? await o.read(at) : null;
      let body = '';
      if (at === null || theirs === null) missing.push({ file: at ?? r.target, by: doc, ...(loop ? { loop } : {}) });
      else {
        count++;
        const type = o.typeOf(at);
        body = await put(at, type?.header?.body(theirs) ?? theirs, [...within, at]);
        body = (rewriteReferences(body, type?.references?.(body) ?? [], at, doc, () => null) ?? body).trim();
        // In a list's item or a quotation, every line of it is.
        const before = source.slice(source.lastIndexOf('\n', from - 1) + 1, from).replace(/[^\s>]/g, ' ');
        if (before) body = body.replace(/\n(?!\r?\n|$)/g, `\n${before}`).replace(/\n(?=\r?\n)/g, `\n${before.trimEnd()}`);
      }
      out += source.slice(done, from) + body;
      done = to;
    }
    return refs.length ? out + source.slice(done) : source;
  };
  return { text: await put(path, text, [path]), missing };
}

/** What is said of documents not put in, each named as the one that includes it writes it. @since feature-kit 7.4 */
export const notIncludedText = (missing: readonly NotIncluded[]): string =>
  missing.map((m) => (m.loop ? `${m.by} includes ${m.file === m.by ? 'itself' : `${relativeTarget(m.by, m.file)}, which includes it`}.` : `${relativeTarget(m.by, m.file)}, which ${m.by} includes, is not there.`)).join(' ');
