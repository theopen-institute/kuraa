// What kind of error an answer carries (0325: the page read git's and libgit2's text): told by the
// host, which runs git and knows Node's error codes, as a word the page says in plain words (its errors.ts), the
// message itself kept for its Details. An error of no kind known is said as it is, or as something gone wrong.
import { RouteError } from '@kuraa-writer/feature-kit';
import { FileWent, HttpError, NotAllowed } from './base/errors.js';

/** The kinds of error the page has words for. */
export type ErrorKind =
  | 'git-busy'
  | 'git-operation'
  | 'remote-auth'
  | 'remote-unreachable'
  | 'remote-missing'
  | 'remote-ahead'
  | 'disk-full'
  | 'permission'
  | 'encoding'
  | 'link'
  | 'exists'
  | 'not-found'
  | 'timeout'
  | 'not-confirmed'
  | 'newer-data';

/** Node's error codes (an errno's, or a network call's), by kind. */
const BY_CODE: Record<string, ErrorKind> = {
  ENOSPC: 'disk-full',
  EACCES: 'permission',
  EPERM: 'permission',
  EROFS: 'permission',
  EEXIST: 'exists',
  ENOENT: 'not-found',
  ETIMEDOUT: 'timeout',
  ECONNREFUSED: 'remote-unreachable',
  ECONNRESET: 'remote-unreachable',
  ENOTFOUND: 'remote-unreachable',
  EAI_AGAIN: 'remote-unreachable',
  ENETUNREACH: 'remote-unreachable',
  EHOSTUNREACH: 'remote-unreachable',
  // The person did not say it was them when the system asked (0578: person.ts, IdentityNotConfirmed).
  KURAA_NOT_CONFIRMED: 'not-confirmed',
  // Data a newer Kuraa wrote (0644: newerData.ts): this one is to be updated, nothing is damaged.
  KURAA_NEWER_DATA: 'newer-data',
};

/**
 * What git, libgit2 and the host's own refusals say, by kind: first match wins, so the git rules (whose text may
 * quote a path or an errno) come before the file system's.
 */
const BY_TEXT: [RegExp, ErrorKind][] = [
  [/index\.lock|another git process|Unable to create '[^']*\.lock'|failed to lock file/i, 'git-busy'],
  [/middle of an operation|rebase in progress|MERGE_HEAD|cherry-pick in progress|Saving is paused/i, 'git-operation'],
  [/Permission denied \(publickey|Authentication failed|could not read Username|terminal prompts disabled|Host key verification failed|authentication required|HTTP 40[13]/i, 'remote-auth'],
  [/Could not resolve host|Could not read from remote|unable to access|Network is unreachable|Connection timed out|Connection refused|failed to resolve address/i, 'remote-unreachable'],
  [/Repository not found|does not appear to be a git repository|repository '[^']*' not found/i, 'remote-missing'],
  [/\[rejected\]|non-fast-forward|failed to push some refs|fetch first|cannot push because a reference that you are trying to update on the remote contains commits/i, 'remote-ahead'],
  [/ENOSPC|No space left/i, 'disk-full'],
  [/EACCES|EPERM|EROFS|permission denied|read-only file system/i, 'permission'],
  [/not (saved as )?UTF-8/i, 'encoding'],
  [/is a link to somewhere else|symbolic link/i, 'link'],
  [/EEXIST|already exists/i, 'exists'],
  [/ENOENT|no such file or directory/i, 'not-found'],
  [/ETIMEDOUT|timed out|took too long/i, 'timeout'],
];

/**
 * The kind of an error thrown here, or null: by its code where Node gave one, else by what it says. The host's own
 * refusals (NotAllowed, an HttpError) and a component's (a RouteError) are not read for words (1000 K7): theirs are for
 * people, said as they are, so `You may not change notes/already exists.md` is of no kind. An HttpError passing on what
 * failed beneath it (its `cause`) is of that one's kind.
 */
export function errorKind(error: unknown): ErrorKind | null {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === 'string' && BY_CODE[code]) return BY_CODE[code];
  if (error instanceof HttpError) return error.cause === undefined ? null : errorKind(error.cause);
  if (error instanceof NotAllowed || error instanceof RouteError) return null;
  const message = error instanceof Error ? error.message : String(error ?? '');
  for (const [pattern, kind] of BY_TEXT) if (pattern.test(message)) return kind;
  return null;
}

