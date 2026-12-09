// This browser's box key (0583): made from its present key, said as a computer says its own (its signature checked as a
// computer of yours checks one before it seals), and opening what the host seals to it with libsodium; and the list of
// your workspaces, sealed with your settings key as the host seals it, opened here.
import { describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import { sealTo, seal } from '../../../packages/host/src/sealing.js';
import { boxMessage } from '../../../packages/host/src/settingsKeys.js';
import { openYours, settingsKey, unsealSetting } from '../../../packages/client/src/openedYours.js';
import { boxOf, boxSaid, openSealedTo } from '../src/browserBox.js';
import { newKey } from '../src/identity.js';
import { verifyAsync } from '@noble/ed25519';

describe('a browser’s box key (0583)', () => {
  it('is the same from the same present key, signed by it as a computer signs its own', async () => {
    const present = await newKey();
    expect(boxOf(present).publicKey).toEqual(boxOf(present).publicKey);
    expect(boxOf(await newKey()).publicKey).not.toEqual(boxOf(present).publicKey);
    const said = await boxSaid(present);
    expect(said.key).toBe(present.publicKey);
    expect(said.box).toBe(Buffer.from(boxOf(present).publicKey).toString('hex'));
    expect(await verifyAsync(Buffer.from(said.proof, 'hex'), boxMessage(said.box), Buffer.from(said.key, 'hex'))).toBe(true);
  });

  it('opens what the host seals to it (libsodium’s sealed box), and nothing sealed to another', async () => {
    const box = boxOf(await newKey());
    const settings = crypto.randomBytes(32);
    const sealed = sealTo(Buffer.from(box.publicKey), settings);
    expect(Buffer.from(openSealedTo(box, sealed)!)).toEqual(settings);
    expect(openSealedTo(boxOf(await newKey()), sealed)).toBeNull();
    expect(openSealedTo(box, sealed.slice(0, -4))).toBeNull();
    expect(openSealedTo(box, 'not sealed')).toBeNull();
  });

  it('opens your workspaces as the host seals them: each bound to its name, the latest holder first, deleted ones left out', async () => {
    const key = crypto.randomBytes(32);
    const k = await settingsKey(key.toString('hex'));
    const id = (n: number) => String(n).repeat(32);
    const holder = (n: string) => n.repeat(64);
    const entry = (i: string, name: string) => ({ workspace: { id: i, secret: 's', forkedFrom: null, genesis: null, branch: 'main', records: [] }, name });
    const now = Date.now();
    const stored = {
      [id(1)]: {
        sealed: seal(key, entry(id(1), 'Grant'), `workspace:${id(1)}`),
        holders: [
          { key: holder('a'), sealed: seal(key, { name: 'Laptop' }, `holder:${id(1)}/${holder('a')}`), at: now - 1000 },
          { key: holder('b'), sealed: seal(key, { name: 'iPhone' }, `holder:${id(1)}/${holder('b')}`), at: now - 10 },
          // A holder sealed as another's: not opened.
          { key: holder('c'), sealed: seal(key, { name: 'Moved' }, `holder:${id(1)}/${holder('a')}`), at: now },
        ],
      },
      [id(2)]: { sealed: seal(key, { deleted: now }, `workspace:${id(2)}`), holders: [{ key: holder('a'), sealed: seal(key, { name: 'Laptop' }, `holder:${id(2)}/${holder('a')}`), at: now }] },
      // Sealed as another workspace's entry: not opened.
      [id(3)]: { sealed: seal(key, entry(id(3), 'Swapped'), `workspace:${id(1)}`), holders: [] },
      [id(4)]: { sealed: seal(key, entry(id(4), 'Here'), `workspace:${id(4)}`), holders: [{ key: holder('a'), sealed: seal(key, { name: 'Laptop' }, `holder:${id(4)}/${holder('a')}`), at: now }] },
    };
    expect(await unsealSetting(k, stored[id(1)]!.sealed, `workspace:${id(2)}`)).toBeNull();
    const list = await openYours(k, stored, [id(4)], now);
    expect(list.map(({ id: i, name, on }) => ({ id: i, name, on }))).toEqual([{ id: id(1), name: 'Grant', on: ['iPhone', 'Laptop'] }]);
    expect(list[0]!.entry).toEqual({ src: { workspace: entry(id(1), 'Grant').workspace, from: { key: holder('b'), name: 'iPhone' }, name: 'Grant' }, also: [{ key: holder('a'), name: 'Laptop' }] });
  });
});
