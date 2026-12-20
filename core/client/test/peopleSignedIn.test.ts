// Several people signed in at once (0479, step 5): told apart where the app has a window for each person or switches its
// one between them (each window's colour band); listed in the app's People menu, not in Settings › You (0690).
import { describe, expect, it } from 'vitest';
import { personPageAddress, type PeopleHere, type PersonHere } from '../src/hubApi.js';
import { peopleBeside } from '../src/peopleSignedIn.js';

const person = (folder: string, name: string | null, signedIn: boolean, keys = true): PersonHere => ({ folder, name, id: name, signedIn, keys });
const one: PeopleHere = { signedIn: '', outOfSight: false, people: [person('', 'Ada', true), person('a1', 'Grace', true)] };

describe('the people signed in on this device', () => {
  it('are told apart where the app has a window for each or switches its one, and nowhere else', () => {
    expect(peopleBeside({ ...one, windows: true })).toBe(true);
    expect(peopleBeside({ ...one, switches: true })).toBe(true);
    expect(peopleBeside(one)).toBe(false);
    expect(peopleBeside(null)).toBe(false);
  });
});

// 0969 (security audit of 2026-12-20): the code in the fragment, never sent to the hub nor kept with the address.
describe('a person’s page loaded in the phone’s window', () => {
  it('is at their hub’s address with its code in the fragment', () => {
    expect(personPageAddress({ url: 'http://127.0.0.1:4321/', token: 'a+b/c=' })).toBe('http://127.0.0.1:4321/#token=a%2Bb%2Fc%3D');
    expect(personPageAddress({ url: 'http://127.0.0.1:4321', token: 't' })).toBe('http://127.0.0.1:4321/#token=t');
  });
});
