// This device's people and where their keys are kept, as one object (0792 R3: PersonStore): each store its own, nothing
// shared with the process's; a name in the key store by the nearest of the device's people's folders, a folder given a
// store of its own first (0479, 0709); the identity's key where the app keeps it (0454).
import { join } from 'node:path';
import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PersonStore, personStore } from '../src/peers/base/personStore.js';

const store = { get: async () => null, set: async () => undefined, remove: async () => undefined };
const ROOT = '/kuraa-person-store';

describe('PersonStore (0792 R3)', () => {
  const before = process.env.KURAA_PERSON;
  beforeEach(() => {
    process.env.KURAA_PERSON = join(ROOT, 'person.json');
  });
  afterEach(() => {
    process.env.KURAA_PERSON = before;
  });

  it('keeps its own state: several people in one store refuse a default there, not in the process’s', () => {
    const s = new PersonStore();
    s.severalPeople();
    expect(() => s.personFile()).toThrow(/several people/);
    expect(personStore().personFile()).toBe(join(ROOT, 'person.json'));
    s.severalPeople(false);
    expect(s.personFile()).toBe(join(ROOT, 'person.json'));
  });

  it('names what is kept by the nearest person’s folder, a folder store first, and none of no one’s where it keeps several', () => {
    const s = new PersonStore();
    s.personHere(join(ROOT, 'person.json'), '');
    s.personHere(join(ROOT, 'people', 'bo', 'person.json'), 'people/bo/');
    expect(s.keyStorePlace(join(ROOT, 'references', 'zotero.json'))).toEqual({ prefix: '', rel: join('references', 'zotero.json') });
    expect(s.keyStorePlace(join(ROOT, 'people', 'bo', 'signing.json'))).toEqual({ prefix: 'people/bo/', rel: 'signing.json' });
    s.useFolderKeyStore(join(ROOT, 'people', 'bo', 'servers'), store, { prefix: 'server device/1/' });
    expect(s.keyStorePlace(join(ROOT, 'people', 'bo', 'servers', 'box.json'))?.prefix).toBe('server device/1/');
    s.useFolderKeyStore(join(ROOT, 'people', 'bo', 'servers'), null);
    expect(s.keyStorePlace(join(ROOT, 'people', 'bo', 'servers', 'box.json'))?.prefix).toBe('people/bo/');
    s.severalPeople();
    expect(s.keyStorePlace('/elsewhere/person.json')).toBeNull();
  });

  it('keeps the identity’s key in the app’s key store, in memory where it has none, in its file in development or for another file', () => {
    const s = new PersonStore();
    const file = join(ROOT, 'person.json');
    expect(s.identityHome(file)).toBe('file');
    s.identityUnderApp(true, false);
    expect(s.identityHome(file)).toBe('memory');
    expect(s.deviceKeysInStore(ROOT)).toBe(false);
    s.useKeyStore(store);
    expect(s.identityHome(file)).toBe('store');
    expect(s.deviceKeysInStore(ROOT)).toBe(true);
    // A server device's file, no person of this device's: in its file.
    expect(s.identityHome('/srv/device/person.json')).toBe('file');
    expect(s.deviceKeysInStore('/srv/device')).toBe(false);
    s.useFolderKeyStore('/srv/device', store, { prefix: 'server device/2/' });
    expect(s.deviceKeysInStore('/srv/device')).toBe(true);
    s.identityUnderApp(true, true);
    expect(s.identityHome(file)).toBe('file');
  });

  it('names anything kept under people’s folders by the deepest of them (property)', () => {
    const segment = fc.constantFrom('a', 'b', 'c');
    fc.assert(fc.property(fc.array(fc.array(segment, { maxLength: 3 }), { minLength: 1, maxLength: 5 }), fc.array(segment, { minLength: 1, maxLength: 5 }), (folders, at) => {
      const s = new PersonStore();
      s.severalPeople();
      for (const f of folders) s.personHere(join(ROOT, ...f, 'person.json'), `p/${f.join('.')}/`);
      const path = join(ROOT, ...at, 'x.json');
      const holding = folders.filter((f) => f.length < at.length + 1 && f.every((p, i) => at[i] === p));
      const deepest = holding.sort((x, y) => y.length - x.length)[0];
      const place = s.keyStorePlace(path);
      if (!deepest) return place === null;
      return place?.prefix === `p/${deepest.join('.')}/` && place.rel === join(...at.slice(deepest.length), 'x.json');
    }));
  });
});
