// A server's entry among your settings (0442), a key for each of its fields (1000 R5), so that two computers of yours
// changing different things of one server at once lose neither. Each key is sealed with your settings key, bound to its
// name, and signed by the computer that wrote it, as every sealed setting is (0661: you.ts, settingsTaken.ts).
//
// - `server:<key>`, the line: its name and where it is reached as it was paired, and when (`paired`). Written only as it
//   is paired, or first kept: never by a change after, so none written late brings back a server removed.
// - `server:<key>/<paired>/<field>`: each field changed since, under the pairing it was written for: its name and where it
//   is reached now, your role, what it keeps, what it sets. The latest said of a field counts, whichever pairing it is
//   under. A field taken away says so (null, sealed): a key itself null is one put away, and says nothing.
// - `server:<key>/<paired>/handed/<workspace>` and `/joined/<workspace>`: one key for each workspace, by a hash of its id.
//   They are only ever added to, so two added at once are two keys, and both stay, whichever way the copies are merged.
// - `server:<key>/off`: until when its pairings are ended, said as it is removed (its other keys null with it). A pairing
//   dated no later, and any field under one, counts for nothing: what a computer that was off writes late of a server
//   removed neither brings it back, nor counts, nor writes over anything, once it is paired again. Said for good, as a
//   workspace's deletion is (1000 B10).
//
// An entry from before 0.37 is a line holding all its fields. It is read so, each field where none is said under a key of
// its own yet (`handed` and `joined` as both together), and is not carried: nothing then waits for the settings key, and
// there is no moment in which what it was handed is not known yet, and is handed again. Its fields go into keys of their
// own as the server is paired again (pairing), when the line is written anew. A carry would have to do as much for every
// entry before this reading could go.
import { hashing } from './base/crypto.js';
import { checkLine, checkName, isHexKey, type ServerLine, type ServerPeopleRole } from './peers/index.js';
import { seal, unsealAny } from './sealing.js';
import { setsOf, type SetForYou } from './serverSets.js';
import { SERVER_KEY, serverSetting, type SealedEntry, type ServerWrite } from './you.js';

/** A server of yours, its fields together. */
export interface YourServer extends ServerLine {
  /** Whether a new workspace made on a computer of yours is offered to it, ticked (on when paired). */
  newWorkspaces: boolean;
  /** When it was paired, in ms since 1970. */
  paired: number;
  /** Your role there (0451), as it last said: none where it said you have none (or it was paired before 0456). */
  role?: ServerPeopleRole;
  /**
   * When your identity was recovered, until you next look at its owner and admins (0473 M9): whoever had your key
   * before may have changed them, which the recovery does not undo.
   */
  recovered?: number;
  /** It keeps your identity and the workspaces you own (0697): handed them without a role there. */
  account?: true;
  /** The workspaces (their own ids) handed to it as it keeps your identity (0697): each once. */
  handed?: string[];
  /** It keeps the workspaces you own too (0697); marked `account` without it, it keeps only your identity. */
  keeps?: true;
  /** The workspaces (their own ids) it gives you (0698) that you were in or joined: each joined once. */
  joined?: string[];
  /** The workspaces it gives you to keep (0698), as it last said: not left from your app. */
  kept?: string[];
  /**
   * It is one of your devices (0702): kept so that each computer of yours can ask it to open while you are away (0073,
   * step 4b). One you have no role on and that keeps nothing of yours is not shown among your servers.
   */
  device?: true;
  /** What it sets for you (0699), as it last said: laid over your settings while it keeps your identity. */
  sets?: SetForYou;
}

/** A change of a server's fields: each given is written under its own key, null taking it away; those left out stay as they are. */
export interface ServerFields {
  name?: string;
  at?: string;
  role?: ServerPeopleRole | null;
  recovered?: number | null;
  /** What it keeps of yours (0697): your identity and the workspaces you own, your identity alone, or neither. */
  account?: 'workspaces' | 'identity' | null;
  device?: true;
  /** Whether new workspaces go to it. */
  new?: boolean;
  kept?: string[];
  sets?: SetForYou | null;
  /** Workspaces added to those handed to it, and to those joined from it. */
  handed?: string[];
  joined?: string[];
}

