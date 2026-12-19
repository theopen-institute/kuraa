// What the page said on its console (0933): its warnings and errors, and errors nothing caught, the last of them kept
// here for a report (Send a report…), as no one sees the page's console but in the Web Inspector.

/** The most lines kept: the oldest let go of first. */
const MOST = 500;
const lines: string[] = [];
let kept = false;

/** A value as a line says it: an error by its stack, an object as JSON where it can be. */
function said(v: unknown): string {
  if (v instanceof Error) return v.stack ?? `${v.name}: ${v.message}`;
  if (typeof v === 'string') return v;
  try {
    return JSON.stringify(v) ?? String(v);
  } catch {
    return String(v);
  }
}

function keep(level: string, args: unknown[]): void {
  lines.push(`${new Date().toISOString()} [${level}] ${args.map(said).join(' ').slice(0, 4000)}`);
  if (lines.length > MOST) lines.splice(0, lines.length - MOST);
}

/** The page's warnings, errors and uncaught errors kept from now on (once for the page, however often asked). */
export function keepPageConsole(w: Window = window): void {
  if (kept) return;
  kept = true;
  for (const level of ['warn', 'error'] as const) {
    const was = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      was(...args);
      keep(level, args);
    };
  }
  w.addEventListener('error', (e) => keep('uncaught', [e.error ?? e.message]));
  w.addEventListener('unhandledrejection', (e) => keep('not waited for', [e.reason]));
}

/** What the page said, oldest first. */
export const pageConsole = (): string[] => [...lines];
