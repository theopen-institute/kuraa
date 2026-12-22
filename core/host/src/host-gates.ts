// What a workspace's host's routes are behind (1000 R2), beyond the access code every one asks, as the hub's are
// (hub-routes.ts): each named in its route's declaration, and checked by the table (dispatch) before the route runs and
// before anything it is sent is read, so a route never relies on a line inside its handler to refuse. What depends on
// what is sent (a credential kept here or not, a tool that is a download, a pairing code's kind) can only be known by
// reading it, and stays its handler's; the host's own methods keep their checks, for the callers that are not routes
// (peersForInvites).
import type { Peers } from './peers/index.js';
import { HttpError } from './base/errors.js';
import type { HostPorts } from './host-ports.js';
import { personGate, type PersonGate } from './person-acts.js';

/**
 * What a host's route is behind, beyond the access code:
 * - `person`: your identity, where the host manages its person (managePerson: person-acts.ts), else 404;
 * - `running`: running code on here, else 403;
 * - `invites`: invitations and the workspace's people managed from the app on this host (every hub's workspace, 0047),
 *   syncing turned on for them where it was off (peersForInvites), else 403;
 * - `shared`: a workspace shared with other devices (syncing on), else 400;
 * - `admin`: its owner's and admins', where the workspace has a policy (anyone's where it has none yet, or does not
 *   sync: everyone has the same say there), else 403.
 */
export type HostGate = PersonGate | 'running' | 'invites' | 'shared' | 'admin';

/** What the gates read of a host. */
export type GatedHost = Pick<HostPorts, 'options' | 'runner' | 'peers'>;

export const RUNNING_OFF = 'Running code is turned off on this host. Whoever runs the host can turn it on.';
export const INVITES_OFF = 'Making invitations from the app is turned off on this host';
export const NOT_SHARED = 'This is for a workspace shared with other devices';
export const NOT_ADMIN = 'This is for the workspace’s owner and admins';

/** A route's gate checked (dispatch's `check`): throws to refuse, as the gate says. */
export async function hostGate(gate: HostGate, { host }: { host: GatedHost }): Promise<void> {
  switch (gate) {
    case 'person':
      return personGate(gate, { host });
    case 'running':
      if (!host.runner.enabled) throw new HttpError(403, RUNNING_OFF);
      return;
    case 'invites':
      if (!host.options.invites) throw new HttpError(403, INVITES_OFF);
      return;
    case 'shared':
      sharedPeers(host);
      return;
    case 'admin': {
      const people = host.peers ? await host.peers.people() : null;
      if (people?.founded && !people.admin) throw new HttpError(403, NOT_ADMIN);
      return;
    }
  }
}

/** The workspace's peers, where it is shared with other devices (the `shared` gate); else refused, as the gate refuses. */
export function sharedPeers(host: Pick<HostPorts, 'peers'>): Peers {
  if (!host.peers) throw new HttpError(400, NOT_SHARED);
  return host.peers;
}
