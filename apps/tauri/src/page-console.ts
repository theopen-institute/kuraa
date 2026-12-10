// The page's console sent to the app's stderr too (bridge.rs, page_console), beside the host's log, where the app was
// started with KURAA_PAGE_CONSOLE (`pnpm edge --attach`; desktop.rs then puts `window.__kuraaConsole=true` before the
// bridge): the whole app's output in the terminal that started it. Each line is still said in the page's own console
// (the Web Inspector, ⌥⌘J), as before; its uncaught errors and unhandled rejections are sent as well.
import { invoke } from './platform.js';

const LEVELS = ['log', 'info', 'warn', 'error', 'debug'] as const;

/** One argument as text: a string as it is, an error with its stack, anything else as JSON where it can be. */
function shown(v: unknown): string {
  if (typeof v === 'string') return v;
  if (v instanceof Error) return v.stack?.includes(v.message) ? v.stack : `${v.name}: ${v.message}${v.stack ? `\n${v.stack}` : ''}`;
  if (v === null || typeof v !== 'object') return String(v);
  if (typeof Node !== 'undefined' && v instanceof Node) return `<${v.nodeName.toLowerCase()}>`;
  try {
    return JSON.stringify(v) ?? String(v);
  } catch {
    return String(v);
  }
}

/** The line a console call says: `%c` styles left out with their arguments, the rest joined by spaces. */
export function consoleLine(args: unknown[]): string {
  const rest = [...args];
  if (typeof rest[0] === 'string' && rest[0].includes('%c')) {
    const styles = rest[0].split('%c').length - 1;
    rest[0] = rest[0].replaceAll('%c', '');
    rest.splice(1, styles);
  }
  return rest.map(shown).join(' ');
}

/** Send each console line, and each uncaught error, to the app as well, where it asked for them. */
export function forwardConsole(): void {
  if (window.__kuraaConsole !== true) return;
  // A line said while one is sent (by the sending itself) is not sent again.
  let sending = false;
  const send = (level: string, args: unknown[]) => {
    if (sending) return;
    sending = true;
    try {
      void invoke('page_console', { level, text: consoleLine(args) }).catch(() => undefined);
    } catch {
      // Nothing to say it on.
    } finally {
      sending = false;
    }
  };
  for (const level of LEVELS) {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      original(...args);
      send(level, args);
    };
  }
  addEventListener('error', (e) => send('error', [e.error ?? `${e.message} (${e.filename}:${e.lineno}:${e.colno})`]));
  addEventListener('unhandledrejection', (e) => send('error', ['Unhandled rejection:', e.reason]));
}
