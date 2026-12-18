// What a document's format does in an editor, and the blocks drawn in it (0423 §4, step 2): the core's, as formats and
// their editor modules are the workspace's file types (0418 §7). A page part has each by name, its manifest naming it
// in `uses`: `ctx.service(KURAA_FORMATS)`, `ctx.service(KURAA_BLOCKS)` (0468).
//
// The registries stay the core's: which formats the page has (its own, and those components bring), which editor
// modules this person turned off (Settings › Components), the block renderers and the check of what they draw
// (`@kuraa-writer/drawing-check`). An editor asks them as it opens a document and as they change; the node view that
// draws a block, and the editor module's plugins, are the editor's.
import type { DocumentType, FormatPage, HighlightLanguage } from '@kuraa-writer/format-kit';
import type { FormatEditor } from '@kuraa-writer/prosemirror-kit';
import type { Contributed, ContributionPoint } from '@kuraa-writer/feature-kit';
import { coreServicePoint } from './services.js';

/** `kuraa.formats` 2.x, a service point of the core's, always given: the formats' service, the core's. @since kuraa.formats 2.0 */
export const KURAA_FORMATS = coreServicePoint<FormatsService>('kuraa.formats', 2);

/** What a document's format does in an editor (`kuraa.formats` 2.0). @since kuraa.formats 2.0 */
export interface FormatsService {
  /**
   * A document type's editor module (prosemirror-kit's `FormatEditor`: its cues, keys, behaviour, the looks of its
   * nodes), by the type's id; null where it has none, or this person turned it off (Settings › Components). A file's
   * type is `ctx.files.typeOf(path)`. ProseMirror's shape, so `kuraa.prosemirror`'s (0434 §6): `kuraa.formats` 1 had it.
   * @since kuraa.prosemirror 1.2
   */
  editor(type: string): FormatEditor | null;
  /**
   * What a document type's or a shown type's page half gives every surface showing its files (0428 §1: format-kit's
   * `FormatPage`: its header's form, its languages, its source's look, its `styles`), by the type's id, whether or not
   * its editing is on; null where the page has no format of that id.
   * @since kuraa.formats 2.0
   */
  format(type: string): FormatPage | null;
  /**
   * How a type's text looks as text (its page half's `source`, given the page's context, so that a format may draw it
   * by another's service: R Markdown's by format-pandoc's `format-pandoc.page`, 0426 step 6); null where it gives none,
   * or the page has no format of that id.
   * @since kuraa.formats 2.0
   */
  source(type: string): unknown;
  /**
   * A document type the page has, by its id (`pandoc-markdown`): its schema, parse and serialize, for text that is no
   * workspace file (0177: `editor.embed`'s `text`); null where the page has none of that id. A file's is
   * `ctx.files.typeOf(path)`.
   * @since kuraa.formats 2.0
   */
  type(id: string): DocumentType | null;
  /**
   * The languages the formats give to highlight in (0298: BibTeX, a format's own), by name, whether or not their editing
   * is on: the first format's where two give one name.
   */
  languages(): { readonly [name: string]: HighlightLanguage };
  /**
   * Be told when an editor module was turned on or off, or a format's page half came (a component's, loaded after the
   * page started): `editor` may say otherwise now. Returns how to stop.
   */
  onChange(fn: () => void): () => void;
  /**
   * The contributions of the page parts in use to one of a format's own contribution points (0906), its component's
   * manifest providing it in the token's major (format-pandoc's `format-pandoc.callouts`, the callout kinds components
   * add): a format runs no part of its own to gather them, so the page does, and what edits its documents hands them on
   * (prosemirror-kit's `EditorContext.contributions`). From the parts whose manifests name the point, each guarded; none
   * for a point no format here provides. Asked each time: what is in use may change.
   * @since kuraa.formats 2.1
   */
  contributions?<T>(point: ContributionPoint<T>): Contributed<T>[];
}

/**
 * The formats' service in `kuraa.formats` 1 (0434 §2, §6): the same shape as 2's, a type's `editor` given whatever its
 * manifest names, where 2 has it `kuraa.prosemirror`'s. What a part whose manifest names `kuraa.formats` 1 is given,
 * through its translation (translate/kuraa-formats-1.ts).
 * @since kuraa.formats 1.1
 */
export type FormatsService1 = FormatsService;

