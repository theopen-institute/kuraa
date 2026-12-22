// Pairing words standing for one person (0171, 0473 W4; 0792 R4): the offers made here and how they ended, and the
// devices' requests waiting for their person's answer. Kept by who acts for the person (PersonScope.pairings): the hub,
// for every workspace it holds and its own routes, or a host on its own, in place of maps the whole process shared.
import { loadPairing, type OfferEnd, type PairOffer } from './peers/index.js';

/**
 * A device's request, opened by the words typed here, waiting for its person to say it is theirs (0473 W4), by id: what
 * it is called is said to them first, and nothing is signed for it before. Its answer, and what follows it.
 */
export interface Asking { answer: (yes: boolean, leave?: readonly string[]) => void; result: Promise<Record<string, unknown>> }

/** An offer made here (pairing-routes.ts, POST /api/pair), and how it stands: waiting, or how it ended and when. */
export interface Offered { offer: PairOffer; state: 'waiting' | OfferEnd; at: number }

export class Pairings {
  /** Devices' requests waiting for their person's answer, by id. */
  readonly askings = new Map<string, Asking>();
  /** Offers standing or just ended, by id: ended ones kept a while for the app to hear how. */
  readonly offers = new Map<string, Offered>();
  /** Whether a swarm was made ahead here for the next code (0837): let go of as this closes. */
  ahead = false;

  /** Its person's host or hub closing: a swarm made ahead let go of, not left until it lapses. */
  async close(): Promise<void> {
    if (!this.ahead) return;
    this.ahead = false;
    await (await loadPairing()).dropAhead();
  }
}
