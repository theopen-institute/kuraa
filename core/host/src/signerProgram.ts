// The signer as a program of its own, started by the host (0743, step 3): a server's, the command line's, where there
// is no app. Carried beside the host in the server's archive for its platform (dev/scripts/build-server.mjs:
// `native/<platform>-<arch>/kuraa-signer`); started as the host starts (the server's release.ts), its channel made here:
// two FIFOs in a folder of the host's own on a Mac and Linux, which the signer opens and the host then takes out; a named
// pipe the signer makes on Windows, its first ask the token the host gave it. Where it is not carried (development,
// tests), the host's own answers.
import { constants, mkdtempSync, openSync, rmSync } from 'node:fs';
import { isThereFollowing } from './base/files.js';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from './base/crypto.js';
import { runProgramSync, startBeside } from './programs.js';
import { PipeSigner, SignerGone } from './signerPipe.js';

const wait = (() => {
  const cell = new Int32Array(new SharedArrayBuffer(4));
  return (ms: number) => Atomics.wait(cell, 0, 0, ms);
})();

/** The signer program at `bin` started, and asked over its channel. */
export function startSigner(bin: string, o: { log?: (m: string) => void } = {}): PipeSigner {
  if (!isThereFollowing(bin)) throw new SignerGone(`No signer at ${bin}`);
  if (process.platform === 'win32') {
    const pipe = `\\\\.\\pipe\\kuraa-signer-${randomBytes(16).toString('hex')}`;
    const token = randomBytes(32).toString('hex');
    startBeside(bin, ['serve', '--pipe', pipe], { env: { ...process.env, KURAA_SIGNER_TOKEN: token } });
    const started = Date.now();
    for (;;) {
      try {
        const fd = openSync(pipe, 'r+');
        return new PipeSigner(fd, fd, 'program', token);
      } catch (e) {
        if (Date.now() - started > 10_000) throw new SignerGone(`The signer did not start: ${(e as Error).message}`, { cause: e });
        wait(5);
      }
    }
  }
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-signer-'));
  const asks = join(dir, 'asks');
  const answers = join(dir, 'answers');
  try {
    runProgramSync('mkfifo', ['-m', '600', asks, answers]);
    const child = startBeside(bin, ['serve', asks, answers]);
    child.on('exit', (code, signal) => o.log?.(`[signer] the signer stopped (${signal ?? code})`));
    // The asks: once the signer has them open to read (asked again until it does, for at most ten seconds).
    const started = Date.now();
    let write: number;
    for (;;) {
      try {
        write = openSync(asks, constants.O_WRONLY | constants.O_NONBLOCK);
        break;
      } catch (e) {
        if ((e as { code?: string }).code !== 'ENXIO' || Date.now() - started > 10_000) throw new SignerGone(`The signer did not start: ${(e as Error).message}`, { cause: e });
        wait(2);
      }
    }
    // The answers: blocking, as the signer opens them to write.
    const read = openSync(answers, 'r');
    return new PipeSigner(read, write, 'program');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
