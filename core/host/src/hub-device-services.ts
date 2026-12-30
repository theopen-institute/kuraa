// The device's own services as a hub uses them (hub.ts; 0391, 0400, 0629): what its person may want to hear of while
// Kuraa is not in front (the notices, and the sync trouble looked for on the hub's own clock), the system's search as a
// feature's person part is given it, and being woken by push. Each its person's alone (0479), and never a server's.
import { dirname, join } from 'node:path';
import { coreNoticeKind, notificationKey, type Notice } from '@kuraa-writer/feature-kit';
import type { OnnxService, Platform, SearchIndexService } from '@kuraa-writer/platform-kit';
import { paced, type DeviceBudget, type Paced } from './budget.js';
import { FIRST } from './devicePeople.js';
import { Notices } from './notices.js';
import { NotificationList } from './notificationList.js';
import { ReadCarrier } from './readCarried.js';
import { personTag } from './person-word.js';
import { troubleOf } from './syncNotices.js';
import type { HubOptions, HubWorkspace } from './hub-types.js';
import type { HubProfile } from './hub-profile.js';
import type { KeptHost } from './host-start.js';
import type { HostNotifications, NotificationAnswer } from './host-ports.js';
import type { YouKeeper } from './youStore.js';

/** How long after the network is back the sync is looked at again (0651): its devices reached by then. */
const BACK_ONLINE_LOOK_MS = 60_000;

/** What the device's services are given of the hub they serve. */
export interface DeviceServicesPort {
  readonly o: Pick<HubOptions, 'hosts' | 'people' | 'systemSearch'>;
  /** Whether it uses the device's own services (hub-profile.ts): never a server's. */
  readonly profile: Pick<HubProfile, 'usesDeviceServices' | 'oneFolder'>;
  /** What the device's app offers the host of the platform (0391). */
  readonly platform: Platform;
  /** What the device saves (0389): the sync clock paced by it. */
  readonly budget: DeviceBudget;
  /** Where the hub keeps its list of workspaces: the system's search's old record beside it, by default, and the notifications kept. */
  readonly registry: string;
  /** The workspaces' hosts open now, by id. */
  readonly hosts: ReadonlyMap<string, KeptHost>;
  list(): HubWorkspace[];
  /** Whether a feature's contributions are read here (0427 §6). */
  runsHere(id: string): boolean;
  /** Whether a person's feature is on for the person here, as they switched it; any other's always (1000 R7). */
  onForYou(id: string): boolean;
  /** Your settings' keeper (0205), where the hub keeps it. */
  you(): YouKeeper | null;
  /** A workspace's own id, the same on every device (0394), by its id here; and its id here by its own. */
  ownIdOf(workspace: string): string | undefined;
  hereOf(own: string): string | undefined;
  /** The servers this hub's person runs, as Your servers says (0995): their trouble told as theirs to mend. */
  yourServers?(): Promise<{ key: string; role: string | null }[] | null>;
  /** The hub closing: nothing tried again. */
  closing(): boolean;
  log(m: string): void;
}

/** The file the device's notifications are kept in, beside the hub's list of workspaces. */
export const NOTIFICATIONS_FILE = '.kuraa-notifications.json';

export class DeviceServices {
  /**
   * What the person may want to hear of while Kuraa is not in front (0391), told to the features listening (0628: the
   * System notifications component), which decide what becomes a notification.
   */
  readonly notices: Notices;
  /**
   * The device's list of notifications (1113 §1): what the core and the components raise for its person, kept beside
   * the list of workspaces (in memory alone for a hub of one folder, which keeps no list). None on a server: whose a
   * notification is there is its people's, each worked out on their own devices.
   */
  readonly notifications: NotificationList | null;
  /** What its person made of them (seen, dismissed) carried to their other devices, and theirs taken (1113 §3), through their settings' store. */
  private readonly carrier: ReadCarrier | null;

  /** Who answers the buttons of what a source raised in a workspace (or in none), by `source:workspace:` (the list key's beginning). */
  private readonly answers = new Map<string, Set<NotificationAnswer>>();

