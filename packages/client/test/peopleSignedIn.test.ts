// The header menu's people (0479, step 5): everyone signed in where several are, this window's person ticked, each
// other bringing their window forward; Sign in someone else…; nothing where the app has no window for each.
import { describe, expect, it } from 'vitest';
import type { PeopleHere, PersonHere } from '../src/hubApi.js';
import { mayJoin, peopleItems } from '../src/peopleSignedIn.js';

const person = (folder: string, name: string | null, signedIn: boolean, keys = true): PersonHere => ({ folder, name, id: name, signedIn, keys });

describe('the header menu’s people', () => {
  it('lists everyone signed in, this window’s person ticked, and brings another’s window forward', () => {
    const here: PeopleHere = { signedIn: '', outOfSight: false, windows: true, people: [person('', 'Ada', true), person('a1', 'Grace', true), person('b2', null, true), person('c3', 'Lin', false)] };
    const shown: string[] = [];
    let asked = 0;
    const items = peopleItems(here, { show: (f) => shown.push(f), signIn: () => asked++ });
    expect(items.map((i) => [i.label, !!i.checked, !!i.divided])).toEqual([
      ['Ada', true, true],
      ['Grace', false, false],
      ['Someone', false, false],
      ['Sign in someone else…', false, false],
    ]);
    items[0]!.run();
    items[1]!.run();
    items[3]!.run();
    expect([shown, asked]).toEqual([['a1'], 1]);
  });

  it('offers Sign in someone else… alone where one is signed in, and nothing where the app has one window', () => {
    const one: PeopleHere = { signedIn: '', outOfSight: false, windows: true, people: [person('', 'Ada', true), person('a1', 'Grace', false)] };
    expect(peopleItems(one, { show: () => undefined, signIn: () => undefined }).map((i) => [i.label, !!i.divided])).toEqual([['Sign in someone else…', true]]);
    expect(peopleItems({ ...one, windows: undefined }, { show: () => undefined, signIn: () => undefined })).toEqual([]);
    // A phone's one window, switching to whoever is chosen (step 6): the same items.
    expect(peopleItems({ ...one, windows: undefined, switches: true }, { show: () => undefined, signIn: () => undefined }).map((i) => i.label)).toEqual(['Sign in someone else…']);
    expect(peopleItems(null, { show: () => undefined, signIn: () => undefined })).toEqual([]);
  });

  it('offers to sign in those kept here with their keys and a name, not signed in now', () => {
    const here: PeopleHere = { signedIn: '', outOfSight: false, people: [person('', 'Ada', true), person('a1', 'Grace', false), person('b2', 'Lin', false, false), person('c3', null, false)] };
    expect(mayJoin(here)).toEqual([{ folder: 'a1', name: 'Grace' }]);
  });
});
