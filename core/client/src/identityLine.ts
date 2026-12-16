// Where a server keeps your identity (0611), an act that needs its key is answered 428 with `needIdentity` and the act:
// your passkey on the server's page (0643) gives a grant, in a header, for the host to ask the server to sign that act
// with (0702), for that request alone. Nothing else answers it: on a device that does not hold your identity, the act is
// done on the one that does (0702: its key is never copied or pasted, so there is no line to paste).
import { hostOf } from './settings.js';
import type { AccountShell, ServerAccountInfo } from './shell.js';

/** The header the host reads a grant from (serverAccount.ts, ACCOUNT_GRANT_HEADER): accountAsk.ts's `grantLine`. */
export const ACCOUNT_GRANT_HEADER = 'x-kuraa-account-grant';

/** Asks the person for their passkey on the server's page keeping their identity (`account`), by `ask`: the grant's line. */
type Asker = (why: string, account: ServerAccountInfo, ask: AccountShell['ask']) => Promise<string | null>;
let asker: Asker | null = null;

/** Who asks the person (the dialog, while it is mounted); null: none, and the act fails as the host said. */
export function askIdentityLineWith(fn: Asker | null): void {
  asker = fn;
}

/**
 * Whether a host may be asked for a grant: only the page's own (`page`, its origin), the hub that served it (M4,
 * 0613). A host the page was pointed at by a link or Settings is never given one.
 */
export function mayAskIdentityLine(from: string, page: string | null = typeof location !== 'undefined' ? location.origin : null): boolean {
  return page !== null && page !== 'null' && hostOf(from) === hostOf(page);
}

/**
 * The grant the person gave for this act, asked by the host at `from`, where a server keeps their identity; null where
 * they did not (cancelled, no one to ask, no server keeping it, or a host not to be given it).
 */
export function identityLineFor(why: string, from: string, account: ServerAccountInfo | null, ask: AccountShell['ask']): Promise<string | null> {
  return asker && account && mayAskIdentityLine(from) ? asker(why, account, ask) : Promise.resolve(null);
}

/** The header a request carries the grant in. */
export function identityHeaders(given: string): Record<string, string> {
  return { [ACCOUNT_GRANT_HEADER]: given };
}