/** Your settings' servers as kept (you.ts, readServerEntries): each key of theirs by its name less `server:`, sealed, or null. */
export type ServerKeys = Record<string, Pick<SealedEntry, 'sealed' | 'at'>>;
type Writes = Record<string, ServerWrite>;

/** The most workspaces one list of an entry holds. */
const LIST_MOST = 2000;
const ids = (v: unknown[]): string[] => v.filter((x): x is string => typeof x === 'string').slice(-LIST_MOST);

/** The two lists several computers add to: a key for each workspace, which holds its id. */
const LISTS = ['handed', 'joined'] as const;
/** A workspace's part of its key: a hash of its id, which is what the server calls it (0698) and may be of any form. */
const listed = (list: (typeof LISTS)[number], workspace: string) => `${list}/${hashing('sha256').update(workspace).digest('hex').slice(0, 32)}`;

/**
 * An entry's line opened, with the fields one from before holds, or null where it opens with none of the keys (another
 * identity's, or changed).
 */
export function openServer(keys: readonly Buffer[], serverKey: string, sealed: string): YourServer | null {
  const v = (unsealAny(keys, sealed, serverSetting(serverKey))?.value ?? null) as Partial<YourServer> | null;
  if (!v || typeof v !== 'object' || v.key !== serverKey) return null;
  const line = checkLine(v);
  if (!line) return null;
  const sets = setsOf(v.sets);
  return {
    // A claim is used once, as it is paired: never kept. (A pairing, 0442's, checkLine leaves out.)
    name: line.name, key: line.key, at: line.at,
    newWorkspaces: v.newWorkspaces !== false,
    paired: Number.isSafeInteger(v.paired) && v.paired! >= 0 ? v.paired! : 0,
    ...(v.role === 'owner' || v.role === 'admin' ? { role: v.role } : {}),
    ...(typeof v.recovered === 'number' && v.recovered > 0 ? { recovered: v.recovered } : {}),
    ...(v.account === true ? { account: true as const } : {}),
    ...(v.keeps === true ? { keeps: true as const } : {}),
    ...(v.device === true ? { device: true as const } : {}),
    ...(Array.isArray(v.handed) ? { handed: ids(v.handed) } : {}),
    ...(Array.isArray(v.joined) ? { joined: ids(v.joined) } : {}),
    ...(Array.isArray(v.kept) ? { kept: ids(v.kept) } : {}),
    ...(sets ? { sets } : {}),
  };
}

/** What is kept of one server, opened: whether it is on your list, and what a change of it is written after. */
export interface ServerState {
  key: string;
  /** Its line, as opened; null where there is none, it is null, or it does not open. */
  line: YourServer | null;
  /** When that line was written. */
  lineAt: number;
  /** Until when its pairings are ended: as it was last removed; -1 where it never was. */
  ended: number;
  /** Whether that is said under its own key, not only by the line being null (removed before 0.37). */
  endedSaid: boolean;
  /** What is said of each field, the latest, by pairings not ended. */
  said: ReadonlyMap<string, { value: unknown; at: number; paired: number }>;
  /** The latest date of anything kept of it: what is written of it whole is dated after. */
  latest: number;
  /** Its keys that hold anything, but for `/off`: what goes as it is removed. */
  there: string[];
}

/** The part of a server's key after the server's own: '' for its line. */
const partOf = (name: string) => name.slice(65);

/** What your settings keep of the server `serverKey`, opened with `keys` (the one sealed with now first). */
export function readServer(keys: readonly Buffer[], kept: ServerKeys, serverKey: string): ServerState {
  const s = { key: serverKey, line: null as YourServer | null, lineAt: 0, latest: 0, there: [] as string[] };
  const fields: { field: string; value: unknown; at: number; paired: number }[] = [];
  let gone = -1;
  let off = -1;
  for (const [name, e] of Object.entries(kept)) {
    if (name.slice(0, 64) !== serverKey) continue;
    const part = partOf(name);
    s.latest = Math.max(s.latest, e.at);
    if (e.sealed === null) {
      if (!part) gone = e.at;
      continue;
    }
    if (part !== 'off') s.there.push(name);
    if (!part) {
      s.line = openServer(keys, serverKey, e.sealed);
      s.lineAt = e.at;
      s.latest = Math.max(s.latest, s.line?.paired ?? 0);
      continue;
    }
    const o = unsealAny(keys, e.sealed, serverSetting(name))?.value as { v?: unknown } | null | undefined;
    if (!o || typeof o !== 'object') continue;
    if (part === 'off') {
      if (Number.isSafeInteger(o.v)) off = o.v as number;
      continue;
    }
    const slash = part.indexOf('/');
    const paired = Number(part.slice(0, slash));
    s.latest = Math.max(s.latest, paired);
    fields.push({ field: part.slice(slash + 1), value: o.v ?? null, at: e.at, paired });
  }
  const ended = Math.max(off, gone);
  const said = new Map<string, { value: unknown; at: number; paired: number }>();
  for (const { field, ...f } of fields) {
    const other = said.get(field);
    if (f.paired > ended && (!other || f.at > other.at || (f.at === other.at && f.paired > other.paired))) said.set(field, f);
  }
  return { ...s, ended, endedSaid: off >= gone, said };
}

