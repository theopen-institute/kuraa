// A release's notes as the app shows them (0262): the update notice's Release notes dialog, and the updates window
// (Check for Updates…, which has its own since 0280: apps/tauri/src/release-notes.ts). They are the Markdown `pnpm release` had written (0261), in the
// release's latest.json, which is not signed: made HTML that is safe to put in a page. Any HTML of their own is shown
// as text, an image as its description (nothing is fetched), and a link is one only to an https address, opened by
// whoever shows them in the browser.
import MarkdownIt from 'markdown-it';

/** The most of the notes shown, in characters (the shell cuts them to this too). */
export const NOTES_MAX = 32_000;

const md = new MarkdownIt({ html: false, linkify: false, typographer: false });
md.validateLink = (url) => /^https:\/\//i.test(url.trim());
// An image as the words it is described by: nothing fetched.
md.renderer.rules.image = (tokens, i) => md.utils.escapeHtml(tokens[i]!.content);

/** The notes, Markdown, as HTML to show. */
export function releaseNotesHtml(text: string): string {
  return md.render(text.slice(0, NOTES_MAX));
}

/** The https address of a link clicked in the notes, if the click was on one; for whoever shows them to open it outside. */
export function linkClicked(e: MouseEvent): string | null {
  const a = (e.target as Element | null)?.closest?.('a[href]');
  if (!a) return null;
  e.preventDefault();
  const href = a.getAttribute('href') ?? '';
  return /^https:\/\//i.test(href) ? href : null;
}
