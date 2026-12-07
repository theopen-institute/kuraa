// Your servers (decision 0442): the line a server's pairing words carry, `kuraa-server:…` (its name and key, the DHT
// key it listens on for links, and a pairing: an id, and a secret made for it; or, for a role, 0451, a claim). Apart
// from serverAdd.ts, which talks to the server, so that reading a line loads no network.
import { randomBytes } from '../crypto.js';

const PREFIX = 'kuraa-server:';

/** What a server's line carries (0442, 0451). */
export interface ServerLine {
  /** What it is called to people. */
  name: string;
  /** Its signing key (0099), as hex: how its workspaces' devices know it. */
  key: string;
  /** The DHT key it listens on for links, as hex. */
  at: string;
  /** The pairing (0442): its id, and its secret (base64url). None where the server is known by a role alone (0451). */
  pair?: string;
  secret?: string;
  /** A claim (0451): a token the server honours once, making whoever asks, as their identity, its owner or an admin. */
  claim?: string;
}

const HEX64 = /^[0-9a-f]{64}$/;
export const PAIR_ID = /^[A-Za-z0-9_-]{8,64}$/;
export const SECRET = /^[A-Za-z0-9_-]{43}$/;

/** What a line holds, checked: null where it is not one. */
export function checkLine(v: unknown): ServerLine | null {
  if (!v || typeof v !== 'object') return null;
  const { name, key, at, pair, secret, claim } = v as Partial<Record<keyof ServerLine, unknown>>;
  if (typeof name !== 'string' || !name.trim() || name.length > 200) return null;
  if (typeof key !== 'string' || !HEX64.test(key) || typeof at !== 'string' || !HEX64.test(at)) return null;
  const paired = pair !== undefined || secret !== undefined;
  if (paired && (typeof pair !== 'string' || !PAIR_ID.test(pair) || typeof secret !== 'string' || !SECRET.test(secret))) return null;
  if (claim !== undefined && (typeof claim !== 'string' || !SECRET.test(claim))) return null;
  return {
    name: name.trim(),
    key,
    at,
    ...(paired ? { pair: pair as string, secret: secret as string } : {}),
    ...(claim !== undefined ? { claim: claim as string } : {}),
  };
}

/** A line read, or null where it is not a server's. */
export function readServerLine(line: string): ServerLine | null {
  const t = line.trim();
  if (!t.startsWith(PREFIX)) return null;
  try {
    const v = JSON.parse(Buffer.from(t.slice(PREFIX.length), 'base64url').toString('utf8')) as { v?: number } | null;
    return v?.v === 1 ? checkLine(v) : null;
  } catch {
    return null;
  }
}

/** A server's line, to offer by pairing words. */
export function serverLine(s: ServerLine): string {
  return PREFIX + Buffer.from(JSON.stringify({ v: 1, ...s })).toString('base64url');
}

/** A new pairing: its id, and its secret. */
export function newPairing(): { pair: string; secret: string } {
  return { pair: randomBytes(12).toString('base64url'), secret: randomBytes(32).toString('base64url') };
}

/** A new claim's token (0451): what words making an owner or an admin carry, honoured once. */
export const newClaim = (): string => randomBytes(32).toString('base64url');
