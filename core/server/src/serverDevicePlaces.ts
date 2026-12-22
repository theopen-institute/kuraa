// How many server devices run at once (1000 B5, settled by the owner on 2026-12-21): MOST_AT_ONCE, the rest in line, first
// come first served. A place is held from the moment a server device starts until its process is gone (its copy sealed),
// so no more processes than places ever run. Who gives one up to whoever waits is the server devices' to say
// (serverDevices.ts, makeRoom): here are only the places and the line.

/** How many server devices run at once; the next ones wait in line. */
export const MOST_AT_ONCE = 4;

/** Someone in line: when they last asked, and what is done as their turn comes, or as they leave the line without one. */
export interface InLine {
  asked: number;
  begin(): void;
  refuse(e: Error): void;
}

export class Places<W extends InLine = InLine> {
  private readonly held = new Set<string>();
  /** In the order they came (a Map keeps it): asking again changes nobody's place in it. */
  private readonly line = new Map<string, W>();

  constructor(private readonly most = MOST_AT_ONCE) {}

  /** How many wait. */
  get waiting(): number {
    return this.line.size;
  }

  /** A place for `id`, if one is free and nobody waits for it: whether it has one now. */
  take(id: string): boolean {
    if (this.line.size || this.held.size >= this.most) return false;
    this.held.add(id);
    return true;
  }

  /** Who `id` is in line, if it is. */
  inLine(id: string): W | undefined {
    return this.line.get(id);
  }

  /** `id` put at the end of the line. */
  join(id: string, w: W): void {
    this.line.set(id, w);
  }

  /** `id`'s place given up, to the first in line. */
  leave(id: string): void {
    this.held.delete(id);
    for (const [next, w] of this.line) {
      if (this.held.size >= this.most) return;
      this.line.delete(next);
      this.held.add(next);
      w.begin();
    }
  }

  /** Those in line `which` says taken out of it, each told why. */
  refuse(which: (id: string, w: W) => boolean, why: () => Error): void {
    for (const [id, w] of [...this.line]) {
      if (!which(id, w)) continue;
      this.line.delete(id);
      w.refuse(why());
    }
  }
}
