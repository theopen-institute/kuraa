// Features for you and for this device (0417 §10): in use as you or this device switched them (else as their manifest's
// `onByDefault` says), not as a workspace hides its own; a device's kept by its hub where the page is its owner's, else
// by the browser, so that one browser's choice is not another's.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, shallowRef } from 'vue';
import { definePage, SPEND, type FeatureStatus } from '@kuraa-writer/page-kit';
import { activeFeatures, chosenOn, defaultOn, exceptionsOf, FeatureContexts, FeatureMessages, onAtFirst, pageFeatures, withException, withoutExceptions, type FeatureApp } from '../src/features.js';
import { useDeviceFeatures } from '../src/featureScopes.js';
import type { HubApi } from '../src/hubApi.js';
import { testShellState, withShellState } from '../src/shellState.js';
import { makeYourSettings } from '../src/yourSettings.js';
import { makePlatform } from '@kuraa-writer/platform-kit';

/** A hub whose device is as given: the same hub for the same device, as the page asks again by it. */
const hubs = new WeakMap<HubApi['thisDevice'], HubApi>();
const hubOf = (thisDevice: HubApi['thisDevice']) => hubs.get(thisDevice) ?? hubs.set(thisDevice, { thisDevice } as unknown as HubApi).get(thisDevice)!;

/** This device's features as a window on `hub` has them (0635: the hub its shared state's). */
const deviceFeatures = (hub: HubApi, o: { owner: () => boolean }) => withShellState(testShellState({ hubApi: shallowRef(hub) }), () => useDeviceFeatures(o));

/** Two browsers' storage, and which this page is in. */
const browsers = { one: new Map<string, string>(), two: new Map<string, string>() };
let inBrowser: Map<string, string> = browsers.one;
vi.stubGlobal('localStorage', {
  getItem: (k: string) => inBrowser.get(k) ?? null,
  setItem: (k: string, v: string) => void inBrowser.set(k, v),
  removeItem: (k: string) => void inBrowser.delete(k),
});

const status = (id: string, o: Partial<FeatureStatus> = {}): FeatureStatus => ({ id, label: id, description: '', on: true, host: true, workspace: true, settings: {}, mayChange: true, companions: [], me: null, ...o });
const app = { api: () => { throw new Error('no host'); }, person: () => ({ name: 'Ada', email: '', color: '#000' }), host: {}, budget: () => SPEND, onBudget: () => () => undefined, youSettings: () => ({}), setYouSettings: () => undefined, onYouSettings: () => () => undefined } as unknown as FeatureApp;

