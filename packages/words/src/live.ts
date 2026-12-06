// The open document's words, as the status item and the panel both show them
// (0094): counted a moment after each change (not at every keystroke in a long
// document), and today's words asked of the host again soon after.
import { onBeforeUnmount, ref } from 'vue';
import type { DocumentHeader, PageContext } from '@kuraa-writer/feature-kit/client';
import { targetOf } from './count.js';
import { soon as askAgainSoon } from './session.js';

/**
 * The document whose words are counted: the panel's (the open document its surface is beside), or the inspector's
 * section's (0210, as the inspector gives it): its path, its header, its words now (null while it is not ready).
 */
export interface Counted {
  path(): string | null;
  header(): DocumentHeader | null;
  words(): number | null;
  onDocument(fn: () => void): () => void;
}

export function useLiveWords(page: PageContext, ctx: Counted) {
  const words = ref<number | null>(null);
  const target = ref<number | null>(null);
  const hasHeader = ref(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let shown: string | null = null;
  const count = () => {
    const path = ctx.path();
    const n = path ? ctx.words() : null;
    if (n === null) {
      words.value = null;
      return;
    }
    words.value = n;
    askAgainSoon(page);
    const header = ctx.header();
    hasHeader.value = !!header;
    target.value = targetOf(header?.get('target-words'));
  };
  const later = () => {
    // Another document: at once; the same one, a moment after typing.
    if (ctx.path() !== shown) {
      shown = ctx.path();
      clearTimeout(timer);
      count();
      return;
    }
    clearTimeout(timer);
    timer = setTimeout(count, 250);
  };
  const stop = ctx.onDocument(later);
  // The view may not be ready as this is drawn: asked again shortly.
  const first = setTimeout(count, 50);
  count();
  onBeforeUnmount(() => {
    stop();
    clearTimeout(timer);
    clearTimeout(first);
  });
  return { words, target, hasHeader, recount: count };
}
