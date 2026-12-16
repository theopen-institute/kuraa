// Your identity in a server's control (0831 R10e; 0611, 0643): which server keeps it, what a server says of its
// accounts, an ask for its page to approve by your passkey, signing in by the grant that gives back, your account's
// address and passkeys, and your identity moved there and back. The host's account-routes.ts answers them (a
// workspace's host, and a hub with no workspace open), the page's hostApi.ts asks them.
import { coreRoute, wire } from './route.js';
import type { PersonInfo } from './person.js';

/** A server keeping your identity (0611): where, and the address your account there is by. */
export interface ServerAccountInfo {
  server: string;
  email: string;
}

/** What a server says of its accounts (0611): its origin and name, the domains it keeps them for (null: any). */
export interface AccountServer {
  server: string;
  name: string;
  accounts: { domains: string[] | null; byInvitation?: boolean };
}

/** What the app asks a server's page to approve with your passkey (0643). */
export type AccountAskFor = 'sign-in' | 'act' | 'move-in' | 'move-out' | 'email';

/** Your passkey's approval on a server's page, as the app gives it (0643): the ask, the code the page showed, and the app's own secret. */
export interface AccountGrant {
  ask: string;
  code: string;
  secret: string;
}

/** Your account's passkeys, as the server keeping your identity lists them (0702). */
export interface AccountPasskeys {
  /** `waits`: one added by mail that opens nothing until then (0805), for you to remove before if it was not you. */
  passkeys: { id: string; label: string; created: number; lastUsed: number | null; byEmail: boolean; waits?: number }[];
  /** Whether a passcode mailed to your address adds a passkey: by your choice, or the server's admins' for everyone. */
  emailPasskeys: { mine: boolean; server: boolean };
}

/** You on this computer, as you stand after. */
const AFTER = wire<{ person: PersonInfo }>();
/** Your account's passkeys, as they are after. */
const PASSKEYS = wire<AccountPasskeys>();

export const ACCOUNT = {
  /** Which server keeps your identity, and by which address; null where it is in your own control. */
  info: coreRoute({ method: 'GET', path: '/api/person/account', reply: wire<{ account: ServerAccountInfo | null }>() }),
  /** What a server says of its accounts (404 where it keeps none). */
  server: coreRoute({ method: 'POST', path: '/api/person/account/server', body: wire<{ server: string }>(), reply: wire<AccountServer>() }),
  /**
   * An ask for the server's page to approve by your passkey (201): at `server` (signing in, moving in), else at the one
   * keeping your identity; `hash`, that of the secret kept by the app; `act`, the act the server is to sign (0702).
   */
  ask: coreRoute({ method: 'POST', path: '/api/person/account/ask', body: wire<{ server?: string; for: AccountAskFor; hash: string; act?: Record<string, unknown> }>(), reply: wire<{ id: string; url: string; expires: number; server: string }>() }),
  /** Signed in by a grant; `again`, on a device of yours removed, or added before Kuraa 0.29 (0433, 0727). */
  signIn: coreRoute({ method: 'POST', path: '/api/person/account/sign-in', body: wire<{ server: string; grant: AccountGrant; again?: boolean }>(), reply: AFTER }),
  /** A passcode mailed to a new address for your account (202). */
  passcode: coreRoute({ method: 'POST', path: '/api/person/account/passcode', body: wire<{ email: string }>(), reply: wire<{ id: string }>() }),
  /** The passcode typed: a proof the address is yours. */
  confirm: coreRoute({ method: 'POST', path: '/api/person/account/confirm', body: wire<{ id: string; code: string }>(), reply: wire<{ proof: string }>() }),
  /** The account's address changed, the new one proved, by a grant. */
  email: coreRoute({ method: 'POST', path: '/api/person/account/email', body: wire<{ proof: string; grant: AccountGrant }>(), reply: wire<{ account: ServerAccountInfo | null }>() }),
  /** Your account's passkeys (0702), and whether a passcode mailed to you adds one. */
  passkeys: coreRoute({ method: 'GET', path: '/api/person/account/passkeys', reply: PASSKEYS }),
  /** A link to add a passkey with, for your browser to open. */
  passkeyLink: coreRoute({ method: 'POST', path: '/api/person/account/passkeys/link', body: wire<Record<string, never>>(), reply: wire<{ url: string; expires: number }>() }),
  /** A passkey removed, approved on the server's page. */
  removePasskey: coreRoute({ method: 'POST', path: '/api/person/account/passkeys/remove', body: wire<{ id: string; label: string }>(), reply: PASSKEYS }),
  /** Whether a passcode mailed to you adds a passkey, approved on the server's page. */
  emailPasskeys: coreRoute({ method: 'POST', path: '/api/person/account/email-passkeys', body: wire<{ on: boolean }>(), reply: PASSKEYS }),
  /** Your identity moved from this device, which keeps it, to an account on the server, by a grant. */
  moveIn: coreRoute({ method: 'POST', path: '/api/person/account/move-in', body: wire<{ server: string; grant: AccountGrant }>(), reply: AFTER }),
  /** Your identity taken back from the server to this device: whether a new recovery key was made, and whether the server kept the account all the same. */
  moveOut: coreRoute({ method: 'POST', path: '/api/person/account/move-out', body: wire<{ grant: AccountGrant }>(), reply: wire<{ person: PersonInfo; recoveryMade: boolean; leftOnServer?: string }>() }),
} as const;