describe('a person’s and a device’s features in use', () => {
  const taps = status('taps', { scope: 'device', onByDefault: true });
  const menus = status('menus', { scope: 'device' });
  const theme = status('theme', { scope: 'person', onByDefault: true });
  const words = status('words');
  const all = [taps, menus, theme, words];
  const asFeature = pageFeatures();
  const clients = Object.fromEntries(all.map((s) => [s.id, asFeature(definePage(s.id, () => ({})))]));
  const ids = (choices = { person: {}, device: {} }) => activeFeatures(clients, all, new FeatureContexts(app, new FeatureMessages(), () => all), choices).map((f) => f.feature.id);

  it('are as switched, else as on by default; a workspace’s on for everyone in it (0592)', () => {
    expect(chosenOn(taps, { person: {}, device: {} })).toBe(true);
    expect(chosenOn(menus, { person: {}, device: {} })).toBe(false);
    expect(chosenOn(menus, { person: {}, device: { menus: true } })).toBe(true);
    // A person's switch is not a device's.
    expect(chosenOn(theme, { person: {}, device: { theme: false } })).toBe(true);
    expect(chosenOn(theme, { person: { theme: false }, device: {} })).toBe(false);
    expect(ids()).toEqual(['taps', 'theme', 'words']);
    expect(ids({ person: { theme: false, words: false }, device: { taps: false, menus: true } })).toEqual(['menus', 'words']);
  });

  it('the system’s menus on at first where the system draws each whole (1017), and off here all the same once switched off', () => {
    const offers = (popupMenus: string) => makePlatform({ popupMenus }, async () => null);
    const drawer = status('drawer', { scope: 'device', points: { requires: { 'shell.popup-menus': '1.0', 'platform.popupMenus': '1.0' }, uses: {}, provides: {}, may: [] } });
    expect(onAtFirst([drawer, menus, taps], offers('1.4'))).toEqual({ drawer: true });
    // A desktop's, which draws no headings; and one whose manifest says it is off.
    expect(onAtFirst([drawer], offers('1.3'))).toEqual({});
    expect(onAtFirst([{ ...drawer, onByDefault: false }], offers('1.4'))).toEqual({});
    expect(chosenOn(drawer, { person: {}, device: { ...onAtFirst([drawer], offers('1.4')), drawer: false } })).toBe(false);
  });

  it('a person’s: as set on this device, else for the open workspace, else your default (0657)', () => {
    const none = { person: {}, device: {} };
    expect(chosenOn(theme, { ...none, workspace: { theme: false } })).toBe(false);
    expect(chosenOn(theme, { person: { theme: false }, device: {}, workspace: { theme: true } })).toBe(true);
    expect(chosenOn(theme, { ...none, workspace: { theme: true }, here: { theme: false } })).toBe(false);
    // Your default, the list's switch, is not moved by them; nor is a device's feature.
    expect(defaultOn(theme, { ...none, workspace: { theme: false }, here: { theme: false } })).toBe(true);
    expect(chosenOn(taps, { ...none, here: { taps: false }, workspace: { taps: false } })).toBe(true);
  });

  it('exceptions set, given up, and all given up for a feature (0657)', () => {
    let all = withException({}, 'ws-a', 'theme', false);
    all = withException(all, 'ws-b', 'theme', true);
    all = withException(all, 'ws-b', 'words', false);
    expect(all).toEqual({ 'ws-a': { theme: false }, 'ws-b': { theme: true, words: false } });
    expect(withException(all, 'ws-a', 'theme', null)).toEqual({ 'ws-b': { theme: true, words: false } });
    expect(withoutExceptions(all, 'theme')).toEqual({ 'ws-b': { words: false } });
    expect(withoutExceptions(all, 'menus')).toBe(all);
    expect(exceptionsOf({ a: { theme: true, bad: 'x' }, b: {}, c: 3, d: [] })).toEqual({ a: { theme: true } });
  });

  it('a person’s: kept in the browser too, for where the hub keeps none of your settings', () => {
    inBrowser = browsers.one;
    makeYourSettings({ changed: () => undefined }).set({ personFeatures: { theme: false } });
    expect(makeYourSettings({ changed: () => undefined }).value.personFeatures.value).toEqual({ theme: false });
  });
});

