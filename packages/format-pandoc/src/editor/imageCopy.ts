// An image selected and copied (or cut), for other apps and for Kuraa again (0543). Other apps are given its picture as
// it shows (cropped and turned as it is), as a PNG, the one kind of picture every engine's clipboard takes, and as HTML
// that holds it, for those that take HTML first. Kuraa is told, in the HTML, which file of the workspace it is and how
// it was placed, so pasted into a document of the same workspace it is that file again, not a copy of its picture.
import type { EditorContext } from '@kuraa-writer/prosemirror-kit';
import type { Node as PMNode } from 'prosemirror-model';
import { NodeSelection, Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { imageCrop, imageRotation, withImageCrop, withImageRotation } from '../attributes.js';
import { imageSource } from './images.js';

/** What Kuraa reads back of an image it copied: on the HTML's `<img>`, as `data-kuraa-image`. */
export interface CopiedImage {
  /** Its file in the workspace, where it is one. */
  file: string | null;
  /** The file's bytes, by `fingerprint`: the same file, in the workspace it is pasted in. */
  print: string | null;
  src: string;
  alt: string;
  title: string | null;
  attrs: string;
  altSource: string;
}

export const COPIED_ATTR = 'data-kuraa-image';

/** A fingerprint of a file's bytes (cyrb53, twice over, and its length): alike for alike bytes, anywhere. */
export function fingerprint(bytes: Uint8Array): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]!;
    h1 = Math.imul(h1 ^ b, 2654435761);
    h2 = Math.imul(h2 ^ b, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${bytes.length}:${(h2 >>> 0).toString(16)}${(h1 >>> 0).toString(16)}`;
}

/** The image Kuraa copied, read from a clipboard's HTML; null where it holds none. */
export function copiedImage(html: string): { image: CopiedImage; picture: string | null } | null {
  if (!html.includes(COPIED_ATTR)) return null;
  const img = new DOMParser().parseFromString(html, 'text/html').querySelector(`img[${COPIED_ATTR}]`);
  if (!img) return null;
  try {
    const v = JSON.parse(img.getAttribute(COPIED_ATTR)!) as Partial<CopiedImage>;
    if (typeof v.src !== 'string') return null;
    const s = (x: unknown) => (typeof x === 'string' ? x : '');
    const image: CopiedImage = {
      file: typeof v.file === 'string' ? v.file : null,
      print: typeof v.print === 'string' ? v.print : null,
      src: v.src,
      alt: s(v.alt),
      title: typeof v.title === 'string' ? v.title : null,
      attrs: s(v.attrs),
      altSource: s(v.altSource),
    };
    const src = img.getAttribute('src') ?? '';
    return { image, picture: /^data:image\//i.test(src) ? src : null };
  } catch {
    return null;
  }
}

/** A data: address's picture, as a file to add. */
export function pictureFile(dataUrl: string, name: string): File | null {
  const m = /^data:(image\/[\w.+-]+)(;base64)?,(.*)$/is.exec(dataUrl);
  if (!m) return null;
  try {
    const bytes = m[2] ? Uint8Array.from(atob(m[3]!), (c) => c.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(m[3]!));
    return new File([bytes], name, { type: m[1]!.toLowerCase() });
  } catch {
    return null;
  }
}

/** Its attributes for a picture already cropped and turned as it was shown: neither again. */
export function asShown(attrs: string): string {
  return withImageRotation(withImageCrop(attrs, null), 0);
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The clipboard's HTML: the picture (where there is one to give), and what Kuraa reads back of it. */
function html(image: CopiedImage, src: string): string {
  const title = image.title ? ` title="${escape(image.title)}"` : '';
  return `<img src="${escape(src)}" alt="${escape(image.alt)}"${title} ${COPIED_ATTR}="${escape(JSON.stringify(image))}">`;
}

/** As the document writes it, for where only text goes. */
const markdown = (image: CopiedImage) => `![${image.alt}](${image.src})`;

/** The file's bytes, as a blob: a workspace's, or one the document holds (data:); null for one at a web address or none. */
async function fileOf(ctx: EditorContext, src: string): Promise<Blob | null> {
  const source = imageSource(ctx.path, src);
  if (source.kind === 'data') return pictureFile(source.url, 'image');
  return source.kind === 'workspace' ? ((await ctx.files?.imageFile?.(source.path)) ?? null) : null;
}

const loaded = (url: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('The image could not be read.'));
  img.src = url;
});

/** The picture as it is shown, a PNG: the file as it is, where it is one and neither cropped nor turned. */
async function pictureOf(file: Blob, attrs: string): Promise<Blob> {
  const crop = imageCrop(attrs);
  const turn = imageRotation(attrs);
  if (file.type === 'image/png' && !crop && !turn) return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await loaded(url);
    // An SVG with no size of its own is drawn at a size a page would take.
    const w = img.naturalWidth || 1200;
    const h = img.naturalHeight || Math.round(w * 0.75);
    const sideways = turn === 90 || turn === 270;
    const [tw, th] = sideways ? [h, w] : [w, h];
    const c = crop ?? { top: 0, right: 0, bottom: 0, left: 0 };
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(tw * (1 - c.left - c.right)));
    canvas.height = Math.max(1, Math.round(th * (1 - c.top - c.bottom)));
    const g = canvas.getContext('2d');
    if (!g) throw new Error('The image could not be drawn.');
    // Turned about the turned picture's centre, then moved so what the crop leaves is at the canvas's corner.
    g.translate(-tw * c.left, -th * c.top);
    g.translate(tw / 2, th / 2);
    g.rotate((turn * Math.PI) / 180);
    g.drawImage(img, -w / 2, -h / 2, w, h);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The image could not be made a PNG.'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

const dataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result));
  r.onerror = () => reject(r.error ?? new Error('The image could not be read.'));
  r.readAsDataURL(blob);
});

/** What Kuraa reads back of an image, as the document `ctx` has it. */
function described(ctx: EditorContext, node: PMNode, print: string | null): CopiedImage {
  const src = String(node.attrs.src);
  const source = imageSource(ctx.path, src);
  return {
    file: source.kind === 'workspace' ? source.path : null,
    print,
    src,
    alt: String(node.attrs.alt ?? ''),
    title: (node.attrs.title as string | null) ?? null,
    attrs: String(node.attrs.attrs ?? ''),
    altSource: String(node.attrs.altSource ?? ''),
  };
}

/**
 * Put the image on the clipboard: at once, what the copy's own event can hold (the HTML Kuraa reads back, the image
 * at its address; Markdown as text), then, once its picture is made, the picture too, in its place, where the engine
 * lets a page write a picture to the clipboard. Where it does not, or the picture cannot be had (an image at a web
 * address), what was put there at once stays.
 */
function copy(view: EditorView, ctx: EditorContext, event: ClipboardEvent, cut: boolean): boolean {
  const sel = view.state.selection;
  const data = event.clipboardData;
  if (!(sel instanceof NodeSelection) || sel.node.type.name !== 'image' || !data) return false;
  if (cut && !view.editable) return false;
  const node = sel.node;
  const now = described(ctx, node, null);
  const source = imageSource(ctx.path, now.src);
  event.preventDefault();
  data.clearData();
  data.setData('text/html', html(now, source.kind === 'remote' || source.kind === 'data' ? source.url : now.src));
  data.setData('text/plain', markdown(now));
  if (cut) view.dispatch(view.state.tr.deleteSelection().scrollIntoView().setMeta('uiEvent', 'cut'));

  if (source.kind !== 'workspace' && source.kind !== 'data') return true;
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return true;
  const file = fileOf(ctx, now.src).then((f) => {
    if (!f) throw new Error('The image could not be read.');
    return f;
  });
  const picture = file.then((f) => pictureOf(f, now.attrs));
  const page = Promise.all([file, picture]).then(async ([f, p]) => {
    const image = { ...now, print: fingerprint(new Uint8Array(await f.arrayBuffer())) };
    return new Blob([html(image, await dataUrl(p))], { type: 'text/html' });
  });
  // Written at once, within the person's copy, its picture and HTML given as they come: an engine (WebKit) lets a page
  // write to the clipboard only then.
  try {
    void navigator.clipboard.write([new ClipboardItem({
      'image/png': picture,
      'text/html': page,
      'text/plain': new Blob([markdown(now)], { type: 'text/plain' }),
    })]).catch(() => undefined);
  } catch { /* what the copy's own event holds stays */ }
  return true;
}

/** Copy and cut of an image selected (0543): the editor's own for everything else. */
export function imageCopy(ctx: EditorContext): Plugin {
  return new Plugin({
    props: {
      handleDOMEvents: {
        copy: (view, e) => copy(view, ctx, e, false),
        cut: (view, e) => copy(view, ctx, e, true),
      },
    },
  });
}
