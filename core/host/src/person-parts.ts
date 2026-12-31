// Features' person parts (0298, step 1): what a feature does for the person, not for a workspace (HostFeature.person),
// started once for them while a host that manages its person runs, whichever workspaces are open. One set for each
// person (by their settings' folder, as their keys and pairings are), so that two people in one process never share
// one. A host that manages its person joins as it starts and leaves as it closes: the parts are started through the
// first to join, reaching the person's formats through it, and started again through another when that one leaves
// while others run; closed with the last. Their routes are served on every host that joined. A server device that keeps its
// person's credentials (0385) is such a host too, its person folder its own: there the parts are given them.
//
// A part may provide services and contribute to points (0427 §5: a broker's service, a provider's contribution to its
// point), as a workspace part does: a service is asked for as it is used, from any part of a feature naming it (the
// workspace parts of every host joined, and the person parts), and what they contribute is read by the person parts and
// workspace parts of the features providing the point. Each is told (`onContributions`) once every part has started,
// and again as they close.
import { join } from 'node:path';
import { givenAs, type FeatureSettings, type Method } from '@kuraa-writer/feature-kit';
import type { Contribution, HostFeature, PartRoute, PersonContext, PersonOffContext, PersonPart } from '@kuraa-writer/host-kit';
import { findRoute, overlapping, type FoundRoute } from './feature-routes.js';
import { shownTypeFor } from '@kuraa-writer/kernel';
import { DOCUMENT_TYPES_SERVICE, WORKSPACES_SERVICE } from '@kuraa-writer/host-kit';
import type { HostPorts } from './host-ports.js';
import { formatsService } from './formats-service.js';
import { keptFile, personFolderOf } from './kept-files.js';
import { strayServices } from './features.js';
import { keptAs } from './feature-disk.js';
import { componentBase, type ComponentPort } from './component-base.js';
import { featureCacheDir } from './computer-cache.js';
import { featureCredential } from './credentialed.js';
import { stable } from './featureFiles.js';
import { mayOf } from './workspaces-here.js';
import { closePart, openPart, partLife, waitedFor, type PartLife } from './part-lifetime.js';

/** What a person's parts are given by each of their hosts (0792 R1: its port). */
type PartsHost = Pick<HostPorts, 'budget' | 'changes' | 'coreServices' | 'device' | 'downloads' | 'features' | 'keys' | 'log' | 'notice' | 'notifications' | 'onBudget' | 'onMemoryLow' | 'options' | 'registry' | 'shown'>;

/** A feature's settings for the person (0205, part 4), as their settings keep them: none where they keep none. */
function settingsIn(yours: { features?: { [id: string]: unknown } } | null, id: string): FeatureSettings {
  const v = yours?.features?.[id];
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as FeatureSettings) : {};
}

/** A part's settings for the person, as last read, and who is told as they change. */
interface PartSettings {
  now: FeatureSettings;
  told: Set<(s: FeatureSettings) => void | Promise<void>>;
}

/** A part running for the person, with its clocks and queues, what is stopped as it closes, and its settings. */
interface RunningPart {
  part: PersonPart;
  /** Its life (part-lifetime.ts): clocks, queues, what it listens to, and its context refusing once closed (1000 K5). */
  life: PartLife;
  settings: PartSettings;
}

/** What a core service for a person part is made for: its feature, and its part's life (what is stopped as it closes). */
interface ServedPart {
  feature: HostFeature;
  life: PartLife;
  /** Off for the person, and given only what takes back what it gave (`HostFeature.offForPerson`). */
  off?: true;
}

/**
 * The core's services a person part may use, by name: the person's own, made through a host; null where the host gives
 * none. The person's workspaces on this device (0629) and the device's own services for the host's side, where the hub
 * gives them.
 */
const SERVICES: Record<string, (host: PartsHost, part: ServedPart) => object | null> = {
  [DOCUMENT_TYPES_SERVICE.id]: (host) => (host.coreServices.get(DOCUMENT_TYPES_SERVICE.id)?.() ? formatsService(host) : null),
  [WORKSPACES_SERVICE.id]: (host, { feature, life }) => host.options.workspacesHere?.serviceFor(mayOf(feature.id, host.features.pointsOf(feature.id).may), life.kept) ?? null,
  'platform.searchIndex': (host, { feature }) => host.options.devicePlatform?.('searchIndex', feature.id) ?? null,
  'platform.onnx': (host, { feature }) => host.options.devicePlatform?.('onnx', feature.id) ?? null,
};

