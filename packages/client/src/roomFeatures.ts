// The features at work in an open document's room (0082, Editor.vue's): each contribution to the editor's plugins
// (`editor.plugins`, 0417 §1) given the document and the room's state for its feature, where the room was started with
// it; opened again once a feature's state is seeded later; their plugins, each guarded (0189); and stopping them all as
// the document closes, one that fails never keeping the others from it.
import type { DocumentType } from '@kuraa/kernel';
import { sourceMapOf } from '@kuraa/kernel';
import type { FeatureEditor, FeatureState } from '@kuraa/feature-kit/client';
import { EDITOR_PLUGINS, type EditorParts } from '@kuraa/editor/contract';
import type { FormatCommands } from '@kuraa/editor-kit';
import type { RoomConnection } from '@kuraa/session/client';
import type { Plugin } from 'prosemirror-state';
import type { HostApi } from './api.js';
import type { ActiveFeature } from './features.js';
import { guardPlugin } from './guardPlugin.js';
import { contributedTo } from './pointsInUse.js';

export interface RoomFeaturesContext {
  /** The features on (0082). */
  features: ActiveFeature[];
  conn: RoomConnection;
  type: DocumentType;
  path: string;
  api: HostApi;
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
}

/**
 * What a contribution does in this document, by its feature's id, with the feature's state in the room (null where the
 * room keeps none for it). A feature 4 page half's is its FeatureEditor, whose `over` (deprecated for the over-editor
 * layer) the editor still reads.
 */
export type RoomFeatureEditor = { id: string; editor: EditorParts & Pick<FeatureEditor, 'over'>; state: FeatureState | null };

export function openRoomFeatures(ctx: RoomFeaturesContext) {
  const { conn, type, path, api } = ctx;
  // Features (0082): each given the room's state for it, where the room was started with it (else nothing it does here would be kept).
  const stops: (() => void)[] = [];
  // Each feature's room state once, for all its contributions.
  const rooms = new Map<string, { room: ReturnType<RoomConnection['feature']> | null; state: FeatureState | null; followed: boolean }>();
  const editors: RoomFeatureEditor[] = contributedTo(ctx.features, EDITOR_PLUGINS).flatMap(({ active: { feature, status }, value }) => {
    // Yours: your own map in the room, where your device seeded it from your file (0082). A document you may not change
    // is still yours to annotate.
    let r = rooms.get(feature.id);
    if (!r) {
      const me = status.me;
      const room = me ? conn.feature(feature.id, type.schema, me) : null;
      r = { room, state: room?.seeded() ? room : null, followed: false };
      rooms.set(feature.id, r);
    }
    const { room, state } = r;
    try {
      const editor = value.open({
        path, type, schema: type.schema, readOnly: ctx.readOnly, state,
        companions: async (suffix) => (await api.companions(path, suffix).catch(() => [])).map((c) => ({ person: c.person, text: c.text })),
        sourceMap: (doc) => sourceMapOf(type, doc, type.parse(type.serialize(doc))),
        redraw: () => ctx.redraw(),
        openLink: (href) => ctx.openLink(href),
        format: ctx.format,
      });
      if (r.followed) return [{ id: feature.id, editor, state }];
      r.followed = true;
      if (state) stops.push(state.observe(() => ctx.redraw()));
      // Seeded later (turned on, or your device came, while the room was open): opened again, with its state.
      else if (room) {
        const off = conn.onSeeded(() => {
          if (!room.seeded() || ctx.cancelled()) return;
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
