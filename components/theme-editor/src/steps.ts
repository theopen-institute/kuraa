// Undo and Redo in the theme editor (0405): the theme as it was after each step, from where the editor started. Changes
// made close together (a word typed, a slider moved, a colour dragged in its picker) are one step; a button's change
// (a colour back to Kuraa's, a font added, Revert) is a step of its own. Plain data, no DOM.

export class Steps<T> {
  private list: T[] = [];
  private at = -1;
  private last = 0;
  /** The step now takes no more changes: the next is a step of its own. */
  private sealed = true;
  /** Nor will the step the next change makes. */
  private sealAfter = false;

  /**
   * `same`: whether two states are the same (nothing changed). `within`: how close together, in milliseconds, changes
   * are to be one step.
   */
  constructor(private readonly same: (a: T, b: T) => boolean, private readonly within = 800, private readonly now = () => Date.now()) {}

  /** Where it starts: the first state, never undone past. Steps recorded before it are none. */
  start(state: T): void {
    this.list = [state];
    this.at = 0;
    this.sealed = true;
    this.sealAfter = false;
  }

  get started(): boolean {
    return this.at >= 0;
  }

  /** The state it started from (null before it has). */
  get first(): T | null {
    return this.list[0] ?? null;
  }

  get canUndo(): boolean {
    return this.at > 0;
  }

  get canRedo(): boolean {
    return this.at >= 0 && this.at < this.list.length - 1;
  }

  /** The next change a step of its own, and none after it joined to it. */
  apart(): void {
    this.sealed = true;
    this.sealAfter = true;
  }

  /** The state after a change: joined to the step before if close to it, else a new step (what was undone, gone). */
  record(state: T): void {
    if (this.at < 0 || this.same(this.list[this.at]!, state)) return;
    const t = this.now();
    if (!this.sealed && this.at > 0 && this.at === this.list.length - 1 && t - this.last < this.within) {
      this.list[this.at] = state;
    } else {
      this.list.splice(this.at + 1);
      this.list.push(state);
      this.at = this.list.length - 1;
    }
    this.last = t;
    this.sealed = this.sealAfter;
    this.sealAfter = false;
  }

  /** The state before the last step, to show; null where there is none. */
  undo(): T | null {
    if (!this.canUndo) return null;
    this.sealed = true;
    return this.list[--this.at]!;
  }

  /** The state after the step last undone; null where there is none. */
  redo(): T | null {
    if (!this.canRedo) return null;
    this.sealed = true;
    return this.list[++this.at]!;
  }
}

/** What a key asks of the editor's history: ⌘Z (Ctrl+Z) undo, ⇧⌘Z (Ctrl+Shift+Z, Ctrl+Y) redo; else null. */
export function historyKey(e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>): 'undo' | 'redo' | null {
  if (e.metaKey === e.ctrlKey || e.altKey) return null;
  const k = e.key.toLowerCase();
  if (k === 'z') return e.shiftKey ? 'redo' : 'undo';
  if (k === 'y' && e.ctrlKey && !e.shiftKey) return 'redo';
  return null;
}
