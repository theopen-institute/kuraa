// Escape left to the page where the text has no use for it (escape.ts): what the editor's key handlers take stays
// prevented, as ProseMirror would have it; what none takes goes on untaken, so a peek around the editor can close (0490).
import { describe, expect, it } from 'vitest';
import type { EditorView } from 'prosemirror-view';
import { escapeUntaken } from '../src/escape.js';

const keydown = escapeUntaken().props.handleDOMEvents!.keydown!;

/** A view whose key handlers say `taken`, and a key pressed in it. */
function press(key: string, taken: boolean, view: Partial<EditorView> = {}) {
  let prevented = false;
  const e = { key, isComposing: false, preventDefault: () => (prevented = true) } as unknown as KeyboardEvent;
  const v = { composing: false, editable: true, someProp: (_: string, f: (h: () => boolean) => boolean) => f(() => taken), ...view } as unknown as EditorView;
  const handled = keydown.call(null as never, v, e);
  return { handled, prevented };
}

describe('Escape in the text', () => {
  it('stays the editor’s where one of its handlers takes it (a picker open)', () => {
    expect(press('Escape', true)).toEqual({ handled: true, prevented: true });
  });
  it('goes on unprevented where none takes it, ProseMirror’s own handling skipped', () => {
    expect(press('Escape', false)).toEqual({ handled: true, prevented: false });
  });
  it('leaves other keys, a composition and a read-only page to ProseMirror', () => {
    expect(press('Enter', false).handled).toBe(false);
    expect(press('Escape', false, { composing: true }).handled).toBe(false);
    expect(press('Escape', false, { editable: false }).handled).toBe(false);
  });
});
