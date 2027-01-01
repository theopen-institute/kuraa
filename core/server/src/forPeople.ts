// What a server sets for the people whose identities it keeps (docs/decisions/0699), kept in `for-people.json` in its
// folder: set by its owner, shown to its admins, told to each of its people's apps with the workspaces given them (0698).
//
// - Components for you (a person's, 0417 §10), each by its id: on or off at first (their own choice above it), or always
//   on or off (their app offers them no switch while this server keeps their identity). One not named: as they choose.
//   One that is not part of Kuraa with where it was added from (1152), so an app without it can offer it.
// - Limits on what it keeps of theirs (0697): how many of the workspaces they own, and how much room those take. Checked
//   here, as one is handed over: past either, it is refused; one kept already is kept, as it grows.
// - Which of the workspaces it keeps were handed over by whom (`keptFor`, by the workspace's own id), counted for those
//   limits.
import { readFile } from 'node:fs/promises';
import { componentSetOf, writePrivate, type ComponentSet, type ServerForPeopleShown, type ServerPerson } from '@kuraa-writer/host';

export type { ComponentSet };
type ForPeopleShown = ServerForPeopleShown;

/** What each person's app is told: the components alone (the limits are the server's to keep). */
export interface SetForYou {
  components: Record<string, ComponentSet>;
  /** Where their reports go (0936): this server's web side, where its owner said so and it takes them. */
  reportsTo?: string;
}

interface Kept extends ForPeopleShown {
  /** The person (their identity's id) who handed over each workspace kept for them (0697), by its own id. */
  keptFor: Record<string, string>;
}

/** The most components named, and the most workspaces remembered as whose. */
const COMPONENTS_MOST = 500;
const KEPT_FOR_MOST = 100_000;
/** A component's id, as manifests have them. */
const COMPONENT_ID = /^[a-z0-9][a-z0-9._-]{0,99}$/;

export class ForPeopleRefused extends Error {}

const nothing = (): Kept => ({ components: {}, limits: { workspaces: null, bytes: null }, by: null, changed: null, keptFor: {} });

export class ForPeople {
  private kept: Promise<Kept> | null = null;
  /** The workspaces each person is handing over now, not yet joined: counted against their limits (0702, low). */
  private readonly handing = new Map<string, Set<string>>();
  /** The last hand-over checked: each checked once those before it are counted. */
  private turn: Promise<unknown> = Promise.resolve();

  constructor(private readonly o: { file: string; now?: () => number; log?: (m: string) => void; /** Changed: its people's apps told. */ changed?: () => void; /** Where it takes reports (0936): its web side, while it does; else null. */ reportsAt?: () => Promise<string | null> }) {}

  private load(): Promise<Kept> {
    this.kept ??= (async () => {
      try {
        const v = JSON.parse(await readFile(this.o.file, 'utf8')) as Partial<Kept>;
        return { ...nothing(), ...v, limits: { ...nothing().limits, ...v.limits }, keptFor: v.keptFor ?? {} };
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return nothing();
        throw new Error(`What it sets for its people, kept in ${this.o.file}, could not be read: ${(e as Error).message}`, { cause: e });
      }
    })();
    return this.kept;
  }

  private async save(): Promise<void> {
    await writePrivate(this.o.file, JSON.stringify(await this.load()));
  }

  /** As its owner and admins are shown it. */
  async shown(): Promise<ForPeopleShown> {
    const { keptFor: _k, ...rest } = await this.load();
    return { ...rest, reports: rest.reports === true };
  }

  /** As each of its people's apps is told it. */
  async forYou(): Promise<SetForYou> {
    const k = await this.load();
    const at = k.reports ? await this.o.reportsAt?.().catch(() => null) : null;
    return { components: k.components, ...(at ? { reportsTo: at } : {}) };
  }

  /** Changed by its owner: the components and limits given replace those before, whole. */
  async set(r: { components?: unknown; limits?: unknown; reports?: unknown }, by: ServerPerson): Promise<ForPeopleShown> {
    const components = ForPeople.components(r.components);
    const limits = ForPeople.limits(r.limits);
    const k = await this.load();
    Object.assign(k, { components, limits, by: { id: by.id, name: by.name.slice(0, 200) }, changed: this.o.now?.() ?? Date.now() });
    // Its people's reports sent here (0936): as before where an app from before says nothing of it.
    if (typeof r.reports === 'boolean') k.reports = r.reports;
    await this.save();
    this.o.changed?.();
    this.o.log?.(`for people: what it sets for its people changed by ${by.name} (${Object.keys(components).length} component(s)${limits.workspaces !== null ? `, ${limits.workspaces} workspace(s) each` : ''}${limits.bytes !== null ? `, ${limits.bytes} bytes each` : ''})`);
    return this.shown();
  }

