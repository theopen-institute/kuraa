// Errors as people read them. What the host or git says is often technical
// ("fatal: unable to access …: Could not resolve host", "EACCES"): the common
// ones, by the kind the host says they are (0325), are said in plain words with
// what to do next, and the original is kept for the Details disclosure
// (ErrorBanner.vue). A message that already reads as a sentence (the host's own,
// mostly) is shown as it is; one that leads with such a sentence, a line of its
// own, and git's words after it (a backup's: what to do, then what git said),
// shows the sentence, the rest under Details.
import { S } from './strings.js';

export interface Explained {
  /** What happened, in plain words, with what to do next. */
  text: string;
  /** What was actually said, for experts; null when `text` is it. */
  details: string | null;
}

/** The message, HTTP status and kind of whatever was thrown (ApiError has a status, 0 unreachable, and the host's answer). */
function partsOf(error: unknown): { message: string; status: number | null; kind: string | null } {
  if (error instanceof Error) {
    const { status, body } = error as { status?: unknown; body?: unknown };
    const kind = (body as { kind?: unknown } | undefined)?.kind;
    return { message: error.message, status: typeof status === 'number' ? status : null, kind: typeof kind === 'string' ? kind : null };
  }
  return { message: String(error ?? ''), status: null, kind: null };
}

/** Whether the host refused as a newer Kuraa wrote the data asked for (0644): said once, where the workspaces are listed. */
export const newerData = (error: unknown): boolean => partsOf(error).kind === 'newer-data';

/** Whether the host refused as the person did not say it was them when their device asked (0578). */
export const notConfirmed = (error: unknown): boolean => partsOf(error).kind === 'not-confirmed';

/** What the host says an error is (its `kind`: 0325, told where git runs, not read here from git's text), in plain words. */
const BY_KIND: Record<string, string> = {
  'git-busy': S.errors.gitBusy,
  'git-operation': S.errors.gitOperation,
  'remote-auth': S.errors.remoteAuth,
  'remote-unreachable': S.errors.remoteUnreachable,
  'remote-missing': S.errors.remoteMissing,
  'remote-ahead': S.errors.remoteAhead,
  'disk-full': S.errors.diskFull,
  permission: S.errors.permission,
  encoding: S.errors.encoding,
  link: S.errors.link,
  exists: S.errors.exists,
  'not-found': S.errors.notFound,
  timeout: S.errors.timeout,
  'not-confirmed': S.errors.notConfirmed,
  'newer-data': S.errors.newerData,
};

/** What the browser says where it could not reach the host at all. */
const UNREACHABLE = /Cannot reach the host|Failed to fetch|NetworkError|Load failed/i;

/** Text that reads like a program's output rather than a sentence for people. */
const TECHNICAL = /fatal:|error:|\bE[A-Z]{3,}\b|\bat \S+:\d+|exit (code|status)|stderr|Traceback|^\s*\w+Error\b|\bHTTP \d{3}\b|\n/;

/** An error in plain words, with the original kept for Details. */
export function explain(error: unknown): Explained {
  const { message, status, kind } = partsOf(error);
  const raw = message.trim();
  if (status === 401) return { text: S.errors.accessCode, details: raw || null };
  if (status === 0 || UNREACHABLE.test(raw)) return { text: S.errors.unreachable, details: raw || null };
  // The host's own words first, then what git said: its words say more than a kind's.
  const [lead, ...rest] = raw.split('\n');
  if (rest.length && readable(lead!)) return { text: lead!.trim(), details: rest.join('\n').trim() || null };
  const known = kind ? BY_KIND[kind] : undefined;
  if (known) return { text: known, details: raw === known ? null : raw || null };
  if (!raw) return { text: S.errors.generic, details: null };
  if (!readable(raw)) return { text: S.errors.generic, details: raw };
  return { text: raw, details: null };
}

/** Whether text reads as a sentence for people: not too long, nor like a program's output. */
const readable = (text: string) => !!text.trim() && text.length <= 240 && !TECHNICAL.test(text);
