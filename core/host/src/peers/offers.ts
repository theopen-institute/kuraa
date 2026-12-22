// What a device offers to do (0368): the work it can do, and for whom, as its hello says to the devices it is paired
// with, and as each device remembers what the others last said (hints.ts). Not a right: what a device may do is the
// policy's (Policy.can); what it offers changes as its programs come and go, and nobody signs it. The kinds of work are
// the host's (work.ts, WorkKind): here an offer is a kind's name, for whom, and what else it says, kept bounded as it
// was said and read by its kind where it is used (readOffers). What a device says of itself is only ever shown and
// chosen by.

/** For whom a device does a kind of work (0368): nobody else, its own person's other devices, or anyone in the workspace. */
export type OfferedFor = 'nobody' | 'own' | 'members';

/** Work a device can do (0368): its kind, for whom, and what its kind says besides (which documents, which languages). */
export interface Offer {
  readonly work: string;
  readonly for?: OfferedFor;
}

/** What reads the offers of a kind of work: each as it was said, bounded and of the right shape; null where it is not. */
export interface OfferReader {
  /** The kind's name: an offer's `work`. */
  readonly kind: string;
  readOffer(said: Record<string, unknown>): Offer | null;
}

/** What a device last said it offers, and when (ms since 1970): remembered between runs (hints.ts). */
export interface OffersHeard {
  offers: Offer[];
  at: number;
}

const MOST_OFFERS = 16;
const MOST_ITEMS = 32;
/** The most one offer says, as JSON: what is kept of it before its kind reads it. */
const MOST_SAID = 64 * 1024;

/** A word said by another device, of a length to keep and show. */
export const offeredWord = (v: unknown, most = 64): v is string => typeof v === 'string' && v.length > 0 && v.length <= most;
/** A list said by another device, its first items alone. */
export const offeredList = (v: unknown): unknown[] => (Array.isArray(v) ? v.slice(0, MOST_ITEMS) : []);
/** The words of a list said by another device. */
export const offeredWords = (v: unknown, most = 64): string[] => (Array.isArray(v) ? v.filter((w) => offeredWord(w, most)).slice(0, MOST_ITEMS) : []);
/** For whom, as another device says it: nobody, unless it says one of the two others. */
export const offeredFor = (v: unknown): OfferedFor => (v === 'own' || v === 'members' ? v : 'nobody');

/** An offer small enough to keep. Never thrown on: one nested too deep to be written is none. */
function kept(o: object): boolean {
  try {
    return JSON.stringify(o).length <= MOST_SAID;
  } catch {
    return false;
  }
}

/**
 * What another device says it offers, as this one keeps it: each with a kind's name, bounded, not yet read. Never thrown
 * on: a device that says something odd offers less.
 */
export function heardOffers(v: unknown): Offer[] {
  if (!Array.isArray(v)) return [];
  return (v.slice(0, MOST_OFFERS) as unknown[]).filter((o): o is Offer => !!o && typeof o === 'object' && offeredWord((o as { work?: unknown }).work) && kept(o));
}

/** Offers of what the peer layer itself does, not work sent to a device: said for the owner's Health. */
const HISTORY: readonly OfferReader[] = [
  // Keeping the workspace's whole history (0756; 0073 step 6, full history): every past version of what it reads, and,
  // sealed, the logs of what it does not. Health counts whole copies.
  { kind: 'keep', readOffer: () => ({ work: 'keep' }) },
  // Having let past versions of large files go (0771), relying on a whole copy for them: Health warns of no whole copy
  // only where a device relies on one.
  { kind: 'letGo', readOffer: () => ({ work: 'letGo' }) },
];

/** What another device says it offers, each read by its kind (`kinds`, and the history's own); of a kind not known here, left out. */
export function readOffers(v: unknown, kinds: readonly OfferReader[]): Offer[] {
  return heardOffers(v).flatMap((o) => [...kinds, ...HISTORY].find((k) => k.kind === o.work)?.readOffer(o as unknown as Record<string, unknown>) ?? []);
}

/** Whether two lists of offers say the same. */
export const sameOffers = (a: readonly Offer[], b: readonly Offer[]): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Of a device's offers, those of this kind of work it would do for this device: for the members, or for its person's own devices where it is one (`own`). */
export const offersForMe = (offers: readonly Offer[], kind: string, own: boolean): Offer[] =>
  offers.filter((o) => o.work === kind && (o.for === 'members' || (o.for === 'own' && own)));
