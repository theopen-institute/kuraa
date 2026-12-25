// Chunk runs as work between devices (0368; 1000 M4): what is asked of another device, as this one reads it, and what a
// device offers of it (its engines, and where code runs), said and read. One of the kinds of work device-work.ts gives
// the peer layer (peers/work.ts), which carries it, says who may ask, and knows nothing of runs.
import { STATE_KEY } from '@kuraa-writer/run-kit';
import { type Asker, type MessageWork, MOST_PATH, offeredFor, offeredList, offeredWord, offeredWords, type Offer, type OfferedFor, type WorkAnswer } from './peers/index.js';
import type { Runner } from './runner.js';

/** The kind's name between devices: an offer's `work`, and what is asked under in a message. */
export const RUN = 'run';

/** A chunk run asked of another device (0368). */
export interface WorkRun {
  path: string;
  /** The chunk's language, as its header says (`r`). */
  language: string;
  /** The code: the chunk's, or a line or selection of it (`chunk.partial`). Run only where the doer's copy holds it. */
  code: string;
  chunk: { label: string | null; index: number; codeHash: string; partial?: boolean; key?: string; from?: string };
  /** The asking person's colour, to show beside the run. */
  color?: string;
  /** The id the asker shows it under (a run that waited there): taken where it is a run id and new here. */
  id?: string;
}

/** The longest code asked about may be. */
const MOST_CODE = 1_000_000;

/** A run asked, as this device reads what another said: bounded, of the right shape; null where it is not. */
export function readWorkRun(v: unknown): WorkRun | null {
  if (!v || typeof v !== 'object') return null;
  const x = v as Record<string, unknown>;
  const c = x.chunk as Record<string, unknown> | null;
  if (typeof x.path !== 'string' || !x.path || x.path.length > MOST_PATH) return null;
  if (typeof x.language !== 'string' || !/^[a-z][a-z0-9_-]{0,31}$/i.test(x.language)) return null;
  if (typeof x.code !== 'string' || x.code.length > MOST_CODE) return null;
  if (!c || typeof c !== 'object' || (c.label !== null && typeof c.label !== 'string') || !Number.isInteger(c.index) || (c.index as number) < 0 || typeof c.codeHash !== 'string' || c.codeHash.length > 128) return null;
  return {
    path: x.path,
    language: x.language.toLowerCase(),
    code: x.code,
    chunk: {
      label: (c.label as string | null)?.slice(0, 256) ?? null, index: c.index as number, codeHash: c.codeHash, ...(c.partial === true ? { partial: true } : {}),
      // The state it makes and the one above it (0842), as pages make their keys (run-kit's STATE_KEY).
      ...(typeof c.key === 'string' && STATE_KEY.test(c.key) && typeof c.from === 'string' && STATE_KEY.test(c.from) ? { key: c.key, from: c.from } : {}),
    },
    ...(typeof x.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(x.color) ? { color: x.color } : {}),
    ...(typeof x.id === 'string' && /^[0-9a-z]{1,12}-[0-9a-f]{6}$/.test(x.id) ? { id: x.id } : {}),
  };
}

/**
 * Running code chunks, offered: the languages its engines handle (`r`), in this environment (sandboxed, or it is not
 * offered). `label`s as people see them: the engine's ("R"), the environment's ("in a Podman container").
 */
export interface RunOffer extends Offer {
  readonly work: typeof RUN;
  readonly engines: { id: string; label: string; handles: string[] }[];
  readonly environment: { id: string; label: string };
  readonly for: OfferedFor;
}

/** An offer to run code, as another device says it: its words bounded; null where it runs nothing. */
export function readRunOffer(x: Record<string, unknown>): RunOffer | null {
  const env = x.environment as Record<string, unknown> | undefined;
  if (!env || !offeredWord(env.id) || !offeredWord(env.label, 128)) return null;
  const engines = offeredList(x.engines).flatMap((e) => {
    const g = e as Record<string, unknown> | null;
    return g && offeredWord(g.id) && offeredWord(g.label, 128) ? [{ id: g.id, label: g.label, handles: offeredWords(g.handles).map((h) => h.toLowerCase()) }] : [];
  }).filter((e) => e.handles.length);
  return engines.length ? { work: RUN, engines, environment: { id: env.id, label: env.label }, for: offeredFor(x.for) } : null;
}

/** The engines of the offers that run code. */
export const enginesOf = (offers: readonly Offer[]): RunOffer['engines'] => offers.flatMap((o) => (o.work === RUN ? (o as RunOffer).engines : []));

/** Whether `offers` run chunks of `language` (`r`). */
export const runs = (offers: readonly Offer[], language: string): boolean => enginesOf(offers).some((e) => e.handles.includes(language.toLowerCase()));

/**
 * What this host's runner can run now, offered to `forWhom` (0368): where code runs and that place is there and
 * sandboxed, its engines' chunks. Never typed in by anyone: a program that goes (Podman stopped) takes its offer with it.
 * Offered to nobody, it is still said, so the others can say who could do what they cannot.
 */
export async function runOffers(runner: Pick<Runner, 'enabled' | 'describe'>, forWhom: OfferedFor): Promise<RunOffer[]> {
  if (!runner.enabled) return [];
  const { environment, engines } = await runner.describe();
  // Only where code runs is there now, and sandboxed: code run for another device never runs unsandboxed (0018, 0368).
  if (!environment?.available || !environment.sandboxed) return [];
  const running = engines.filter((e) => e.handles.length).map((e) => ({ id: e.id, label: e.label, handles: e.handles.map((h) => h.toLowerCase()) }));
  return running.length ? [{ work: RUN, engines: running, environment: { id: environment.id, label: environment.label }, for: forWhom }] : [];
}

/** What runs asked by other devices are done by: this host's runner, once there is one, and running one as a person here would have it run. */
export interface RunsHere {
  runner(): Pick<Runner, 'enabled' | 'describe' | 'runFor' | 'interrupt'> | undefined;
  /**
   * Run it, where this device's copy of the document holds the code; in part, whole lines of a chunk, or any piece of
   * one where `anyPart` (the asker's person may change the document: PA-4). Stopped, itself and no other, once `signal`
   * is aborted: before it is taken here, waiting its turn or running.
   */
  run(asker: Asker, run: WorkRun, anyPart: boolean, signal: AbortSignal): Promise<WorkAnswer>;
}

/** Chunk runs as a kind of work, asked by a message: the run as it was queued there answers, its outputs shared as any run's there (0062, 0319). */
export const runKind = (here: RunsHere): MessageWork<WorkRun> => ({
  kind: RUN,
  by: 'message',
  words: {
    people: 'This device runs code only for people in the workspace.',
    nobody: 'This device does not run code for other devices.',
    own: 'This device runs code only for its own person’s other devices.',
    enough: 'This device has enough of your runs waiting: try again once they have started.',
    undone: 'The other device did not run it.',
  },
  offers: async () => {
    const runner = here.runner();
    return runner ? runOffers(runner, runner.runFor) : [];
  },
  readOffer: readRunOffer,
  read: readWorkRun,
  forWhom: () => here.runner()?.runFor ?? 'nobody',
  doing: (run) => `running ${run.language} in ${run.path}`,
  do: (asker, run, may, signal) => here.run(asker, run, !!run.chunk.partial && may.write(), signal),
  stop: (path) => {
    const runner = here.runner();
    if (runner?.enabled) runner.interrupt(path);
  },
});
