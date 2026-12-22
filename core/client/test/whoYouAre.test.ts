// Who you are as the page starts (1000 S4, whoYouAre.ts): known from the hub, held back where only this browser says it,
// an identity made from it, signing in again, and your recovery key's sign.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref, shallowRef } from 'vue';
import type { HostApi, HubApi } from '../src/api.js';
import { ensureIdentity, nameUnconfirmed, personShellFor } from '../src/hostPerson.js';
import { loadSettings, saveSettings, type Settings } from '../src/settings.js';
import { testShellState, withShellState } from '../src/shellState.js';
import { useWhoYouAre } from '../src/whoYouAre.js';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
});

const HOST = 'http://127.0.0.1:4321';
const as = (name: string): Settings => ({ name, email: name && `${name}@x`, color: '#30a46c', hostUrl: HOST, token: 'code' });

/** An answer given when the test says. */
function later<T>() {
  let give!: (v: T) => void;
  const answer = new Promise<T>((r) => (give = r));
  return { answer, give };
}

type Identity = { recovery?: 'here' | 'saved' } | null;
/** A host whose person has `identity`, once `ready` (at once, by default); what it is asked to make, kept. */
function fakeHost(identity: Identity, ready: Promise<unknown> = Promise.resolve()) {
  const state = { identity, made: [] as string[] };
  const api = {
    baseUrl: HOST,
    person: async () => {
      await ready;
      return { identity: state.identity };
    },
    createPerson: async (name: string) => {
      state.made.push(name);
      state.identity = { recovery: 'here' };
    },
  } as unknown as HostApi;
  return { api, state };
}

interface Here { signedIn: string; people: { folder: string; name: string; signedIn: boolean; keys: boolean }[] }
const fakeHub = (you: { name?: string; email?: string; color?: string } | null, here: Promise<Here | null> = Promise.resolve(null)) => ({
  yourSettings: { you: async () => you },
  peopleHere: { people: () => here },
}) as unknown as HubApi;
const oneHere = (name: string, keys = true): Here => ({ signedIn: 'a', people: [{ folder: 'b', name: 'Beside', signedIn: true, keys: false }, { folder: 'a', name, signedIn: true, keys }] });

const settle = async () => {
  for (let i = 0; i < 10; i++) await nextTick();
  await new Promise((r) => setTimeout(r, 0));
};

const scopes: { stop(): void }[] = [];
/** The page starting, as App.vue starts it. */
function start(o: { settings: Settings; hub?: HubApi; host: HostApi; known?: boolean; given?: { overrides?: Partial<Settings>; defaults?: Partial<Settings> } }) {
  const settings = shallowRef(o.settings);
  const editingSettings = ref(!o.settings.name);
  const hubKnown = ref(o.known ?? true);
  const hubApi = shallowRef(o.hub ?? fakeHub(null));
  const changed: Pick<Settings, 'name' | 'email' | 'color'>[] = [];
  const state = testShellState({ api: shallowRef(o.host), hubApi, editingSettings, settings });
  const scope = effectScope();
  scopes.push(scope);
  const who = scope.run(() => withShellState(state, () => useWhoYouAre({ settings, given: o.given ?? {}, hubKnown, changed: (w) => changed.push(w) })))!;
  return { ...who, settings, editingSettings, hubKnown, hubApi, changed };
}

beforeEach(() => store.clear());
afterEach(() => {
  for (const s of scopes.splice(0)) s.stop();
  nameUnconfirmed(null);
});

describe('someone whose page kept no name (0402)', () => {
  it('is known from the hub, the welcome not shown meanwhile nor after; their name kept, sent, and an identity made from it', async () => {
    const host = fakeHost(null);
    const p = start({ settings: as(''), hub: fakeHub({ name: 'Ada', email: 'ada@x' }), host: host.api });
    expect(p.askingWho.value).toBe(true);
    await settle();
    expect(p.askingWho.value).toBe(false);
    expect(p.editingSettings.value).toBe(false);
    expect(p.settings.value).toMatchObject({ name: 'Ada', email: 'ada@x', color: '#30a46c' });
    expect(loadSettings().name).toBe('Ada');
    expect(p.changed).toEqual([{ name: 'Ada', email: 'ada@x', color: '#30a46c' }]);
    expect(host.state.made).toEqual(['Ada']);
  });

  it('is asked with the welcome where the hub knows none', async () => {
    const host = fakeHost(null);
    const p = start({ settings: as(''), host: host.api });
    await settle();
    expect(p.askingWho.value).toBe(false);
    expect(p.editingSettings.value).toBe(true);
    expect(p.changed).toEqual([]);
    expect(host.state.made).toEqual([]);
  });

  it('is not waited on where the page has no code to ask with', () => {
    expect(start({ settings: { ...as(''), token: '' }, host: fakeHost(null).api }).askingWho.value).toBe(false);
  });

  it('is left as they said who they are, where they did before the hub answered', async () => {
    const here = later<Here | null>();
    const p = start({ settings: as(''), hub: fakeHub(null, here.answer), host: fakeHost({}).api });
    p.useSettings(as('Grace'));
    here.give(oneHere('Ada'));
    await settle();
    expect(p.settings.value.name).toBe('Grace');
    expect(p.changed.map((c) => c.name)).toEqual(['Grace']);
  });
});

