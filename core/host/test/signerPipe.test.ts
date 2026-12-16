// The host asking a signer apart from it (0743, step 2): the signer as a program (apps/signer) starts a host-like child
// with its channel, which asks it everything the shared vectors say. Needs the program built
// (`cargo build --manifest-path apps/signer/Cargo.toml`, or KURAA_SIGNER_BIN): the Tauri workflow builds it and runs this.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const bin = process.env.KURAA_SIGNER_BIN ?? `${root}apps/signer/target/debug/kuraa-signer${process.platform === 'win32' ? '.exe' : ''}`;
const child = fileURLToPath(new URL('./fixtures/signer-pipe-child.ts', import.meta.url));

describe.skipIf(!existsSync(bin))('the signer apart from the host (0743, step 2)', () => {
  it('is asked over the channel the host was started with, and answers as the one inside it', () => {
    const out = execFileSync(bin, ['run', '--', process.execPath, '--import', 'tsx', child], { cwd: root, env: { ...process.env, KURAA_SIGNER: 'program' } }).toString();
    const said = JSON.parse(out.trim().split('\n').pop()!) as Record<string, unknown>;
    expect(said.kind).toBe('program');
    expect(said.signs).toEqual(Array((said.signs as unknown[]).length).fill(true));
    expect(said.opens).toEqual([true, true]);
    expect(said).toMatchObject({ space: true, sealed: true, back: true, lockbox: true, unheld: true });
    // Nothing the host starts has the channel.
    if (process.platform !== 'win32') expect(said.childHas).toBe(0);
  });
});
