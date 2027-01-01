// A server's own routes (0831 R10e, done with L8's leftover; 0112, 0121, 0442, 0451, 0456): what it holds and how it
// stands, its key given up, its pairing words, and its owner and admins. The server answers them (core/server's
// hub-server.ts and paired.ts), its command line asks them (`kuraa server …`, its index.ts), under its API with its
// access code; the page never does.
import { BYTES, coreRoute, wire } from './route.js';
import type { ServerPerson } from './hub-servers.js';

/** A workspace the server holds, and whether the workspace has taken it in yet (its join reached the policy there). */
export interface HeldWorkspace {
  id: string;
  name: string;
  /** The workspace's own id, the same on every device that holds it (0394), where it is known here. */
  workspace?: string;
  /** Someone's settings (0830), carried sealed: whose, by name (1150). */
  settingsOf?: string;
  path: string;
  in: boolean;
  /** Out (0112): taken out by its owner, or its key blocked; its copy here goes within the minute. */
  out?: 'removed' | 'blocked' | 'retired';
  opening?: boolean;
  error?: string;
}

/** How one workspace the server holds stands (0112): its members online and in all, its latest work, its size. */
export interface HeldWorkspaceStatus {
  id: string;
  name: string;
  /** The workspace's own id (0394), by which its owner's app names it as it does: a sealed one's name is unread here. */
  workspace?: string;
  /** Someone's settings (0830), carried sealed: whose, by name (1150). */
  settingsOf?: string;
  in: boolean;
  out?: string;
  opening?: boolean;
  error?: string;
  online: number;
  devices: number;
  lastBrought: number | null;
  bytes: number | null;
}

/** Where the server's key was given up (0112): whether its drop counted there, and how many members heard it. */
export interface KeyRetired {
  id: string;
  name: string;
  dropped: boolean;
  heardBy: number;
  error?: string;
}

/** The server's owner and admins (0451), as listed to its shell. */
export interface HeldPeople {
  owner: ServerPerson | null;
  admins: ServerPerson[];
}

/** A pairing offer's id, at least 8 and at most 64 of base64url's letters. */
const OFFER = { id: '[A-Za-z0-9_-]{8,64}' } as const;
/** Someone's id, or a part of it (at least 8 hex digits), as the shell names them. */
const PERSON = { id: '[0-9a-fA-F]{8,64}' } as const;

export const SERVER_OWN = {
  /** What it holds: each workspace, and whether it has taken the server in. */
  held: coreRoute({ method: 'GET', path: '/hub/api/server', reply: wire<{ workspaces: HeldWorkspace[] }>() }),
  /** Its key given up (kuraa server new-key, 0112): blocked by itself in every workspace it is in, so no owner need. */
  retireKey: coreRoute({ method: 'POST', path: '/hub/api/server/retire-key', body: wire<Record<string, never>>(), reply: wire<{ workspaces: KeyRetired[] }>() }),
  /** How it stands (kuraa server status, 0112): since when it runs, the git it runs (0151), and each workspace. */
  status: coreRoute({ method: 'GET', path: '/hub/api/server/status', reply: wire<{ started: number; git: string | null; workspaces: HeldWorkspaceStatus[]; setAside?: string[] }>() }),
  /** The same, as metrics a monitor reads (0121: Prometheus's text format), with the access code as a bearer token. */
  metrics: coreRoute({ method: 'GET', path: '/hub/api/server/metrics', reply: BYTES }),
  /** Words making whoever takes them the owner where there is none, else an admin (0456); with role owner, the owner (201). */
  pair: coreRoute({ method: 'POST', path: '/hub/api/server/pair', body: wire<{ role?: 'owner' }>(), reply: wire<{ id: string; code: string; expires: number }>() }),
  /** An offer's state: `taken` once its words are, its state other than waiting once it ends. */
  offer: coreRoute({ method: 'GET', path: '/hub/api/server/pair/:id', params: OFFER, reply: wire<{ state: string; taken?: true }>() }),
  /** An offer called off. */
  cancelOffer: coreRoute({ method: 'DELETE', path: '/hub/api/server/pair/:id', params: OFFER, reply: wire<{ ok: true }>() }),
  /** Its owner and admins (0451). */
  people: coreRoute({ method: 'GET', path: '/hub/api/server/people', reply: wire<HeldPeople>() }),
  /** An admin made the owner (0451); the owner before stays an admin. Their full id. */
  makeOwner: coreRoute({ method: 'POST', path: '/hub/api/server/people/:id/owner', params: PERSON, body: wire<Record<string, never>>(), reply: wire<{ ok: true; id: string }>() }),
  /** Someone with a role taken off (0451): an admin, or the owner. Whether they were, and their full id. */
  remove: coreRoute({ method: 'DELETE', path: '/hub/api/server/people/:id', params: PERSON, reply: wire<{ ok: boolean; id: string }>() }),
} as const;
