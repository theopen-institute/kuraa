// When the page is kept for the next one to start from (1100, lastAnswers.ts): as what it would start from changes, not
// only as it is left (1103). A phone's app closed from the app switcher is stopped as it goes to the background: what
// its page keeps then is not kept, and may never have been asked for. So it is kept as the host answers something
// otherwise than was kept, as a document shown opens, and as the host has written one (each room says so: what is kept
// is then what the file holds); and as the page is left all the same, for what was typed since.
import { onScopeDispose, ref, watch } from 'vue';
import { keepLast, onAnswered, type LeftDocument } from './lastAnswers.js';

/** A pane's document, as it would be kept. */
export interface ShownDocument {
  path: string;
  /** Its text as it is now; null while it is still opening. */
  text(): string | null;
  /** It may be changed here. */
  may: boolean;
  /** When the host last wrote it to its file, as its room says. */
  written: string | null;
  /** It is open: its surface has said so. */
  open: boolean;
}

export interface KeptPageContext {
  /** The open workspace's address; null while there is none, or it is not to be kept (its settings are being edited). */
  baseUrl(): string | null;
  /** The documents shown, one a pane: those with a file. */
  shown(): readonly ShownDocument[];
}

export function useKeptPage(ctx: KeptPageContext): void {
  /**
   * Kept whole, or not at all: while a document shown is still opening, or a past version is shown in its place, what
   * was kept before stands, which has its text. Kept without it, a page left in its first second would start the next
   * one with nothing to show.
   */
  function keep() {
    const at = ctx.baseUrl();
    if (at === null) return;
    const left: LeftDocument[] = [];
    for (const d of ctx.shown()) {
      const text = d.open ? d.text() : null;
      if (text === null) return;
      left.push({ path: d.path, text, may: d.may });
    }
    keepLast(at, left);
  }

  const answered = ref(0);
  const stop = onAnswered(() => answered.value++);
  // Several at once (a start's answers) are one: told after the page is drawn with them.
  watch(() => JSON.stringify([answered.value, ctx.baseUrl(), ctx.shown().map((d) => [d.path, d.open, d.may, d.written])]), keep, { flush: 'post' });

  const hidden = () => {
    if (document.visibilityState === 'hidden') keep();
  };
  document.addEventListener('visibilitychange', hidden);
  window.addEventListener('pagehide', keep);
  onScopeDispose(() => {
    stop();
    document.removeEventListener('visibilitychange', hidden);
    window.removeEventListener('pagehide', keep);
  });
}