  private syncClock: Paced | null = null;
  /** The look a minute after the network is back (0651). */
  private backTimer: ReturnType<typeof setTimeout> | undefined;
  private stopBudgetWatch: (() => void) | undefined;

  constructor(private readonly p: DeviceServicesPort) {
    const o = p.o;
    this.notices = new Notices({
      features: o.hosts?.features ?? [],
      manifests: o.hosts?.manifests ?? [],
      // A device's feature (0417 §10) where this device has it on, any other where it is here. Not a server's: whose
      // they are is its people's, each told on their own devices.
      on: (id) => this.p.profile.usesDeviceServices && this.p.runsHere(id),
      platform: p.platform,
      // Whose they are (0479): a click opens them as their person's, and signing out clears theirs alone.
      person: () => this.personWord,
      you: async () => {
        const you = this.p.you();
        return you ? you.read() : null;
      },
      tellPages: (ws, feature, message) => {
        const changes = this.p.hosts.get(ws)?.host.changes;
        if (!changes?.size) return false;
        changes.feature(feature, message);
        return true;
      },
      log: (m) => this.p.log(m),
    });
    this.notifications = p.profile.usesDeviceServices
      ? new NotificationList({ file: p.profile.oneFolder ? null : join(dirname(p.registry), NOTIFICATIONS_FILE), log: (m) => this.p.log(m) })
      : null;
    const list = this.notifications;
    this.carrier = list && new ReadCarrier({
      list,
      store: () => {
        const you = this.p.you();
        return you && { all: () => you.readStates(), save: (read) => you.saveReadState(read) };
      },
      ownIdOf: (workspace) => this.p.ownIdOf(workspace),
      hereOf: (own) => this.p.hereOf(own),
      log: (m) => this.p.log(m),
    });
    // Said to the pages of every workspace open (its feed's `notifications`), which ask for the list again; and what
    // its person made of one here, carried to their other devices.
    list?.onChange((change) => {
      for (const h of this.p.hosts.values()) h.host.changes?.told('notifications');
      if (change.kind === 'read') this.carrier?.changedHere();
    });
    // Sync trouble (0391), looked for on the hub's own clock (a page may be open or not): every ten minutes, half-hourly
    // while saving battery, not while offline. Not a server's (its notices are its people's).
    if (p.profile.usesDeviceServices) {
      this.syncClock = paced(() => this.lookForSyncTrouble(), () => {
        const b = this.p.budget.budget();
        return !b.online ? null : b.battery === 'save' ? 30 * 60_000 : 10 * 60_000;
      }, 10 * 60_000);
      // Back online: looked at again a minute on, its devices reached by then (0651), so that the warning of trouble
      // that ended is taken away then, not at the next look, ten minutes on.
      let online = p.budget.budget().online;
      // Let go of as the hub closes: the budget may be the device's, every person's hub's (0831 B1).
      this.stopBudgetWatch = p.budget.onBudget((b) => {
        this.syncClock?.again();
        if (b.online && !online) {
          clearTimeout(this.backTimer);
          this.backTimer = setTimeout(() => void this.lookForSyncTrouble().catch(() => undefined), BACK_ONLINE_LOOK_MS);
          this.backTimer.unref?.();
        }
        online = b.online;
      });
    }
  }

  /** Every open workspace's sync as it stands, told to the notices' listeners (0391, 0628), where any listens. */
  private async lookForSyncTrouble(): Promise<void> {
    if (!this.notices.listening) return;
    const names = new Map(this.p.list().map((w) => [w.id, w.name]));
    const yours = new Set(((await this.p.yourServers?.().catch(() => null)) ?? []).filter((s) => s.role).map((s) => s.key));
    const workspaces: { id: string; name: string; trouble: ReturnType<typeof troubleOf> }[] = [];
    for (const [id, running] of this.p.hosts) {
      const h = running.host;
      const status = h.peers ? await h.peers.status().catch(() => null) : null;
      const errors: string[] = [];
      for (const t of (await h.backups?.list().catch(() => [])) ?? []) if (t.error) errors.push(t.error);
      workspaces.push({ id, name: names.get(id) ?? '', trouble: troubleOf(status, errors, yours) });
    }
    await this.notices.tell({ kind: 'sync', workspaces });
  }

