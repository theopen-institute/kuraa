// A release's notes as the updates window shows them (0262), the shell's own (0280): the notes change with every
// release, and the client's renderer (packages/client's releaseNotes.ts, its update notice's) with the client, so the
// window bundling that one made either a new shell. This one changes only when it, or the markdown-it apps/tauri pins
// exactly, does. They are the Markdown `pnpm release` had written (0261), in the release's latest.json, which is not
// signed: made HTML that is safe to put in a page. Any HTML of their own is shown as text, an image as its description
// (nothing is fetched), and a link is one only to an https address, which the window opens in the browser.
import MarkdownIt from 'markdown-it';

/** The most of the notes shown, in characters (the shell cuts them to this too). */
const NOTES_MAX = 32_000;

const md = new MarkdownIt({ html: false, linkify: false, typographer: false });
md.validateLink = (url) => /^https:\/\//i.test(url.trim());
// An image as the words it is described by: nothing fetched.
md.renderer.rules.image = (tokens, i) => md.utils.escapeHtml(tokens[i]!.content);

/** The notes, Markdown, as HTML to show. */
export function releaseNotesHtml(text: string): string {
  return md.render(text.slice(0, NOTES_MAX));
}

/**
 * Several releases' notes (0296), newest first, as HTML to show: each under its version, a link to its page where it
 * has an https one. One release's alone are as releaseNotesHtml has them.
 */
export function releasesHtml(releases: { version: string; notes?: string | null; text: string }[], heading: (version: string) => string): string {
  if (releases.length === 1) return releaseNotesHtml(releases[0]!.text);
  const esc = md.utils.escapeHtml;
  return releases
    .map((r) => {
      const name = esc(heading(r.version));
      const title = r.notes && /^https:\/\//i.test(r.notes) ? `<a href="${esc(r.notes)}">${name}</a>` : name;
      return `<section class="release"><h2 class="version">${title}</h2>\n${releaseNotesHtml(r.text)}</section>\n`;
    })
    .join('');
}
