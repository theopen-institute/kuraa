// Your identity's line pasted for one act (0454): on a device that keeps your identity's key nowhere (an app with no key
// store, or beside the app that keeps it, as `pnpm dev` is), an act that needs it (vouching for a device, approving a
// sign-in, removing a device) is answered 428 with `needIdentity`. The page asks for the line (IdentityLineAsk.vue) and
// asks again with it in a header, for that request alone: it is kept nowhere, not in the page's storage, not after.

import { hostOf } from './settings.js';

/** The header the host reads the line from (person.ts, IDENTITY_LINE_HEADER). */
export const IDENTITY_LINE_HEADER = 'x-kuraa-identity';

type Asker = (why: string) => Promise<string | null>;
let asker: Asker | null = null;

/** Who asks the person for the line (the dialog, while it is mounted); null: none, and the act fails as the host said. */
export function askIdentityLineWith(fn: Asker | null): void {
  asker = fn;
}

/**
 * Whether a host may be asked for the line: only the page's own (`page`, its origin), the hub that served it (M4, 0613).
 * Every shell's page is its hub's (the desktop app's and the phone's load it from there, a seat's and `pnpm dev`'s
 * reach it at their own address): a host the page was pointed at by a link or Settings is never given the line.
 */
export function mayAskIdentityLine(from: string, page: string | null = typeof location !== 'undefined' ? location.origin : null): boolean {
  return page !== null && page !== 'null' && hostOf(from) === hostOf(page);
}

/** The line the person pasted for this act, asked by the host at `from`; null where they did not (cancelled, no one to ask, or a host not to be given it). */
export function identityLineFor(why: string, from: string): Promise<string | null> {
  return asker && mayAskIdentityLine(from) ? asker(why) : Promise.resolve(null);
}