  /**
   * Whose the documents given to the system's search are: this hub's person's folder (0402, 0479); FIRST for the
   * device's first person, as before they had a folder of their own (0705).
   */
  private get searchOwner(): string {
    const people = this.p.o.people;
    if (people) return people.first ? FIRST : people.folder;
    return this.p.o.systemSearch?.owner ?? FIRST;
  }

  /** Whose what this hub gives the device's own services is, as they are told (0479): its person's word. */
  private get personWord(): string {
    return personTag(this.searchOwner);
  }

  /**
   * One of the device's own services for the host's side, as a feature's person part is given it (0629): the system's
   * search, its person's alone (each document given as theirs, 0479); models run by the app (0812: Kokoro's on an
   * iPhone), as the app offers them. To a feature loaded here and on for its person (1000 R7); null where it is off for
   * them, where the device's app offers none, on a server, or for any other. The search given while it was on takes
   * nothing more once it is off (what was given may still be taken out). `takeOut`: to one that is off, the search
   * alone, giving nothing, for taking out what it gave (host-kit's `offForPerson`).
   */
  devicePlatform(name: string, feature: string, o: { takeOut?: boolean } = {}): SearchIndexService | OnnxService | null {
    const on = () => !o.takeOut && this.p.runsHere(feature) && this.p.onForYou(feature);
    if (!this.p.profile.usesDeviceServices || !(o.takeOut || on())) return null;
    if (name === 'onnx') return o.takeOut ? null : this.p.platform.get('onnx');
    const index = name === 'searchIndex' ? this.p.platform.get('searchIndex') : null;
    if (!index) return null;
    const person = this.personWord;
    return {
      put: async (items) => {
        if (on()) await index.put(items.map((item) => ({ ...item, person })));
      },
      remove: (workspace, paths) => index.remove(workspace, paths, person),
      forget: (workspace) => index.forget(workspace, person),
      clear: () => index.clear(person),
    };
  }

  private at: { relay: string; token: string } | null = null;
  private wakeTimer: ReturnType<typeof setTimeout> | undefined;

  /** Where this device can be woken (0400), once registered with the app's wake relay: told in every workspace's hellos. */
  get wakeAt(): { relay: string; token: string } | null {
    return this.at;
  }

