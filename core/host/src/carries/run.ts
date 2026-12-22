// The carries run where each applies (0754): a runner per scope, called by the hub as the device starts; where a place's
// peer layer starts (carryWhereSyncing: a workspace's host, Kuraa's or the notes app's, and your settings' store's), as
// what they carry is what that layer reads (1000 R8); by your settings' keeper again as they change; and in each act on
// your identity's holder while its key is held (person.ts, whileIdentityHeld). Each carry of the scope asked whether it is needed here, from the state; carried where it is, then
// asked again: still needed, it could not carry. What was carried, and what could not be, said in the place's log, and
// kept for the place in this process (since Kuraa started), for a workspace's Health (0744).
import { basename } from 'node:path';
import type { AnyCarry, Contexts, Scope } from './carry.js';
import { CARRIES } from './index.js';

/** A carry run in a place: carried, or not (`why`). */
export interface Carried {
  id: string;
  record: string;
  what: string;
  /** When (ms since 1970). */
  at: number;
  carried: boolean;
  /** Why it could not carry: what it threw, or that it was still needed after. */
  why?: string;
}

/** What each place had carried since this process started, the latest of each carry: by place, by carry. */
const outcomes = new Map<string, Map<string, Carried>>();

/** What was carried in a place (a workspace's folder) since Kuraa started, and what could not be, in the list's order. */
export function carriedIn(place: string): Carried[] {
  return [...(outcomes.get(place)?.values() ?? [])];
}

/** Let go of what a place carried (tests: one place used again). */
export function forgetCarried(place?: string): void {
  if (place === undefined) outcomes.clear();
  else outcomes.delete(place);
}

const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Each carry of `scope` in `list` run in the place, in turn: what each that was needed came to. */
async function runScope<S extends Scope>(scope: S, place: string, ctx: Contexts[S], list: readonly AnyCarry[]): Promise<Carried[]> {
  const out: Carried[] = [];
  /** Those of this run that were needed and could not carry: what comes after them waits (1000 R8). */
  const failed = new Set<string>();
  for (const c of list) {
    if (c.scope !== scope) continue;
    // Typed by its scope, which is the one asked for.
    const one = c as unknown as { needed(x: Contexts[S]): Promise<boolean>; carry(x: Contexts[S]): Promise<void> };
    const base = { id: c.id, record: c.record, what: c.what };
    let why: string | undefined;
    try {
      if (!(await one.needed(ctx))) continue;
    } catch (e) {
      why = `could not tell whether it was needed: ${said(e)}`;
    }
    // Not run on what an earlier one it builds on failed to make (the checkpoint's signature on a checkpoint not
    // carried): it waits for that one, carried the next time after it.
    const waits = c.after?.find((id) => failed.has(id));
    if (!why && waits) why = `waits for ${waits}, not carried`;
    if (!why) {
      try {
        await one.carry(ctx);
        if (await one.needed(ctx)) why = 'still needed after carrying';
      } catch (e) {
        why = said(e);
      }
    }
    if (why) failed.add(c.id);
    const r: Carried = { ...base, at: Date.now(), carried: !why, ...(why ? { why } : {}) };
    out.push(r);
    let kept = outcomes.get(place);
    if (!kept) outcomes.set(place, (kept = new Map()));
    kept.set(c.id, r);
    ctx.log(why ? `not carried (${c.record}, ${c.id}): ${c.what}: ${why}` : `carried (${c.record}, ${c.id}): ${c.what}`);
  }
  return out;
}

/**
 * One run at a time in a place: asked again while one runs, it runs once more after it, with the context last given
 * (what changed meanwhile is looked at); whoever asked waits for that run too.
 */
const runs = new Map<string, { again: (() => Promise<Carried[]>) | null; done: Promise<Carried[]> }>();
function inTurn(place: string, run: () => Promise<Carried[]>): Promise<Carried[]> {
  const now = runs.get(place);
  if (now) {
    now.again = run;
    return now.done;
  }
  const entry: { again: (() => Promise<Carried[]>) | null; done: Promise<Carried[]> } = { again: run, done: Promise.resolve([]) };
  entry.done = (async () => {
    const all: Carried[] = [];
    try {
      for (let next = entry.again; next; next = entry.again) {
        entry.again = null;
        all.push(...(await next()));
      }
      return all;
    } finally {
      runs.delete(place);
    }
  })();
  runs.set(place, entry);
  return entry.done;
}

/** A server's carries, in its own folder (its data the place), as it starts and as its command line reads it (1001). */
export function carryServer(ctx: Contexts['server'], list: readonly AnyCarry[] = CARRIES): Promise<Carried[]> {
  return inTurn(`server:${ctx.data}`, () => runScope('server', ctx.data, ctx, list));
}

/** The device's carries, as a person's Kuraa starts on it (their folder the place). */
export function carryDevice(ctx: Contexts['device'], list: readonly AnyCarry[] = CARRIES): Promise<Carried[]> {
  return inTurn(`device:${ctx.person}`, () => runScope('device', ctx.person, ctx, list));
}

/** A workspace's carries, as it opens (its folder the place, as its Health asks by it). */
export function carryWorkspace(ctx: Contexts['workspace'], list: readonly AnyCarry[] = CARRIES): Promise<Carried[]> {
  return inTurn(ctx.dir, () => runScope('workspace', ctx.dir, ctx, list));
}

/**
 * The carries of a place whose peer layer has just started (1000 R8): a workspace's, by its host as syncing starts (Kuraa's
 * and the notes app's alike, each time it starts: founded again, gone on elsewhere), or your settings' store's. What they
 * carry is what the peer layer reads (the pin, the base's order, the checkpoints), so they run where it starts, not where
 * a hub opens a workspace: a workspace not syncing has nothing of it to carry, and one that starts syncing later, or is
 * opened by another app, is carried all the same. Not waited for by the start.
 */
export function carryWhereSyncing(scope: 'workspace' | 'settings', place: Omit<Contexts['workspace'], 'id'>): Promise<Carried[]> {
  return scope === 'settings' ? carrySettings(place) : carryWorkspace({ id: basename(place.dir), ...place });
}

/** Your settings' carries, as they open and change (their store's folder the place). */
export function carrySettings(ctx: Contexts['settings'], list: readonly AnyCarry[] = CARRIES): Promise<Carried[]> {
  return inTurn(ctx.dir, () => runScope('settings', ctx.dir, ctx, list));
}

/**
 * The holder's carries, in an act while the identity's key is held for it. Not waited for by a second act while one
 * act's run is under way (that act carries; the other's key is its own): passed over, nothing carried by it.
 */
export async function carryHolder(ctx: Contexts['holder'], list: readonly AnyCarry[] = CARRIES): Promise<Carried[]> {
  const place = `holder:${ctx.person.id}`;
  if (runs.has(place)) return [];
  return inTurn(place, () => runScope('holder', place, ctx, list));
}
