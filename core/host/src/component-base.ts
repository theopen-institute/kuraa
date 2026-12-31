// What a component's parts are given alike (0613 2G): a workspace part's context (workspace-context.ts) and a person
// part's (person-parts.ts) are each this base, extended by what is theirs alone (a workspace's files and rooms; the
// person's settings and their server device's folder). Said once, so the two no longer drift: how a service is looked up and in
// which major (0403, 0434 §4), what its own points are contributed (0146, 0427 §5), its downloads and credentials where
// its manifest names their points (0434 §5), the network as its manifest says (0417 §9), notices only where it may
// (0391), and the device's budget and memory (0389, 0401), clocks and queues.
import { contributionsAsNewest, contributionsTo, givenAs, servedHere, serviceMajorProblem, serviceName, versionParts, type Budget, type NotificationGiven, type PointVersion, type ServicePoint } from '@kuraa-writer/feature-kit';
import type { BaseContext, Contribution, Download, Extending, GivenCredential, GivenDownload, HostFeature, MemoryLevel, PersonContext } from '@kuraa-writer/host-kit';
import { NotAllowed } from './base/errors.js';
import type { HostFeatures } from './features.js';
import { checkedFetch, hostOfKept } from './network.js';
import { saidOnce } from './notificationList.js';
import type { PartLife } from './part-lifetime.js';

/** The points that left `kuraa.host` at 6.0 (0434 §5), each given only to a feature whose manifest names it. */
export const KURAA_HOST_PERSON = 'kuraa.host.person';
export const KURAA_HOST_CREDENTIALS = 'kuraa.host.credentials';
export const KURAA_HOST_DOWNLOADS = 'kuraa.host.downloads';

/** What both contexts have alike: a workspace part's and a person part's. */
export type ComponentBase = Omit<BaseContext, 'cacheDir' | 'kept' | 'tell'> & Pick<PersonContext, 'contributions' | 'onContributions'>;

/** What the base is given by the host its part runs on: the workspace's (HostFeatures), or the person's (person-parts.ts). */
export interface ComponentPort {
  /** The features loaded, their manifests' points and what they may. */
  readonly features: HostFeatures;
  log(message: string): void;
  budget(): Budget;
  onBudget(fn: (b: Budget) => void): () => void;
  onMemoryLow(fn: (level: MemoryLevel) => void): () => void;
  /**
   * The device's list of notifications (1113), the manifest's "may" and the kind checked already: a feature's, of the
   * workspace its part is for or of none. `over`: its part closed, the conditions it raised there no longer true.
   */
  notifications: {
    raise(feature: string, given: NotificationGiven): void;
    withdraw(feature: string, key: string): void;
    over(feature: string): void;
    /** Told as the person presses a button of one the feature raised here. Returns how to stop. */
    onAction(feature: string, fn: (key: string, action: string) => void | Promise<void>): () => void;
  };
  /** One of the core's services by its point: the service, null where it has none here now, undefined where the core has none of that point. */
  coreService(point: string): object | null | undefined;
  /** A service a part provides, from the first of `providers` (feature ids) whose part does; undefined where none does. */
  partService(point: string, providers: readonly string[]): object | undefined;
  /** Whether a feature's contributions are read here: on for the workspace, or for the person. */
  inUse(id: string): boolean;
  /** What a feature's parts other than its host half contribute here (0427 §5: its person part's). */
  partContributes(id: string): readonly Contribution[];
  /** A contribution made from its component's own context (contributeOpened); passed over where unsaid. */
  opened?(from: string, make: (ctx: never) => unknown): unknown;
  /** Told as what is contributed to a feature's points may have changed. Returns how to stop. */
  onContributions(feature: string, fn: () => void): () => void;
  /** A feature's credential as kept here for the person; null where none is, or none is kept here. */
  credential(feature: string, name: string): Promise<GivenCredential | null>;
  /** Told when one of a feature's credentials changes here. Returns how to stop. */
  onCredentialsChange(feature: string, fn: () => void): () => void;
  /** One of a feature's downloads as its part has it (downloads.ts, givenDownload): as it stands on the device. */
  download(f: { id: string; downloads?: Download[] }, id: string): GivenDownload;
}

/**
 * The members a workspace part's context and a person part's share, for feature `f` (as loaded), in its part's `life`
 * (part-lifetime.ts): once the part has closed (1000 K5), what would change something or reach beyond it refuses, as
 * its queues do, and what it listens to is its own, stopped as it closes (the budget, the memory, a core service's).
 */
