// The file actions done, to undo and redo (0397): a delete, a rename or move, an order changed, a folder or file made,
// in the sidebar or a document's menu. Each step is undone by doing its opposite, which gives the step that does it
// again: undoing a delete puts its files back, and redoing that deletes them again. Text has its own undo, the
// document's, and never comes here. Kept for the window and the workspace open in it: another workspace, another stack.

/** A file action done, as it is undone. */
export interface FileStep {
  /** What was done, in words ("Delete “Chapter 3”"), the same once undone. */
  said: string;
  /** Undo it (or, once undone, do it again): the step that does the opposite; null where that cannot be. */
  back(): Promise<FileStep | null>;
}

/** What undo or redo did: the step's words, and whether it was an undo. */
export interface FileUndone { said: string; undone: boolean }

export class FileUndo {
  private done: FileStep[] = [];
  private undone: FileStep[] = [];
  private busy = false;

  /** `most`: how many steps are kept to undo, the oldest let go of beyond. */
  constructor(private readonly most = 50) {}

  /** A file action done: undone first, and nothing undone before it is redone after it. */
  push(step: FileStep): void {
    this.done.push(step);
    if (this.done.length > this.most) this.done.shift();
    this.undone = [];
  }

  /** Everything let go of (another workspace opened). */
  clear(): void {
    this.done = [];
    this.undone = [];
  }

  /** Whether there is something to undo (or redo), and nothing under way. */
  can(redo = false): boolean {
    return !this.busy && (redo ? this.undone : this.done).length > 0;
  }

  /** Whether `step` is the last done, still to undo (a note's Undo, for that step only). */
  isLast(step: FileStep): boolean {
    return this.done.at(-1) === step;
  }

  /**
   * Undo the last step (or redo the last undone): null where there was none, or another is under way. A step that
   * fails is let go of, and its error thrown: it would fail again.
   */
  async step(redo = false): Promise<FileUndone | null> {
    if (!this.can(redo)) return null;
    const from = redo ? this.undone : this.done;
    const to = redo ? this.done : this.undone;
    const step = from.pop()!;
    this.busy = true;
    try {
      const opposite = await step.back();
      if (opposite) to.push(opposite);
      return { said: step.said, undone: !redo };
    } finally {
      this.busy = false;
    }
  }
}
