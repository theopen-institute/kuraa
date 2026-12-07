// Features' person parts (0298, step 1): what a feature does for the person, not for a workspace (HostFeature.person),
// started once for them while a host that manages its person runs, whichever workspaces are open. One set for each
// person (by their settings' folder, as their keys and pairings are), so that two people in one process never share
// one. A host that manages its person joins as it starts and leaves as it closes: the parts are started through the
// first to join, reaching the person's formats through it, and started again through another when that one leaves
// while others run; closed with the last. Their routes are served on every host that joined. A seat that keeps its
// person's credentials (0385) is such a host too, its person folder its own: there the parts are given them.
//
// A part may provide services and contribute to points (0427 §5: a broker's service, a provider's contribution to its
// point), as a workspace part does: a service is asked for as it is used, from any part of a feature naming it (the
// workspace parts of every host joined, and the person parts), and what they contribute is read by the person parts and
// workspace parts of the features providing the point. Each is told (`onContributions`) once every part has started,
// and again as they close.
import { join } from 'node:path';
import { contributionsAsNewest, contributionsTo, givenAs, serviceMajorProblem, serviceName, versionParts, type ServicePoint, type FeatureSettings, type Method, type PointVersion } from '@kuraa-writer/feature-kit';
import type { Contribution, Extending, HostFeature, PartRoute, PersonContext, PersonPart } from '@kuraa-writer/host-kit';
import { findRoute, overlapping, type FoundRoute } from './feature-routes.js';
import { shownTypeFor } from '@kuraa-writer/kernel';
import { DOCUMENT_TYPES_SERVICE } from '@kuraa-writer/host-kit';
import type { Host } from './host.js';
import { formatsService } from './formats-service.js';
import { keptFile, personFolderOf } from './kept-files.js';
import { KURAA_HOST_CREDENTIALS, KURAA_HOST_DOWNLOADS, keptAs, strayServices } from './features.js';
import { givenDownload } from './render-downloads.js';
import { featureCacheDir } from './computer-cache.js';
import { moveDevicesOnce } from './devices-moved.js';
import { moveReferencesOnce } from './references-moved.js';
import { moveVoicesOnce } from './voices-moved.js';
import { partScheduler, type PartScheduler } from './scheduler.js';
import { featureCredential, featureFolder, onCredentialChanged } from './credentialed.js';
import { checkedFetch } from './network.js';
import { stable } from './featureFiles.js';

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

/** The core's services a person part may use, by name: the person's own, made through a host. */
const SERVICES: Record<string, (host: Host) => object> = {
  [DOCUMENT_TYPES_SERVICE.id]: formatsService,
};

/**
 * What a person part is given, through one host; `parts`, the person's (every host that manages them here now, the other
 * parts' services and contributions). A core service only where the host gives it, and in a seat its own cache, in its
 * folder.
 */
