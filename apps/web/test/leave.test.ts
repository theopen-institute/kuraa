// A browser tab asks before it closes with edits not yet sent (0136), or a workspace opening (0531), and only then.
import { describe, expect, it } from 'vitest';
import { leaveGuards } from '../src/leave.js';

/** A window as far as unloading goes: what listens, and what the browser would do on closing. */
function tab() {
  const listeners = new Set<(e: BeforeUnloadEvent) => void>();
  return {
    target: {
      addEventListener: (type: string, l: unknown) => void (type === 'beforeunload' && listeners.add(l as (e: BeforeUnloadEvent) => void)),
      removeEventListener: (type: string, l: unknown) => void (type === 'beforeunload' && listeners.delete(l as (e: BeforeUnloadEvent) => void)),
    } as Pick<Window, 'addEventListener' | 'removeEventListener'>,
    listening: () => listeners.size,
    /** Whether the browser asks before the tab closes. */
    closeAsks: () => {
      let prevented = false;
      const e = { preventDefault: () => (prevented = true), returnValue: undefined as unknown };
      for (const l of listeners) l(e as unknown as BeforeUnloadEvent);
      return prevented && e.returnValue === '';
    },
  };
}

describe('leaveGuard', () => {
  it('asks while edits are not yet sent, and not once they are', () => {
    const t = tab();
    const { unsent } = leaveGuards(t.target);
    expect(t.closeAsks()).toBe(false);
    unsent(2);
    expect(t.closeAsks()).toBe(true);
    unsent(5);
    expect(t.listening()).toBe(1);
    unsent(0);
    expect(t.closeAsks()).toBe(false);
    // Nothing listens when nothing is unsent: the browser may keep the page to go back to.
    expect(t.listening()).toBe(0);
    unsent(1);
    expect(t.closeAsks()).toBe(true);
  });

  it('asks while a workspace is opening, and while either reason holds', () => {
    const t = tab();
    const { unsent, opening } = leaveGuards(t.target);
    opening(1);
    expect(t.closeAsks()).toBe(true);
    unsent(3);
    opening(0);
    // The edits still hold it.
    expect(t.closeAsks()).toBe(true);
    expect(t.listening()).toBe(1);
    unsent(0);
    expect(t.closeAsks()).toBe(false);
    expect(t.listening()).toBe(0);
  });
});