  /**
   * Registered with the app's wake relay (0400), where the app offers waking by push (a phone): the wake token told to
   * the devices of every workspace, in their hellos. Tried again in half an hour where it could not be (offline, the
   * relay down). Never a server's.
   */
  startWake(): void {
    const wake = this.p.platform.get('wake');
    if (!wake || !this.p.profile.usesDeviceServices) return;
    const attempt = async () => {
      const reg = await wake.registration();
      if (!reg) return;
      const relay = reg.relay.replace(/\/+$/, '');
      const res = await fetch(`${relay}/push/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ device: reg.device, sandbox: reg.sandbox }), signal: AbortSignal.timeout(20_000) });
      const said = (await res.json().catch(() => ({}))) as { token?: unknown };
      if (!res.ok || typeof said.token !== 'string') throw new Error(`the wake relay said ${res.status}`);
      this.at = { relay, token: said.token };
      for (const h of this.p.hosts.values()) h.host.peers?.node.sayWake(this.at);
      this.p.log('woken by push from now on (0400)');
    };
    const tryIt = (): void => {
      void attempt().catch((e: Error) => {
        this.p.log(`not woken by push for now: ${e.message}`);
        if (this.p.closing()) return;
        this.wakeTimer = setTimeout(tryIt, 30 * 60_000);
        this.wakeTimer.unref?.();
      });
    };
    tryIt();
  }

  /** A notice of no workspace's (0391: an update ready, said by the app): told to the notices' listeners, which check it. */
  notice(n: unknown): void {
    // The app's are the core's kinds (1113 §4): a feature says its own through its part (`ctx.notice`), checked there.
    const kind = (n as { kind?: unknown } | null)?.kind;
    if (typeof kind !== 'string' || !coreNoticeKind(kind)) {
      this.p.log(`a notice of a kind that is not the core's was not said: ${JSON.stringify(kind ?? null)}`);
      return;
    }
    void this.notices.tell({ kind: 'said', workspace: null, notice: n as Notice }).catch((e: Error) => this.p.log(`a notice could not be said: ${e.message}`));
  }

  /** Its person leaving the device (0402): their devices told not to wake it any more, a while at most. */
  async stopWake(): Promise<void> {
    clearTimeout(this.wakeTimer);
    this.at = null;
    const said = Promise.all([...this.p.hosts.values()].map((h) => h.host.peers?.node.sayWake(null)));
    await Promise.race([said, new Promise((r) => setTimeout(r, 3000))]);
  }

  /** Its person leaving the device (0402): the system's notifications cleared of theirs alone (0479: the others keep their own). */
  async clearNotifications(): Promise<void> {
    await this.p.platform.get('notify')?.clear?.(this.personWord).catch(() => undefined);
  }

  /** Its person leaving the device (0402): the system's search cleared of theirs, last, so that nothing given since is left. */
  async clearSearch(): Promise<void> {
    const index = this.p.profile.usesDeviceServices ? this.p.platform.get('searchIndex') : null;
    if (index) await index.clear(this.personWord).catch((e: Error) => this.p.log(`the system's search could not be cleared: ${e.message}`));
  }

  /** The hub closing: its clocks stopped. */
  /** The notifications kept from before read (1113 §3), as the hub starts. */
  async loadNotifications(): Promise<void> {
    await this.notifications?.load();
  }

  /** The device's list as a workspace's host reaches it (1113): what its parts raise is that workspace's, a person part's of none. */
  notificationsOf(workspace: string): HostNotifications {
    const list = this.notifications;
    const of = (o?: { person?: boolean }): string | null => (o?.person ? null : workspace);
    return {
      raise: (source, given, o) => void list?.raise(source, of(o), given, { me: o?.me ?? null }),
      withdraw: (source, key, o) => void list?.withdraw(source, of(o), key),
      over: (source, o) => void list?.withdrawAll({ source, workspace: of(o), nature: 'condition' }),
      onAction: (source, fn, o) => {
        const where = notificationKey(source, of(o), '');
        const all = this.answers.get(where) ?? new Set();
        this.answers.set(where, all.add(fn));
        return () => {
          all.delete(fn);
          if (!all.size && this.answers.get(where) === all) this.answers.delete(where);
        };
      },
    };
  }

  /**
   * A button of a notification's pressed (1114 §2, §3), by its key in the list and the button's id: those who raised
   * it told. `gone` where there is no such notification or button now; `unanswered` where nobody listens for it (its
   * part closed, or it never did). What an answer throws is thrown.
   */
  async answerNotification(key: string, action: string): Promise<'answered' | 'gone' | 'unanswered'> {
    const n = this.notifications?.current().find((x) => x.key === key);
    if (!n?.actions?.some((a) => a.id === action)) return 'gone';
    const where = notificationKey(n.source, n.about?.workspace ?? null, '');
    const all = [...(this.answers.get(where) ?? [])];
    if (!all.length) return 'unanswered';
    for (const answer of all) await answer(key.slice(where.length), action);
    return 'answered';
  }

  /**
   * A workspace's host closed: what was true there is no longer known to be, so its conditions go, whoever raised
   * them. `gone`: the workspace taken off this device, and all that was raised in it, and made of it, with it.
   */
  workspaceClosed(workspace: string, o: { gone?: boolean } = {}): void {
    if (o.gone) this.notifications?.forgetWorkspace(workspace);
    else this.notifications?.withdrawAll({ workspace, nature: 'condition' });
  }

  /**
   * The person's settings' store opened or changed, or a workspace opened here: what their other devices say they
   * made of their notifications taken in, and this device's written where it waits (1113 §3).
   */
  carryRead(): void {
    this.carrier?.look();
  }

  /** Once the notifications raised so far are written (as the hub closes). */
  async flushNotifications(): Promise<void> {
    await this.notifications?.flush();
  }

  close(): void {
    this.stopBudgetWatch?.();
    this.syncClock?.stop();
    clearTimeout(this.backTimer);
    clearTimeout(this.wakeTimer);
  }
}
