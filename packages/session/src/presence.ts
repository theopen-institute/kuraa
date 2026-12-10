// Who is typing, said in a room's presence (0436), whatever the engine: a person says so from their first change to the
// document until a moment after their last, so that others draw their caret only then. Which changes are this person's
// own typing (an editor's, an undo; not what arrives from others or the host) is the engine's binding's to say (0627).
import type * as Y from 'yjs';
import type { Awareness } from 'y-protocols/awareness';
import { documentType } from './content.js';

/** The awareness field that says a person is typing: true from their first change until a moment after their last. */
export const TYPING_FIELD = 'typing';
/** How long after a person's last change their caret is still shown. */
export const TYPING_LINGER_MS = 2500;

/** Whether the person behind this client is typing now, as they say. */
export function typingIn(awareness: Awareness, clientId: number): boolean {
  return (awareness.getStates().get(clientId) as { [TYPING_FIELD]?: boolean } | undefined)?.[TYPING_FIELD] === true;
}

/**
 * Says in this person's presence when they type into the room's document: the changes to it `typed` says are their
 * own typing (typed, pasted, undone), never those that arrive from others or the host, nor a change beside the
 * document. Two messages a burst of typing, its start and its end, beside the cursor's own. Returns how to stop.
 */
export function trackTyping(ydoc: Y.Doc, awareness: Awareness, typed: (tr: Y.Transaction) => boolean, lingerMs = TYPING_LINGER_MS): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const local = () => awareness.getLocalState() as { [TYPING_FIELD]?: boolean } | null;
  const stopped = () => {
    timer = undefined;
    if (local()?.[TYPING_FIELD]) awareness.setLocalStateField(TYPING_FIELD, false);
  };
  const onTransaction = (tr: Y.Transaction) => {
    if (!tr.local || !typed(tr)) return;
    const doc = documentType(ydoc);
    if (!doc || !tr.changedParentTypes.has(doc as unknown as Y.AbstractType<Y.YEvent<Y.AbstractType<unknown>>>)) return;
    if (!local()?.[TYPING_FIELD]) awareness.setLocalStateField(TYPING_FIELD, true);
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
