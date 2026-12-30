// Quote (docs/decisions/0215-quoting-a-pdf.md): a passage selected in a PDF, put in the document last
// written in, at its cursor, with its citation and page, as the Library's Cite puts a citation there. Which reference
// the PDF is: the item it is a file of, for one of a library's (1117); else as linked (`.kuraa/sources.json`, kept by the host half, following the PDF as it moves), else as its name
// says (`smith2020.pdf` where the workspace's bibliography has `smith2020`), else asked, once, and linked.
import { createApp, h } from 'vue';
import type { FeatureMenuItem, FileSelection, PageContext } from '@kuraa-writer/page-kit';
import type { ShownFile, ShownParts } from '@kuraa-writer/editor/contract';
import ChooseReference from './ChooseReference.vue';
import type { SourceLink } from './index.js';
import { ENTRIES, LINK_PDF, PDF_SOURCE } from './routes.js';
import { S } from './strings.js';
import { REFERENCE_SERVICE, type Quotation, type ReferenceListItem } from './contract.js';

type FilePlaces = ShownFile['places'];

/** Where a place is in a PDF, as a citation's locator says it: its printed page where it has one, else its page. */
function locatorOf(places: FilePlaces, offset: number): string | undefined {
  const label = places.pageLabel?.(offset) ?? null;
  const page = label ?? /^page=(\d+)$/.exec(places.fragment(offset)?.value ?? '')?.[1] ?? null;
  return page ? `p. ${page}` : undefined;
}

/** The quotation as Markdown, to paste where no document is open to take it (`key` known): short inline, long a block quote. */
export function quotationMarkdown(text: string, key: string, locator?: string): string {
  const paragraphs = text.split(/\n[ \t]*\n/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
  // What Pandoc would read as markup, written as itself.
  const esc = (s: string) => s.replace(/[\\`*_[\]<>#@$~^|]/g, '\\$&');
  const cite = `[@${/^[\p{L}\p{N}_][\p{L}\p{N}_:.#$%&+?<>~/-]*$/u.test(key) && !/[:.#$%&+?<>~/-]$/.test(key) ? key : `{${key}}`}${locator ? `, ${locator}` : ''}]`;
  const block = paragraphs.length > 1 || (paragraphs[0] ?? '').split(' ').length > 40;
  if (!block) return `“${esc(paragraphs[0] ?? '')}” ${cite}`;
  return paragraphs.map((p, i) => `> ${esc(p)}${i === paragraphs.length - 1 ? ` ${cite}` : ''}`).join('\n>\n');
}

/** Ask which reference the PDF is: a dialog of the window's over the page (0417); null where none is chosen. */
function choose(ctx: PageContext, file: ShownFile): Promise<SourceLink | null> {
  return new Promise((resolve) => {
    const search = async (text: string): Promise<ReferenceListItem[]> => {
      const out: ReferenceListItem[] = [];
      const refs = ctx.service(REFERENCE_SERVICE);
      for (const s of (await refs?.sources()) ?? []) {
        for (const l of s.libraries) out.push(...(await refs!.items(s.id, l.id, { text, start: 0, limit: 8 }).catch(() => ({ items: [] }))).items);
      }
      return out.slice(0, 20);
    };
    const entries = () => ctx.route(ENTRIES);
    let chosen: SourceLink | null = null;
    const dialog = ctx.window.dialog((box, shown) => {
      const finish = (link: SourceLink | null) => {
        chosen = link;
        shown.close();
      };
      const app = createApp({ render: () => h(ChooseReference, { file: file.path.slice(file.path.lastIndexOf('/') + 1), entries, search, onChosen: (l: SourceLink) => finish(l), onCancel: () => finish(null) }) });
      app.mount(box);
      return () => app.unmount();
    }, { label: S.chooseTitle, testid: 'choose-reference-dialog', className: 'library-dialog' });
    void dialog.closed.then(() => resolve(chosen));
  });
}

/**
 * Quote for a passage selected: put in the document last written in, with its page and its reference (`linked`: which it
 * is; null where none was chosen).
 */
function quoteAction(ctx: PageContext, places: FilePlaces, linked: () => Promise<SourceLink | null>) {
  async function quote(sel: FileSelection) {
    const text = places.text.slice(sel.from, sel.to).trim();
    if (!text) return;
    const locator = locatorOf(places, sel.from);
    try {
      const link = await linked();
      if (!link) return;
      const q: Quotation = { text, ...(locator ? { locator } : {}), ...link };
      if (await ctx.service(REFERENCE_SERVICE)?.quoteInDocument(q)) {
        places.clearSelection();
        ctx.notify(link.key ? S.quoted(link.key) : S.quotedItem);
        return;
      }
      // No document to quote in: copied, where the key is known, to paste where wanted.
      if (link.key && navigator.clipboard) {
        await navigator.clipboard.writeText(quotationMarkdown(text, link.key, locator));
        ctx.notify(S.copied);
      } else ctx.notify(S.noDocumentToQuote, 'warn');
    } catch (e) {
      ctx.notify(S.quoteFailed(ctx.explain(e).text), 'warn');
    }
  }
  return (sel: FileSelection): FeatureMenuItem[] => [{ label: S.quote, title: S.quoteTitle, testid: 'pdf-quote', run: () => void quote(sel) }];
}

/** Quote in a PDF of the workspace. */
export function quoteIn(ctx: PageContext, file: ShownFile): ShownParts {
  return {
    selectionActions: quoteAction(ctx, file.places, async () => {
      const r = await ctx.route(PDF_SOURCE, { body: { path: file.path } });
      if (r.link) return r.link;
      const link = await choose(ctx, file);
      if (link) await ctx.route(LINK_PDF, { body: { path: file.path, ...link } });
      return link;
    }),
  };
}

/** Quote in a PDF of an item of a library (1117), whose reference is the item. */
export const quoteFrom = (ctx: PageContext, item: string, places: FilePlaces) => quoteAction(ctx, places, () => Promise.resolve({ id: item }));