export function componentBase(f: HostFeature, port: ComponentPort, life: PartLife): ComponentBase {
  const { features } = port;
  const { sched, kept } = life;
  const checked = checkedFetch(features.networkRule(f.id, async () => {
    const out: string[] = [];
    for (const c of f.credentials ?? []) {
      if (!c.user?.address) continue;
      const host = hostOfKept((await port.credential(f.id, c.name).catch(() => null))?.account.address);
      if (host) out.push(host);
    }
    return out;
  }));
  /** Whether the feature may say something of this kind: its manifest's "may", and a kind it declares. */
  const maySay = (kind: unknown): void => {
    if (!features.pointsOf(f.id).may.includes('notify')) throw new NotAllowed(`The feature ${f.id} tells the person something without its manifest saying it may ("may": ["notify"]).`);
    // Of a kind its manifest declares (1113 §4), so that the person has a switch for it: never the core's, nor another's.
    if (!features.saysNoticeKind(f.id, kind)) throw new NotAllowed(`The feature ${f.id} says a notice of a kind its manifest does not declare (${JSON.stringify(kind ?? null)}; "notices": { "kinds": [{ "id": "${f.id}", "label": "…" }] }).`);
  };
  /** How to stop saying the conditions it raised are true, once it has raised any: as it closes. */
  let raises: (() => void) | null = null;
  return {
    id: f.id,
    log: (m) => port.log(`${f.id}: ${m}`),
    // Services (0196 §5, step 10): only those its manifest names (0403), each a point: the core's (`kuraa.runs`), else a
    // feature's whose part provides it, its manifest at a version serving the one named (`library.references`). By its
    // point's token (0468) or, as before it, by name (the core's by its short name: `rendered`).
    service: (<T extends object>(token: string | ServicePoint<T>): T | null => {
      life.live();
      const name = serviceName(token);
      const point = name.includes('.') ? name : `kuraa.${name}`;
      const p = features.pointsOf(f.id);
      const asked = p.requires[point] ?? p.uses[point] ?? p.provides[point];
      if (asked === undefined) throw new Error(`The feature ${f.id} uses the service ${name} without its manifest saying so ("uses": { "${point}": "1.0" }).`);
      const wrongMajor = serviceMajorProblem(token, asked);
      if (wrongMajor) throw new Error(`The feature ${f.id}: ${wrongMajor}.`);
      // The core's in the major its manifest names (0434 §4): the newest's, translated where that is older; as this part
      // is given it, what it listens to its own (1000 K5). None in a major this host does not serve, a newer one (1000
      // K6): not the older object typed as the newer.
      const core = port.coreService(point);
      if (core !== undefined) return core === null || !servedHere(features.served, point, asked, { newerMinor: true }) ? null : life.view(givenAs<T>(features.served, point, asked, core));
      return (port.partService(point, features.providersOf(point, asked)) as T | undefined) ?? null;
    }) as BaseContext['service'],
    // Its own points' contributions, from the features in use (0146), each guarded: their host halves' and their other
    // parts' (0427 §5). Only where its manifest provides the point, its major the token's, and from those whose
    // manifests name it (0403) at a version it serves (1000 K6).
    contributions: (point) => {
      const provided = features.pointsOf(f.id).provides[point.id];
      if (provided === undefined || versionParts(provided as PointVersion).major !== point.version) {
        throw new Error(`The feature ${f.id} asks for the contributions to ${point.id} ${point.version}.0, which its manifest does not provide ("provides": { "${point.id}": "${point.version}.0" }).`);
      }
      const own = { offered: { [point.id]: provided as PointVersion }, served: {}, translations: [] };
      const inUse: Extending[] = [...features.loaded.values()]
        .filter((x) => port.inUse(x.id) && features.names(x.id, point.id) && servedHere(own, point.id, features.askedOf(x.id, point.id)) !== null)
        .map((x) => ({ id: x.id, contributes: contributionsAsNewest(features.served, [...(x.contributes ?? []), ...port.partContributes(x.id)]) }));
      const failed = (from: string, e: unknown) => port.log(`${from}: its contribution to ${point.id} failed (${e instanceof Error ? e.message : String(e)}); taken as saying nothing`);
      return contributionsTo({ id: f.id, provides: [point] }, point, inUse, failed, port.opened ? (from, make) => port.opened!(from, make) : undefined);
    },
    onContributions: (fn) => kept(port.onContributions(f.id, fn)),
    // Its downloads and credentials, where its manifest names their points (0434 §5).
    download: (id) => {
      life.live();
      features.refuseUnnamed(f.id, KURAA_HOST_DOWNLOADS, `asks for its download "${id}"`);
      return port.download(f, id);
    },
    // Its credentials (0417's credentials step), the person's, kept where this host keeps them; told as they change.
    credential: async (name) => {
      life.live();
      features.refuseUnnamed(f.id, KURAA_HOST_CREDENTIALS, `asks for its credential "${name}"`);
      if (!(f.credentials ?? []).some((c) => c.name === name)) throw new Error(`The feature ${f.id} asks for a credential "${name}" it does not declare (credentials: [{ name: "${name}", … }]).`);
      return (await port.credential(f.id, name)) ?? null;
    },
    onCredentialsChange: (fn) => {
      features.refuseUnnamed(f.id, KURAA_HOST_CREDENTIALS, 'listens for its credentials');
      return kept(port.onCredentialsChange(f.id, fn));
    },
    // The network, to the hosts its manifest and credentials declare, where it says it may (0417 §9); and to the host of
    // each address kept with one of its credentials that takes one (0873: a site of the person's own).
    fetch: async (input, init) => {
      life.live();
      return checked(input, init);
    },
    // Only where its manifest says it may (0417 §9), refused as every other "may" is.
    notice: (n) => {
      life.live();
      maySay((n as { kind?: unknown } | null)?.kind);
      // Said once through the device's list (1113 §2: a passing notification), as everything said is.
      const given = saidOnce(n);
      if (given) port.notifications.raise(f.id, given);
    },
    notifications: {
      raise: (given) => {
        life.live();
        maySay((given as { kind?: unknown } | null)?.kind);
        // A condition is true while its part says so (1113 §2): over as it closes, a component turned off saying nothing more.
        if (!raises) raises = kept(() => port.notifications.over(f.id));
        port.notifications.raise(f.id, given);
      },
      withdraw: (key) => {
        life.live();
        port.notifications.withdraw(f.id, key);
      },
      // Its own, stopped as it closes (1000 K5).
      onAction: (fn) => {
        life.live();
        return kept(port.notifications.onAction(f.id, fn));
      },
    },
    budget: () => port.budget(),
    // Its own (1000 K5), stopped as it closes: a component turned off in a workspace that stays open is told no more.
    onBudget: (fn) => kept(port.onBudget(fn)),
    onMemoryLow: (fn) => kept(port.onMemoryLow(fn)),
    every: (o) => sched.every(o),
    serial: () => sched.serial(),
  };
}
