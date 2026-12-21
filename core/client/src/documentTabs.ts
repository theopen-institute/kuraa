// The shell's side of a document's tab (0423 §3, step 3; App.vue's): each pane's document drawn by a surface that opens
// documents (`shell.document-surface`, Kuraa's own editor first), given a frame (DocumentTabFrame: what it
// shows, where the person was in its tab, its pane's Source view and formatting bar, the band over the text and the
// pane's foot), and given back the document once it is open (OpenDocument), which everything else reads: the surfaces
// about the document, the ⋯ menu, Document settings, versions, the core's commands, the page alone, the layer over an
// editor. What the core asks of a document before it is open (a search match, a range of its text, its first conflict,
// the cursor at the start of its text) is held here and given once its surface says it is open.
import { reactive, shallowReactive, watch, type ShallowRef } from 'vue';
import type { DocumentSurface, DocumentTabFrame, DocumentVersionFrame, Json, OpenDocument, Reveal } from '@kuraa-writer/page-kit';
import type { DocumentType } from '@kuraa-writer/kernel';
import type * as L from './layout.js';
import { scopeKind, type WorkspaceScope } from './workspaceScope.js';

export interface DocumentTabsContext {
  layout: Readonly<ShallowRef<L.Layout>>;
  /** A pane's own: its Source view shown. */
  paneOf: (group: string) => { showSource: boolean };
  /** The formatting bar over the text, as the person has it (0396). */
  formatBar: () => boolean;
  /** The host has said which components are in use (featureHost's `known`). */
  known: () => boolean;
  /** A new document with no file yet (0097). */
  isDraft: (path: string) => boolean;
  /** Where the person was in a tab's document (0178), as kept; the focus with it only in the active pane. */
  placeOf: (tab: string, path: string, active: boolean) => Json | null;
  keepPlace: (tab: string, path: string, place: Json) => void;
  /** What the file list and the tabs show ahead of the host. */
  setLiveTitle: (path: string, title: string | null) => void;
  setLiveIcon: (path: string, icon: string | null) => void;
  setLiveConflicts: (path: string, n: number) => void;
  /** The surfaces that open documents, Kuraa's own editor first (a component's contribution, 0423 step 4: none while it is off). */
  surfaces: () => readonly DocumentSurface[];
  /** The open workspace's scope (1000 R6), which holds what is asked for a document not yet open: never given in another. */
  scope: () => WorkspaceScope;
}

/** A request held for a document until it is open in the pane worked in: and, for the start of its text, where the focus was when asked. */
interface Held {
  path: string;
  at: Reveal;
  from: Element | null;
}
/** The requests held, the open workspace's: a file of the same path in another is another document. */
const HELD = scopeKind('what is held for a document not yet open', () => ({ list: [] as Held[] }));

