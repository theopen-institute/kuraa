// Several people signed in at once (0479, step 5), in Settings › You (not the header's menu): offered where the app has a
// window for each person or switches its one between them; Show brings another's window forward on a computer and
// loads their page in the window on a phone; someone signed in beside is shown at once on a phone, else asked again.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HubApi, PeopleHere, PersonHere } from '../src/hubApi.js';
import { mayJoin, peopleBeside, showPerson, signedInBeside } from '../src/peopleSignedIn.js';

const person = (folder: string, name: string | null, signedIn: boolean, keys = true): PersonHere => ({ folder, name, id: name, signedIn, keys });
const one: PeopleHere = { signedIn: '', outOfSight: false, people: [person('', 'Ada', true), person('a1', 'Grace', true)] };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the people signed in on this device', () => {
  it('are offered where the app has a window for each or switches its one, and nowhere else', () => {
    expect(peopleBeside({ ...one, windows: true })).toBe(true);
    expect(peopleBeside({ ...one, switches: true })).toBe(true);
    expect(peopleBeside(one)).toBe(false);
    expect(peopleBeside(null)).toBe(false);
  });

  it('shows another’s window on a computer, and their page in this window on a phone', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { assign });
    const showPersonCall = vi.fn(async () => undefined);
    const personPage = vi.fn(async () => ({ url: 'http://127.0.0.1:4100/', token: 'a b' }));
    const hub = { showPerson: showPersonCall, personPage } as unknown as HubApi;
    await showPerson(hub, { ...one, windows: true }, 'a1');
    expect(showPersonCall).toHaveBeenCalledWith('a1');
    expect(assign).not.toHaveBeenCalled();
    await showPerson(hub, { ...one, switches: true }, 'a1');
    expect(personPage).toHaveBeenCalledWith('a1');
    expect(assign).toHaveBeenCalledWith('http://127.0.0.1:4100/?token=a%20b');
  });

  it('shows someone signed in beside at once on a phone; on a computer, their window is the app’s', () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { assign });
    const page = { url: 'http://127.0.0.1:4100', token: 't' };
    expect(signedInBeside({ ...one, windows: true }, page)).toBe(false);
    expect(assign).not.toHaveBeenCalled();
    expect(signedInBeside({ ...one, switches: true }, page)).toBe(true);
    expect(assign).toHaveBeenCalledWith('http://127.0.0.1:4100/?token=t');
  });

  it('offers to sign in those kept here with their keys and a name, not signed in now', () => {
    const here: PeopleHere = { signedIn: '', outOfSight: false, people: [person('', 'Ada', true), person('a1', 'Grace', false), person('b2', 'Lin', false, false), person('c3', null, false)] };
    expect(mayJoin(here)).toEqual([{ folder: 'a1', name: 'Grace' }]);
  });
});
