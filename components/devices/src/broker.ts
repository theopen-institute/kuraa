// Devices the broker of devices (0427 §4), in its part for the person: it reads the kinds of device its providers
// contribute (`devices.kinds`: a reMarkable, from device-remarkable's person part, opened with that provider's own
// pairing), and offers them as its service (`devices.connections`) to its own workspace part and to its PDF links. What
// it holds, once for the person and every workspace:
//
// - each kind's device opened once (a provider gives a new connection each time it is asked), closed as its pairing
//   changes (the provider's `onAccount`) and as the part closes;
// - what a device says of a change (a tablet synced) fanned out to whoever listens, one subscription to it however
//   many listen;
// - the person's switch for changing a device from Kuraa (0252, 0390), off until switched on: kept on this computer
//   (`kept('writes')`, where the move put what the core kept beside the pairing), and carried to every computer of
//   theirs by Devices' setting for them (`writes`, `{ <device>: true | false }`, which their panel writes beside it):
//   where the setting says, as the part starts and as it changes, what is kept follows it. While it is off, a device is
//   given without what changes it.
import type { Json, PersonContext } from '@kuraa-writer/host-kit';
import { DEVICE_KINDS, type DeviceConnection, type DeviceConnections, type DeviceKind } from './contract.js';

/** Whether a device's connection can change anything there from Kuraa (0252, 0390): what the person's switch is for. */
const changes = (c: DeviceConnection) => !!(c.pages?.edit || c.library?.makeFolder || c.library?.trash || c.library?.restore || c.library?.move || c.library?.rename || c.library?.makeNotebook || c.library?.add);

/** The devices switched on for changing from Kuraa, as kept or set: `{ <device>: true }`. */
const writesIn = (v: Json | undefined | null): { [device: string]: boolean } => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v).filter(([, on]) => on === true)) as { [device: string]: boolean };
};

