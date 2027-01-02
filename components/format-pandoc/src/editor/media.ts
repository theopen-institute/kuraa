// A video, sound or a PDF in the text (1167), written as an image is (`![The tide](tide.mp4)`), which is how pandoc reads
// them: a box with its name. Pressed, a video or sound is fetched and played in its place, and a PDF opens in a tab; a
// video can be large, so nothing is fetched before.
import { mediaKind } from '@kuraa-writer/format-kit';
import { DRAGGED_FILE, type EditorContext } from '@kuraa-writer/prosemirror-kit';
import type { Node as PMNode } from 'prosemirror-model';
import type { EditorView, NodeView } from 'prosemirror-view';
import { menuFor } from './images.js';

export class MediaView implements NodeView {
  dom = document.createElement('span');
  private readonly box = document.createElement('button');
  private player: HTMLMediaElement | null = null;

  constructor(private node: PMNode, view: EditorView, getPos: () => number | undefined, private readonly ctx: EditorContext, private readonly path: string) {
    const kind = mediaKind(path)!;
    this.dom.className = 'format-pandoc-media';
    this.dom.dataset.testid = 'media';
    this.dom.setAttribute(DRAGGED_FILE, path);
    this.box.type = 'button';
    this.box.className = 'format-pandoc-media-box';
    this.box.dataset.kind = kind;
    this.box.addEventListener('click', () => (kind === 'pdf' ? ctx.ui.openFile?.(path) : void this.play(kind)));
    this.dom.addEventListener('contextmenu', (e) => menuFor(e, view, getPos(), ctx));
    this.dom.append(this.box);
    this.say();
  }

  private say() {
    this.box.textContent = String(this.node.attrs.alt || this.path.slice(this.path.lastIndexOf('/') + 1));
    this.box.title = this.path;
  }

  private async play(kind: 'video' | 'audio') {
    this.box.disabled = true;
    const url = await this.ctx.files?.mediaUrl?.(this.path).catch(() => null);
    this.box.disabled = false;
    if (!url) return this.ctx.ui.notify?.(`${this.path} could not be opened.`, 'warn');
    const player = (this.player = document.createElement(kind));
    player.controls = true;
    player.autoplay = true;
    player.addEventListener('error', () => {
      player.replaceWith(this.box);
      this.ctx.ui.notify?.(`${this.path} cannot be played here.`, 'warn');
    });
    player.src = url;
    this.box.replaceWith(player);
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type || node.attrs.src !== this.node.attrs.src) return false;
    this.node = node;
    this.say();
    return true;
  }

  /** Its button and its player are its own; a right-click is the text's. */
  stopEvent(e: Event): boolean {
    return e.type !== 'contextmenu' && !e.type.startsWith('drag') && e.target !== this.dom;
  }

  ignoreMutation() { return true; }

  destroy() { this.player?.pause(); }
}
