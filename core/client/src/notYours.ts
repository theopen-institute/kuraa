// Links to files not yours to read (0958): a link in a document everyone reads may name a file shared with fewer
// people, made by someone who reads it. Where it is not yours, the link says so, muted, and following it says so too,
// rather than "not a file in this workspace". What the page knows first: the file list's own (the owner holds every
// space, 0110, and their list marks what is not theirs, 0687). A path not in the list is asked of the host once
// (`/api/access`'s `notYours`: under a folder fewer read, matched by its hash), and what shows links is told when it
// says so. A private file of someone else's leaves nothing of it here, not even its name: its link is only not found.

/** What deciding needs of the page. */
export interface NotYoursContext {
  /** The file as the list has it, if it has it. */
  listed(path: string): { unlisted?: true } | undefined;
  /** Asked of the host: whether a path the list does not have is not this person's to read. */
  ask(path: string): Promise<boolean>;
  /** Told once the host has said one is not theirs: what shows links draws them again. */
  learned(): void;
}

export interface NotYours {
  /** Whether a file is not yours to read, as known now; a path not in the list asked of the host, `learned` once it says. */
  known(path: string): boolean;
  /** The same, waiting for the host's word where the list does not have it. */
  check(path: string): Promise<boolean>;
  /** Forget what the host said (another workspace shown). */
  reset(): void;
}

export function notYoursOf(ctx: NotYoursContext): NotYours {
  let asked = new Map<string, Promise<boolean>>();
  const said = new Map<string, boolean>();
  const ask = (path: string): Promise<boolean> => {
    const was = asked.get(path);
    if (was) return was;
    const of = asked;
    const now = ctx.ask(path).catch(() => false).then((not) => {
      // Another workspace shown meanwhile: its answer is not this one's.
      if (asked !== of) return not;
      said.set(path, not);
      if (not) ctx.learned();
      return not;
    });
    asked.set(path, now);
    return now;
  };
  return {
    known(path) {
      const f = ctx.listed(path);
      if (f) return !!f.unlisted;
      const now = said.get(path);
      if (now !== undefined) return now;
      void ask(path);
      return false;
    },
    async check(path) {
      const f = ctx.listed(path);
      if (f) return !!f.unlisted;
      return ask(path);
    },
    reset() {
      asked = new Map();
      said.clear();
    },
  };
}
