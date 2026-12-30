// The features at work in an open document's room (0082, Editor.vue's): each contribution to the editor's plugins
// (`editor.plugins`, 0417 §1, as the editor reads its point: `ctx.contributions`) given the document and the room's
// state for its feature (`kuraa.rooms`' `state`), where the room was started with it; opened again once a feature's
// state is seeded later; their plugins, each guarded (0189); and stopping them all as the document closes, one that
// fails never keeping the others from it.
import type { DocumentType } from '@kuraa-writer/format-kit';
import { sourceMapOf } from '@kuraa-writer/format-kit';
import type { Contributed, FeatureState, Room } from '@kuraa-writer/page-kit';
import type { DocumentsTogether, EditorParts, EditorPlugins } from '@kuraa-writer/editor/contract';
import type { FormatCommands } from '@kuraa-writer/prosemirror-kit';
import type { Plugin, Transaction } from 'prosemirror-state';
import { guardPlugin } from './guardPlugin.js';

export interface RoomFeaturesContext {
  /** What the components in use contribute to the editor's plugins (0082), each by its feature's id, guarded. */
  contributions: Contributed<EditorPlugins>[];
  /** The document's room, ready (the core's: `kuraa.rooms`). */
  room: Room;
  type: DocumentType;
  path: string;
  /** Whether this person may not change the document, as it opens. */
  readOnly: boolean;
  /** Whether the document was closed meanwhile. */
  cancelled: () => boolean;
  /** The document opened again (a feature's state seeded while it was open). */
  reopen: () => void;
  /** A feature asks to be drawn again, or its state in the room changed. */
  redraw: () => void;
  /** A link followed from the document, as ⌘-click does. */
  openLink: (href: string) => void;
  /** What the document's format offers by name. */
  format: FormatCommands;
  /** Whether a transaction came from the room or from undo and redo (the room's ProseMirror binding's). */
  isRemote: (tr: Transaction) => boolean;
  /** The documents shown as one text with it (1115), inside a component's view that shows several so. */
  together?: DocumentsTogether;
}

/**
 * What a contribution does in this document, by its feature's id, with the feature's state in the room (null where the
 * room keeps none for it).
 */
export type RoomFeatureEditor = { id: string; editor: EditorParts; state: FeatureState | null };

export function openRoomFeatures(ctx: RoomFeaturesContext) {
  const { room, type, path } = ctx;
  // Features (0082): each given the room's state for it, where the room was started with it (else nothing it does here would be kept).
  const stops: (() => void)[] = [];
  // Each feature's room state once, for all its contributions.
  const rooms = new Map<string, { state: FeatureState | null; seedable: boolean; followed: boolean }>();
  const editors: RoomFeatureEditor[] = ctx.contributions.flatMap(({ from, value }) => {
    const feature = { id: from };
    // Yours: your own map in the room, where your device seeded it from your file (0082). A document you may not change
    // is still yours to annotate. One the room keeps none for (you have no identity it knows yet) may be seeded later.
    let r = rooms.get(feature.id);
    if (!r) {
      const state = room.state(feature.id);
      r = { state, seedable: !state, followed: false };
      rooms.set(feature.id, r);
    }
    const { state, seedable } = r;
    try {
      // (Guarded: one that throws has said so, and gives nothing.)
      const editor: EditorParts | undefined = value.open({
        path, type, schema: type.schema, readOnly: ctx.readOnly, state,
        companions: (suffix) => room.companions(suffix).catch(() => []),
        sourceMap: (doc) => sourceMapOf(type, doc, type.parse(type.serialize(doc))),
        redraw: () => ctx.redraw(),
        openLink: (href) => ctx.openLink(href),
        format: ctx.format,
        isRemote: (tr) => ctx.isRemote(tr),
        ...(ctx.together ? { together: ctx.together } : {}),
      });
      if (!editor) return [];
      if (r.followed) return [{ id: feature.id, editor, state }];
      r.followed = true;
      if (state) stops.push(state.observe(() => ctx.redraw()));
      // Seeded later (turned on, or your device came, while the room was open): opened again, with its state.
      else if (seedable) {
        const off = room.onSeeded(() => {
          if (!room.state(feature.id) || ctx.cancelled()) return;
          off();
          setTimeout(() => {
            if (!ctx.cancelled()) ctx.reopen();
          }, 0);
        });
        stops.push(off);
      }
      return [{ id: feature.id, editor, state }];
    } catch (e) {
      console.error(`[kuraa] the feature ${feature.id} could not open ${path}`, e);
      return [];
    }
  });
  /** Each stopped following the document, then closed. */
  function stop() {
    // A feature that fails to stop never keeps the document from closing (its room, its view) or another feature from stopping.
    for (const s of stops) {
      try {
        s();
      } catch (e) {
        console.error(`[kuraa] a feature did not stop following ${path}`, e);
      }
    }
    for (const f of editors) {
      try {
        f.editor.destroy?.();
      } catch (e) {
        console.error(`[kuraa] the feature ${f.id} did not close ${path} cleanly`, e);
      }
    }
  }
  /** Their plugins, after the format's and before the client's generic ones. */
  function plugins(): Plugin[] {
    return editors.flatMap((f) => {
      try {
        // Each guarded (0189): one that throws is said once and does nothing more, the document edited and synced without it.
        return (f.editor.plugins?.() ?? []).map((plugin) => guardPlugin(plugin, (e, where) => {
          console.error(`[kuraa] the feature ${f.id}'s plugin failed (${where}) in ${path}; it is off in this document until it is opened again`, e);
        }));
      } catch (e) {
        console.error(`[kuraa] the feature ${f.id} has no plugins for ${path}`, e);
        return [];
      }
    });
  }
  return { editors, stop, plugins };
}