/** The device's services a feature off for its person is still given, for taking out what it gave there alone. */
const TAKEN_BACK: ReadonlySet<string> = new Set(['platform.searchIndex']);

/**
 * What a person part is given, through one host; `parts`, the person's (every host that manages them here now, the other
 * parts' services and contributions). A core service only where the host gives it, and in a server device its own cache, in its
 * folder.
 */
function contextFor(host: PartsHost, folder: string, f: HostFeature, parts: PersonParts, life: PartLife, settings: PartSettings, off?: true): PersonContext {
  const serverDevice = !host.options.managePerson;
  return {
    // What a workspace part is given too (0613 2G): services, contributions, downloads, credentials, the network,
    // notices, the budget, clocks and queues.
    ...componentBase(f, basePort(host, parts, { feature: f, life, ...(off ? { off } : {}) }), life),
    // Its settings for the person (0205, part 4), read as the part starts and told as they change (yourSettingsChanged).
    settings: () => settings.now,
    onSettings: (fn) => {
      settings.told.add(fn);
      return life.kept(() => void settings.told.delete(fn));
    },
    shownType: (name) => shownTypeFor(host.shown, name),
    cacheDir: () => (serverDevice ? join(folder, 'cache', 'features', f.id) : featureCacheDir(f.id)),
    kept: (name) => keptAs(keptFile(folder, join('features', f.id), 'what a feature keeps', name, null)),
    tell: (message) => {
      life.live();
      for (const h of parts.joinedHosts()) h.changes?.feature(f.id, message);
    },
  };
}

/**
 * What a person part's context is made of with a workspace part's (componentBase, 0613 2G), through one host, for one
 * part: a core service only where the host gives it; another's only from a person part (0427 §5: `references.libraries`), never a
 * workspace's; the contributions of the features in use for the person, and their person parts'.
 */
function basePort(host: PartsHost, parts: PersonParts, part: ServedPart): ComponentPort {
  return {
    features: host.features,
    log: (m) => host.log(m),
    budget: () => host.budget.budget(),
    onBudget: (fn) => host.onBudget(fn),
    onMemoryLow: (fn) => host.onMemoryLow(fn),
    // Of no workspace: a click opens Kuraa where the host it is said through has it.
    notice: ({ path: _path, ...n }) => host.notice(n),
    // Of no workspace either, so about no document of one.
    notifications: {
      raise: (feature, { about: _about, ...given }) => host.notifications.raise(feature, given, { person: true, me: host.features.person() }),
      withdraw: (feature, key) => host.notifications.withdraw(feature, key, { person: true }),
      over: (feature) => host.notifications.over(feature, { person: true }),
      onAction: (feature, fn) => host.notifications.onAction(feature, fn, { person: true }),
    },
    // The person's own, made through a host: in the major its manifest names (0434 §4).
    coreService: (point) => {
      if (part.off) return TAKEN_BACK.has(point) ? (host.options.devicePlatform?.(point.slice('platform.'.length), part.feature.id, { takeOut: true }) ?? null) : null;
      const make = SERVICES[point];
      if (make) return make(host, part);
      return host.coreServices.has(point) ? null : undefined;
    },
    partService: (point, providers) => parts.service(point, providers),
    inUse: (id) => host.features.onForPerson(id),
    partContributes: (id) => parts.contributesOf(id),
    onContributions: (_feature, fn) => parts.onContributions(fn),
    // As the person entered them, where the host keeps them.
    credential: (feature, name) => featureCredential(host, feature, name),
    onCredentialsChange: (feature, fn) => host.device.credentialChanges.onFeature(feature, fn),
    // As they stand on the device, through the host the part was started through.
    download: (f, id) => host.downloads.given(f, id),
  };
}

class PersonParts {
  /** The hosts that manage the person here, in the order they joined. */
  private hosts: PartsHost[] = [];
  /** The host the parts were started through, while they run. */
  private through: PartsHost | null = null;
  /** The parts running, by feature id, with their clocks and queues, and their settings for the person. */
  private readonly running = new Map<string, RunningPart>();
  /** Starting and closing, one at a time. */
  private turn: Promise<void> = Promise.resolve();
  /** The parts told as what is contributed to their points may have changed (0427 §5). */
  private readonly contributionsTold = new Set<() => void>();

