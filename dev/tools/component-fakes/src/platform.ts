// The device's services, faked (0417 §12, 0369): each of the platform contract's services, every call to it recorded,
// answering as a device that does nothing would (nothing chosen, nothing found, a key store kept in memory); any one
// given by the test in its place, and any one left out, to try "this device lacks it".
import { serves, type PointVersion } from '@kuraa-writer/feature-kit';
import { POINTS } from '@kuraa-writer/platform-kit';
import type { Platform, PlatformServiceName, PlatformServices } from '@kuraa-writer/page-kit';

/** A fake platform, and what the test reads of it. */
export interface FakePlatform extends Platform {
  /** Every call made to a service of it the test did not give, in order: the service, the member, what it was given. */
  readonly calls: { service: PlatformServiceName; member: string; args: unknown[] }[];
}

/**
 * The device's services (0369), each recorded: `services` given in place of the fake's own, `lacks` those the device
 * does not offer (null from `get`, as on a device without them). `ctx.platform(name)` of a fake page context gives
 * them, where the page context is told this platform.
 */
export function fakePlatform(o: { services?: Partial<PlatformServices>; lacks?: readonly PlatformServiceName[] } = {}): FakePlatform {
  const calls: FakePlatform['calls'] = [];
  /** A member of a service: recorded, then answering as `answer` does. */
  const rec = <A extends unknown[], R>(service: PlatformServiceName, member: string, answer: (...a: A) => R) => (...args: A): R => (calls.push({ service, member, args }), answer(...args));
  const keys = new Map<string, string>();
  const none = () => () => undefined;
  const own: PlatformServices = {
    spelling: { suggest: rec('spelling', 'suggest', async () => null), learn: rec('spelling', 'learn', () => undefined) },
    speech: { voices: rec('speech', 'voices', async () => []), speak: rec('speech', 'speak', async () => ({ sampleRate: 24000, audio: '', marks: [] })) },
    save: { save: rec('save', 'save', async () => undefined) },
    share: { can: rec('share', 'can', () => true), share: rec('share', 'share', async () => true) },
    open: { link: rec('open', 'link', () => undefined), file: rec('open', 'file', async () => undefined) },
    menuBar: { set: rec('menuBar', 'set', async () => undefined), onChoose: rec('menuBar', 'onChoose', none) },
    pick: { files: rec('pick', 'files', async () => []), folderFiles: rec('pick', 'folderFiles', async () => []), folder: rec('pick', 'folder', async () => null) },
    popupMenus: { show: rec('popupMenus', 'show', async () => null) },
    haptics: { impact: rec('haptics', 'impact', () => undefined), selection: rec('haptics', 'selection', () => undefined), notice: rec('haptics', 'notice', () => undefined) },
    device: { facts: rec('device', 'facts', () => ({})), onChange: rec('device', 'onChange', none) },
    notify: { show: rec('notify', 'show', async () => true), allow: rec('notify', 'allow', async () => true), onOpen: rec('notify', 'onOpen', none), clear: rec('notify', 'clear', async () => undefined), openSettings: rec('notify', 'openSettings', async () => true) },
    links: { onLink: rec('links', 'onLink', none) },
    searchIndex: { put: rec('searchIndex', 'put', async () => undefined), remove: rec('searchIndex', 'remove', async () => undefined), forget: rec('searchIndex', 'forget', async () => undefined), clear: rec('searchIndex', 'clear', async () => undefined) },
    keyStore: {
      get: rec('keyStore', 'get', async (name: string) => keys.get(name) ?? null),
      set: rec('keyStore', 'set', async (name: string, secret: string) => void keys.set(name, secret)),
      remove: rec('keyStore', 'remove', async (name: string) => void keys.delete(name)),
      // A person who always says it is them (0578).
      unlock: rec('keyStore', 'unlock', async (name: string, _reason: string) => keys.get(name) ?? null),
    },
    wake: { registration: rec('wake', 'registration', async () => null) },
    dragOut: { carry: rec('dragOut', 'carry', () => undefined), end: rec('dragOut', 'end', () => undefined) },
    trash: { put: rec('trash', 'put', async (_path: string) => undefined) },
    bookmarks: { make: rec('bookmarks', 'make', async (path: string) => `bookmark:${path}`), resolve: rec('bookmarks', 'resolve', async (_bookmark: string) => null) },
    // A model that gives nothing back: a test of one gives `services.onnx` its own.
    onnx: { open: rec('onnx', 'open', async () => 1), run: rec('onnx', 'run', async () => []), close: rec('onnx', 'close', async () => undefined) },
  };
  const lacks = new Set(o.lacks ?? []);
  const has = (name: PlatformServiceName) => !lacks.has(name);
  const version = (name: PlatformServiceName): PointVersion | null => (has(name) ? POINTS[`platform.${name}`] : null);
  return {
    calls,
    get: <K extends PlatformServiceName>(name: K) => (has(name) ? (o.services?.[name] ?? own[name]) : null),
    has,
    version,
    serves: (name, asked) => {
      const v = version(name);
      return v !== null && serves(v, asked);
    },
    offered: () => (Object.keys(own) as PlatformServiceName[]).filter(has),
  };
}
