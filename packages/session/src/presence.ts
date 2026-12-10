// Other people in a room, drawn quietly (0436): a monogram in the left margin on the line each one's cursor is on,
// and their caret only while they type. y-prosemirror's cursor plugin still sends this person's cursor and draws
// others' carets and selections; this says who is typing, shows a caret only then, and draws the margin.
import * as Y from 'yjs';
import { relativePositionToAbsolutePosition, ySyncPluginKey } from 'y-prosemirror';
import { Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { Awareness } from 'y-protocols/awareness';
import { peerColour, type PresenceUser } from './model.js';

/** The awareness field that says a person is typing: true from their first change until a moment after their last. */
export const TYPING_FIELD = 'typing';
/** How long after a person's last change their caret is still shown. */
export const TYPING_LINGER_MS = 2500;

/** The class of a caret shown because its person is typing. */
export const CARET_TYPING = 'ProseMirror-yjs-cursor-typing';

interface Remote {
  user?: Partial<PresenceUser>;
  cursor?: { anchor: unknown; head: unknown } | null;
  [TYPING_FIELD]?: boolean;
}

/** Whether the person behind this client is typing now, as they say. */
export function typingIn(awareness: Awareness, clientId: number): boolean {
  return (awareness.getStates().get(clientId) as Remote | undefined)?.[TYPING_FIELD] === true;
}

/**
 * Says in this person's presence when they type into the document: changes made here to its text (typed, pasted,
 * undone), not those that arrive from others or the host. Two messages a burst of typing, its start and its end,
 * beside the cursor's own.
 */
export function trackTyping(ydoc: Y.Doc, fragment: Y.XmlFragment, awareness: Awareness, lingerMs = TYPING_LINGER_MS): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stopped = () => {
    timer = undefined;
    if ((awareness.getLocalState() as Remote | null)?.[TYPING_FIELD]) awareness.setLocalStateField(TYPING_FIELD, false);
  };
  const onTransaction = (tr: Y.Transaction) => {
    if (!tr.local || !(tr.origin === ySyncPluginKey || tr.origin instanceof Y.UndoManager)) return;
    if (!tr.changedParentTypes.has(fragment as unknown as Y.AbstractType<Y.YEvent<Y.AbstractType<unknown>>>)) return;
    if (!(awareness.getLocalState() as Remote | null)?.[TYPING_FIELD]) awareness.setLocalStateField(TYPING_FIELD, true);
    clearTimeout(timer);
    timer = setTimeout(stopped, lingerMs);
  };
  ydoc.on('afterTransaction', onTransaction);
  return () => {
    ydoc.off('afterTransaction', onTransaction);
    clearTimeout(timer);
    timer = undefined;
  };
}

/**
 * Another person's caret, as y-prosemirror draws it but with no text of its own (no name flag: the margin says who)
 * and not editable. y-prosemirror's has invisible characters, and a click past the end of a line put the caret among
 * them, inside the cursor, where what was typed never reached the document. Shown only while its person types.
 */
export function caretBuilder(awareness: Awareness): (user: { color?: string }, clientId: number) => HTMLElement {
  return (user, clientId) => {
    const caret = document.createElement('span');
    caret.className = 'ProseMirror-yjs-cursor';
    caret.contentEditable = 'false';
    caret.dataset.client = String(clientId);
    caret.style.borderColor = peerColour(user.color);
    caret.classList.toggle(CARET_TYPING, typingIn(awareness, clientId));
    return caret;
  };
}

/** A person's monogram: the first letter of their name. */
export function monogram(name: string | undefined): string {
  const first = Array.from((name ?? '').trim())[0];
  return first ? first.toLocaleUpperCase() : '?';
}

/** The margin's places, from where each person's cursor is on the page: one row per line, later ones to the left. */
export function marginPlaces(heads: { key: number; top: number; bottom: number }[], size: number): { key: number; top: number; index: number }[] {
  const sorted = [...heads].sort((a, b) => a.top - b.top || a.key - b.key);
  const rows: { mid: number; count: number }[] = [];
  return sorted.map((h) => {
    const mid = (h.top + h.bottom) / 2;
    let row = rows.find((r) => Math.abs(r.mid - mid) < size / 2);
    if (!row) rows.push((row = { mid, count: 0 }));
    return { key: h.key, top: row.mid - size / 2, index: row.count++ };
  });
}

/** Room between a monogram and the text, and how far each further one on a line sits to the left of the last. */
const GAP = 6;
const OVERLAP = 0.4;

/**
 * Shows each caret only while its person types, and draws their monograms in the margin: in an element of its own
 * beside the editor's (`.editor-presence`), at the left of the text's column or, where the editor says so in
 * `--presence-inset` (a length in px from its left edge), there: the line numbers of a source file are left of that.
 */