  constructor(private readonly folder: string) {}

  /** Whether any host is joined. */
  get joined(): boolean {
    return this.hosts.length > 0;
  }

  /** The hosts that manage the person here now. */
  joinedHosts(): readonly PartsHost[] {
    return this.hosts;
  }

  /** A service a running part provides (0427 §5): the first of `from` (feature ids) whose part provides it. */
  service(name: string, from: readonly string[]): object | undefined {
    for (const id of from) {
      const s = (this.running.get(id)?.part.services as { [name: string]: object } | undefined)?.[name];
      if (s) return s;
    }
    return undefined;
  }

  /** What a running part contributes to points (0427 §5); none where it does not run. */
  contributesOf(id: string): readonly Contribution[] {
    return this.running.get(id)?.part.contributes ?? [];
  }

  /** Be told as what the parts contribute may have changed. Returns how to stop. */
  onContributions(fn: () => void): () => void {
    this.contributionsTold.add(fn);
    return () => void this.contributionsTold.delete(fn);
  }

  /** The parts started or closed: those listening told, and every host joined, for its workspace parts. */
  private changed(log: (m: string) => void): void {
    for (const fn of [...this.contributionsTold]) {
      try {
        fn();
      } catch (e) {
        log(`a part for you, on contributions: ${(e as Error).message}`);
      }
    }
    for (const h of this.hosts) h.features.personPartsChanged();
  }

  join(host: PartsHost): Promise<void> {
    this.hosts.push(host);
    return this.inTurn(async () => {
      if (!this.through && this.hosts.includes(host)) await this.start(host);
    });
  }

  leave(host: PartsHost): Promise<void> {
    this.hosts = this.hosts.filter((h) => h !== host);
    return this.inTurn(async () => {
      if (this.through !== host) return;
      await this.closeAll();
      const next = this.hosts[0];
      if (next) await this.start(next);
    });
  }

  /** A running part's route; undefined where there is none of that feature, method and path. */
  route(id: string, method: Method, path: string): FoundRoute | undefined {
    return findRoute(this.running.get(id)?.part.routes, method, path);
  }

  /** A running part's routes. */
  routes(id: string): readonly PartRoute[] | undefined {
    return this.running.get(id)?.part.routes;
  }

  /** The person's settings changed (here, or on another computer of theirs): each part whose settings did told. */
  settingsChanged(): Promise<void> {
    return this.inTurn(async () => {
      const through = this.through;
      if (!through) return;
      const yours = await through.options.yourSettings?.().catch(() => null) ?? null;
      for (const [id, { settings }] of this.running) {
        const next = settingsIn(yours, id);
        if (stable(next) === stable(settings.now)) continue;
        settings.now = next;
        // Each waited for no longer than the limit (1000 A8): one that never ends holds no one's turn.
        for (const fn of [...settings.told]) await waitedFor(() => fn(next), (why) => through.log(`${id}: told of its settings for you: ${why}`));
      }
    });
  }

  private inTurn(fn: () => Promise<void>): Promise<void> {
    this.turn = this.turn.then(fn, fn);
    return this.turn;
  }

  private async start(host: PartsHost): Promise<void> {
    this.through = host;
    // The person's settings, where the hub keeps them (0205), for each part's own (`settings`).
    const yours = await host.options.yourSettings?.().catch(() => null) ?? null;
    for (const f of host.features.loaded.values()) {
      // In use for the person: loaded, on for them (1000 R7), and the features it requires too (0427 §2: a provider off
      // while its broker is). A feature whose manifest does not name kuraa.host.person (0434 §5) has none: the host left
      // it out as it loaded it.
      if (f.person && host.features.onForPerson(f.id)) this.startOne(host, f, yours);
    }
    // Every part started: what each contributes and provides is there to be read (0427 §5).
    this.changed((m) => host.log(m));
    // Switched off while no host ran, or not all taken back then: after, keeping no one waiting for the start.
    this.takeBackSoon(host, [...host.features.loaded.keys()]);
  }

