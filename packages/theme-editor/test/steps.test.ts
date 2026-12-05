// The theme editor's Undo and Redo (0405): changes close together one step, a button's change a step of its own, never
// past where it started; and the keys that ask for them.
import { describe, expect, it } from 'vitest';
import { Steps, historyKey } from '../src/steps.js';

function steps() {
  let t = 0;
  const s = new Steps<string>((a, b) => a === b, 800, () => t);
  return { s, wait: (ms: number) => (t += ms) };
}

describe('the theme editor’s steps', () => {
  it('records nothing before it starts, and never undoes past where it started', () => {
    const { s } = steps();
    s.record('a');
    expect(s.started).toBe(false);
    expect(s.undo()).toBeNull();
    s.start('a');
    expect(s.canUndo).toBe(false);
    expect(s.undo()).toBeNull();
    expect(s.first).toBe('a');
  });

  it('joins changes made close together into one step, and starts another after a pause', () => {
    const { s, wait } = steps();
    s.start('');
    s.record('P');
    wait(100);
    s.record('Pl');
    wait(100);
    s.record('Plu');
    wait(1000);
    s.record('Plum');
    expect(s.undo()).toBe('Plu');
    expect(s.undo()).toBe('');
    expect(s.canUndo).toBe(false);
    expect(s.redo()).toBe('Plu');
    expect(s.redo()).toBe('Plum');
    expect(s.canRedo).toBe(false);
  });

  it('keeps a button’s change a step of its own, joined to neither side', () => {
    const { s, wait } = steps();
    s.start('a');
    s.record('ab');
    wait(50);
    s.apart();
    s.record('ab+reset');
    wait(50);
    s.record('ab+reset+c');
    expect(s.undo()).toBe('ab+reset');
    expect(s.undo()).toBe('ab');
    expect(s.undo()).toBe('a');
  });

  it('forgets what was undone once something else is changed, and records no step for no change', () => {
    const { s, wait } = steps();
    s.start('a');
    s.record('b');
    wait(1000);
    s.record('c');
    expect(s.undo()).toBe('b');
    // Shown again: the same as the step, so not a step.
    s.record('b');
    expect(s.canRedo).toBe(true);
    // Changed at once after an undo: a step of its own, not joined to the one undone to.
    s.record('d');
    expect(s.canRedo).toBe(false);
    expect(s.undo()).toBe('b');
    expect(s.undo()).toBe('a');
  });

  it('takes ⌘Z or Ctrl+Z to undo, ⇧ with it or Ctrl+Y to redo, and nothing else', () => {
    const key = (key: string, mods: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey', boolean>> = {}) => historyKey({ key, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods });
    expect(key('z', { metaKey: true })).toBe('undo');
    expect(key('z', { ctrlKey: true })).toBe('undo');
    expect(key('Z', { metaKey: true, shiftKey: true })).toBe('redo');
    expect(key('y', { ctrlKey: true })).toBe('redo');
    expect(key('y', { metaKey: true })).toBeNull();
    expect(key('z')).toBeNull();
    expect(key('z', { metaKey: true, altKey: true })).toBeNull();
    expect(key('z', { metaKey: true, ctrlKey: true })).toBeNull();
  });
});