export function useDocumentTabs(ctx: DocumentTabsContext) {
  /** Each pane's open document, by group, once its surface has said it is open. */
  const documents = shallowReactive(new Map<string, OpenDocument>());
  /** Goes up as a pane's document changes (edited, its selection, a component's state, opened again): what follows it reads it again. */
  const ticks = reactive(new Map<string, number>());
  const bump = (group: string) => ticks.set(group, (ticks.get(group) ?? 0) + 1);
  /** The frames drawn now, by group, with what each surface was given (its element) and how to keep its place now. */
  const frames = new Map<string, { element: HTMLElement; frame: DocumentTabFrame; keepNow(): void }>();
  const held = () => ctx.scope().of(HELD);
  /** The pane each frame is drawn in: a pane's rooms are held by it (rooms.ts), so its editor's context is the pane's. */
  const groups = new WeakMap<DocumentTabFrame, string>();

  /** The surface that opens a document of this type: the first that says so (Kuraa's own editor first). */
  const surfaceFor = (type: DocumentType): DocumentSurface | null => ctx.surfaces().find((s) => s.opens?.(type) ?? true) ?? null;

  /**
   * The requests held for the open document of the pane worked in, given now where it is open. A document newly open
   * there (`fresh`) lets go of the matches and ranges held for another, asked for what was opening then.
   */
  function give(fresh = false) {
    const group = ctx.layout.value.active;
    const doc = documents.get(group);
    const kept = held();
    if (!doc || !kept.list.length) return;
    const now = kept.list;
    kept.list = [];
    for (const h of now) {
      if (h.path !== doc.path) {
        if (!fresh || h.at.kind === 'conflict' || h.at.kind === 'start') kept.list.push(h);
        continue;
      }
      if (h.at.kind === 'start') {
        // Unless the person went elsewhere meanwhile (a dialog opened, a field typed in, while it opened): their typing would go into it (0139).
        const active = document.activeElement;
        const element = frames.get(group)?.element;
        if (active && active !== document.body && active !== h.from && !element?.contains(active)) continue;
      }
      doc.reveal(h.at);
    }
  }
  watch(() => ctx.layout.value.active, () => give());

  /** Show something in a document in the pane worked in: at once where it is open there, else once it is. */
  function reveal(path: string, at: Reveal) {
    held().list.push({ path, at, from: at.kind === 'start' ? document.activeElement : null });
    give();
  }

  /** The frame a pane's document is drawn with, until `stop`. */
  function frameFor(group: string, tab: string | null, path: string, type: DocumentType, element: HTMLElement): { frame: DocumentTabFrame; stop(): void } {
    const told = new Set<() => void>();
    let current: OpenDocument | null = null;
    let stopDoc = () => {};
    let stopped = false;
    const active = () => ctx.layout.value.active === group;
    const stopWatch = watch(() => [active(), ctx.paneOf(group).showSource, ctx.formatBar()], () => {
      for (const fn of [...told]) fn();
    });
    let stopKnown = () => {};
    const known = new Promise<void>((resolve) => {
      if (ctx.known()) return resolve();
      stopKnown = watch(ctx.known, (k) => {
        if (!k) return;
        stopKnown();
        resolve();
      });
    });
    const frame: DocumentTabFrame = {
      path,
      type,
      tab,
      draft: () => ctx.isDraft(path),
      place: () => (tab ? ctx.placeOf(tab, path, active()) : null),
      keep: (place) => {
        if (tab) ctx.keepPlace(tab, path, place);
      },
      active,
      source: () => ctx.paneOf(group).showSource,
      formatBar: () => ctx.formatBar(),
      onChange: (fn) => {
        told.add(fn);
        return () => void told.delete(fn);
      },
      known,
      opened: (doc) => {
        if (stopped) return;
        const fresh = doc !== current;
        if (fresh) {
          stopDoc();
          stopDoc = () => {};
          if (current && documents.get(group) === current) documents.delete(group);
          current = doc;
          if (doc) {
            documents.set(group, doc);
            stopDoc = doc.onChange(() => bump(group));
          }
        }
        bump(group);
        if (doc && active()) give(fresh);
      },
      said: (what) => {
        if (what.title !== undefined) ctx.setLiveTitle(path, what.title);
        if (what.icon !== undefined) ctx.setLiveIcon(path, what.icon);
        if (what.conflicts !== undefined) ctx.setLiveConflicts(path, what.conflicts);
      },
      top: () => element.closest('.centre-stack')?.querySelector<HTMLElement>(':scope > .format-bar-place') ?? null,
      foot: () => element.closest<HTMLElement>('.pane-body'),
    };
    const keepNow = () => {
      const place = current?.place();
      if (place) frame.keep(place);
    };
    frames.set(group, { element, frame, keepNow });
    groups.set(frame, group);
    return {
      frame,
      stop: () => {
        stopped = true;
        stopWatch();
        stopKnown();
        stopDoc();
        told.clear();
        if (frames.get(group)?.frame === frame) frames.delete(group);
        if (current && documents.get(group) === current) {
          documents.delete(group);
          bump(group);
        }
        current = null;
      },
    };
  }

  /** Each pane's document's drawing, by what it shows: made once, so a render does not draw it again. */
  const mounts = new Map<string, (element: HTMLElement) => () => void>();
  /**
   * How a pane's document is drawn (`key`: what it shows, by which context; another key, drawn anew): by the surface
   * that opens its type, given its frame.
   */
  function mountOf(group: string, key: string, tab: string | null, path: string, type: DocumentType): (element: HTMLElement) => () => void {
    const id = `${group}\u0000${key}`;
    let m = mounts.get(id);
    if (!m) {
      m = (element) => {
        const surface = surfaceFor(type);
        if (!surface) return () => undefined;
        const { frame, stop } = frameFor(group, tab, path, type, element);
        let down: (() => void) | null = null;
        try {
          down = surface.mount(element, frame);
        } catch (e) {
          console.error(`[kuraa] the surface ${surface.id} could not draw ${path}`, e);
        }
        return () => {
          mounts.delete(id);
          try {
            down?.();
          } finally {
            stop();
          }
        };
      };
      mounts.set(id, m);
    }
    return m;
  }

  /** Each pane's past version's drawing, by what it shows: made once, as a document's is. */
  const versionMounts = new Map<string, (element: HTMLElement) => () => void>();
  /**
   * How a past version is drawn in a pane, in its document's place (`key`: which version, by which surface): by the
   * surface that opens its type, where it draws past versions (`DocumentSurface.version`); null where none does.
   */
  function versionMountOf(group: string, key: string, type: DocumentType, frame: () => DocumentVersionFrame): ((element: HTMLElement) => () => void) | null {
    const surface = surfaceFor(type);
    if (!surface?.version) return null;
    const id = `${group}\u0000${key}`;
    let m = versionMounts.get(id);
    if (!m) {
      m = (element) => {
        let down: (() => void) | null = null;
        try {
          down = surface.version!(element, frame());
        } catch (e) {
          console.error(`[kuraa] the surface ${surface.id} could not draw a past version`, e);
        }
        return () => {
          versionMounts.delete(id);
          down?.();
        };
      };
      versionMounts.set(id, m);
    }
    return m;
  }

  return {
    /** A pane's open document, once its surface has said it is open. */
    of: (group: string): OpenDocument | null => documents.get(group) ?? null,
    /** Goes up as a pane's document changes: read where what follows it should be told. */
    tick: (group: string): number => ticks.get(group) ?? 0,
    /** A pane's document's ProseMirror view, while it is open and ready: followed as it changes. */
    view: (group: string) => {
      void ticks.get(group);
      return documents.get(group)?.view() ?? null;
    },
    reveal,
    mountOf,
    versionMountOf,
    surfaceFor,
    /** The pane a frame is drawn in. */
    groupOf: (frame: DocumentTabFrame): string | null => groups.get(frame) ?? null,
    /** Every pane's document's place kept now (a file renamed: its tab follows it, and its editor is a new one). */
    keepPlaces: () => {
      for (const f of frames.values()) f.keepNow();
    },
  };
}

export type DocumentTabs = ReturnType<typeof useDocumentTabs>;
