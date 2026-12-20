// Secrets given to a command (the access code, the mail server's address with its password, an invite link): a
// process's arguments can be read by every other user of the computer (`ps`, /proc/<pid>/cmdline) for as long as it
// runs, so each is taken from the environment, a file only its user may read, or standard input as well (security
// audit of 2026-12-20, L-3). The flag still works, and says so where it is used.
import { open } from 'node:fs/promises';
import process from 'node:process';

/** The most a secret's file may hold: a token, an address, a link. */
const MOST = 64 * 1024;

/** Said where a secret is given on the command line, and how to keep it out of sight instead. */
export function seenOnCommandLine(flag: string, instead: string): string {
  return `${flag} on the command line can be read by other users of this computer (in its list of processes) while this runs: ${instead} keeps it out of sight`;
}

/** Standard input, whole (up to MOST). */
async function standardInput(what: string): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of process.stdin) {
    size += (c as Buffer).length;
    if (size > MOST) throw new Error(`${what}: more was given on standard input than a secret holds`);
    chunks.push(c as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * A secret from a file (`-`: from standard input): its first line, trimmed. Where the system has owners and modes (not
 * Windows), a file that is not this user's, or that others may read or write, is refused: the secret is as safe as its
 * file (`chmod 600 <file>`). Empty is refused.
 */
export async function readSecretFile(path: string, what: string): Promise<string> {
  let text: string;
  if (path === '-') text = await standardInput(what);
  else {
    const fh = await open(path, 'r').catch((e: NodeJS.ErrnoException) => {
      throw new Error(`${what}: ${path} could not be read (${e.code ?? e.message})`);
    });
    try {
      // The file as opened, not as named: nothing swapped in between the look and the read.
      const st = await fh.stat();
      if (!st.isFile()) throw new Error(`${what}: ${path} is not a file`);
      if (process.platform !== 'win32') {
        if (typeof process.getuid === 'function' && st.uid !== process.getuid()) throw new Error(`${what}: ${path} is not yours (another user of this computer owns it)`);
        if (st.mode & 0o077) throw new Error(`${what}: ${path} can be read or changed by others on this computer: chmod 600 ${path}`);
      }
      if (st.size > MOST) throw new Error(`${what}: ${path} is larger than a secret is`);
      text = await fh.readFile('utf8');
    } finally {
      await fh.close();
    }
  }
  const secret = text.split(/\r?\n/)[0]!.trim();
  if (!secret) throw new Error(`${what}: ${path === '-' ? 'standard input' : path} holds nothing`);
  return secret;
}
