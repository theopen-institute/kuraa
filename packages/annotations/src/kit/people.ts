// People's names (0136), the base's (docs/decisions/0299-comments-and-coding-on-one-base.md): an annotation is shown
// as by whose own file it is in, by the name the workspace knows them by, asked of the core (one per feature context,
// as the codebook is) and kept; asked again where someone is not known (one just joined, another workspace opened), at
// most every so often.
import type { Json, PageContext } from '@kuraa-writer/feature-kit/client';
import { authorOf, type Item } from '../format.js';
import { S } from './strings.js';

export interface Names {
  known: Map<string, string>;
  /** Changed each time what is known changes: what is drawn from it is drawn again. */
  version: number;
  listeners: Set<() => void>;
  /** Ask the core again, unless it was asked a moment ago. */
  ask(): void;
}
const ASK_AGAIN_MS = 20_000;

/**
 * What people's names are asked with: a page's context (a page part's, or a feature 4 half's, which has the same
 * members), its routes the workspace's (what is kept is kept by them).
 */
export type PeopleContext = Pick<PageContext, 'route' | 'people' | 'status' | 'person'>;
const peopleNames = new WeakMap<object, Names>();

/** The names of the workspace's people for a feature context, loaded once and asked again where one is missing. */
export function namesOf(ctx: PeopleContext): Names {
  let n = peopleNames.get(ctx.route);
  if (n) return n;
  let last = -Infinity;
  let asking = false;
  const names: Names = {
    known: new Map(),
    version: 0,
    listeners: new Set(),
    ask() {
      if (asking || !ctx.people || Date.now() - last < ASK_AGAIN_MS) return;
      asking = true;
      last = Date.now();
      ctx.people().then((got) => {
        // Added to, never taken from: someone since taken out keeps the name they had, not the one their file says.
        let changed = false;
        for (const [id, name] of Object.entries(got)) {
          if (typeof name !== 'string' || !name.trim() || names.known.get(id) === name.trim()) continue;
          names.known.set(id, name.trim());
          changed = true;
        }
        if (!changed) return;
        names.version++;
        for (const fn of [...names.listeners]) fn();
      }, () => undefined).finally(() => {
        asking = false;
      });
    },
  };
  n = names;
  peopleNames.set(ctx.route, n);
  names.ask();
  return n;
}

/**
 * Who made an annotation, as shown (0136): the person whose own file it is in (`owner`), by the name the workspace knows
 * them by; you, where it has not said (a workspace not synced, where every file of yours is yours by your ID), by your
 * name here. The name written inside only where nobody by that ID is known (authorOf).
 */
export function authorIn(ctx: PeopleContext, item: Item, owner: string | null): { name: string; named: string | null } {
  const names = namesOf(ctx);
  return authorOf(item, owner, (person) => {
    const known = names.known.get(person);
    if (known) return known;
    if (person === ctx.status().me) return ctx.person().name;
    names.ask();
    return null;
  });
}

/** Who made an annotation, in words ('Someone' where nothing names them), and a quiet note where it names another (0136). */
export function whoMade(ctx: PeopleContext, a: { item: Item; person: string | null }): { name: string; title: string | undefined } {
  const { name, named } = authorIn(ctx, a.item, a.person);
  return { name: name || S.someone, title: named ? S.namedOther(named) : undefined };
}

/** This person, as their annotations name them: their identity, name and cursor colour (0129) as they are now. */
export function creator(ctx: PeopleContext, me: string): Json {
  const { name, color } = ctx.person();
  return { id: `urn:kuraa:person:${me}`, type: 'Person', name, ...(/^#[0-9a-f]{6}$/i.test(color) ? { color } : {}) };
}
