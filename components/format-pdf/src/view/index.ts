// What a PDF does in the client (0198): its pages drawn by pdf.js, with the
// viewer it shares with components (./PdfView.vue, 0334), once its bytes have
// come from the host. Browser only; the host never loads this.
//
// The view itself (./mount.ts: pdf.js, its viewer, the viewer's stylesheet) is
// loaded the first time a PDF is shown, not as the app starts (0664).
import type { FormatView } from '@kuraa-writer/format-kit';

/** What it says while the view itself cannot be loaded. */
const S = {
  failed: (why: string) => `The PDF viewer could not be loaded: ${why}`,
};

export const pdfView: FormatView = {
  mount(element, ctx) {
    let gone = false;
    let unmount: (() => void) | undefined;
    import('./mount.js').then(
      ({ mountPdf }) => {
        if (!gone) unmount = mountPdf(element, ctx);
      },
      (e: unknown) => {
        if (gone) return;
        const p = document.createElement('p');
        p.setAttribute('role', 'alert');
        p.textContent = S.failed(e instanceof Error ? e.message : String(e));
        element.replaceChildren(p);
      },
    );
    return () => {
      gone = true;
      unmount?.();
    };
  },
};