/** `kuraa.blocks` 1.x, a service point of the core's, always given: the block renderers' service, the core's. @since kuraa.blocks 1.0 */
export const KURAA_BLOCKS = coreServicePoint<BlocksService>('kuraa.blocks', 1);

/** A block a renderer draws (`BlocksService.claims`): the renderer, and the language it draws the block as. @since kuraa.blocks 1.0 */
export interface BlockClaim {
  /** The renderer's id (`mermaid`), and what people call it. */
  readonly renderer: string;
  readonly label: string;
  /** The block's language, as its info string says it (`mermaid` for ```mermaid and ```{mermaid}). */
  readonly language: string;
  /** Whether the block can be changed from its drawing (0475: its renderer's `edit`). @since kuraa.blocks 1.1 */
  readonly edits?: boolean;
}

/** A block drawn (`BlocksService.draw`): SVG, checked, or what is wrong (the block's, or the renderer's). @since kuraa.blocks 1.0 */
export type BlockDrawn = { readonly svg: string } | { readonly error: string };

/** The blocks drawn by block renderers (`kuraa.blocks` 1.0, 0196 §8, 0242). @since kuraa.blocks 1.0 */
export interface BlocksService {
  /**
   * The renderer that draws a fenced block with this info string, if one does: its first class's language, or, written as
   * a chunk (```{mermaid}), only where no engine here runs that language (`engineRuns`).
   */
  claims(info: string, engineRuns?: (language: string) => boolean): BlockClaim | null;
  /**
   * The languages the renderers here draw (`mermaid`, `dagitty`), in lower case: for a block's cue, where its language
   * is a letter or two from one of them (0510).
   * @since kuraa.blocks 1.2
   */
  languages?(): string[];
  /**
   * The block drawn as the person sees it now (their scheme and theme), at a width, what is drawn checked before it is
   * given: the same drawing once for each text and theme while the page is open.
   */
  draw(claim: BlockClaim, text: string, width: number): Promise<BlockDrawn>;
  /**
   * The block drawn for renders (Kuraa's light theme, a page of text's width) and kept at the host, which checks it again,
   * so that an export or the preview shows it as it is drawn here: once for each text while the page is open. Not for a
   * document with no file yet; what fails to draw is not kept (the block is rendered as its text).
   */
  keep(claim: BlockClaim, text: string): void;
  /**
   * Be told when a renderer came, the theme shown changed (the system's scheme, the person's theme), or a download a
   * renderer needs came or went (1.1): drawn again. Returns how to stop.
   */
  onChange(fn: () => void): () => void;
  /**
   * What the block's renderer needs that is not on this computer yet (0475: its `needs`, downloads), each as people
   * know it and roughly how much it downloads, and why it cannot be fetched here where it cannot; empty where nothing
   * is missing. Until it is, `draw` says what is missing as its error.
   * @since kuraa.blocks 1.1
   */
  needs(claim: BlockClaim): Promise<BlockNeed[]>;
  /**
   * Fetch what the block's renderer needs (`needs`), at the person's asking: resolves once all is there, rejects,
   * saying why, where it could not be. `onChange` tells the blocks drawn by it to draw again.
   * @since kuraa.blocks 1.1
   */
  fetch(claim: BlockClaim): Promise<void>;
  /**
   * The block changed from its drawing (0475), where its renderer can (`BlockClaim.edits`) and has all it needs: it
   * draws into `el`, and `change` is given the block's whole text with each change the person makes there. Null where
   * it cannot (no editing, something missing, the renderer gone).
   * @since kuraa.blocks 1.1
   */
  edit(claim: BlockClaim, el: HTMLElement, text: string, width: number, change: (text: string) => void): Promise<BlockEditor | null>;
}

/** Something a block's renderer needs on this computer first (`BlocksService.needs`, 0475). @since kuraa.blocks 1.1 */
export interface BlockNeed {
  /** The download's id, and what people call it. */
  readonly id: string;
  readonly label: string;
  /** Roughly how much it downloads, in bytes. */
  readonly bytes: number;
  /** Why it cannot be fetched on this device, where it cannot (a phone's); null where it can. */
  readonly unavailable: string | null;
}

/** A block being changed from its drawing (`BlocksService.edit`, 0475). @since kuraa.blocks 1.1 */
export interface BlockEditor {
  /** The block's text changed otherwise (typed, undone, someone else's): shown as it now is. */
  update(text: string): void;
  /** Done: what it drew taken away. */
  destroy(): void;
}