  private static components(v: unknown): Record<string, ComponentSet> {
    if (v === undefined) return {};
    if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).length > COMPONENTS_MOST) throw new ForPeopleRefused(`At most ${COMPONENTS_MOST} components, by id`);
    const out: Record<string, ComponentSet> = {};
    for (const [id, s] of Object.entries(v as Record<string, unknown>)) {
      const c = componentSetOf(s);
      if (!COMPONENT_ID.test(id) || !c) throw new ForPeopleRefused(`Not a component as set: ${id.slice(0, 100)}`);
      out[id] = c;
    }
    return out;
  }

  private static limits(v: unknown): ForPeopleShown['limits'] {
    const l = (v ?? {}) as { workspaces?: unknown; bytes?: unknown };
    const count = (x: unknown, what: string): number | null => {
      if (x === undefined || x === null) return null;
      if (typeof x !== 'number' || !Number.isSafeInteger(x) || x < 0) throw new ForPeopleRefused(`Not a limit: ${what}`);
      return x;
    };
    return { workspaces: count(l.workspaces, 'workspaces'), bytes: count(l.bytes, 'room') };
  }

  /**
   * Whether a workspace a person hands over (0697) is within its limits: those kept for them so far (`held`: how many
   * of those it still holds, and the room they take) and one more. Null where it is; else why not.
   */
  async refusal(person: string, held: (workspaces: string[]) => Promise<{ count: number; bytes: number }>): Promise<string | null> {
    const k = await this.load();
    if (k.limits.workspaces === null && k.limits.bytes === null) return null;
    const theirs = Object.entries(k.keptFor).filter(([, p]) => p === person).map(([w]) => w);
    const now = await held(theirs);
    // Those being handed over now count too, so several handed at once do not all pass.
    const handing = this.handing.get(person)?.size ?? 0;
    if (k.limits.workspaces !== null && now.count + handing >= k.limits.workspaces) return `this server keeps at most ${k.limits.workspaces} workspace${k.limits.workspaces === 1 ? '' : 's'} for each person`;
    if (k.limits.bytes !== null && now.bytes >= k.limits.bytes) return 'your workspaces here have used all the room this server gives each person';
    return null;
  }

  /**
   * A workspace a person hands over (0697), checked against their limits (refusal) and, within them, remembered as theirs
   * and counted as being handed until `done` (its join ended, either way): checked one at a time, so that hand-overs at
   * once are counted each against the others (0702, low). Why not, where it is refused.
   */
  hand(person: string, workspace: string | null, held: (workspaces: string[]) => Promise<{ count: number; bytes: number }>): Promise<{ refused: string } | { done(): void }> {
    const p = this.turn.then(async (): Promise<{ refused: string } | { done(): void }> => {
      const why = await this.refusal(person, held);
      if (why) return { refused: why };
      if (!workspace) return { done: () => undefined };
      await this.keptFor(workspace, person);
      const mine = this.handing.get(person) ?? new Set<string>();
      this.handing.set(person, mine.add(workspace));
      return {
        done: () => {
          mine.delete(workspace);
          if (!mine.size && this.handing.get(person) === mine) this.handing.delete(person);
        },
      };
    });
    this.turn = p.catch(() => undefined);
    return p;
  }

  /** Who handed each workspace over (0697), by the workspace's own id. */
  async keptBy(): Promise<Readonly<Record<string, string>>> {
    return (await this.load()).keptFor;
  }

  /** A workspace kept for a person (0697), remembered as theirs for the limits. */
  async keptFor(workspace: string, person: string): Promise<void> {
    const k = await this.load();
    if (k.keptFor[workspace] === person) return;
    k.keptFor[workspace] = person;
    const all = Object.keys(k.keptFor);
    for (const w of all.slice(0, Math.max(0, all.length - KEPT_FOR_MOST))) delete k.keptFor[w];
    await this.save();
  }
}
