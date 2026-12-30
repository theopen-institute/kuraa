// The page as it was left, there as it starts (1100). What a page asks before it can show anything (which workspaces
// there are, the one open's name and files, its components, the text of the documents shown) takes the host of this
// device a second or more to answer as it starts, and it is what it was as the page was last left, nearly always: the
// files change where the host is, and it was not running. So the page keeps those answers (as they change, and as it is
// left: keptPage.ts), the next one starts from them, and asks all the same: an answer that differs, or none, has what
// asked it ask again, and be answered as ever.
//
// Of a document its text is kept, as it was in its editor: shown as the file is while its room opens (0136), and
// typed in (0653), with what is typed there merged into the room, whatever the room holds by then.
//
// Only of a host on this device, whose files are on it too. Kept as all the page keeps for a person (0173): theirs alone,
// forgotten as they sign out, and nothing on a shared computer.
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import { hostOnThisDevice } from '@kuraa-writer/session/client';
import { startMark } from './startMarks.js';

const KEY = 'kuraa:last-answers';
/** Where who may change a file is asked. */
const ACCESS_OF = '/api/access?';
/** The most kept, in characters: a browser gives a page some five million, for all it keeps. */
const MOST = 2_000_000;

interface Kept {
  /** By the address asked, whole. */
  answers: Record<string, unknown>;
  /** By the workspace's address, each document shown as it was left. */
  texts: Record<string, Record<string, string>>;
}

/** What an earlier page kept, each answer given once: null until read. */
let from: Kept | null = null;
/** The answers of this page, the latest of each, to be kept: one given from what was kept stands until the host's own. */
const now = new Map<string, unknown>();
/** The answers given from what was kept, told apart from the host's own: each with whether the host then said the same. */
const given = new WeakMap<object, Promise<boolean>>();
const told = new Set<(address: string) => void>();
const toldAnswered = new Set<() => void>();

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function kept(): Kept {
  if (from) return from;
  from = { answers: {}, texts: {} };
  try {
    const v = JSON.parse(browserStorage().local.get(KEY) ?? 'null') as unknown;
    if (isRecord(v) && isRecord(v.answers) && isRecord(v.texts)) from = v as unknown as Kept;
  } catch {
    // Not read: as with none kept.
  }
  return from;
}

/**
 * `ask`, a question of the first screen's at `address`: answered from what was kept, the first time this page asks it,
 * and asked all the same; else as the host answers it, which is kept for the next page.
 */
export function lastOr<T>(address: string, ask: () => Promise<T>): Promise<T> {
  if (!hostOnThisDevice(address)) return ask();
  const { answers } = kept();
  const last = answers[address];
  delete answers[address];
  if (last !== undefined) now.set(address, last);
  const asked = ask().then((answer) => {
    const before = now.get(address);
    now.set(address, answer);
    if (before === undefined || JSON.stringify(before) !== JSON.stringify(answer)) for (const fn of [...toldAnswered]) fn();
    return answer;
  }, (e: unknown) => {
    // Not answered: what was kept is not kept again for it.
    if (last !== undefined && now.get(address) === last) now.delete(address);
    throw e;
  });
  if (last === undefined) return asked;
  startMark('kept');
  const was = JSON.stringify(last);
  const same = asked.then((answer) => JSON.stringify(answer) === was, () => false);
  void same.then((so) => {
    if (!so) for (const fn of [...told]) fn(address);
  });
  if (last && typeof last === 'object') given.set(last, same);
  return Promise.resolve(last as T);
}

/** Whether an answer is one kept from before, not the host's yet. */
export const isLast = (answer: object): boolean => given.has(answer);

/** Whether the host said the same as a kept answer, once it has answered; false where it did not (asked again then: `onOtherwise`). */
export const saidSame = (answer: object): Promise<boolean> => given.get(answer) ?? Promise.resolve(false);

/** Told as the host answers otherwise than was kept, or does not: `fn` with the address, to ask again. Returns how to stop. */
export function onOtherwise(fn: (address: string) => void): () => void {
  told.add(fn);
  return () => void told.delete(fn);
}

/** Told as the host answers something it had not in this page, nor as was kept: there is something to keep. Returns how to stop. */
export function onAnswered(fn: () => void): () => void {
  toldAnswered.add(fn);
  return () => void toldAnswered.delete(fn);
}

/** A document's text as it was left, the first time it is asked for in this page; null where none was kept. */
export function lastText(baseUrl: string, path: string): string | null {
  if (!hostOnThisDevice(baseUrl)) return null;
  const of = kept().texts[baseUrl];
  const text = of?.[path];
  if (typeof text !== 'string') return null;
  delete of![path];
  return text;
}

/** A document shown as the page is left: its text, and whether it could be changed. */
export interface LeftDocument {
  path: string;
  text: string;
  may: boolean;
}

/** What this page would start from, kept: its answers, and the documents shown (`docs`, of the workspace at `baseUrl`). */
export function keepLast(baseUrl: string, docs: readonly LeftDocument[]): void {
  if (!hostOnThisDevice(baseUrl)) return;
  // Not yet answered anew: what was kept before stands.
  const answers = { ...kept().answers, ...Object.fromEntries(now) };
  // The open workspace's, and its hub's: another's are not what the next page starts from.
  const hub = new URL(baseUrl).origin + '/hub/';
  for (const at of Object.keys(answers)) if (!at.startsWith(`${baseUrl}/`) && !at.startsWith(hub)) delete answers[at];
  // Who may change a file (0066): only of a document shown that could be, so it can be typed in at once. Any other is not
  // to be typed in until its host says it may (0136).
  const may = new Set(docs.filter((d) => d.may).map((d) => d.path));
  for (const at of Object.keys(answers)) if (at.startsWith(baseUrl + ACCESS_OF) && !may.has(new URL(at).searchParams.get('path') ?? '')) delete answers[at];
  const texts = Object.fromEntries(docs.map((d) => [d.path, d.text]));
  const all = JSON.stringify({ answers, texts: { [baseUrl]: texts } } satisfies Kept);
  const { local } = browserStorage();
  if (all.length > MOST) local.remove(KEY);
  // Asked at each change: written only where it is one.
  else if (local.get(KEY) !== all) local.set(KEY, all);
}

/** As a page newly loaded has it (tests). */
export function forgetLast(): void {
  from = null;
  now.clear();
  told.clear();
  toldAnswered.clear();
}