describe('a device’s features, kept on the device', () => {
  beforeEach(() => {
    browsers.one.clear();
    browsers.two.clear();
  });

  it('are the browser’s where the page is not the hub’s owner’s: on in one browser, not in another', async () => {
    const hub = { deviceFeatures: vi.fn(async () => ({})), setDeviceFeature: vi.fn() } as unknown as HubApi['thisDevice'];
    inBrowser = browsers.one;
    const one = deviceFeatures(hubOf(hub), { owner: () => false });
    await one.set('menus', true);
    // Its slots (0417 §7) the same way: a navigation chosen, and Kuraa's own pop-up menus again.
    await one.setSlot('navigation', 'marks.example-bar');
    await one.setSlot('popupMenus', 'system');
    await one.setSlot('popupMenus', null);
    expect(one.keptByHub()).toBe(false);
    expect(one.choices()).toEqual({ menus: true });
    expect(one.slots()).toEqual({ navigation: 'marks.example-bar' });
    one.stop();
    inBrowser = browsers.two;
    const two = deviceFeatures(hubOf(hub), { owner: () => false });
    expect(two.choices()).toEqual({});
    expect(two.slots()).toEqual({});
    two.stop();
    expect(hub.deviceFeatures).not.toHaveBeenCalled();
    // The first browser keeps its own.
    inBrowser = browsers.one;
    const again = deviceFeatures(hubOf(hub), { owner: () => false });
    expect(again.choices()).toEqual({ menus: true });
    expect(again.slots()).toEqual({ navigation: 'marks.example-bar' });
    again.stop();
  });

  it('are the hub’s where the page is its owner’s and it keeps them, the browser’s left as they were', async () => {
    let kept: Record<string, boolean> = { taps: false };
    let slots: Record<string, string> = { popupMenus: 'system' };
    const hub = {
      deviceFeatures: vi.fn(async () => kept),
      setDeviceFeature: vi.fn(async (id: string, on: boolean) => (kept = { ...kept, [id]: on })),
      deviceSlots: vi.fn(async () => slots),
      personHere: vi.fn(async () => null),
      setDeviceSlot: vi.fn(async (slot: string, chosen: string | null) => {
        const { [slot]: _, ...rest } = slots;
        return (slots = chosen === null ? rest : { ...rest, [slot]: chosen });
      }),
    } as unknown as HubApi['thisDevice'];
    inBrowser = browsers.one;
    const device = deviceFeatures(hubOf(hub), { owner: () => true });
    await vi.waitFor(() => expect(device.keptByHub()).toBe(true));
    expect(device.choices()).toEqual({ taps: false });
    await device.set('menus', true);
    expect(hub.setDeviceFeature).toHaveBeenCalledWith('menus', true);
    expect(device.choices()).toEqual({ taps: false, menus: true });
    await vi.waitFor(() => expect(device.slots()).toEqual({ popupMenus: 'system' }));
    await device.setSlot('navigation', 'marks.example-bar');
    expect(hub.setDeviceSlot).toHaveBeenCalledWith('navigation', 'marks.example-bar');
    expect(device.slots()).toEqual({ popupMenus: 'system', navigation: 'marks.example-bar' });
    expect(browsers.one.size).toBe(0);
    device.stop();
    await nextTick();
  });

  it('a switch is shown at once; a reply a later switch overtook never flips it back; one refused goes back', async () => {
    let kept: Record<string, boolean> = {};
    const replies: (() => void)[] = [];
    const hub = {
      deviceFeatures: vi.fn(async () => kept),
      deviceSlots: vi.fn(async () => ({})),
      personHere: vi.fn(async () => null),
      // The hub answers once every workspace has taken it: here, when the test says.
      setDeviceFeature: vi.fn((id: string, on: boolean) => {
        kept = { ...kept, [id]: on };
        const now = kept;
        return new Promise<Record<string, boolean>>((resolve) => replies.push(() => resolve(now)));
      }),
    } as unknown as HubApi['thisDevice'];
    inBrowser = browsers.one;
    const device = deviceFeatures(hubOf(hub), { owner: () => true });
    await vi.waitFor(() => expect(device.keptByHub()).toBe(true));
    const on = device.set('podman', true);
    expect(device.choices()).toEqual({ podman: true });
    const off = device.set('podman', false);
    expect(device.choices()).toEqual({ podman: false });
    // The first reply comes after the second switch: not taken.
    replies[0]!();
    await on;
    expect(device.choices()).toEqual({ podman: false });
    replies[1]!();
    await off;
    expect(device.choices()).toEqual({ podman: false });
    // Refused: shown as it was.
    vi.mocked(hub.setDeviceFeature).mockRejectedValueOnce(new Error('no'));
    await expect(device.set('podman', true)).rejects.toThrow('no');
    expect(device.choices()).toEqual({ podman: false });
    device.stop();
    await nextTick();
  });

  it('are the browser’s where the hub keeps none (a host set up with flags)', async () => {
    const hub = { deviceFeatures: vi.fn(async () => null), deviceSlots: vi.fn(async () => null), personHere: vi.fn(async () => null) } as unknown as HubApi['thisDevice'];
    inBrowser = browsers.one;
    const device = deviceFeatures(hubOf(hub), { owner: () => true });
    await vi.waitFor(() => expect(hub.deviceFeatures).toHaveBeenCalled());
    await device.set('taps', false);
    expect(device.keptByHub()).toBe(false);
    expect(device.choices()).toEqual({ taps: false });
    expect(device.here()).toBeNull();
    device.stop();
  });

  it('keeps a person’s features set otherwise here with the hub (1000 R7), the browser’s given to it once and let go of', async () => {
    let here: Record<string, boolean> = {};
    const hub = {
      deviceFeatures: vi.fn(async () => ({})),
      deviceSlots: vi.fn(async () => ({})),
      personHere: vi.fn(async () => here),
      setPersonHere: vi.fn(async (id: string, on: boolean | null) => {
        const { [id]: _, ...rest } = here;
        return (here = on === null ? rest : { ...rest, [id]: on });
      }),
    } as unknown as HubApi['thisDevice'];
    inBrowser = browsers.two;
    browsers.two.set('kuraa:features-person-here', JSON.stringify({ search: false }));
    const device = deviceFeatures(hubOf(hub), { owner: () => true });
    await vi.waitFor(() => expect(device.here()).toEqual({ search: false }));
    expect(hub.setPersonHere).toHaveBeenCalledWith('search', false);
    expect(JSON.parse(browsers.two.get('kuraa:features-person-here')!)).toEqual({});
    await device.setHere('corkboard', true);
    expect(device.here()).toEqual({ search: false, corkboard: true });
    await device.setHere('search', null);
    expect(device.here()).toEqual({ corkboard: true });
    device.stop();
    await nextTick();
  });
});
