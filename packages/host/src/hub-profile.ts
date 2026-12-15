// What kind of hub this is (hub.ts; 0831 R6), said once from its options, each by what it is asked for: a server's
// (0099: it holds what is shared with it, has no person and serves no app), a server device's (0384: a server made
// someone's device), the owner's (0047: the hub listening on this computer alone), one folder's, and what follows from
// those for its workspaces' hosts and its own work. The hub's modules ask it rather than the options.
import { isLoopback } from './origins.js';
import type { HubOptions } from './hub-types.js';

export interface HubProfile {
  /** A server's hub (0099, HubOptions.server): no person, no app, its workspaces opened by its part. */
  readonly isServer: boolean;
  /** A server device's (0384): a server made someone's device, your settings alone kept for its person. */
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

/** The kind of hub its options make. */
export function hubProfile(o: HubOptions): HubProfile {
  const isServer = !!o.server;
  const owner = o.owner !== false && isLoopback(o.host ?? '127.0.0.1');
  const mayCreate = !isServer && o.create !== false;
  return {
    isServer,
    isServerDevice: !!o.you?.serverDevice,
    owner,
    oneFolder: !!o.folder,
    managesPerson: owner && !isServer,
    watchesFiles: !isServer,
    answersEarly: !isServer,
    headless: isServer,
    mayCreate,
    keepsHistoryApart: o.historyApart !== false && mayCreate,
    usesDeviceServices: !isServer,
    asksYourServers: !isServer,
    waitsAtMeetingPlaces: !isServer,
    hasPerson: !isServer,
  };
}