  /**
   * What the features now off for the person gave the device taken back (`offForPerson`, 1000 R7), in its turn: each
   * still off then, its part closed. Before one is started again, as that waits for its turn.
   */
  private takeBackSoon(host: PartsHost, ids: readonly string[]): void {
    const given = ids.filter((id) => host.features.loaded.get(id)?.offForPerson);
    if (!given.length) return;
    void this.inTurn(async () => {
      for (const id of given) {
        const f = host.features.loaded.get(id);
        if (this.through !== host || !f?.offForPerson || this.running.has(id) || host.features.onForPerson(id)) continue;
        const life = partLife(() => host.budget.budget(), (m) => host.log(`${id}: ${m}`));
        const { id: own, log, kept, service } = contextFor(host, this.folder, f, this, life, { now: {}, told: new Set() }, true);
        const ctx: PersonOffContext = { id: own, log, kept, service };
        // No longer than the limit, as a part's closing (1000 A8); what is left is asked again as the host next starts.
        await waitedFor(() => f.offForPerson!(ctx), (why) => host.log(`${id}: what it gave could not all be taken back, now it is off for you; tried again as Kuraa next starts: ${why}`));
        life.end();
      }
    });
  }

  /**
   * What the person switched for themselves changed (1000 R7), as the host the parts run through reads it: a part of one
   * now off for them closed, one now on started, as on a workspace's switch.
   */
  choicesChanged(host: PartsHost): Promise<void> {
    return this.inTurn(async () => {
      if (this.through !== host) return;
      let changed = false;
      const closed: string[] = [];
      let yours: { features?: { [id: string]: unknown } } | null | undefined;
      for (const f of host.features.loaded.values()) {
        if (!f.person) continue;
        const wanted = host.features.onForPerson(f.id);
        if (wanted === this.running.has(f.id)) continue;
        changed = true;
        if (!wanted) {
          await this.closeOne(f.id);
          closed.push(f.id);
        } else {
          yours ??= (await host.options.yourSettings?.().catch(() => null)) ?? null;
          this.startOne(host, f, yours);
        }
      }
      if (changed) this.changed((m) => host.log(m));
      this.takeBackSoon(host, closed);
    });
  }

  /** One feature's part started for the person, through a host. */
  private startOne(host: PartsHost, f: HostFeature, yours: { features?: { [id: string]: unknown } } | null): void {
    const life = partLife(() => host.budget.budget(), (m) => host.log(`${f.id}: ${m}`));
    const settings: PartSettings = { now: settingsIn(yours, f.id), told: new Set() };
    // Running from now, with no routes, services or contributions until its part is given: closed with the others
    // though it has not come yet, and then closed as it comes.
    const entry: RunningPart = { part: {}, life, settings };
    this.running.set(f.id, entry);
    let now = true;
    // Opened as every part is (part-lifetime.ts): one written `async` taken once it comes, said so, where before it
    // was a part with nothing in it; a throw, its opening failed.
    void openPart<PersonPart>(
      // In the major of `kuraa.host` its manifest names (0434 §4): the newest's context, translated where it is older.
      () => f.person!(givenAs(host.features.served, 'kuraa.host', host.features.pointsOf(f.id).requires['kuraa.host'], contextFor(host, this.folder, f, this, life, settings))),
      {
        maker: `${f.id}: person()`,
        log: (m) => host.log(m),
        wanted: () => this.running.get(f.id) === entry,
        take: (made) => {
          entry.part = this.taken(host, f, made ?? {});
          // Come later: what it contributes and provides is there to be read now.
          if (!now) this.changed((m) => host.log(m));
        },
        failed: (e) => {
          if (this.running.get(f.id) === entry) this.running.delete(f.id);
          life.end();
          host.log(`${f.id}: its part for you could not start: ${(e as Error).message}`);
        },
      },
    );
    now = false;
  }

