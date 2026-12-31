// The device's own services as a hub uses them (hub.ts; 0391, 0400, 0629): what its person may want to hear of while
// Kuraa is not in front (the notices, and the sync trouble looked for on the hub's own clock), the system's search as a
// feature's person part is given it, and being woken by push. Each its person's alone (0479), and never a server's.
import { dirname, join } from 'node:path';
import { coreNoticeKind, notificationKey, type Notice, type NotificationKept } from '@kuraa-writer/feature-kit';
import type { OnnxService, Platform, SearchIndexService } from '@kuraa-writer/platform-kit';
import type { FeatureNotifications } from '@kuraa-writer/host-kit';
import { paced, type DeviceBudget, type Paced } from './budget.js';
import { FIRST } from './devicePeople.js';
import { Notices } from './notices.js';
import { NotificationList, saidOnce } from './notificationList.js';
import type { NotificationListed } from '@kuraa-writer/feature-kit';
import { ReadCarrier, type ReadKeys } from './readCarried.js';
import { personTag } from './person-word.js';
import { SYNC_KEY, SyncLasting, syncCondition, troubleOf } from './syncNotices.js';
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
  /** Whether this device interrupts its person (1114 §7: *Notifications on this device*). */
  interrupts(): boolean;
  /** Whether a person's feature is on for the person here, as they switched it; any other's always (1000 R7). */
  onForYou(id: string): boolean;
  /** Your settings' keeper (0205), where the hub keeps it. */
  you(): YouKeeper | null;
  /** The workspaces here that have an id of their own, the same on every device (0394): that id, by each one's id here. */
  ownIds(): Promise<ReadonlyMap<string, string>>;
  /** Your settings key to seal with now and those that open (0660); null where this device has none (yet), or is a server's. */
  settingsKeys(): Promise<ReadKeys | null>;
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
      // A device's feature (0417 §10) where this device has it on, a person's where they have it on (1114 §6), any
      // other where it is here. Not a server's: whose they are is its people's, each told on their own devices.
      on: (id) => this.p.profile.usesDeviceServices && this.p.runsHere(id) && this.p.onForYou(id),
      interrupts: () => this.p.interrupts(),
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
      ? new NotificationList({ file: p.profile.oneFolder ? null : join(dirname(p.registry), NOTIFICATIONS_FILE), wanted: (kind) => this.notices.wants(kind), log: (m) => this.p.log(m) })
      : null;
    const list = this.notifications;
    this.carrier = list && new ReadCarrier({
      list,
      store: () => {
        const you = this.p.you();
        if (!you) return null;
        return {
          all: async () => {
            const keys = await this.p.settingsKeys();
            return keys && you.readStates(keys.open);
          },
          save: async (read) => {
            const keys = await this.p.settingsKeys();
            return !!keys && you.saveReadState(read, keys);
          },
        };
      },
      ids: () => this.p.ownIds(),
      log: (m) => this.p.log(m),
    });
    // Said to the pages of every workspace open (its feed's `notifications`), which ask for the list again; and what
    // its person made of one here, carried to their other devices.
    list?.onChange((change) => {
      for (const h of this.p.hosts.values()) h.host.changes?.told('notifications');
      this.countNew();
      if (change.kind === 'read' && change.by !== 'taken') this.carrier?.changedHere(change.by);
      // News (an event not said before, or a later fact under its key; a passing one, said once): told to the
      // notices' listeners as a notice is (0391), which say it by the system where Kuraa is not in front. So what a
      // part raises it does not also say with `notice`. A condition is news as it becomes true, not each time its
      // part says it again; and once it is over, what the system showed of it is taken away (0651).
      if (change.kind === 'raised' && change.fresh) this.news(change.notification);
      if (change.kind === 'withdrawn' && change.notification.nature === 'condition') this.newsOver(change.notification);
    });
    // Which kinds its person wants, read as it starts: until then every kind is as declared.
    void this.kindsChanged();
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

  /** The workspaces whose sync was found well once since the hub started: what the system showed of trouble before is taken away then, not at every look. */
  private readonly syncCleared = new Set<string>();

  /** Since when each open workspace's sync trouble has been seen. */
  private readonly syncLasting = new SyncLasting();

  /**
   * Every open workspace's sync as it stands (0391): trouble that has lasted an hour raised in the device's list as
   * that workspace's condition, the core's (1114 §3), which the system says once where Kuraa is not in front; taken
   * away as soon as it syncs again.
   */
  private async lookForSyncTrouble(): Promise<void> {
    const list = this.notifications;
    if (!list) return;
    const names = new Map(this.p.list().map((w) => [w.id, w.name]));
    const yours = new Set(((await this.p.yourServers?.().catch(() => null)) ?? []).filter((s) => s.role).map((s) => s.key));
    const now = Date.now();
    for (const [id, running] of this.p.hosts) {
      const h = running.host;
      const status = h.peers ? await h.peers.status().catch(() => null) : null;
      const errors: string[] = [];
      for (const t of (await h.backups?.list().catch(() => [])) ?? []) if (t.error) errors.push(t.error);
      const trouble = troubleOf(status, errors, yours);
      // Closed meanwhile: its conditions went with it.
      if (!this.p.hosts.has(id)) continue;
      if (trouble && this.syncLasting.look(id, trouble, now)) list.raise('core', id, syncCondition(names.get(id) ?? '', trouble));
      else if (!trouble) {
        this.syncLasting.look(id, null, now);
        // None raised here: one the system showed before the hub last started is taken away all the same, once.
        if (!list.withdraw('core', id, SYNC_KEY) && !this.syncCleared.has(id)) this.newsOver({ key: notificationKey('core', id, SYNC_KEY), about: { workspace: id } });
        this.syncCleared.add(id);
      }
    }
    this.syncLasting.keepOnly(new Set(this.p.hosts.keys()));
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

  /**
   * A notice of no workspace's (0391: an update ready, said by the app): said once through the list (1113 §2), as the
   * core's, so of a kind the core has.
   */
  notice(n: unknown): void {
    const given = saidOnce(n);
    try {
      if (!given) throw new Error('It is no notice.');
      this.core(null).raise(given);
    } catch (e) {
      this.p.log(`a notice was not said: ${(e as Error).message}`);
    }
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
      over: (source, o) => void list?.withdrawAll({ source, workspace: of(o), nature: 'condition', unknown: true }),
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
   * The list as its person's pages are given it (1114): none of a kind they turned off (§7), as the notices'
   * listeners say which are wanted.
   */
  async listedNotifications(): Promise<NotificationListed[]> {
    // Once its person's settings are read, as they are now: a change of theirs being read is waited for.
    await (this.notices.reading ?? this.notices.refresh());
    return this.listedNow();
  }

  private listedNow(): NotificationListed[] {
    return (this.notifications?.listed() ?? []).filter((n) => this.notices.wants(n.kind));
  }

  /**
   * The person's settings changed (or are first read): which kinds they want read again; the events kept of a kind
   * now off are none, so that none is new on the day it is turned on again; their pages ask for the list again, and
   * the icon's number is counted again.
   */
  async kindsChanged(): Promise<void> {
    await this.notices.refresh();
    const list = this.notifications;
    if (!list) return;
    for (const n of list.current()) if (n.nature === 'event' && !this.notices.wants(n.kind)) list.remove(n.key);
    for (const h of this.p.hosts.values()) h.host.changes?.told('notifications');
    this.countNew();
  }

  /** The number last put on the app's icon; null: none put yet (one a run before left is taken away by the first). */
  private badged: number | null = null;
  private counting = false;

  /**
   * The number on the app's icon (1114 §7): the events not yet seen, of the kinds wanted; none while the device does
   * not interrupt its person. Said to the device's app only as it changes. The icon is one for the device: where
   * several people are signed in (0479), it says the number of the one whose window is in front, and theirs again as
   * another comes in front.
   */
  private badge(listed: readonly NotificationListed[]): void {
    if (this.p.o.people?.inFront?.() === false) {
      this.badged = null;
      return;
    }
    const count = this.p.interrupts() ? listed.filter((n) => n.nature === 'event' && n.unseen).length : 0;
    if (count === this.badged) return;
    this.badged = count;
    void this.p.platform.get('notify')?.badge?.(count).catch((e: Error) => this.p.log(`the number on the icon could not be set: ${e.message}`));
  }

  /** Counted again, once for the changes of one turn: as the list changes, and as the device's switch does. */
  countNew(): void {
    if (this.counting || !this.notifications) return;
    this.counting = true;
    queueMicrotask(() => {
      this.counting = false;
      this.badge(this.listedNow());
    });
  }

  /** What is new and not yet told, by what it is about: the newest of each. */
  private newsWaiting = new Map<string, NotificationKept>();

  /**
   * Something new, to tell the notices' listeners: one telling for each thing it is about (a source's news about one
   * document, raised together: a merge that brings five comments on it), the newest's words, under one tag so that
   * the system shows one for the document, the newer in the older's place. Told once the part that raises has said
   * all it has to say now (the end of its turn), not after a time.
   */
  private news(n: NotificationKept): void {
    // A condition under its own key, by which it is taken away again.
    const tag = n.nature === 'condition' ? n.key : this.tagOf(n);
    if (!this.newsWaiting.size) {
      queueMicrotask(() => {
        const all = [...this.newsWaiting];
        this.newsWaiting.clear();
        // One after another, in the order raised: each telling reads the person's settings, and two at once
        // would be said in whichever order those reads came back.
        void (async () => {
          for (const [of, one] of all) {
            const notice: Notice = { kind: one.kind, title: one.title, ...(one.body ? { body: one.body } : {}), ...(one.about?.path ? { path: one.about.path } : {}), tag: of };
            await this.notices.tell({ kind: 'said', workspace: one.about?.workspace ?? null, notice }).catch((e: Error) => this.p.log(`a notification could not be said: ${e.message}`));
          }
        })();
      });
    }
    const was = this.newsWaiting.get(tag);
    if (!was || n.at >= was.at) this.newsWaiting.set(tag, n);
  }

  /** The tag the system shows one under: what it is about (a document), else itself. */
  private tagOf(n: Pick<NotificationKept, 'key' | 'source' | 'about'>): string {
    return n.about?.path ? `${n.source}:${n.about.workspace ?? ''}:${n.about.path}` : n.key;
  }

  /** A condition over: what the system showed of it taken away by the notices' listeners (0651). */
  private newsOver(n: Pick<NotificationKept, 'key' | 'about'>): void {
    void this.notices.tell({ kind: 'over', workspace: n.about?.workspace ?? null, tag: n.key }).catch((e: Error) => this.p.log(`a notification could not be taken away: ${e.message}`));
  }

  /**
   * The core's own notifications (1113 §5), of a workspace (by its id here) or of none (null): raised as `core`, of a
   * kind the core has (`CORE_NOTICE_KINDS`), withdrawn by their keys, their buttons answered by who listens.
   */
  core(workspace: string | null): FeatureNotifications {
    const list = this.notificationsOf(workspace ?? '');
    const o = workspace === null ? { person: true } : undefined;
    return {
      raise: (given) => {
        const kind = (given as { kind?: unknown } | null)?.kind;
        if (typeof kind !== 'string' || !coreNoticeKind(kind)) throw new Error(`A notification of a kind that is not the core’s: ${JSON.stringify(kind ?? null)}`);
        list.raise('core', given, o);
      },
      withdraw: (key) => list.withdraw('core', key, o),
      onAction: (fn) => list.onAction('core', fn, o),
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
    const all = [...(this.answers.get(notificationKey(n.source, n.about?.workspace ?? null, '')) ?? [])];
    if (!all.length) return 'unanswered';
    for (const answer of all) await answer(n.id, action);
    return 'answered';
  }

  /**
   * A workspace's host closed: what was true there is no longer known to be, so its conditions go, whoever raised
   * them. `gone`: the workspace taken off this device, and all that was raised in it, and made of it, with it.
   */
  workspaceClosed(workspace: string, o: { gone?: boolean } = {}): void {
    if (o.gone) this.notifications?.forgetWorkspace(workspace);
    else this.notifications?.withdrawAll({ workspace, nature: 'condition', unknown: true });
  }

  /**
   * The person's settings' store opened or changed, or a workspace opened here: what their other devices say they
   * made of their notifications taken in, and this device's written where it waits (1113 §3).
   */
  carryRead(): void {
    this.carrier?.look();
  }

  /** What its person saw here and is not yet carried, written into their store (as the hub closes, before the store does). */
  async flushRead(): Promise<void> {
    await this.carrier?.flush();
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
