// Run by signerPipe.test.ts under the signer as a program (core/signer: `kuraa-signer run -- node …`): the host's signer
// is the one it was started with, asked over its channel; what it answers is printed for the test to read.
import { execFileSync } from 'node:child_process';
import { fstatSync, readFileSync } from 'node:fs';
import { makeEpochKey, openBlock, openLockboxWith, openSealed, sealBack, sealBlock, sealLockbox, signer, SignRefused, openBack } from '../../src/signer.js';

const v = JSON.parse(readFileSync(new URL('../../../../dev/tests/fixtures/signer/vectors.json', import.meta.url), 'utf8'));
const b = (h: string) => Buffer.from(h, 'hex');
const s = signer();
const said: Record<string, unknown> = { kind: s.kind };

// The channel's pipes, as the host holds them now: nothing it starts in turn has either (it opened them again apart,
// close-on-exec, and closed the two it was given).
const held = s as unknown as { read: number; write: number };
const inodes = [held.read, held.write].map((fd) => fstatSync(fd).ino);
said.childHas = Number(execFileSync(process.execPath, ['-e', `
  const fs = require('fs'); const want = ${JSON.stringify(inodes)}; let n = 0;
  for (let fd = 0; fd < 256; fd++) { try { if (want.includes(fs.fstatSync(fd).ino)) n++; } catch {} }
  process.stdout.write(String(n));`]).toString());
const key = (k: 'ada' | 'device') => ({ publicKey: b(v.keys[k].publicKey), secretKey: b(v.keys[k].secretKey) });
said.signs = v.signs.map((ask: { role: 'identity' | 'device'; key: 'ada' | 'device'; message: string; signature: string | null }) => {
  try {
    return s.sign(ask.role, s.adopt('sign', key(ask.key).secretKey), b(ask.message)).toString('hex') === ask.signature;
  } catch (e) {
    return e instanceof SignRefused && ask.signature === null;
  }
});
const box = { publicKey: b(v.keys.box.publicKey), secretKey: b(v.keys.box.secretKey) };
// Refused, whatever was sealed to the box key (0871): an X25519 box binds no purpose, so the host is given nothing from one.
const refused = (f: () => unknown) => {
  try {
    f();
    return false;
  } catch (err) {
    return err instanceof SignRefused;
  }
};
said.opens = v.opens.map((o: { sealed: string }) => refused(() => openSealed(box, b(o.sealed), 'kuraa-settings-key')));
const { workspace: w, space, later, earlier, block } = v.space;
const l = openLockboxWith(box, b(later.lockbox), w, space, later.id);
const e = l && openBack(l, b(earlier.sealedBack), b(earlier.ad), w, space, earlier.id);
const body = b(block.body);
said.space = !!e && openBlock(e, b(block.place), body, { nonce: b(block.nonce), tag: b(block.tag) }) && body.toString('hex') === block.plain;
// Made, sealed and opened there.
const a = makeEpochKey(w, 'notes');
const c = makeEpochKey(w, 'notes');
const big = Buffer.alloc(1 << 20, 7);
const seal = sealBlock(a, Buffer.from('p'), big);
said.sealed = !big.equals(Buffer.alloc(1 << 20, 7)) && openBlock(a, Buffer.from('p'), big, seal) && big.equals(Buffer.alloc(1 << 20, 7));
said.back = openBack(c, sealBack(c, a, Buffer.from('ad')), Buffer.from('ad'), w, 'notes', a) === a;
// Nothing sealed to a box key there either (0871); a lockbox sealed so before still opens (space, above).
said.lockbox = refused(() => sealLockbox(a, v.keys.box.publicKey));
try {
  s.sign('device', '00'.repeat(32), Buffer.from('kuraa-policy\0x'));
  said.unheld = false;
} catch (err) {
  said.unheld = err instanceof SignRefused;
}
process.stdout.write(`${JSON.stringify(said)}\n`);