  /** A part as made: its services only those named under its feature's id (0196 §5), as a workspace part's. */
  private taken(host: PartsHost, f: HostFeature, made: PersonPart): PersonPart {
    // Given as offers (0468) or by name; an offer of another major than its manifest provides, logged and left out;
    // any other logged and left out.
    const byName = made.services ? host.features.offered(f.id, made.services) : undefined;
    const stray = strayServices(f.id, byName);
    if (stray.length) host.log(`${f.id}: the services its part for you provides are objects, each by a name under its own id (${f.id}.…); not ${stray.map(([n]) => n).join(', ')}`);
    const part: PersonPart = byName ? { ...made, services: Object.fromEntries(Object.entries(byName).filter(([n]) => !stray.some(([s]) => s === n))) } : made;
    // A workspace part already open with a route of the same place (0417 §8): the person's is served, said so.
    for (const h of this.hosts) {
      const twice = overlapping(part.routes, h.features.routesOf(f.id));
      if (twice.length) h.log(`${f.id}: its workspace part has routes its person part has too; the person part's are served`);
    }
    return part;
  }

  private async closeAll(): Promise<void> {
    const log = (m: string) => this.through?.log(m);
    for (const id of [...this.running.keys()]) await this.closeOne(id);
    this.through = null;
    this.changed((m) => log(m));
  }

  /** One running part closed, and no longer listed. */
  private async closeOne(id: string): Promise<void> {
    const running = this.running.get(id);
    if (!running) return;
    this.running.delete(id);
    const { part, life } = running;
    life.closing();
    // Waited for no longer than the limit (part-lifetime.ts, 1000 A8): a part that never closes holds neither the
    // host's closing, before its rooms are saved, nor the turn every later join, leave and change of settings waits on.
    await closePart(part, (why) => this.through?.log(`${id}: its part for you did not close cleanly: ${why}`));
    // Closed: what it still has running refuses from now on (1000 K5), its listeners stopped.
    life.end();
  }
}

const people = new Map<string, PersonParts>();

/** The person parts of a host's person, by their person folder (personFolderOf: theirs, or their server device's, 0385). */
function partsOf(folder: string): PersonParts {
  let p = people.get(folder);
  if (!p) people.set(folder, (p = new PersonParts(folder)));
  return p;
}

/**
 * A host that keeps its person's things (it manages its person, or is a server device that keeps its person's devices: 0385)
 * joins its person's parts as it starts: they start with the first. Returns how it leaves, as it closes.
 */
export async function joinPersonParts(host: PartsHost): Promise<() => Promise<void>> {
  const folder = personFolderOf(host);
  if (folder === null) return async () => undefined;
  const parts = partsOf(folder);
  await parts.join(host);
  return async () => {
    await parts.leave(host);
    if (!parts.joined) people.delete(folder);
  };
}

/** A host's person's settings changed (0205: here, or on another computer of theirs): their parts told, each of its own. */
export function yourSettingsChanged(host: PartsHost): Promise<void> {
  const folder = personFolderOf(host);
  return (folder === null ? undefined : people.get(folder)?.settingsChanged()) ?? Promise.resolve();
}

/**
 * What a host's person switched for themselves changed (1000 R7), the host having read it: their parts started or closed
 * to match, where they run through that host.
 */
export function yourChoicesChanged(host: PartsHost): Promise<void> {
  const folder = personFolderOf(host);
  return (folder === null ? undefined : people.get(folder)?.choicesChanged(host)) ?? Promise.resolve();
}

/** A person part's route, for a host that keeps its person's things; undefined where none answers it. */
export function personRoute(host: PartsHost, id: string, method: Method, path: string): FoundRoute | undefined {
  const folder = personFolderOf(host);
  return folder === null ? undefined : people.get(folder)?.route(id, method, path);
}

/** A service a person part of a host's person provides (0427 §5), from the first of `from` whose part provides it. */
export function personServiceOf(host: PartsHost, name: string, from: readonly string[]): object | undefined {
  const folder = personFolderOf(host);
  return folder === null ? undefined : people.get(folder)?.service(name, from);
}

/** What a feature's person part for a host's person contributes to points (0427 §5), where it runs. */
export function personContributesOf(host: PartsHost, id: string): readonly Contribution[] {
  const folder = personFolderOf(host);
  return (folder === null ? undefined : people.get(folder)?.contributesOf(id)) ?? [];
}

/** A feature's person part's routes for a host's person, where it runs. */
export function personRoutesOf(host: PartsHost, id: string): readonly PartRoute[] | undefined {
  const folder = personFolderOf(host);
  return folder === null ? undefined : people.get(folder)?.routes(id);
}
