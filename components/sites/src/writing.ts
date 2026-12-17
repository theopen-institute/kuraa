// What a site's document becomes in the workspace (0873): a document whose header carries what Kuraa's documents carry
// (its title, Document details' status, keywords and synopsis, Pandoc's author and date) and the link's own fields
// (what it is on the site, which site, who linked it), its body the site's HTML made Markdown, and beside it, in its
// own files (`<name>.md.files/`), the images it shows and the site's record of it whole. Pure functions, over text.
import type { Json } from '@kuraa-writer/feature-kit';
import { folderName, kuraaField, MAX_IMAGE_BYTES, sniffImage } from '@kuraa-writer/feature-kit/workspace';

/** The header field naming a site's document a document is linked to (`kuraa-ghost-document`), as Devices' are named. */
export const documentField = (kind: string) => kuraaField(`${kind}-document`);
/** The header field naming the site it is on, by its address: a workspace may hold places linked to several. */
export const siteField = (kind: string) => kuraaField(`${kind}-site`);

/** The most images kept beside one document. */
export const MOST_IMAGES = 200;

/** A folder's name made from a site's name for it (a year, Drafts): what every computer can hold. */
export const placeName = (name: string) => folderName(name);

/** A document's file's name from the site's (its slug): what every computer can hold, never starting with a dot. */
export function fileName(name: string): string {
  const s = name.normalize('NFC').replace(/[<>:"\\|?*/\x00-\x1f]+/g, '-').replace(/^[.\s-]+/, '').replace(/[.\s]+$/, '').slice(0, 120);
  return s || 'untitled';
}

/** The images a document's HTML shows: each `img`'s `src`, as written, once each, in order. */
export function imagesIn(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/<img\b[^>]*?\ssrc\s*=\s*("([^"]*)"|'([^']*)')/gi)) {
    const src = (m[2] ?? m[3] ?? '').replace(/&amp;/g, '&');
    if (src && !src.startsWith('data:') && !out.includes(src)) out.push(src);
  }
  return out;
}

/**
 * A name for a file kept beside a document, from its address: its last part, made safe, not among `taken`; ending as its
 * `type` does where the address does not say it (Unsplash's: `photo-1623…?fm=jpg`).
 */
export function fileNameOf(url: string, taken: ReadonlySet<string>, type: string | null = null): string {
  let last: string;
  try {
    last = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '');
  } catch {
    last = url.split(/[?#]/)[0]!.split('/').pop() ?? '';
  }
  let base = fileName(last).replace(/\s+/g, '-') || 'image';
  if (type && !/\.(png|jpe?g|gif|webp|svg|avif)$/i.test(base)) base = `${base}.${type}`;
  if (!taken.has(base)) return base;
  const dot = base.lastIndexOf('.');
  const [stem, ext] = dot > 0 ? [base.slice(0, dot), base.slice(dot)] : [base, ''];
  for (let n = 2; ; n++) if (!taken.has(`${stem}-${n}${ext}`)) return `${stem}-${n}${ext}`;
}

/** An image the site gave, where it is one Kuraa keeps (a picture's bytes, not too large). */
export const keepable = (bytes: Uint8Array) => bytes.length > 0 && bytes.length <= MAX_IMAGE_BYTES && sniffImage(bytes) !== null;

/**
 * HTML with each image kept here shown from where it is kept (`here`: its address there → its path from the document),
 * and the other sizes the site offers of those taken off (`srcset`, `sizes`), which would show it from there again.
 */
export function withImagesHere(html: string, here: ReadonlyMap<string, string>): string {
  if (!here.size) return html;
  return html.replace(/<img\b[^>]*>/gi, (tag) => {
    const src = /\ssrc\s*=\s*("([^"]*)"|'([^']*)')/i.exec(tag);
    const at = src ? here.get((src[2] ?? src[3] ?? '').replace(/&amp;/g, '&')) : undefined;
    if (!src || at === undefined) return tag;
    return tag.replace(src[0], ` src="${at.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`).replace(/\s(srcset|sizes)\s*=\s*("[^"]*"|'[^']*')/gi, '');
  });
}

/** HTML as a page, for Pandoc to read. */
export const htmlPage = (html: string) => `<!DOCTYPE html>\n<html><head><meta charset="utf-8"></head><body>\n${html}\n</body></html>\n`;

/** HTML kept as it is in a Markdown document, where it could not be made Markdown: Pandoc's raw block. */
export const rawHtml = (html: string) => `\`\`\`{=html}\n${html.replace(/```/g, '`​``')}\n\`\`\`\n`;

/** A document's text: its header (its title first, then each field, as JSON, which YAML reads), then its body. */
export function documentText(title: string, fields: { [field: string]: Json }, body: string): string {
  const lines = [`title: ${JSON.stringify(title)}`];
  for (const [k, v] of Object.entries(fields)) {
    if (k === 'title' || v === null || v === undefined || (Array.isArray(v) && !v.length) || v === '') continue;
    lines.push(`${k}: ${JSON.stringify(v)}`);
  }
  return `---\n${lines.join('\n')}\n---\n\n${body.trim()}\n`;
}

/** A field of a document's header as this writes it (`documentText`): its value as text, or null where it has none. */
export function headerValue(text: string, field: string): string | null {
  const header = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text)?.[1];
  if (!header) return null;
  const line = new RegExp(`^${field.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:\\s*(.+?)\\s*$`, 'm').exec(header)?.[1];
  if (line === undefined) return null;
  try {
    const v = JSON.parse(line) as unknown;
    return typeof v === 'string' ? v : String(v);
  } catch {
    return line.replace(/^['"]|['"]$/g, '');
  }
}
