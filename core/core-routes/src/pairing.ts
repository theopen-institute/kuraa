// Pairing words (0831 R10e, 0171, 0454): a code of four words shown here for another computer to type, for an invite
// link made here, this device asking to be vouched for, or asking to keep your identity; how it is going, and stopped.
// The host's pairing-routes.ts answers them (a hub's for your identity, person-routes.ts), the page's hostApi.ts asks them.
import { coreRoute, wire } from './route.js';

/** A pairing code shown (0171): waiting for the other computer, or how it ended. */
export type PairingState = 'waiting' | 'paired' | 'expired' | 'refused' | 'cancelled';

/** A pairing code shown: its id here, its words, and when it ends (ms since 1970). */
export interface PairingOffer {
  id: string;
  code: string;
  expires: number;
}

/** A code shown here, by its id. */
const OFFER_ID = { id: '[A-Za-z0-9_-]{22}' } as const;

export const PAIRING = {
  /** A code shown (201), once it can be found (503 where the network could not be reached in time). */
  offer: coreRoute({ method: 'POST', path: '/api/pair', body: wire<{ kind: 'invite' | 'device' | 'move' | 'succeed'; line?: string | undefined }>(), reply: wire<PairingOffer>() }),
  /** A code about to be asked for (0837: a dialog opened that shows one): made ready for ahead, so its words come sooner. */
  ahead: coreRoute({ method: 'POST', path: '/api/pair/ahead', reply: wire<{ ok: true }>() }),
  /** How a code shown here is going. */
  state: coreRoute({ method: 'GET', path: '/api/pair/:id', params: OFFER_ID, reply: wire<{ state: PairingState }>() }),
  /** A code no longer shown. */
  cancel: coreRoute({ method: 'DELETE', path: '/api/pair/:id', params: OFFER_ID, reply: wire<{ ok: true }>() }),
} as const;
