// How long starting takes, said in the log (0981): the app tells its host when its own process began
// (KURAA_APP_STARTED, the time in milliseconds), the host says how long after that it had read its code and was
// serving, and the page tells its host how its own start went (WORKSPACE.started), which is said beside it. Nothing
// is said of a start whose app told no time, or long after the app began (a host started again, a page loaded again).

/** How long after the app began a step is still part of its start. */
const START_MS = 120_000;
/** The page's steps, in the order said, and how each is said. All are milliseconds from the page beginning to load. */
const PAGE_STEPS: readonly (readonly [string, string])[] = [
  ['read', 'its HTML read'],
  ['painted', 'first painted'],
  ['scripts', 'its code run'],
  ['mounted', 'drawn'],
  // It had answers kept by the page before (1100): it began from them, not from its host's.
  ['kept', 'begun as it was left'],
  ['files', 'the files shown'],
  ['text', 'the document’s text shown'],
  ['editor', 'the editor ready'],
  ['answered', 'all it asked answered'],
];

let began: number | null = null;

/** When the app's process began, as it told its host: a time in milliseconds; anything else, not known. */
export function appBegan(at: unknown): void {
  const n = Number(at);
  began = at !== null && at !== undefined && at !== '' && Number.isFinite(n) && n > 0 ? n : null;
}

/** How long after the app began `now` is, while that is part of its start; null where not known, or long after. */
export function sinceAppBegan(now = Date.now()): number | null {
  if (began === null) return null;
  const ms = Math.round(now - began);
  return ms >= 0 && ms < START_MS ? ms : null;
}

/** A step of the start for the log (`start: <what> <n> ms after the app began`); null where nothing is to be said. */
export function startLine(what: string, now = Date.now()): string | null {
  const ms = sinceAppBegan(now);
  return ms === null ? null : `start: ${what} ${ms} ms after the app began`;
}

/**
 * The page's own start for the log: its steps as it timed them, each from when it began to load (`origin`, a time in
 * milliseconds), and how long after the app began that was, where that is part of the app's start.
 */
export function pageStartLine(marks: Readonly<Record<string, number>>, origin: number): string {
  const steps = PAGE_STEPS.flatMap(([name, said]) => {
    const ms = marks[name];
    return typeof ms === 'number' && Number.isFinite(ms) && ms >= 0 ? [`${said} ${Math.round(ms)} ms`] : [];
  });
  const after = sinceAppBegan(origin);
  return `start: the page${after === null ? '' : ` began to load ${after} ms after the app began`}: ${steps.join(', ') || 'no steps timed'} (each from the page beginning to load)`;
}
