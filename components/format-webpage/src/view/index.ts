// What a saved page does in the client (1155): drawn in a frame, once its bytes have come from the host. The frame's
// sandbox is what holds: no script runs in it, it sends no form, and its origin is its own, so it reads nothing of
// Kuraa's; its links may open the browser. Browser only; the host never loads this.
import type { FormatView } from '@kuraa-writer/format-kit';
import { isArchive, pageText, pageToShow } from './page.js';

const S = {
  loading: 'Loading…',
  failed: (why: string) => `The page could not be had: ${why}`,
  again: 'Try again',
  archive: 'This page was saved as several files, which cannot be shown here. Save it to open it in a browser.',
};

export const webpageView: FormatView = {
  mount(element, ctx) {
    const root = document.createElement('div');
    root.className = 'format-webpage-root';
    root.dataset.testid = 'webpage-file';
    element.append(root);
    let stop = new AbortController();
    let url: string | null = null;

    const say = (text: string, again?: () => void) => {
      const p = document.createElement('p');
      p.className = 'format-webpage-note';
      p.textContent = text;
      root.replaceChildren(p);
      if (!again) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = S.again;
      button.onclick = again;
      p.append(' ', button);
    };
    async function show() {
      stop = new AbortController();
      const { signal } = stop;
      say(S.loading);
      try {
        const bytes = new Uint8Array(await (await ctx.file({ signal })).arrayBuffer());
        if (signal.aborted) return;
        if (isArchive(bytes)) return say(S.archive);
        url = URL.createObjectURL(new Blob([pageToShow(pageText(bytes))], { type: 'text/html' }));
        const frame = document.createElement('iframe');
        frame.className = 'format-webpage-frame';
        frame.setAttribute('sandbox', 'allow-popups allow-popups-to-escape-sandbox');
        frame.referrerPolicy = 'no-referrer';
        frame.title = ctx.name;
        frame.dataset.testid = 'webpage-frame';
        frame.src = url;
        root.replaceChildren(frame);
      } catch (e) {
        if (!signal.aborted) say(S.failed(e instanceof Error ? e.message : String(e)), () => void show());
      }
    }
    void show();
    return () => {
      stop.abort();
      if (url) URL.revokeObjectURL(url);
      root.remove();
    };
  },
};
