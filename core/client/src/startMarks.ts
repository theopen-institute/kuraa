// How the page's start went, told to its host once (0981), which says it in its log beside its own start: when the
// page's code had run, when it was drawn, when its files, its document's text and its editor showed. Each step is a
// mark of the browser's own (`performance.mark('kuraa:start:<step>')`), which any part of the page makes as it gets
// there, a component's too, with nothing of the app's to import; the first mark of a name is the one told.
import type { HostApi } from './hostApi.js';

const PREFIX = 'kuraa:start:';
/** The last step: once marked, the start is told. */
const LAST = 'editor';
/** How long the last step is waited for (no document open, a slow line) before what there is is told. */
const WAIT_MS = 20_000;
/**
 * The step after it (0986): all the page asked for answered, none on its way for a moment, which its host waits for
 * before the start's other work. Waited for so long at most after the editor is ready.
 */
const ANSWERED = 'answered';
const ANSWERED_MS = 5_000;
/** How long nothing is on its way for the first screen to be taken as answered. */
const QUIET_MS = 150;

/** A step of the page's start, reached now: marked once. */
export function startMark(step: string): void {
  try {
    if (performance.getEntriesByName(PREFIX + step, 'mark').length === 0) performance.mark(PREFIX + step);
  } catch {
    // A browser without marks: nothing told.
  }
}

/**
 * The first screen there (1094), marked `shown` once, two frames on, as it is drawn by then: what an app waits for that
 * shows a picture of the last screen meanwhile. `there`: whether it is, or is as soon as nothing asked for is on its
 * way for a moment (`asking`), where what it shows does not say so itself.
 */
export function markShown(there: () => 'yes' | 'once answered' | 'no', asking: () => number): void {
  let quietSince: number | null = null;
  const looking = setInterval(() => {
    const now = Date.now();
    const is = there();
    quietSince = is === 'once answered' && asking() === 0 ? (quietSince ?? now) : null;
    if (is !== 'yes' && (quietSince === null || now - quietSince < QUIET_MS)) return;
    clearInterval(looking);
    requestAnimationFrame(() => requestAnimationFrame(() => startMark('shown')));
  }, 50);
}

/** The steps marked so far, each in milliseconds from the page beginning to load, with what the browser timed itself. */
function marks(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of performance.getEntriesByType('mark')) {
    const step = m.name.startsWith(PREFIX) ? m.name.slice(PREFIX.length) : '';
    if (step && !(step in out)) out[step] = Math.round(m.startTime);
  }
  // A preview shown after the first editor was ready is another document's: not a step of this start.
  if (out.text !== undefined && out[LAST] !== undefined && out.text > out[LAST]) delete out.text;
  const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  if (navigation && navigation.responseEnd > 0) out.read = Math.round(navigation.responseEnd);
  const painted = performance.getEntriesByName('first-contentful-paint')[0];
  if (painted) out.painted = Math.round(painted.startTime);
  return out;
}

/**
 * Tell the host how the start went, once a page: when its first document's editor is ready and nothing it asked for is
 * on its way (`asking`: how many questions are, 0986), or after a while with what there is. `api` is the workspace's
 * host as it then is. Nothing is told twice, and a host that does not take it (an older one) is left be.
 */
export function tellStart(api: () => HostApi | null, asking: () => number = () => 0): void {
  let told = false;
  const tell = () => {
    if (told) return;
    told = true;
    clearInterval(looking);
    const to = api();
    if (!to) return;
    void to.started(performance.timeOrigin, marks()).catch(() => undefined);
  };
  let ready: number | null = null;
  let quietSince: number | null = null;
  const looking = setInterval(() => {
    const now = Date.now();
    if (ready === null) {
      if (performance.getEntriesByName(PREFIX + LAST, 'mark').length === 0) return;
      ready = now;
    }
    quietSince = asking() > 0 ? null : (quietSince ?? now);
    // Marked once nothing has been on its way a moment; not where it was waited for no longer.
    if (quietSince !== null && now - quietSince >= QUIET_MS) {
      startMark(ANSWERED);
      tell();
    } else if (now - ready >= ANSWERED_MS) tell();
  }, 50);
  setTimeout(tell, WAIT_MS);
}