/** The broker, for one person part: its service, and how to let every device go. */
export function deviceBroker(ctx: PersonContext): DeviceConnections & { close(): void } {
  const kinds = () => ctx.contributions(DEVICE_KINDS);
  const kindOf = (id: string): { from: string; value: DeviceKind } | null => kinds().find((k) => k.value.id === id) ?? null;
  const open = new Map<string, Promise<DeviceConnection | null>>();
  const listeners = new Map<string, Set<() => void>>();
  const hearing = new Map<string, () => void>();
  const accounts = new Map<string, () => void>();
  const kept = ctx.kept('writes');
  const inTurn = ctx.serial();
  let closed = false;

  const tell = (id: string) => {
    for (const fn of [...(listeners.get(id) ?? [])]) {
      try {
        fn();
      } catch (e) {
        ctx.log(`${id}: what listened for its changes failed: ${(e as Error).message}`);
      }
    }
  };
  /** A device let go of: what listened to it stops hearing it, its connection closed. */
  const forget = (id: string) => {
    hearing.get(id)?.();
    hearing.delete(id);
    const c = open.get(id);
    open.delete(id);
    void c?.then((x) => x?.close()).catch(() => undefined);
  };
  /** Each kind's pairing listened to, as kinds come: a pairing changed lets its device go, and says so. */
  const follow = () => {
    if (closed) return;
    const here = new Set(kinds().map((k) => k.value.id));
    for (const [id, stop] of [...accounts]) {
      if (here.has(id)) continue;
      stop();
      accounts.delete(id);
      forget(id);
    }
    for (const k of kinds()) {
      if (accounts.has(k.value.id)) continue;
      const id = k.value.id;
      const stop = k.value.onAccount(() => {
        forget(id);
        tell(id);
        void hear(id);
      });
      accounts.set(id, typeof stop === 'function' ? stop : () => undefined);
      void hear(id);
    }
  };
  const stopFollowing = ctx.onContributions(follow);
  follow();

  /** The device opened, once; null where it is not paired or no provider gives it. */
  const connection = (id: string): Promise<DeviceConnection | null> => {
    const have = open.get(id);
    if (have) return have;
    const kind = kindOf(id);
    if (!kind || closed) return Promise.resolve(null);
    const made = kind.value.open().then((c) => c ?? null, () => null);
    open.set(id, made);
    // Not paired now: asked again next time.
    void made.then((c) => {
      if (!c && open.get(id) === made) open.delete(id);
    });
    return made;
  };
  /** Its changes heard, where someone listens, it is paired and it can tell, if not already. */
  const hear = async (id: string) => {
    if (hearing.has(id) || !listeners.get(id)?.size) return;
    const c = await connection(id);
    if (!c?.changes || hearing.has(id) || closed) return;
    hearing.set(id, c.changes(() => tell(id)));
  };

  const writesNow = async (): Promise<{ [device: string]: boolean }> =>
    writesIn(((await kept.json().catch(() => null)) as { devices?: Json } | null)?.devices);
  /** What is kept set as the person's setting says, for each device it says of (a computer of theirs switched it). */
  const keepWrites = (said: { [device: string]: boolean }) => inTurn(async () => {
    const now = await writesNow();
    const next = { ...now };
    for (const [id, on] of Object.entries(said)) {
      if (on) next[id] = true;
      else delete next[id];
    }
    if (Object.keys(next).length !== Object.keys(now).length || Object.keys(next).some((id) => !now[id])) await kept.setJson({ devices: next });
  });
  const settingsSaid = (s: { writes?: Json }): { [device: string]: boolean } => {
    const v = s.writes;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).filter(([, on]) => typeof on === 'boolean')) as { [device: string]: boolean };
  };
  const followSettings = (s: { writes?: Json }) => {
    const said = settingsSaid(s);
    if (Object.keys(said).length) void keepWrites(said).catch((e: unknown) => ctx.log(`Changing devices from Kuraa, as your settings say, not kept: ${(e as Error).message}`));
  };
  const stopSettings = ctx.onSettings(followSettings);
  followSettings(ctx.settings());
  const paired = async (id: string) => {
    const a = (await kindOf(id)?.value.account()) ?? null;
    return a ? { account: a.name, ...(a.limits ? { limits: a.limits } : {}) } : null;
  };

  return {
    devices: () => kinds().map((k) => ({ id: k.value.id, label: k.value.label, feature: k.from })),
    paired,
    async writes(id) {
      const c = await connection(id);
      return c && changes(c) ? !!(await writesNow())[id] : null;
    },
    async setWrites(id, on) {
      if (!(await paired(id))) throw new Error('Pair it first.');
      await inTurn(async () => {
        const now = writesIn(((await kept.json().catch(() => null)) as { devices?: Json } | null)?.devices);
        if (on) now[id] = true;
        else delete now[id];
        await kept.setJson({ devices: now });
      });
    },
    // Without what changes the device while changing it from Kuraa is off: the person's switch, asked at each use.
    async connection(id) {
      const c = await connection(id);
      if (!c || !changes(c) || (await writesNow())[id]) return c;
      const out = { ...c };
      if (c.pages) {
        const { edit: _off, ...pages } = c.pages;
        out.pages = pages;
      }
      if (c.library) {
        const { makeFolder: _f, trash: _t, restore: _b, move: _m, rename: _r, makeNotebook: _n, add: _a, ...library } = c.library;
        out.library = library;
      }
      return out;
    },
    onChange(id, fn) {
      let set = listeners.get(id);
      if (!set) listeners.set(id, (set = new Set()));
      set.add(fn);
      void hear(id);
      return () => {
        set.delete(fn);
        if (set.size) return;
        hearing.get(id)?.();
        hearing.delete(id);
      };
    },
    close() {
      closed = true;
      stopFollowing();
      stopSettings();
      for (const stop of accounts.values()) stop();
      accounts.clear();
      for (const id of new Set([...open.keys(), ...hearing.keys()])) forget(id);
      listeners.clear();
    },
  };
}
