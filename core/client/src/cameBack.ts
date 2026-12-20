// The page come back to the front (0943): its connections to the host tried again at once, not at the end of the wait
// their tries had grown to while it was hidden; and where it was hidden long enough for them to have died without a
// word (an app on a phone, suspended with its page: the host's end gone, the page's never told), made anew. Said by
// the page's own visibility, and by the app around it, which knows its host was suspended and for how long (iOS:
// `kuraa:back`, 0966).

/** Hidden this long, a connection that still says it is open is not believed: made anew. */
export const STALE_AFTER_MS = 10_000;
/** Told twice within this (the page seen again, and the app saying it is back), told once. */
const ONCE_WITHIN_MS = 2000;
/** The app around the page says its host was suspended and is back. */
export const BACK_EVENT = 'kuraa:back';

type Told = (stale: boolean) => void;
const told = new Set<Told>();
let hiddenAt: number | null = null;
let lastTold = 0;
let lastStale = false;
let listening = false;

function tell(stale: boolean): void {
  const now = Date.now();
  // Told again so soon only where it says more: stale, as the first did not.
  if (now - lastTold < ONCE_WITHIN_MS && (lastStale || !stale)) return;
  lastTold = now;
  lastStale = stale;
  for (const fn of [...told]) fn(stale);
}

function listen(): void {
  if (listening || typeof document === 'undefined') return;
  listening = true;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now();
      return;
    }
    const away = hiddenAt === null ? 0 : Date.now() - hiddenAt;
    hiddenAt = null;
    tell(away >= STALE_AFTER_MS);
  });
  // Come back from the browser's back-forward cache: its sockets were closed.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) tell(true);
  });
  // The app says how long it was away (0966): after a moment (another app looked at and back) its host was still
  // running and what the page holds open to it is as it was, so nothing is made anew; an app that does not say is
  // taken to have been away long.
  window.addEventListener(BACK_EVENT, (e) => {
    const away = (e as CustomEvent<{ awayMs?: unknown } | null>).detail?.awayMs;
    tell(typeof away !== 'number' || away >= STALE_AFTER_MS);
  });
}

/** Told as the page comes back to the front; `stale` where its connections may have died meanwhile. What it returns stops it. */
export function onCameBack(fn: Told): () => void {
  listen();
  told.add(fn);
  return () => void told.delete(fn);
}
