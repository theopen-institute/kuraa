// Your identity's line pasted for one act (0454): on a device that keeps your identity's key nowhere (an app with no key
// store, or beside the app that keeps it, as `pnpm dev` is), an act that needs it (vouching for a device, approving a
// sign-in, removing a device) is answered 428 with `needIdentity`. The page asks for the line (IdentityLineAsk.vue) and
// asks again with it in a header, for that request alone: it is kept nowhere, not in the page's storage, not after.
// Where a server keeps your identity (0611), your passkey on the server's page instead (0640): the grant it gives, in a
// header, for the host to ask the server for the key with, held for that request alone in the same way.
import { hostOf } from './settings.js';
import type { AccountShell, ServerAccountInfo } from './shell.js';

/** The header the host reads the line from (person.ts, IDENTITY_LINE_HEADER). */
export const IDENTITY_LINE_HEADER = 'x-kuraa-identity';
/** The header the host reads a grant from (serverAccount.ts, ACCOUNT_GRANT_HEADER): accountAsk.ts's `grantLine`. */
export const ACCOUNT_GRANT_HEADER = 'x-kuraa-account-grant';

/**
 * Asks the person: for the line, or, where a server keeps the identity (`account`), for their passkey on its page (by
 * `ask`, the host's): the grant's line.
 */
type Asker = (why: string, account: ServerAccountInfo | null, ask: AccountShell['ask']) => Promise<string | null>;
let asker: Asker | null = null;

/** Who asks the person for the line (the dialog, while it is mounted); null: none, and the act fails as the host said. */
export function askIdentityLineWith(fn: Asker | null): void {
  asker = fn;
}

/**
 * Whether a host may be asked for the line (or a grant): only the page's own (`page`, its origin), the hub that served
 * it (M4, 0613). Every shell's page is its hub's (the desktop app's and the phone's load it from there, a seat's and
 * `pnpm dev`'s reach it at their own address): a host the page was pointed at by a link or Settings is never given
 * either.
 */
export function mayAskIdentityLine(from: string, page: string | null = typeof location !== 'undefined' ? location.origin : null): boolean {
  return page !== null && page !== 'null' && hostOf(from) === hostOf(page);
}

/**
 * The line (or the grant) the person gave for this act, asked by the host at `from`; null where they did not
 * (cancelled, no one to ask, or a host not to be given it).
 */
export function identityLineFor(why: string, from: string, account: ServerAccountInfo | null, ask: AccountShell['ask']): Promise<string | null> {
  return asker && mayAskIdentityLine(from) ? asker(why, account, ask) : Promise.resolve(null);
}

/** The header a request carries what the person gave in: the line, or the grant. */
export function identityHeaders(given: string, account: ServerAccountInfo | null): Record<string, string> {
  return account ? { [ACCOUNT_GRANT_HEADER]: given } : { [IDENTITY_LINE_HEADER]: given };
}
