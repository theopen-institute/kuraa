// Where the desktop app's hub listens, kept from one start to the next (decision 0244): the same port, if it is
// free, and the same access code, so that a browser it was opened in (Open in Browser, from the menu bar) reaches it
// again after a restart, by a bookmark or the address it remembers, its code kept per address (the client's
// settings.ts). Kept with the app's data, readable by this user alone. A port another program has taken since is
// left for any free one, which is kept from then on.
import { randomBytes } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname } from 'node:path';

export interface HubAddress {
  /** The port to listen on: the one kept, if free; else 0, any. */
  port: number;
  token: string;
}

interface Kept {
  port?: unknown;
  token?: unknown;
}

function read(file: string): Kept {
  try {
    const kept = JSON.parse(readFileSync(file, 'utf8')) as unknown;
    return kept && typeof kept === 'object' ? (kept as Kept) : {};
  } catch {
    return {};
  }
}

/** Whether nothing listens on a port at an address: it is taken for a moment, and let go. */
export function portFree(port: number, host: string): Promise<boolean> {
  return new Promise((done) => {
    const probe = createServer();
    probe.once('error', () => done(false));
    probe.listen({ port, host, exclusive: true }, () => probe.close(() => done(true)));
  });
}

/** An access code as the hub makes one (hub.ts). */
const newToken = () => randomBytes(18).toString('base64url');

/** A port as one is kept: a whole number a program may listen on. */
const usablePort = (p: unknown): p is number => typeof p === 'number' && Number.isInteger(p) && p > 0 && p < 65536;

/** A code as one is kept: long enough not to be guessed. */
const usableToken = (t: unknown): t is string => typeof t === 'string' && t.trim().length >= 16;

/** Where to listen and with which code: those kept, the code made (and kept) the first time. */
export async function hubAddress(file: string, host = '127.0.0.1'): Promise<HubAddress> {
  const kept = read(file);
  const token = usableToken(kept.token) ? kept.token : newToken();
  const port = usablePort(kept.port) && (await portFree(kept.port, host)) ? kept.port : 0;
  if (token !== kept.token) keep(file, { port: usablePort(kept.port) ? kept.port : undefined, token });
  return { port, token };
}

/** Keep the port the hub listens on (any, the first time, or since the one kept was taken), with its code. */
export function keepPort(file: string, url: string, token: string): void {
  const port = Number(new URL(url).port);
  if (!usablePort(port)) return;
  const kept = read(file);
  if (kept.port === port && kept.token === token) return;
  keep(file, { port, token });
}

function keep(file: string, address: { port: number | undefined; token: string }): void {
  try {
    mkdirSync(dirname(file), { recursive: true });
    const partial = `${file}.${process.pid}.tmp`;
    writeFileSync(partial, `${JSON.stringify(address, null, 2)}\n`, { mode: 0o600 });
    chmodSync(partial, 0o600);
    renameSync(partial, file);
  } catch (e) {
    // Not kept: the hub still listens, at another address next time.
    console.error(`[desktop] could not keep the hub's address: ${(e as Error).message}`);
  }
}
