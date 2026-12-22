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

/**
 * Steps done together undone in part (1000 A15): `done`, the opposite of those undone (to redo them, together); `left`,
 * those that failed, kept to try again. Its message says which.
 */
export class UndoneInPart extends Error {
  constructor(message: string, readonly done: FileStep | null, readonly left: FileStep, options?: ErrorOptions) {
    super(message, options);
  }
}

/**
 * Steps done together (several deleted or moved at once), undone together, the last first, `say` saying them by how
 * many. Each is undone though one before it failed: those undone can be done again as one, and those that failed are
 * kept as a step to try again (UndoneInPart), each said by `notUndone`, with why the first failed.
 */
export function togetherStep(say: (n: number) => string, steps: FileStep[], notUndone: (said: string[], why: string) => string): FileStep {
  return {
    said: say(steps.length),
    back: async () => {
      const again: FileStep[] = [];
      const left: FileStep[] = [];
      let first: unknown;
      for (const s of [...steps].reverse()) {
        try {
          const r = await s.back();
          if (r) again.unshift(r);
        } catch (e) {
          first ??= e;
          left.unshift(s);
        }
      }
      const done = again.length ? togetherStep(say, again, notUndone) : null;
      if (!left.length) return done;
      const why = first instanceof Error ? first.message : String(first);
      const kept = left.length === 1 ? left[0]! : togetherStep(say, left, notUndone);
      throw new UndoneInPart(notUndone(left.map((s) => s.said), why), done, kept, { cause: first });
    },
  };
}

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
   * fails is let go of, and its error thrown: it would fail again. Steps done together and undone in part
   * (UndoneInPart): those undone are kept to redo, those that failed to try again, and why thrown.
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
    } catch (e) {
      if (e instanceof UndoneInPart) {
        if (e.done) to.push(e.done);
        from.push(e.left);
      }
      throw e;
    } finally {
      this.busy = false;
    }
  }
}
