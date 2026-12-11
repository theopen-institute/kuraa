// A server's people asked from a device of theirs not keeping the identity (0473 W1): the device's own key signs, its
// vouch beside it. Counted for routine requests (a claim, the people listed, workspaces handed over, leaving); changing
// the owner or admins needs the identity; a device removed from the person's devices is refused (one left out of the
// identity's log: server-identity.test.ts).
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { personKeys, serverAdds, type AddRequest, type IdentitySigner } from '@kuraa-writer/host';
import { Paired } from '../src/paired.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-paired-device-${name}-`));
  dirs.push(d);
  return d;
};

describe('a server asked from a device of yours (0473 W1)', () => {
  it('takes its word for routine requests; changing owner or admins needs the identity; a removed device is refused', async () => {
    const { checkIdentity, identityProof, newClaim } = await serverAdds();
    const keys = await personKeys();
    const ada = await keys.createPerson('Ada', join(tmp('ada'), 'person.json'));
    const bob = await keys.createPerson('Bob', join(tmp('bob'), 'person.json'));
    const dev = crypto.keyPair();
    const devHex = dev.publicKey.toString('hex');
    const laptop: IdentitySigner = { name: 'Ada', events: ada.events, secretKey: null, device: { secretKey: dev.secretKey, vouched: keys.vouchFor(ada, devHex, 'Laptop') } };
    const revoked = new Set<string>();
    const joined: string[] = [];
    const paired = new Paired({ data: tmp('data'), signing: crypto.keyPair(), name: 'Shelf', join: async (link) => joined.push(link), keyRevoked: async (k) => revoked.has(k) });
    await paired.people.start();
    const ask = (r: AddRequest, as: IdentitySigner) => {
      const h = crypto.randomBytes(32);
      return paired.answer(r, checkIdentity(JSON.parse(JSON.stringify(identityProof(h, as))), h)!);
    };

    // Pairing words taken on the laptop: Ada the owner, as her identity.
    const claim = newClaim();
    await paired.people.offerClaim(claim, 'person', Date.now() + 60_000);
    expect(await ask({ t: 'claim', claim }, laptop)).toEqual({ t: 'claimed', role: 'owner', name: 'Shelf' });
    expect(await ask({ t: 'people' }, laptop)).toEqual({ t: 'people', owner: { id: ada.id, name: 'Ada' }, admins: [], you: 'owner', name: 'Shelf' });
    expect(await ask({ t: 'add', link: 'kuraa-invite:x', by: 'Laptop' }, laptop)).toEqual({ t: 'joining', name: 'Shelf' });
    expect(joined).toEqual(['kuraa-invite:x']);

    // Bob an admin; from the laptop, Ada can neither hand on nor take away a role, nor offer admin words.
    const words = newClaim();
    await paired.people.offerClaim(words, 'admin', Date.now() + 60_000);
    await ask({ t: 'claim', claim: words }, bob);
    for (const r of [{ t: 'admin-words' }, { t: 'owner', id: bob.id }, { t: 'remove-admin', id: bob.id }] as AddRequest[]) {
      expect(await ask(r, laptop)).toEqual({ t: 'refused', message: expect.stringMatching(/needs your identity/) });
    }
    // Her identity can.
    expect(await ask({ t: 'remove-admin', id: bob.id }, ada)).toEqual({ t: 'done', name: 'Shelf' });

    // The laptop removed from her devices, as a workspace the server holds says: refused.
    revoked.add(devHex);
    expect(await ask({ t: 'people' }, laptop)).toEqual({ t: 'refused', message: expect.stringMatching(/removed from your devices/) });
    revoked.clear();

    // Leaving her own role is hers from any device of hers.
    expect(await ask({ t: 'remove-admin', id: ada.id }, laptop)).toEqual({ t: 'done', name: 'Shelf' });
    expect(paired.people.list()).toEqual({ owner: null, admins: [] });
  });
});
