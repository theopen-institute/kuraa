// Several devices of one person and their settings' file, over the real functions for it (you.ts, settingsTaken.ts):
// changed, passed on, merged and judged as YouKeeper does (`write`, `read`, `signAgain`), with no git and no network, so
// that thousands of histories play in seconds. What the rules are, settings-random.test.ts says.
import crypto from 'hypercore-crypto';
import { valueAt, withSteps, type YouSettings, type YouStep } from '@kuraa-writer/core-routes';
import { changedFile, signKept, take, takenText, type Judge } from '../src/settingsTaken.js';
import { entriesText, mergeYouFile, readEntries, readYou, stepYou, type Kept } from '../src/you.js';

type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: Key) => k.publicKey.toString('hex');

/** One thing a person set, on one device: where, to what, and what that device had heard of by then. */
export interface Write { n: number; by: Dev; place: string; value: unknown; knew: Set<number>; at: number }

export class Dev {
  text = '';
  kept: Record<string, Kept> = {};
  key: Key = crypto.keyPair();
  mine = new Set<string>();
  gone = new Set<string>();
  knew = new Set<number>();
  held: { steps: YouStep[]; at: number; n: number }[] = [];
  /** Signed out by another device of its person's, whether it has heard or not. */
  out = false;
  constructor(readonly name: string, readonly clock: number) {}

  get judge(): Judge {
    return { me: hex(this.key), mine: new Set([...this.mine].filter((k) => !this.gone.has(k))), gone: this.gone };
  }
  /** YouKeeper.read. */
  read(): YouSettings {
    return readYou(entriesText(take(this.text, this.kept, this.judge).entries)) as YouSettings;
  }
  /** YouKeeper.signAgain, but the times signed from. */
  changed(): void {
    const t = take(this.text, this.kept, this.judge);
    const e = readEntries(this.text);
    for (const [name, k] of Object.entries(t.back)) t.kept[name] = e[name] = t.signs.has(name) ? signKept(name, k, this.key) : k;
    this.text = entriesText(e);
    this.kept = t.kept;
  }
  /** YouKeeper.change, given steps. */
  change(steps: YouStep[], at: number, late: boolean): void {
    const over = takenText(this.text, this.kept, this.judge);
    const after = stepYou(over, steps, at, late);
    if (after === over) return;
    this.text = changedFile(this.text, over, after, (name, k) => signKept(name, k, this.key));
    this.changed();
  }
}

export class World {
  now = 1_800_000_000_000;
  writes: Write[] = [];
  log: string[] = [];
  readonly devices: Dev[] = [];

  add(name: string, clock = 0, from?: Dev): Dev {
    const d = new Dev(name, clock);
    d.mine.add(hex(d.key));
    this.devices.push(d);
    if (from) {
      // Vouched for on `from`, and its store copied from there.
      from.mine.add(hex(d.key));
      d.mine = new Set(from.mine);
      d.gone = new Set(from.gone);
      d.text = from.text;
      d.knew = new Set(from.knew);
      d.changed();
      this.log.push(`${name} added on ${from.name}`);
    }
    return d;
  }

  /**
   * What a person sets on a device's page, as a step from what it shows, sent at once, or held to be sent later: known of
   * by that page from now, and by the other devices once the device has it.
   */
  set(d: Dev, path: string[], now: unknown, hold = false): void {
    const shown = d.held.reduce((s, h) => withSteps(s, h.steps), d.read());
    const was = valueAt(shown, path);
    this.log.push(`${d.name} sets ${path.join('/')} = ${JSON.stringify(now)}${hold ? ' (held)' : ''}`);
    if (JSON.stringify(was) === JSON.stringify(now)) return;
    const step = { path, ...(was === undefined ? {} : { was }), ...(now === undefined ? {} : { now }) } as YouStep;
    const w: Write = { n: this.writes.length, by: d, place: JSON.stringify(path), value: now, knew: new Set([...d.knew, ...d.held.map((h) => h.n)]), at: this.now };
    this.writes.push(w);
    if (hold) d.held.push({ steps: [step], at: this.now, n: w.n });
    else {
      this.flush(d);
      d.knew.add(w.n);
      d.change([step], this.now + d.clock, false);
    }
  }
  /** What a page held, sent, each with how long ago. */
  flush(d: Dev): void {
    for (const h of d.held.splice(0)) {
      d.knew.add(h.n);
      d.change(h.steps, h.at + d.clock, true);
      this.log.push(`${d.name} sends what it held`);
    }
  }