export function presencePlugin(awareness: Awareness, shown: (clientId: number) => boolean): Plugin {
  return new Plugin({
    view: (view) => {
      const layer = document.createElement('div');
      layer.className = 'editor-presence';
      layer.setAttribute('aria-hidden', 'true');
      view.dom.after(layer);
      const avatars = new Map<number, HTMLElement>();
      let frame = 0;

      const syncCarets = () => {
        for (const caret of view.dom.querySelectorAll<HTMLElement>('.ProseMirror-yjs-cursor[data-client]')) {
          caret.classList.toggle(CARET_TYPING, typingIn(awareness, Number(caret.dataset.client)));
        }
      };

      const layout = () => {
        frame = 0;
        if (!layer.isConnected) return;
        const heads = headsIn(view, awareness, shown);
        const seen = new Set<number>();
        const placed: { key: number; top: number; bottom: number }[] = [];
        for (const { clientId, head, user } of heads) {
          let coords: { top: number; bottom: number };
          try {
            coords = view.coordsAtPos(head, 1);
          } catch {
            continue;
          }
          let avatar = avatars.get(clientId);
          if (!avatar) {
            avatar = document.createElement('span');
            avatar.className = 'editor-presence-avatar';
            avatars.set(clientId, avatar);
            layer.append(avatar);
          }
          const name = user.name ?? '';
          if (avatar.title !== name) avatar.title = name;
          const letter = monogram(name);
          if (avatar.textContent !== letter) avatar.textContent = letter;
          avatar.style.backgroundColor = peerColour(user.color);
          seen.add(clientId);
          placed.push({ key: clientId, top: coords.top, bottom: coords.bottom });
        }
        for (const [clientId, avatar] of avatars) {
          if (seen.has(clientId)) continue;
          avatar.remove();
          avatars.delete(clientId);
        }
        if (!placed.length) return;
        const size = avatars.values().next().value?.offsetWidth || 18;
        const origin = layer.getBoundingClientRect();
        const dom = view.dom.getBoundingClientRect();
        const style = getComputedStyle(view.dom);
        const inset = parseFloat(style.getPropertyValue('--presence-inset'));
        const right = Number.isFinite(inset)
          ? dom.left + inset
          : dom.left + parseFloat(style.paddingLeft || '0') + parseFloat(style.borderLeftWidth || '0') - GAP;
        for (const p of marginPlaces(placed, size)) {
          const avatar = avatars.get(p.key)!;
          const left = Math.max(0, right - size - p.index * size * (1 - OVERLAP) - origin.left);
          avatar.style.top = `${Math.round(p.top - origin.top)}px`;
          avatar.style.left = `${Math.round(left)}px`;
          avatar.style.zIndex = String(placed.length - p.index);
        }
      };
      const schedule = () => {
        if (!frame) frame = requestAnimationFrame(layout);
      };

      // Text wrapped anew (the pane resized, a font or a picture loaded) moves the lines.
      const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
      resized?.observe(view.dom);
      syncCarets();
      schedule();
      return {
        // y-prosemirror's cursor plugin answers a change of presence with a transaction: this runs after it too.
        update: () => {
          syncCarets();
          schedule();
        },
        destroy: () => {
          cancelAnimationFrame(frame);
          resized?.disconnect();
          layer.remove();
        },
      };
    },
  });
}

/** Where each other person's cursor is in this editor's document, as y-prosemirror's cursor plugin finds it. */
function headsIn(view: EditorView, awareness: Awareness, shown: (clientId: number) => boolean): { clientId: number; head: number; user: Partial<PresenceUser> }[] {
  const ystate = ySyncPluginKey.getState(view.state) as
    | { doc: Y.Doc; type: Y.XmlFragment; binding?: { mapping: Map<unknown, unknown> } | null; snapshot?: unknown; prevSnapshot?: unknown }
    | undefined;
  if (!ystate?.binding || ystate.snapshot != null || ystate.prevSnapshot != null || ystate.binding.mapping.size === 0) return [];
  const heads: { clientId: number; head: number; user: Partial<PresenceUser> }[] = [];
  const max = Math.max(view.state.doc.content.size - 1, 0);
  awareness.getStates().forEach((state, clientId) => {
    const remote = state as Remote;
    if (!shown(clientId) || !remote.cursor) return;
    const head = relativePositionToAbsolutePosition(
      ystate.doc,
      ystate.type,
      Y.createRelativePositionFromJSON(remote.cursor.head),
      ystate.binding!.mapping as never,
    );
    if (head !== null) heads.push({ clientId, head: Math.min(head, max), user: remote.user ?? {} });
  });
  return heads;
}
