// Not renewing an identity without its recovery key (0736): I don't have it stops 0702's ask, for that recovery key.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { describe, expect, it } from 'vitest';
import { createPerson, createPersonFor, personInfo, renewDeclined } from '../src/peers/person.js';

const file = () => join(mkdtempSync(join(tmpdir(), 'kuraa-renew-')), 'person.json');

describe('renewing an identity, declined (0736)', () => {
  it('is asked of an identity whose log names no backup key, and no more once declined', async () => {
    const f = file();
    await createPersonFor('Ada', crypto.keyPair().publicKey.toString('hex'), f);
    expect((await personInfo([], undefined, f)).identity?.renew).toBe(true);
    await renewDeclined(f);
    expect((await personInfo([], undefined, f)).identity?.renew).toBeUndefined();
  });

  it('is never asked of an identity made naming its backup key', async () => {
    const f = file();
    await createPerson('Ada', f);
    expect((await personInfo([], undefined, f)).identity?.renew).toBeUndefined();
  });
});
