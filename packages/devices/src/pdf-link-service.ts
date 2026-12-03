// The person's PDF links (0251) in the page: the service the Devices feature's client half offers (0298, step 2),
// `devices.pdf-links`, made from its own context and asking its own routes (its part for the person, pdf-link-part.ts).
// What is done through it is said to whoever listens, so every view of links looks again: the Devices view's, a
// device's document's page, the Library's item page.
import type { FeatureClientContext, Json } from '@kuraa/feature-kit/client';
import type { PdfLinkMatch, PdfLinkService, PdfLinkTarget, PdfLinkView } from './contract.js';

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
  const get = async <T>(path: string) => (await ctx.request('GET', path)) as unknown as T;
  const post = async <T>(path: string, body: object) => (await ctx.request('POST', path, body as Json)) as unknown as T;
  const changed = <T>(v: T): T => {
    told();
    return v;
  };
  return {
    list: async () => (await get<{ links: PdfLinkView[] }>('pdf-links')).links,
    send: async (t: PdfLinkTarget) => changed((await post<{ link: PdfLinkView }>('pdf-links/send', t)).link),
    link: async (t) => changed((await post<{ link: PdfLinkView }>('pdf-links/link', t)).link),
    copy: (t) => post<{ written: number; notWritten: string[] }>('pdf-links/copy', t),
    match: async (device, document) => (await get<{ match: PdfLinkMatch | null }>(`pdf-links/match?device=${encodeURIComponent(device)}&document=${encodeURIComponent(document)}`)).match,
    keep: async (id) => changed((await post<{ link: PdfLinkView }>('pdf-links/keep', { id })).link),
    unlink: async (id) => {
      await post('pdf-links/unlink', { id });
      told();
    },
    onChange: (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}
