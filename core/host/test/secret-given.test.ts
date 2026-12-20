// Secrets given to a command from a file only its user may read (--token-file, --smtp-file), out of the list of
// processes every user of the computer can read (security audit of 2026-12-20, L-3).
import { afterEach, describe, expect, it } from 'vitest';
import { chmodSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readSecretFile, seenOnCommandLine } from '../src/base/secretGiven.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-secret-'));
  dirs.push(d);
  return d;
};
const POSIX = process.platform !== 'win32';

describe('a secret from a file', () => {
  it('is its first line, trimmed, from a file only its user may read', async () => {
    const f = join(temp(), 'token');
    writeFileSync(f, '  the-code  \nnothing else\n', { mode: 0o600 });
    expect(await readSecretFile(f, '--token-file')).toBe('the-code');
  });

  it.runIf(POSIX)('is refused where others on the computer may read or change the file', async () => {
    const f = join(temp(), 'token');
    writeFileSync(f, 'the-code\n', { mode: 0o600 });
    chmodSync(f, 0o644);
    await expect(readSecretFile(f, '--token-file')).rejects.toThrow(/chmod 600/);
    chmodSync(f, 0o620);
    await expect(readSecretFile(f, '--token-file')).rejects.toThrow(/read or changed by others/);
  });

  it('is refused where the file holds nothing, is no file, or is not there', async () => {
    const d = temp();
    writeFileSync(join(d, 'empty'), '\n', { mode: 0o600 });
    await expect(readSecretFile(join(d, 'empty'), '--token-file')).rejects.toThrow(/holds nothing/);
    await expect(readSecretFile(d, '--token-file')).rejects.toThrow(/not a file|could not be read/);
    await expect(readSecretFile(join(d, 'none'), '--token-file')).rejects.toThrow(/could not be read/);
  });

  it.runIf(POSIX)('is read through a link as the file it names, held to the same', async () => {
    const d = temp();
    writeFileSync(join(d, 'open'), 'the-code\n', { mode: 0o644 });
    chmodSync(join(d, 'open'), 0o644);
    symlinkSync(join(d, 'open'), join(d, 'link'));
    await expect(readSecretFile(join(d, 'link'), '--token-file')).rejects.toThrow(/read or changed by others/);
  });

  it('given on the command line, says so, and how to keep it out of sight', () => {
    expect(seenOnCommandLine('--token', 'KURAA_TOKEN')).toMatch(/--token on the command line can be read by other users of this computer.*KURAA_TOKEN keeps it out of sight/);
  });
});