/**
 * An error's status, the same for every table of routes (0831 B2): an HttpError's own; refused by the policy, wherever
 * (a server's page, say, asking for a new document: 0099), 403, not an error; anything else 500, which the caller logs.
 */
export function errorStatus(error: unknown): number {
  return error instanceof HttpError ? error.status : error instanceof NotAllowed ? 403 : 500;
}

/**
 * An absolute path on the host's computer (POSIX, or Windows' with its drive), not inside a word, an address (`https://…`)
 * or one under the home folder (`~/…`): what a 500 says by its last part alone. One in quotes, as Node quotes them, with
 * its spaces (`'/Users/ada/Kuraa Workspaces/…'`); one not, up to the first.
 */
const QUOTED = /(['"`])((?:[A-Za-z]:)?[\\/][^'"`\n]*?)\1/g;
const ABSOLUTE = /(?<![\w.~:/\\…-])(?:[A-Za-z]:)?(?:[\\/][^\s'"`,;()<>[\]{}\\/]+)+/g;
const lastPart = (path: string) => `…/${path.split(/[\\/]/).filter(Boolean).pop() ?? ''}`;

/** What a 500 says where its error says nothing (1000 K7). */
const WENT_WRONG = 'Something went wrong here; the host’s log says what.';

/**
 * What a 500 says of what went wrong (1000 K7): a plain line, the thrown error's first, each of the host's own paths in it
 * said by its last part (`…/notes.md`), at most 240 characters. The rest (git's words after it, its stack) goes to the
 * log, which every sender of a 500 writes (sendError): it can name the host's paths, and a server's web side sends its
 * answers to a browser elsewhere.
 */
export function plainLine(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? '');
  const first = message.split('\n').find((l) => l.trim())?.trim() ?? '';
  const line = first.replace(QUOTED, (_, q: string, path: string) => `${q}${lastPart(path)}${q}`).replace(ABSOLUTE, lastPart);
  if (!line) return WENT_WRONG;
  return line.length > 240 ? `${line.slice(0, 239)}…` : line;
}

/**
 * An error's answer, sent with `status` (its own, errorStatus, where unsaid): its message, and its kind where it has one
 * (`{ error, kind }`); a 500's message a plain line (plainLine, 1000 K7).
 */
export function errorBody(error: unknown, status: number = errorStatus(error)): { error: string; kind?: ErrorKind; needIdentity?: true; act?: unknown; foundedAgain?: string; link?: string; claim?: unknown; keepBoth?: true; went?: { to: string | null } } {
  const kind = errorKind(error);
  // An act needing the identity's key, not kept here (0454): where a server keeps it, the page asks its passkey and tries again.
  const needIdentity = (error as { needIdentity?: unknown } | null)?.needIdentity === true;
  // Where a server keeps the identity (0702): the act it is asked to sign, named for the page that approves it.
  const act = needIdentity ? (error as { act?: unknown }).act : undefined;
  // A link to a workspace held here, founded again (0688): the page asks whether its copy goes on there, by its name.
  const foundedAgain = (error as { foundedAgain?: unknown } | null)?.foundedAgain;
  // Its link, where four words fetched it (spent then): asked again by the link, as the words fetch nothing twice.
  const link = typeof foundedAgain === 'string' ? (error as { link?: unknown }).link : undefined;
  const claim = typeof foundedAgain === 'string' ? (error as { claim?: unknown }).claim : undefined;
  // Whether it may be joined beside that copy instead (1075).
  const keepBoth = typeof foundedAgain === 'string' && (error as { keepBoth?: unknown }).keepBoth === true;
  // A document gone since a page was told of its room (1125): where to, for the page to follow it.
  const went = error instanceof FileWent ? { to: error.to } : undefined;
  const said = status === 500 ? plainLine(error) : error instanceof Error ? error.message : String(error ?? '');
  return { error: said, ...(kind ? { kind } : {}), ...(needIdentity ? { needIdentity: true as const } : {}), ...(act ? { act } : {}), ...(typeof foundedAgain === 'string' ? { foundedAgain } : {}), ...(typeof link === 'string' ? { link } : {}), ...(claim ? { claim } : {}), ...(keepBoth ? { keepBoth: true as const } : {}), ...(went ? { went } : {}) };
}