/** The workspaces of a list: those the line holds from before, then those said each under its own key, in the order they were. */
function listOf(s: ServerState, list: (typeof LISTS)[number]): string[] {
  const said = [...s.said].filter(([field]) => field.startsWith(`${list}/`)).sort(([, a], [, b]) => a.at - b.at).map(([, f]) => f.value);
  return [...new Set([...(s.line?.[list] ?? []), ...ids(said)])];
}

/** The server as it is, its fields together; null where it is not on your list: never paired, or removed since it was. */
export function serverOf(s: ServerState): YourServer | null {
  const line = s.line;
  if (!line || line.paired <= s.ended) return null;
  /** What a key says of a field where one does (undefined: none does), else what the line holds of it. */
  const of = <T>(field: string, read: (v: unknown) => T | undefined, from: T | undefined): T | undefined => {
    const f = s.said.get(field);
    return f ? read(f.value) : from;
  };
  // Its name and where it is reached are the line's too, as it was paired: a key's counts where it was said since.
  const since = <T>(field: string, read: (v: unknown) => T | null | undefined, from: T): T => {
    const f = s.said.get(field);
    return (f && f.at > line.paired ? read(f.value) : null) ?? from;
  };
  const role = of('role', (v) => (v === 'owner' || v === 'admin' ? v : undefined), line.role);
  const recovered = of('recovered', (v) => (typeof v === 'number' && v > 0 ? v : undefined), line.recovered);
  const account = of('account', (v) => (v === 'workspaces' || v === 'identity' ? v : undefined), line.account && (line.keeps ? 'workspaces' as const : 'identity' as const));
  const device = of('device', (v) => (v === true ? true as const : undefined), line.device);
  const kept = of('kept', (v) => (Array.isArray(v) ? ids(v) : undefined), line.kept);
  const sets = of('sets', (v) => setsOf(v) ?? undefined, line.sets);
  const [handed, joined] = LISTS.map((l) => listOf(s, l)) as [string[], string[]];
  return {
    name: since('name', checkName, line.name), key: line.key, at: since('at', (v) => (isHexKey(v) ? v : null), line.at),
    newWorkspaces: of('new', (v) => v === true, line.newWorkspaces) ?? false,
    paired: line.paired,
    ...(role ? { role } : {}),
    ...(recovered ? { recovered } : {}),
    ...(account ? { account: true as const } : {}),
    ...(account === 'workspaces' ? { keeps: true as const } : {}),
    ...(device ? { device } : {}),
    ...(handed.length ? { handed } : {}),
    ...(joined.length ? { joined } : {}),
    ...(kept?.length ? { kept } : {}),
    ...(sets ? { sets } : {}),
  };
}

/** Your servers, each opened, its fields together: those on your list. */
export function openServers(keys: readonly Buffer[], kept: ServerKeys): YourServer[] {
  return Object.keys(kept).filter((name) => SERVER_KEY.test(name)).flatMap((key) => serverOf(readServer(keys, kept, key)) ?? []);
}

