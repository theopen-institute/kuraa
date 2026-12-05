// The person's PDF links (0251) in the page: the service the Devices feature's client half offers (0298, step 2),
// `devices.pdf-links`, made from its own context and asking its own routes (its part for the person, pdf-link-part.ts).
// What is done through it is said to whoever listens, so every view of links looks again: the Devices view's, a
// device's document's page, the Library's item page.
import type { FeatureClientContext } from '@kuraa/feature-kit/client';
import type { PdfLinkService, PdfLinkTarget } from './contract.js';
import { PDF_LINK_COPY, PDF_LINK_KEEP, PDF_LINK_LINK, PDF_LINK_MATCH, PDF_LINK_SEND, PDF_LINK_UNLINK, PDF_LINKS } from './routes.js';

/** Told when links are made, kept or ended in this page: one set for the page, whichever context asked. */
const listeners = new Set<() => void>();

function told(): void {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch (e) {
      console.error('[kuraa] a view of PDF links failed on a change', e);
    }
  }
}

export function pdfLinkService(ctx: FeatureClientContext): PdfLinkService {
  const changed = <T>(v: T): T => {
    told();
    return v;
  };
  return {
    list: async () => (await ctx.route(PDF_LINKS)).links,
    send: async (t: PdfLinkTarget) => changed((await ctx.route(PDF_LINK_SEND, { body: t })).link),
    link: async (t) => changed((await ctx.route(PDF_LINK_LINK, { body: t })).link),
    copy: (t) => ctx.route(PDF_LINK_COPY, { body: t }),
    match: async (device, document) => (await ctx.route(PDF_LINK_MATCH, { query: { device, document } })).match,
    keep: async (id) => changed((await ctx.route(PDF_LINK_KEEP, { body: { id } })).link),
    unlink: async (id) => {
      await ctx.route(PDF_LINK_UNLINK, { body: { id } });
      told();
    },
    onChange: (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}
