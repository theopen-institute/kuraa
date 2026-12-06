// The base's point, `annotations.kinds` (docs/decisions/0299-comments-and-coding-on-one-base.md): what a type of
// annotation (comments, coding, one from elsewhere) contributes to the base, and what the base gives it to do it with.
// Types and tokens alone, for the contract: the base's own state never leaves it but through `Store`'s calls.
//
// On the page, a type is given each open document's `Store` and draws in it (KindEditor): in the text, in the
// margin, under the title. It writes annotations only into the base's room (`store.ctx.state`), which the base writes
// to each person's own file beside the document. Its commands, panels, settings and routes are its own component's.
// On the host, it says which annotations it takes on a file shown as it is (0202), which only the base may write.
import { extensionPoint } from '@kuraa-writer/feature-kit';
import type { EditorState } from 'prosemirror-state';
import type { Decoration, EditorView } from 'prosemirror-view';
import type { Node } from 'prosemirror-model';
import type { MarginItem, PageContext } from '@kuraa-writer/feature-kit/client';
import type { EditorDocument, ShownFile, ShownParts } from '@kuraa-writer/editor/contract';
import type { WorkspaceContext, Json } from '@kuraa-writer/feature-kit/host';
import { EXTENSION, SUFFIX, readPage, type About, type Item } from './format.js';

/** An annotation as shown: whose, where it is in the document now (if it is about a passage that is found). */
/** An annotation in a room: the annotation, and while its passage is found, anchors at its ends. */
export interface RoomAnnotation {
  item: Item;
  from?: Json;
  to?: Json;
  lost?: boolean;
}

export interface Shown {
  id: string;
  person: string;
  mine: boolean;
  item: Item;
  kind: 'comment' | 'reply' | 'coding' | 'highlight' | 'other';
  about: About | null;
  from: number | null;
  to: number | null;
  /** About a passage no longer found. */
  lost: boolean;
}

/** Whose annotations are shown: the reader's choice (0082), kept in this browser. */
export type Whose = 'everyone' | 'mine';

/**
 * The base's context for one open document: its page part's context (0417 §3), and the document as the editor gives
 * it (`editor.plugins`), whose room (`state`) is the base's: where annotations are written.
 */
export type AnnotatedDocument = PageContext & EditorDocument;

/**
 * The base's context for a file shown as it is (0202: a PDF), which has no room: its page part's context, whose `route`
 * reaches the base's `shown` route (the only writer of the files there), and the file as its view gives it
 * (`shown.places`).
 */
export type AnnotatedFile = PageContext & ShownFile;

/** What the base gives a type for one open document. */
export interface Store {
  /** The base's context for the document: its room (`state`) is where annotations are written. */
  ctx: AnnotatedDocument;
  view: EditorView | null;
  /** What is typed, by composer, so drawing again keeps it. */
  drafts: Map<string, string>;
  /** Told whenever what is shown may have changed: the room, the files, whose are shown, a type's own `tell`. */
  listeners: Set<() => void>;
  /** Everyone's annotations in the document, as shown: found once for a document and a state of the room (0136). Not to be changed. */
  collect(doc: Node): readonly Shown[];
  /** Tell the listeners. */
  tell(): void;
  /** What was found is no longer so: found again when next asked for (`files`: the files' passages too). */
  stale(files?: boolean): void;
  /** Whose are shown, and change it (everyone's here is told). */
  whose(): Whose;
  setWhose(w: Whose): void;
  /** Close what is open at the text, whichever type opened it: a box, a card, a menu. */
  closeOpen(): void;
  /** Draw the editor's decorations again, now. */
  redrawNow(): void;
  /** Draw them again soon (once for many asking at once), and what each type draws apart from them. */
  redrawSoon(): void;
  /** Where something a type draws fails: nothing drawn, said once (0136). */
  safely<T>(what: string, otherwise: T, fn: () => T): T;
}

/** A type's section under the title, and its action there (begin one on the document as a whole). */
export interface TopPart {
  /** Where its section goes among the others: lower first. */
  order: number;
  /** Its action and its section, made once for the document. */
  make(): { action: HTMLElement; section: HTMLElement };
  /** Whether it has anything to show there, and whether one can be begun there now. */
  wants(doc: Node): { has: boolean; canBegin: boolean };
  /** Draw its section again where it changed. */
  draw(view: EditorView, doc: Node): void;
}

/** What a type does in one open document. */
export interface KindEditor {
  /** What it draws in the text. */
  decorations?(doc: Node): Decoration[];
  /** After each time the text's decorations are drawn, the band under the title with them. */
  drawn?(): void;
  /** Its marks in the margin. */
  margin?(view: EditorView): MarginItem[];
  /** Its part of the band under the title. */
  top?: TopPart;
  /** Text typed: true if it took it. */
  handleTextInput?(view: EditorView, from: number, to: number, text: string): boolean;
  mousemove?(view: EditorView, e: MouseEvent): void;
  mouseleave?(): void;
  /** Close what it has open at the text. */
  close?(): void;
  /** What it draws apart from the editor's decorations, drawn again where what it shows changed (each time the base redraws). */
  redrawn?(): void;
  /** The editor's view: shown, changed, gone. */
  mounted?(view: EditorView): void;
  update?(view: EditorView, prev: EditorState): void;
  unmounted?(): void;
  /** The document closed, or the type no longer in use: let go of everything. */
  destroy?(): void;
}

/** A type of annotation, on the page. */
export interface ClientKind {
  /** What it does in an open document: given the base's store, made while the type is in use. */
  editor(store: Store): KindEditor;
  /**
   * A file shown as it is (0202: a PDF), which has no room: given the base's context, whose `route` reaches the base's
   * `shown` route (the only writer of the files there). Returns how to stop, or what it shows.
   */
  shown?(ctx: AnnotatedFile): ShownParts | (() => void) | void;
}

/** A type of annotation, on the host. */
export interface HostKind {
  /**
   * An annotation put on a file shown as it is (0202: a PDF): undefined where it is not of this type; null where it
   * takes it; else why not, in words.
   */
  takes?(item: Item): string | null | undefined;
}

/** The base's point, on the page. */
export const KINDS = extensionPoint<ClientKind>('annotations.kinds', 1);
/** The base's point, on the host. */
export const HOST_KINDS = extensionPoint<HostKind>('annotations.kinds', 1);

/** The document a file of the base's is beside (one person's annotations), or null: for a type reading them on the host. */
export function annotationsDocOf(ctx: Pick<WorkspaceContext, 'belongsTo'>, path: string): string | null {
  const dir = path.slice(0, path.lastIndexOf('/'));
  return dir.endsWith(SUFFIX) && path.endsWith(EXTENSION) ? ctx.belongsTo(path) : null;
}

/** Everyone's annotations on the documents asked for, this device holds: each person's file's items, by document. */
export async function annotationsOf(ctx: Pick<WorkspaceContext, 'belongsTo' | 'list' | 'read'>, paths: Iterable<string>): Promise<Map<string, Item[][]>> {
  const wanted = new Set(paths);
  const out = new Map<string, Item[][]>();
  for (const p of await ctx.list()) {
    const doc = annotationsDocOf(ctx, p);
    if (!doc || !wanted.has(doc)) continue;
    out.set(doc, [...(out.get(doc) ?? []), readPage(await ctx.read(p))]);
  }
  return out;
}