describe('a name this browser kept alone (0637)', () => {
  it('is let go of where the host has no identity: nothing made from it, the welcome shown with nothing of theirs', async () => {
    saveSettings(as('Old'));
    const host = fakeHost(null);
    const p = start({ settings: loadSettings(), host: host.api });
    await settle();
    expect(host.state.made).toEqual([]);
    expect(p.editingSettings.value).toBe(true);
    expect(p.settings.value).toMatchObject({ name: '', email: '', hostUrl: HOST, token: 'code' });
    expect(loadSettings().name).toBe('');
    // Not said to the hub as a change of theirs.
    expect(p.changed).toEqual([]);
  });

  it('is held back until the host has answered, wherever an identity would be made from it', async () => {
    saveSettings(as('Old'));
    const ready = later<void>();
    const host = fakeHost(null, ready.answer);
    start({ settings: loadSettings(), host: host.api });
    // As Settings › You would, with a host that answers sooner.
    const sooner = fakeHost(null);
    await ensureIdentity((await personShellFor(sooner.api))!, 'Old');
    expect(sooner.state.made).toEqual([]);
    ready.give();
    await settle();
    // Asked: held no longer.
    await ensureIdentity((await personShellFor(sooner.api))!, 'Old');
    expect(sooner.state.made).toEqual(['Old']);
  });

  it('stays where the host has an identity', async () => {
    saveSettings(as('Ada'));
    const p = start({ settings: loadSettings(), host: fakeHost({ recovery: 'saved' }).api });
    await settle();
    expect(p.settings.value.name).toBe('Ada');
    expect(p.editingSettings.value).toBe(false);
  });

  it('is not one the page was opened with: an identity made from that', async () => {
    saveSettings(as('Ada'));
    const host = fakeHost(null);
    const p = start({ settings: loadSettings({ name: 'Ada' }), host: host.api, given: { overrides: { name: 'Ada' } } });
    await settle();
    expect(host.state.made).toEqual(['Ada']);
    expect(p.editingSettings.value).toBe(false);
  });
});

describe('your identity, made from your name (0038)', () => {
  it('is made once the hub is known, not before, and its recovery key said to be here only (0949)', async () => {
    const host = fakeHost(null);
    const p = start({ settings: as('Ada'), host: host.api, known: false });
    await settle();
    expect(host.state.made).toEqual([]);
    p.askRecovery();
    await settle();
    expect(p.recoveryHere.value).toBe(false);
    p.hubKnown.value = true;
    await settle();
    expect(host.state.made).toEqual(['Ada']);
    expect(p.recoveryHere.value).toBe(true);
    // Saved elsewhere, and asked again.
    host.state.identity = { recovery: 'saved' };
    p.askRecovery();
    await settle();
    expect(p.recoveryHere.value).toBe(false);
  });

  it('is not made from a name changed while the host was asked', async () => {
    const ready = later<void>();
    const host = fakeHost(null, ready.answer);
    const p = start({ settings: as('Ada'), host: host.api });
    p.useSettings(as('Ada L'));
    ready.give();
    await settle();
    expect(host.state.made).toEqual(['Ada L']);
  });
});

describe('someone whose keys were deleted here (0402, step 3)', () => {
  it('is named, to sign in again: the window’s person, not one signed in beside them', async () => {
    const away = start({ settings: as('Ada'), hub: fakeHub(null, Promise.resolve(oneHere('Ada', false))), host: fakeHost({}).api });
    const kept = start({ settings: as('Ada'), hub: fakeHub(null, Promise.resolve(oneHere('Ada'))), host: fakeHost({}).api });
    await settle();
    expect(away.awayName.value).toBe('Ada');
    expect(kept.awayName.value).toBeNull();
  });

  it('is as the hub shown now says, not one asked before it', async () => {
    const first = later<Here | null>();
    const p = start({ settings: as('Ada'), hub: fakeHub(null, first.answer), host: fakeHost({}).api });
    p.hubApi.value = fakeHub(null, Promise.resolve(oneHere('Ada')));
    await settle();
    first.give(oneHere('Ada', false));
    await settle();
    expect(p.awayName.value).toBeNull();
  });
});
