// Quote (docs/decisions/0215-quoting-a-pdf.md): a passage selected in a PDF of the workspace, put in the document last
// written in, at its cursor, with its citation and page, as the Library's Cite puts a citation there. Which reference
// the PDF is: as linked (`.kuraa/sources.json`, kept by the host half, following the PDF as it moves), else as its name
// says (`smith2020.pdf` where the workspace's bibliography has `smith2020`), else asked, once, and linked.
import { createApp, h } from 'vue';
import type { FeatureShown, FeatureShownContext, FileSelection, Json, Quotation } from '@kuraa/feature-kit/client';
import ChooseReference from './ChooseReference.vue';
import type { BibliographyEntry, SourceLink } from './index.js';
import { S } from './strings.js';
import type { ReferenceListItem } from './contract.js';
import { REFERENCE_SERVICE, type ReferenceService } from './contract.js';

/** Where a place is in a PDF, as a citation's locator says it: its printed page where it has one, else its page. */
function locatorOf(ctx: FeatureShownContext, offset: number): string | undefined {
  const label = ctx.places.pageLabel?.(offset) ?? null;
  const page = label ?? /^page=(\d+)$/.exec(ctx.places.fragment(offset)?.value ?? '')?.[1] ?? null;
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

/** Ask which reference the PDF is: a dialog over the page; null where none is chosen. */
function choose(ctx: FeatureShownContext): Promise<SourceLink | null> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'library-dialog';
    dialog.dataset.testid = 'choose-reference-dialog';
    document.body.append(dialog);
    const search = async (text: string): Promise<ReferenceListItem[]> => {
      const out: ReferenceListItem[] = [];
      const refs = ctx.service<ReferenceService>(REFERENCE_SERVICE);
      for (const s of (await refs?.sources()) ?? []) {
        for (const l of s.libraries) out.push(...(await refs!.items(s.id, l.id, { text, start: 0, limit: 8 }).catch(() => ({ items: [] }))).items);
      }
      return out.slice(0, 20);
    };
    const entries = async () => (await ctx.request('GET', 'entries')) as unknown as BibliographyEntry[];
    let done = false;
    const finish = (link: SourceLink | null) => {
      if (done) return;
      done = true;
      app.unmount();
      dialog.remove();
      resolve(link);
    };
    const app = createApp({ render: () => h(ChooseReference, { file: ctx.path.slice(ctx.path.lastIndexOf('/') + 1), entries, search, onChosen: (l: SourceLink) => finish(l), onCancel: () => finish(null) }) });
    app.mount(dialog);
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      finish(null);
    });
    dialog.showModal();
  });
}

export function quoteIn(ctx: FeatureShownContext): FeatureShown {
  async function quote(sel: FileSelection) {
    const text = ctx.places.text.slice(sel.from, sel.to).trim();
    if (!text) return;
    const locator = locatorOf(ctx, sel.from);
    try {
      const r = (await ctx.request('POST', 'source', { path: ctx.path })) as unknown as { link: SourceLink | null };
      let link = r.link;
      if (!link) {
        link = await choose(ctx);
        if (!link) return;
        await ctx.request('POST', 'link', { path: ctx.path, ...link } as unknown as Json);
      }
      const q: Quotation = { text, ...(locator ? { locator } : {}), ...link };
      if (await ctx.service<ReferenceService>(REFERENCE_SERVICE)?.quoteInDocument(q)) {
        ctx.places.clearSelection();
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
  return {
    selectionActions: (sel) => [{ label: S.quote, title: S.quoteTitle, testid: 'pdf-quote', run: () => void quote(sel) }],
  };
}
