// The signer as a program of its own (0743, step 3): started by the host over its channel, as a server starts it, it
// answers as the host's own does, and reads and makes the keys kept in files itself. Needs the program built
// (`cargo build --manifest-path core/signer/Cargo.toml`, or KURAA_SIGNER_BIN): the Tauri workflow builds it and runs this.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'hypercore-crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { keyFromSecret } from '../src/base/keys.js';
import { sign, signer, SignRefused, useSigner, type SignerBackend } from '../src/signer.js';
import { startSigner } from '../src/signerProgram.js';
import { signingPair } from '../src/storedKeys.js';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const bin = process.env.KURAA_SIGNER_BIN ?? `${root}core/signer/target/debug/kuraa-signer${process.platform === 'win32' ? '.exe' : ''}`;
const v = JSON.parse(readFileSync(`${root}dev/tests/fixtures/signer/vectors.json`, 'utf8'));
const b = (h: string) => Buffer.from(h, 'hex');

describe.skipIf(!existsSync(bin))('the signer as a program the host starts (0743, step 3)', () => {
  let before: SignerBackend;
  let dir: string;
  beforeAll(() => {
    before = useSigner(startSigner(bin));
    dir = mkdtempSync(join(tmpdir(), 'signer-program-'));
  });
  afterAll(() => {
    useSigner(before);
    rmSync(dir, { recursive: true, force: true });
  });

  it('answers the shared vectors over its channel', () => {
    const s = signer();
    expect(s.kind).toBe('program');
    for (const ask of v.signs as { role: 'identity' | 'device'; key: 'ada' | 'device'; message: string; signature: string | null }[]) {
      const name = s.adopt('sign', b(v.keys[ask.key].secretKey));
      if (ask.signature === null) expect(() => s.sign(ask.role, name, b(ask.message))).toThrow(SignRefused);
      else expect(s.sign(ask.role, name, b(ask.message)).toString('hex')).toBe(ask.signature);
    }
    // What it signed, kept there (step 5): each ask, refused or not.
    const log = s.signed()!;
    const asked = v.signs as { signature: string | null }[];
    expect(log.recent).toHaveLength(asked.length);
    expect(log.recent.map((e) => !!e.refused)).toEqual(asked.map((a) => a.signature === null));
  });

  it('makes a key in its file, which the host never reads, and holds it again from there', async () => {
    const file = join(dir, 'made', 'signing.json');
    const made = await signingPair(file);
    expect(made.secretKey).toBeUndefined();
    const kept = JSON.parse(readFileSync(file, 'utf8'));
    expect(kept.publicKey).toBe(made.publicKey.toString('hex'));
    // As the host writes one: read by a host signing itself, as after a code-only update back.
    expect(keyFromSecret(kept.secretKey)?.publicKey.equals(made.publicKey)).toBe(true);
    const message = Buffer.from('kuraa-policy\0made');
    expect(crypto.verify(message, sign('device', made, message), made.publicKey)).toBe(true);
    // The same key, read again.
    expect((await signingPair(file)).publicKey.equals(made.publicKey)).toBe(true);
  });

  it('holds a key the host wrote, and refuses one whose halves do not match', async () => {
    const pair = crypto.keyPair();
    const file = join(dir, 'written.json');
    writeFileSync(file, JSON.stringify({ publicKey: pair.publicKey.toString('hex'), secretKey: pair.secretKey.toString('hex'), format: 1 }));
    const held = await signingPair(file);
    expect(held.publicKey.equals(pair.publicKey)).toBe(true);
    const message = Buffer.from('kuraa-policy\0written');
    expect(sign('device', held, message).equals(crypto.sign(message, pair.secretKey))).toBe(true);

    const other = crypto.keyPair();
    const damaged = join(dir, 'damaged.json');
    writeFileSync(damaged, JSON.stringify({ publicKey: pair.publicKey.toString('hex'), secretKey: other.secretKey.toString('hex'), format: 1 }));
    await expect(signingPair(damaged)).rejects.toThrow();
    // Left as it was.
    expect(JSON.parse(readFileSync(damaged, 'utf8')).secretKey).toBe(other.secretKey.toString('hex'));
  });

  it('gives one key to hosts asking for the same file at once', async () => {
    const file = join(dir, 'once.json');
    const [a, c] = await Promise.all([signingPair(file), signingPair(file)]);
    expect(a.publicKey.equals(c.publicKey)).toBe(true);
  });
});