  meet(a: Dev, b: Dev): boolean {
    if (a === b || a.gone.has(hex(b.key)) || b.gone.has(hex(a.key))) return false;
    const [mine, gone, knew] = [new Set([...a.mine, ...b.mine]), new Set([...a.gone, ...b.gone]), new Set([...a.knew, ...b.knew])];
    const text = a.text === b.text ? a.text : mergeYouFile('', a.text, b.text).text;
    for (const d of [a, b]) {
      d.mine = new Set(mine);
      d.gone = new Set(gone);
      d.knew = new Set(knew);
      d.text = text;
      d.changed();
    }
    return true;
  }

  signOut(on: Dev, lost: Dev): void {
    on.gone.add(hex(lost.key));
    lost.out = true;
    on.changed();
    this.log.push(`${lost.name} signed out on ${on.name}`);
  }
  /** A device signed out, signed in again on another: a key of its own anew, its store as it was. */
  signIn(d: Dev, on: Dev): void {
    d.key = crypto.keyPair();
    d.out = false;
    on.mine.add(hex(d.key));
    d.mine = new Set([...d.mine, ...on.mine]);
    d.gone = new Set([...d.gone, ...on.gone]);
    d.changed();
    this.log.push(`${d.name} signed in again on ${on.name}`);
  }

  /** Every device in, meeting until nothing passes. */
  settle(): Dev[] {
    const live = this.devices.filter((d) => !d.out);
    for (const d of live) this.flush(d);
    for (let i = 0; i < 12; i++) {
      const before = live.map((d) => d.text).join();
      for (const a of live) for (const b of live) this.meet(a, b);
      if (live.map((d) => d.text).join() === before) break;
      if (i === 11) this.log.push('NEVER AT REST');
    }
    return live;
  }
}

/** The setting a place is dated with (you.ts): a list or a map whole, each of a component's settings its own. */
export const datedWith = (place: string): string => {
  const p = JSON.parse(place) as string[];
  return p[0] === 'features' ? place : p[0] === 'featuresIn' ? JSON.stringify(p.slice(0, 3)) : p[0]!;
};

export interface Lost { place: string; want: Write[]; shows: unknown; kind: 'beside another in its list' | 'alone' }

/**
 * What was lost: a place whose value is none that was last set there (one no later change there knew of). `beside`: another
 * change to the same list was made apart from it, which the file cannot tell from one to the same place (1093, Later).
 */
export function lostIn(w: World, shows: YouSettings): Lost[] {
  const out: Lost[] = [];
  for (const place of new Set(w.writes.map((x) => x.place))) {
    const here = w.writes.filter((x) => x.place === place);
    const last = here.filter((x) => !here.some((y) => y !== x && y.knew.has(x.n)));
    const value = valueAt(shows, JSON.parse(place) as string[]);
    const as = (v: unknown) => JSON.stringify(v ?? null);
    if (last.some((x) => as(x.value) === as(value))) continue;
    // Set on a device signed out, and heard of by no other: not counted here.
    if (last.some((x) => x.by.out && !w.devices.some((d) => !d.out && d.knew.has(x.n)))) continue;
    const others = w.writes.filter((y) => y.place !== place && datedWith(y.place) === datedWith(place));
    const apart = last.some((x) => others.some((y) => !y.knew.has(x.n) && !x.knew.has(y.n)));
    out.push({ place, want: last, shows: value, kind: apart ? 'beside another in its list' : 'alone' });
  }
  return out;
}
export { hex };
