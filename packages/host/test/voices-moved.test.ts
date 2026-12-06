// What the core kept for voices before 0427, moved once to where read aloud and Cloud voices keep it now
// (packages/host/src/voices-moved.ts): each cloud voice's key Cloud voices' own credential, sealed again under its new
// name where it was shared; what the person said yes to for each workspace read aloud's, by the same names.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Host } from '../src/host.js';
import { moveVoicesOnce } from '../src/voices-moved.js';
import { personFile } from '../src/peers/person.js';
import { plainAt } from '../src/credentialed.js';
import { changeSealed, readSealed } from '../src/you.js';
import { keepSealKey, unseal } from '../src/sealing.js';
import type { CredentialStore } from '../src/shared-credentials.js';

const ACCOUNT = { name: 'Creator plan' };
const CONSENT = 'abcdef0123456789abcdef01';

describe('what was kept for voices before 0427, moved once', () => {
  const folder = () => dirname(personFile());
  // A person's folder of its own, apart from the other tests' (a seal key is kept in it).
  const was = process.env.KURAA_PERSON;
  beforeAll(() => {
    process.env.KURAA_PERSON = join(mkdtempSync(join(tmpdir(), 'kuraa-voices-moved-')), 'person.json');
  });
  afterAll(() => {
    rmSync(folder(), { recursive: true, force: true });
    if (was === undefined) delete process.env.KURAA_PERSON;
    else process.env.KURAA_PERSON = was;
  });

  it('moves each key and what was said yes to, seals a shared key again under its new name, then leaves nothing behind', async () => {
    const old = join(folder(), 'voices');
    mkdirSync(join(old, 'consent'), { recursive: true });
    writeFileSync(join(old, 'elevenlabs.json'), JSON.stringify({ credential: 'sk_eleven', account: ACCOUNT }));
    writeFileSync(join(old, 'speechify.json'), JSON.stringify({ credential: 'sk_speech', account: { name: 'Speechify' }, fromStore: true }));
    writeFileSync(join(old, 'consent', `${CONSENT}.json`), JSON.stringify({ sources: ['elevenlabs'] }));
    // ElevenLabs' key shared with the person's other computers, under its old name.
    const key = Buffer.alloc(32, 3);
    await keepSealKey(key.toString('hex'));
    const store = { text: changeSealed('', { sealed: { 'voices/elevenlabs': 'v1.old.sealed.value' } }, 1000) };
    const shared: CredentialStore = { sealed: async () => readSealed(store.text), changeSealed: async (c) => void (store.text = changeSealed(store.text, c, Date.now())) };
    const logs: string[] = [];
    const host = { options: { youCredentials: () => shared }, log: (m: string) => void logs.push(m) } as unknown as Host;

    await moveVoicesOnce(host, folder());

    // Each key, Cloud voices' own credential now, by the service's id; one from the store still said to be.
    expect(await plainAt('features.voice-cloud').read('elevenlabs')).toMatchObject({ credential: 'sk_eleven', account: ACCOUNT });
    expect(await plainAt('features.voice-cloud').read('speechify')).toMatchObject({ credential: 'sk_speech', fromStore: true });
    // Shared under its new name, the old one taken out.
    const sealed = readSealed(store.text).sealed;
    expect(Object.keys(sealed)).toEqual(['features.voice-cloud/elevenlabs']);
    expect(unseal(key, sealed['features.voice-cloud/elevenlabs']!, 'features.voice-cloud/elevenlabs')).toEqual({ credential: 'sk_eleven', account: ACCOUNT });
    // What was said yes to, read aloud's (its person part's `kept('consent/<hash>')`).
    expect(JSON.parse(readFileSync(join(folder(), 'features', 'read-aloud', 'consent', `${CONSENT}.json`), 'utf8'))).toEqual({ sources: ['elevenlabs'] });
    // Nothing left where it was, and said so once.
    expect(existsSync(old)).toBe(false);
    expect(logs).toEqual([expect.stringMatching(/moved your keys to cloud voices \(elevenlabs, speechify\)/)]);

    // Once: started again, nothing to move, nothing said.
    await moveVoicesOnce(host, folder());
    expect(logs).toHaveLength(1);
  });

  it('never moves over what is there already', async () => {
    const old = join(folder(), 'voices');
    mkdirSync(join(old, 'consent'), { recursive: true });
    writeFileSync(join(old, 'elevenlabs.json'), JSON.stringify({ credential: 'sk_older', account: { name: 'Old' } }));
    writeFileSync(join(old, 'consent', `${CONSENT}.json`), JSON.stringify({ sources: [] }));
    const host = { options: {}, log: () => undefined } as unknown as Host;
    await moveVoicesOnce(host, folder());
    expect(await plainAt('features.voice-cloud').read('elevenlabs')).toMatchObject({ credential: 'sk_eleven' });
    expect(JSON.parse(readFileSync(join(folder(), 'features', 'read-aloud', 'consent', `${CONSENT}.json`), 'utf8'))).toEqual({ sources: ['elevenlabs'] });
  });
});