function contextFor(host: Host, folder: string, f: HostFeature, parts: PersonParts, sched: PartScheduler, stops: (() => void)[], settings: PartSettings): PersonContext {
  const seat = !host.options.managePerson;
  const failed = (from: string, e: unknown) => host.log(`${from}: its contribution for you failed (${e instanceof Error ? e.message : String(e)}); taken as saying nothing`);
  return {
    id: f.id,
    // Its settings for the person (0205, part 4), read as the part starts and told as they change (yourSettingsChanged).
    settings: () => settings.now,
    onSettings: (fn) => {
      settings.told.add(fn);
      const stop = () => void settings.told.delete(fn);
      stops.push(stop);
      return stop;
    },
    // By its point's token (0468) or, as before it, by name (the core's by its short name: `document-types`).
    service: (<T extends object>(token: string | ServicePoint<T>): T | null => {
      const name = serviceName(token);
      // Only those its manifest names (0403), each a point: the core's (`kuraa.document-types`), else a feature's whose
      // person part provides it (0427 §5: `references.libraries`), its own among them; never a workspace's.
      const p = host.features.pointsOf(f.id);
      const point = name.includes('.') ? name : `kuraa.${name}`;
      const asked = p.requires[point] ?? p.uses[point] ?? p.provides[point];
      if (asked === undefined) throw new Error(`The feature ${f.id} uses the service ${name} without its manifest saying so ("uses": { "${point}": "1.0" }).`);
      const wrongMajor = serviceMajorProblem(token, asked);
      if (wrongMajor) throw new Error(`The feature ${f.id}: ${wrongMajor}.`);
      const make = SERVICES[point];
      if (make || host.coreServices.has(point)) {
        // In the major its manifest names (0434 §4): the newest's, translated where that is older.
        return make && host.coreServices.get(point)?.() ? givenAs<T>(host.features.served, point, asked, make(host)) : null;
      }
      return (parts.service(point, host.features.providersOf(point, asked)) as T | undefined) ?? null;
    }) as PersonContext['service'],
    // What the features in use for the person contribute to its own points (0427 §5): their own and their person parts'.
    contributions: (point) => {
      const own = host.features.pointsOf(f.id).provides[point.id];
      if (own === undefined || versionParts(own as PointVersion).major !== point.version) {
        throw new Error(`The feature ${f.id} asks for the contributions to ${point.id} ${point.version}.0, which its manifest does not provide ("provides": { "${point.id}": "${point.version}.0" }).`);
      }
      const inUse: Extending[] = [...host.features.loaded.values()]
        .filter((x) => host.features.onForPerson(x.id) && host.features.names(x.id, point.id))
        .map((x) => ({ id: x.id, contributes: contributionsAsNewest(host.features.served, [...(x.contributes ?? []), ...parts.contributesOf(x.id)]) }));
      return contributionsTo({ id: f.id, provides: [point] }, point, inUse, failed);
    },
    onContributions: (fn) => {
      const stop = parts.onContributions(fn);
      stops.push(stop);
      return stop;
    },
    // Its downloads and credentials, where its manifest names their points (0434 §5), as a workspace part's.
    download: (id) => {
      host.features.refuseUnnamed(f.id, KURAA_HOST_DOWNLOADS, `asks for its download "${id}"`);
      return givenDownload(f, id, (m) => host.log(m));
    },
    shownType: (name) => shownTypeFor(host.shown, name),
    log: (m) => host.log(`${f.id}: ${m}`),
    cacheDir: () => (seat ? join(folder, 'cache', 'features', f.id) : featureCacheDir(f.id)),
    kept: (name) => keptAs(keptFile(folder, join('features', f.id), 'what a feature keeps', name, null)),
    // Of no workspace: a click opens Kuraa where the host it is said through has it. Only where its manifest says it
    // may (0417 §9).
    notice: ({ path: _path, ...n }) => {
      if (!host.features.pointsOf(f.id).may.includes('notify')) throw new Error(`The feature ${f.id} tells the person something without its manifest saying it may ("may": ["notify"]).`);
      host.notice(n);
    },
    budget: () => host.budget.budget(),
    onBudget: (fn) => host.onBudget(fn),
    onMemoryLow: (fn) => host.onMemoryLow(fn),
    every: (o) => sched.every(o),
    serial: () => sched.serial(),
    // Its credentials (0417's credentials step), as the person entered them, where the host keeps them; told as they change.
    credential: async (name) => {
      host.features.refuseUnnamed(f.id, KURAA_HOST_CREDENTIALS, `asks for its credential "${name}"`);
      return featureCredential(host, f.id, name);
    },
    onCredentialsChange: (fn) => {
      host.features.refuseUnnamed(f.id, KURAA_HOST_CREDENTIALS, 'listens for its credentials');
      const stop = onCredentialChanged((name) => {
        if (name.startsWith(`${featureFolder(f.id)}/`)) fn();
      });
      stops.push(stop);
      return stop;
    },
    fetch: checkedFetch(host.features.networkRule(f.id)),
    tell: (message) => {
      for (const h of parts.joinedHosts()) h.changes?.feature(f.id, message);
    },
  };
}

