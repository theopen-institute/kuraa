// A device's history read through a little at a time (1079), in place of everything read once a week (0826, 0868): each
// object of a repository read and checked against its id, in the order of their ids, a few megabytes a step, going on
// from where the last step stopped (kept, so a pass goes on across starts). What is read every day is found damaged as
// it is read; this is for what nothing reads. A step is small enough to need no quiet moment, so there is no day on
// which a device reads all it has at once: a pass ends when it ends, and the next begins a day after at the soonest.
//
// It only finds: an object that cannot be read puts the history in doubt (history-check.ts), and the check in full, which
// mends, runs then.
export { readOn, type ReadOn } from './peers/index.js';

/** The most a step reads, in bytes of objects as read. */
export const STEP_BYTES = 16 * 1024 * 1024;
/** How long after the host starts the first step is, and how long between steps. */
export const STEP_FIRST_MS = 2 * 60_000;
export const STEP_EVERY_MS = 10 * 60_000;
/** How long after a pass ends the next may begin. */
export const REST_MS = 24 * 60 * 60_000;

/** A pass under way: which repository it is in, the last id read there, and what it has read so far. */
export interface Walk {
  part: 'own' | 'sealed';
  after: string;
  began: string;
  /** Time spent reading, in ms: how long reading everything takes on this device. */
  ms: number;
  objects: number;
  bytes: number;
}

/** A pass begun now. */
export const walkBegun = (): Walk => ({ part: 'own', after: '', began: new Date().toISOString(), ms: 0, objects: 0, bytes: 0 });