/** `fields` written, each under its own key, for the pairing `paired`: dated after whatever is said of it, by any pairing. */
function fieldWrites(key: Buffer, s: ServerState, paired: number, fields: ServerFields): Writes {
  const out: Writes = {};
  const write = (field: string, v: unknown) => {
    const name = `${s.key}/${paired}/${field}`;
    out[name] = { sealed: seal(key, { v }, serverSetting(name)), after: Math.max(s.said.get(field)?.at ?? 0, paired) };
  };
  for (const [field, v] of Object.entries(fields) as [keyof ServerFields, unknown][]) {
    if (v === undefined) continue;
    if (field === 'handed' || field === 'joined') for (const w of v as string[]) write(listed(field, w), w);
    else write(field, v);
  }
  return out;
}

/** What to write for fields of a server on your list to change, sealed with `key`: nothing where it is not on it. */
export function changing(key: Buffer, s: ServerState, fields: ServerFields): Writes {
  return serverOf(s) ? fieldWrites(key, s, s.line!.paired, fields) : {};
}

/** The fields an entry from before holds in its line, with no key of their own yet, by field. */
function heldInLine(s: ServerState): [field: string, value: unknown][] {
  const l = s.line!;
  const all: [string, unknown][] = [
    ['new', l.newWorkspaces || undefined], ['role', l.role], ['recovered', l.recovered], ['device', l.device], ['kept', l.kept], ['sets', l.sets],
    ['account', l.account && (l.keeps ? 'workspaces' : 'identity')],
    ...LISTS.flatMap((list) => (l[list] ?? []).map((w): [string, unknown] => [listed(list, w), w])),
  ];
  return all.filter(([field, v]) => v !== undefined && !s.said.has(field));
}

/**
 * What to write for a server to be paired at `now` (or kept for the first time), with `fields`: its line anew, dated
 * after any removal, so that one said by another computer before now does not take it off. Where it is on your list
 * already, what is said of it (and what an entry from before held in its line) is said under this pairing too, dated as
 * it was: it stays where the pairing before was ended by a removal not heard of here, and what another computer changes
 * of it meanwhile counts over it.
 */
export function pairing(key: Buffer, s: ServerState, line: ServerLine, fields: ServerFields, now: number): Writes {
  const paired = Math.max(now, s.latest + 1, s.ended + 1);
  const out: Writes = {};
  if (serverOf(s)) {
    const was = [...[...s.said].map(([field, f]) => [field, f.value, f.at] as const), ...heldInLine(s).map(([field, v]) => [field, v, s.lineAt] as const)];
    // Its name and where it is reached are the new line's.
    for (const [field, v, at] of was) {
      if (field === 'name' || field === 'at') continue;
      const name = `${s.key}/${paired}/${field}`;
      out[name] = { sealed: seal(key, { v }, serverSetting(name)), at };
    }
  }
  Object.assign(out, fieldWrites(key, s, paired, fields));
  // `newWorkspaces` false in every new line: whether they go to it is `new`'s to say, so that of two computers first
  // keeping it at once, the one that has them go to it is not written over by the other's line.
  out[s.key] = { sealed: seal(key, { name: line.name, key: line.key, at: line.at, paired, newWorkspaces: false }, serverSetting(s.key)) };
  // Removed before 0.37, by its null line alone, which this writes over: said for good.
  if (!s.endedSaid) out[`${s.key}/off`] = ending(key, s.key, s.ended);
  return out;
}

const ending = (key: Buffer, serverKey: string, until: number): ServerWrite => ({ sealed: seal(key, { v: until }, serverSetting(`${serverKey}/off`)), after: until });

/**
 * What to write for a server to be removed at `now`: its pairings ended, and all its keys null. Without the settings key
 * (this computer waits for it, 0660), null alone: its line then says it is removed, as one from before 0.37 does.
 */
export function removing(key: Buffer | null, s: ServerState, now: number): Writes {
  const out: Writes = Object.fromEntries(s.there.map((name) => [name, null]));
  if (key) out[`${s.key}/off`] = ending(key, s.key, Math.max(now, s.latest));
  return out;
}

/** What opens only with a settings key before the first of `keys`, sealed again with it (0454), as it is: over nothing said since. */
export function resealing(keys: readonly Buffer[], kept: ServerKeys): Writes {
  const out: Writes = {};
  for (const [name, e] of Object.entries(kept)) {
    const o = e.sealed === null ? null : unsealAny(keys, e.sealed, serverSetting(name));
    if (o && o.by > 0) out[name] = { sealed: seal(keys[0]!, o.value, serverSetting(name)), again: true };
  }
  return out;
}