class PersonParts {
  /** The hosts that manage the person here, in the order they joined. */
  private hosts: Host[] = [];
  /** The host the parts were started through, while they run. */
  private through: Host | null = null;
  /** The parts running, by feature id, with their clocks and queues, and their settings for the person. */
  private readonly running = new Map<string, { part: PersonPart; sched: PartScheduler; stops: (() => void)[]; settings: PartSettings }>();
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
  joinedHosts(): readonly Host[] {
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

  join(host: Host): Promise<void> {
    this.hosts.push(host);
    return this.inTurn(async () => {
      if (!this.through && this.hosts.includes(host)) await this.start(host);
    });
  }

  leave(host: Host): Promise<void> {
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
        for (const fn of [...settings.told]) {
          try {
            await fn(next);
          } catch (e) {
            through.log(`${id}: told of its settings for you: ${(e as Error).message}`);
          }
        }
      }
    });
  }

  private inTurn(fn: () => Promise<void>): Promise<void> {
    this.turn = this.turn.then(fn, fn);
    return this.turn;
  }

  private async start(host: Host): Promise<void> {
    this.through = host;
    // Devices, the core's before 0427 §4: a tablet's pairing moved to its provider's credential, what was kept with it to
    // Devices' own files and the provider's cache; in a seat too, in its folder.
    await moveDevicesOnce(host, this.folder);
    // Reference libraries and voices, the core's before 0427: their keys and what was kept with them moved to the features'.
    if (host.options.managePerson) {
      await moveReferencesOnce(host, this.folder);
      await moveVoicesOnce(host, this.folder);
    }
    // The person's settings, where the hub keeps them (0205), for each part's own (`settings`).
    const yours = await host.options.yourSettings?.().catch(() => null) ?? null;
    for (const f of host.features.loaded.values()) {
      // In use for the person: loaded, and the features it requires too (0427 §2: a provider off while its broker is). A
      // feature whose manifest does not name kuraa.host.person (0434 §5) has none: the host left it out as it loaded it.
      if (!f.person || !host.features.onForPerson(f.id)) continue;
      const sched = partScheduler(() => host.budget.budget(), (m) => host.log(`${f.id}: ${m}`));
      const stops: (() => void)[] = [];
      const settings: PartSettings = { now: settingsIn(yours, f.id), told: new Set() };
      try {
        // In the major of `kuraa.host` its manifest names (0434 §4): the newest's context, translated where it is older.
        const made = f.person(givenAs(host.features.served, 'kuraa.host', host.features.pointsOf(f.id).requires['kuraa.host'], contextFor(host, this.folder, f, this, sched, stops, settings))) ?? {};
        // Its services only those named under its feature's id (0196 §5), as a workspace part's; any other logged and left out.
        // Given as offers (0468) or by name; an offer of another major than its manifest provides, logged and left out.
        const byName = made.services ? host.features.offered(f.id, made.services) : undefined;
        const stray = strayServices(f.id, byName);
        if (stray.length) host.log(`${f.id}: the services its part for you provides are objects, each by a name under its own id (${f.id}.…); not ${stray.map(([n]) => n).join(', ')}`);
        const part: PersonPart = byName ? { ...made, services: Object.fromEntries(Object.entries(byName).filter(([n]) => !stray.some(([s]) => s === n))) } : made;
        this.running.set(f.id, { part, sched, stops, settings });
        // A workspace part already open with a route of the same place (0417 §8): the person's is served, said so.
        for (const h of this.hosts) {
          const twice = overlapping(part.routes, h.features.routesOf(f.id));
          if (twice.length) h.log(`${f.id}: its workspace part has routes its person part has too; the person part's are served`);
        }
      } catch (e) {
        sched.end();
        for (const stop of stops.splice(0)) stop();
        host.log(`${f.id}: its part for you could not start: ${(e as Error).message}`);
      }
    }
    // Every part started: what each contributes and provides is there to be read (0427 §5).
    this.changed((m) => host.log(m));
  }

  private async closeAll(): Promise<void> {
    const log = (m: string) => this.through?.log(m);
    for (const [id, { part, sched, stops }] of this.running) {
      sched.stopRounds();
      try {
        await part.close?.();
      } catch (e) {
        log(`${id}: its part for you did not close cleanly: ${(e as Error).message}`);
      } finally {
        sched.end();
        for (const stop of stops.splice(0)) stop();
      }
    }
    this.running.clear();
    this.through = null;
    this.changed((m) => log(m));
  }
}

const people = new Map<string, PersonParts>();

/** The person parts of a host's person, by their person folder (personFolderOf: theirs, or their seat's, 0385). */
function partsOf(folder: string): PersonParts {
  let p = people.get(folder);
  if (!p) people.set(folder, (p = new PersonParts(folder)));
  return p;
}

/**
 * A host that keeps its person's things (it manages its person, or is a seat that keeps its person's devices: 0385)
 * joins its person's parts as it starts: they start with the first. Returns how it leaves, as it closes.
 */
export async function joinPersonParts(host: Host): Promise<() => Promise<void>> {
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
export function yourSettingsChanged(host: Host): Promise<void> {
  const folder = personFolderOf(host);
  return (folder === null ? undefined : people.get(folder)?.settingsChanged()) ?? Promise.resolve();
}

/** A person part's route, for a host that keeps its person's things; undefined where none answers it. */
export function personRoute(host: Host, id: string, method: Method, path: string): FoundRoute | undefined {
  const folder = personFolderOf(host);
  return folder === null ? undefined : people.get(folder)?.route(id, method, path);
}

/** A service a person part of a host's person provides (0427 §5), from the first of `from` whose part provides it. */
export function personServiceOf(host: Host, name: string, from: readonly string[]): object | undefined {
  const folder = personFolderOf(host);
  return folder === null ? undefined : people.get(folder)?.service(name, from);
}

/** What a feature's person part for a host's person contributes to points (0427 §5), where it runs. */
export function personContributesOf(host: Host, id: string): readonly Contribution[] {
  const folder = personFolderOf(host);
  return (folder === null ? undefined : people.get(folder)?.contributesOf(id)) ?? [];
}

/** A feature's person part's routes for a host's person, where it runs. */
export function personRoutesOf(host: Host, id: string): readonly PartRoute[] | undefined {
  const folder = personFolderOf(host);
  return folder === null ? undefined : people.get(folder)?.routes(id);
}
