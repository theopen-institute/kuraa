// Your servers (decisions 0442, 0456): the line a server's pairing words carry, `kuraa-server:…` (its name and key, the
// DHT key it listens on for links, and a claim, 0451: a token the server honours once, making whoever asks, as their
// identity, one of its people). Apart from serverAdd.ts, which talks to the server, so that reading a line loads no
// network.
import { randomBytes } from '../crypto.js';
import { isHexKey } from './shapes.js';

const PREFIX = 'kuraa-server:';

/** What a server's line carries (0442, 0451, 0456). */
export interface ServerLine {
  /** What it is called to people. */
  name: string;
  /** Its signing key (0099), as hex: how its workspaces' devices know it. */
  key: string;
  /** The DHT key it listens on for links, as hex. */
  at: string;
  /** A claim (0451): a token the server honours once. In a line its words carry; never kept once honoured. */
  claim?: string;
}

export const SECRET = /^[A-Za-z0-9_-]{43}$/;

/** A server's name as a line, or an answer (0645), may say it: trimmed, not empty, at most 200 characters. Null where not. */
export function checkName(v: unknown): string | null {
  return typeof v === 'string' && v.trim() && v.length <= 200 ? v.trim() : null;
}

/** What a line holds, checked: null where it is not one. A pairing (0442's id and secret) is no longer read: left out. */
export function checkLine(v: unknown): ServerLine | null {
  if (!v || typeof v !== 'object') return null;
  const { name, key, at, claim } = v as Partial<Record<keyof ServerLine, unknown>>;
  const called = checkName(name);
  if (!called) return null;
  if (!isHexKey(key) || !isHexKey(at)) return null;
  if (claim !== undefined && (typeof claim !== 'string' || !SECRET.test(claim))) return null;
  return { name: called, key, at, ...(claim !== undefined ? { claim: claim as string } : {}) };
}

/** A line its words carried, read: null where it is not a server's, or carries no claim (a server before 0456). */
export function readServerLine(line: string): ServerLine | null {
  const t = line.trim();
  if (!t.startsWith(PREFIX)) return null;
  try {
    const v = JSON.parse(Buffer.from(t.slice(PREFIX.length), 'base64url').toString('utf8')) as { v?: number } | null;
    const read = v?.v === 1 ? checkLine(v) : null;
    return read?.claim ? read : null;
  } catch {
    return null;
  }
}

/** A server's line, to offer by pairing words. */
export function serverLine(s: ServerLine & { claim: string }): string {
  return PREFIX + Buffer.from(JSON.stringify({ v: 1, ...s })).toString('base64url');
}

/** A new claim's token (0451): what pairing words carry, honoured once. */
export const newClaim = (): string => randomBytes(32).toString('base64url');
