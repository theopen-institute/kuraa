// What kind of hub this is (hub.ts; 0831 R6), said once from its options, which are one kind's (HubOptions): a
// computer's, a server's (0099: it holds what is shared with it, has no person and serves no app) or a server device's
// (0384: a server made someone's device); then, each by what it is asked for, whether it is its owner's (0047: the hub
// listening on this computer alone), one folder's, and what follows from those for its workspaces' hosts and its own
// work. The hub's modules ask it rather than the options.
import { isLoopback } from './origins.js';
import type { HubOptions } from './hub-types.js';

/**
 * A hub's kind, by its options: a computer's (AppHubOptions: the device's app's, the command line's, `pnpm dev`'s), a
 * server's (ServerHubOptions: `server`) or a server device's (ServerDeviceHubOptions: `owner: false`).
 */
export type HubKind = 'app' | 'server' | 'serverDevice';

/** The kind of hub its options are for. */
export function hubKind(o: HubOptions): HubKind {
  return o.server ? 'server' : o.owner === false ? 'serverDevice' : 'app';
}

export interface HubProfile {
  /** Its kind, as its options say (hubKind). */
  readonly kind: HubKind;
  /** A server's hub (0099, HubOptions.server): no person, no app, its workspaces opened by its part. */
  readonly isServer: boolean;
  /**
   * A server device's (0384) keeping its person's settings (`you.serverDevice`): a server made someone's device, your
   * settings alone kept for its person, its person's pages answered. One without them (a test's) answers as no server device.
   */
  readonly isServerDevice: boolean;
  /** Whoever has the access code is its owner (0047): while it listens on this computer alone, and is not a server device's. */
  readonly owner: boolean;
  /** One folder's (--dir): nothing added, no list kept. */
  readonly oneFolder: boolean;
  /** Its owner's identity, settings and features managed here, in every workspace's host (the owner's, not a server's). */
  readonly managesPerson: boolean;
  /** Its workspaces' folders watched for edits made beside Kuraa (0099: nothing edits a server's). */
  readonly watchesFiles: boolean;
  /** What is read from disk answered while a workspace opens (hub-pass's EARLY): not a server's, whose answers wait for its policy. */
  readonly answersEarly: boolean;
  /** No app served, no access code told its workspaces' hosts, no WebSocket handed on: a server's (0099). */
  readonly headless: boolean;
  /** Workspaces made here, or copied from a repository (0099, 0170: not a server's, nor a server device's). */
  readonly mayCreate: boolean;
  /** A workspace it makes keeps its git folder beside its folder (0700), where it makes them and is so set. */
  readonly keepsHistoryApart: boolean;
  /** The device's own services through its app (0391: key store, search, models, notices, waking): never a server's. */
  readonly usesDeviceServices: boolean;
  /** Your servers asked what they keep and give of yours (0697, 0698, 0830). */
  readonly asksYourServers: boolean;
  /** Its devices waited at its workspaces' meeting places (0828: hub-meeting.ts); a server answers at its own meeting point. */
  readonly waitsAtMeetingPlaces: boolean;
  /** A person of its own, whose identity its workspaces act as (a server has none, 0099). */
  readonly hasPerson: boolean;
}

/** The kind of hub its options make, and what it does by it. */
export function hubProfile(o: HubOptions): HubProfile {
  const kind = hubKind(o);
  const isServer = kind === 'server';
  // Whoever has the access code, while it listens on this computer alone (0047); a server device's has no owner (0170).
  const owner = kind !== 'serverDevice' && isLoopback(o.host ?? '127.0.0.1');
  // A computer makes workspaces; a server never (0099); a server device not where it is so given (0170: its process's).
  const mayCreate = kind === 'app' || (kind === 'serverDevice' && o.create !== false);
  return {
    kind,
    isServer,
    isServerDevice: !!o.you?.serverDevice,
    owner,
    oneFolder: !!o.folder,
    managesPerson: kind === 'app' && owner,
    watchesFiles: !isServer,
    answersEarly: !isServer,
    headless: isServer,
    mayCreate,
    keepsHistoryApart: mayCreate && o.historyApart !== false,
    usesDeviceServices: !isServer,
    asksYourServers: !isServer,
    waitsAtMeetingPlaces: !isServer,
    hasPerson: !isServer,
  };
}
