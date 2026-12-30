// An image selected and copied (or cut), for other apps and for Kuraa again (0543). Other apps are given its picture as
// it shows (cropped and turned as it is), as a PNG, the one kind of picture every engine's clipboard takes, and as HTML
// that holds it, for those that take HTML first. Kuraa is told, in the HTML, which file of the workspace it is and how
// it was placed, so pasted into a document of the same workspace it is that file again, not a copy of its picture. Images
// copied along with the text around them go the same way, in the passage's own HTML.
import type { EditorContext } from '@kuraa-writer/prosemirror-kit';
import type { Node as PMNode } from 'prosemirror-model';
import { NodeSelection, Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { imageCrop, imageRotation, withImageCrop, withImageRotation } from '../attributes.js';
import { COPIED_ATTR, saidOf, type CopiedImage } from '../copiedImage.js';
import { imageSource } from './images.js';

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

/** The image Kuraa copied on its own, read from a clipboard's HTML; null where it holds none. */
export function copiedImage(html: string): { image: CopiedImage; picture: string | null } | null {
  if (!html.includes(COPIED_ATTR)) return null;
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  const img = body.querySelector(`img[${COPIED_ATTR}]`);
  const image = img && !body.querySelector(ALONG) ? saidOf(img.getAttribute(COPIED_ATTR)) : null;
  return image ? { image, picture: pictureIn(img!) } : null;
}

/** What ProseMirror marks the HTML it copies a passage as: with it, images copied along with text. */
const ALONG = '[data-pm-slice]';

/** The picture an image's HTML holds, where it holds one. */
const pictureIn = (img: Element) => {
  const src = img.getAttribute('src') ?? '';
  return /^data:image\//i.test(src) ? src : null;
};

/** A passage Kuraa copied with images in it: its HTML, and each image's element with what is said of it; null for anything else. */
export function copiedAlong(html: string): { body: HTMLElement; images: { img: Element; image: CopiedImage; picture: string | null }[] } | null {
  if (!html.includes(COPIED_ATTR)) return null;
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  if (!body.querySelector(ALONG)) return null;
  const images = [...body.querySelectorAll(`img[${COPIED_ATTR}]`)].flatMap((img) => {
    const image = saidOf(img.getAttribute(COPIED_ATTR));
    return image ? [{ img, image, picture: pictureIn(img) }] : [];
  });
  return images.length ? { body, images } : null;
}

/** An image's element made to say what it is where it is pasted: read back by the schema with the text around it. */
export function sayImage(img: Element, image: CopiedImage): void {
  img.setAttribute('src', image.src);
  img.setAttribute(COPIED_ATTR, JSON.stringify(image));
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

/** The most the pictures copied along with text come to, in bytes: those past it stay as their addresses. */
const MOST_ALONG = 40 * 1024 * 1024;

/**
 * A passage with images of the workspace in it, put on the clipboard: at once as the editor copies it, each image
 * saying what it is; then, once they are made, with the pictures in it, so that other apps, and another workspace, have
 * them. As for an image on its own, what was put there at once stays where the rest cannot be written.
 */
function copyAlong(view: EditorView, ctx: EditorContext, event: ClipboardEvent, cut: boolean): boolean {
  const sel = view.state.selection;
  const data = event.clipboardData;
  if (sel.empty || !data || (cut && !view.editable)) return false;
  const slice = sel.content();
  const nodes: PMNode[] = [];
  slice.content.descendants((n) => {
    if (n.type.name === 'image') nodes.push(n);
  });
  if (!nodes.some((n) => imageSource(ctx.path, String(n.attrs.src)).kind === 'workspace')) return false;
  const { dom, text } = view.serializeForClipboard(slice);
  const imgs = [...dom.querySelectorAll('img')];
  if (imgs.length !== nodes.length) return false;
  const said = nodes.map((n) => described(ctx, n, null));
  imgs.forEach((img, i) => img.setAttribute(COPIED_ATTR, JSON.stringify(said[i])));
  event.preventDefault();
  data.clearData();
  data.setData('text/html', dom.innerHTML);
  data.setData('text/plain', text);
  if (cut) view.dispatch(view.state.tr.deleteSelection().scrollIntoView().setMeta('uiEvent', 'cut'));

  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return true;
  const page = (async () => {
    let room = MOST_ALONG;
    for (const [i, image] of said.entries()) {
      if (!image.file) continue;
      const file = await fileOf(ctx, image.src).catch(() => null);
      const picture = file && await pictureOf(file, image.attrs).catch(() => null);
      if (!picture || picture.size > room) continue;
      room -= picture.size;
      imgs[i]!.setAttribute(COPIED_ATTR, JSON.stringify({ ...image, print: fingerprint(new Uint8Array(await file!.arrayBuffer())) }));
      imgs[i]!.setAttribute('src', await dataUrl(picture));
    }
    return new Blob([dom.innerHTML], { type: 'text/html' });
  })();
  try {
    void navigator.clipboard.write([new ClipboardItem({ 'text/html': page, 'text/plain': new Blob([text], { type: 'text/plain' }) })]).catch(() => undefined);
  } catch { /* what the copy's own event holds stays */ }
  return true;
}

/** Copy and cut of an image selected, and of text with images in it (0543): the editor's own for everything else. */
export function imageCopy(ctx: EditorContext): Plugin {
  return new Plugin({
    props: {
      handleDOMEvents: {
        copy: (view, e) => copy(view, ctx, e, false) || copyAlong(view, ctx, e, false),
        cut: (view, e) => copy(view, ctx, e, true) || copyAlong(view, ctx, e, true),
      },
    },
  });
}
