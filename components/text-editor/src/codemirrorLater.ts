// CodeMirror, loaded when first wanted (0996): by a code block first shown, a lines document (a source file) highlighted,
// a Source view or a past version's source; not before the files and a document with none of these show. Until it has
// come, a code block is drawn as its plain text (nodeviews.ts), and a source file unhighlighted (lines.ts). This module
// imports none of it, so what imports this is read without it; `codemirror.ts` is what is loaded.
import type { HighlightLanguage } from '@kuraa-writer/format-kit';

export type CodeMirrorKit = typeof import('./codemirror.js');

let kit: CodeMirrorKit | null = null;
let loading: Promise<CodeMirrorKit> | null = null;

/** CodeMirror and the editor's languages, if they have come; null until then. */
export const codemirror = (): CodeMirrorKit | null => kit;

/** CodeMirror and the editor's languages, loaded once; one that could not be loaded is asked for again the next time. */
export function loadCodemirror(): Promise<CodeMirrorKit> {
  return (loading ??= import('./codemirror.js').then(
    (m) => (kit = m),
    (e: unknown) => {
      loading = null;
      throw e;
    },
  ));
}

/** How long after a document can first be typed in CodeMirror is loaded, the page idle (`loadCodemirrorSoon`). */
const SOON_MS = 2000;
let soon = false;

/**
 * CodeMirror loaded a moment after a document that can be changed is first shown, as the page is idle: after the
 * files and the document, and before a code block is typed (```, which makes one to be typed in at once) or the Source
 * view asked for, where most likely it has come.
 */
export function loadCodemirrorSoon(): void {
  if (kit || loading || soon) return;
  soon = true;
  const load = () => void loadCodemirror().catch(() => undefined);
  setTimeout(() => (typeof requestIdleCallback === 'function' ? requestIdleCallback(load, { timeout: SOON_MS }) : load()), SOON_MS);
}

/** The formats' languages, as the page has them now: languages.ts reads them as it is next asked. */
let given: { readonly [name: string]: HighlightLanguage } = {};

/**
 * The formats' languages, as the page has them now (`kuraa.formats`' `languages`: their page halves', whether or not
 * their editing is on), set by the editor as it opens a document and as they change.
 */
export function setFormatLanguages(languages: { readonly [name: string]: HighlightLanguage }): void {
  given = languages;
}

export const formatLanguages = (): { readonly [name: string]: HighlightLanguage } => given;
