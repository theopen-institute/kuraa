// Your identity's line pasted for one act (0454): on a device that keeps your identity's key nowhere (an app with no key
// store, or beside the app that keeps it, as `pnpm dev` is), an act that needs it (vouching for a device, approving a
// sign-in, removing a device) is answered 428 with `needIdentity`. The page asks for the line (IdentityLineAsk.vue) and
// asks again with it in a header, for that request alone: it is kept nowhere, not in the page's storage, not after.

/** The header the host reads the line from (person.ts, IDENTITY_LINE_HEADER). */
export const IDENTITY_LINE_HEADER = 'x-kuraa-identity';

type Asker = (why: string) => Promise<string | null>;
let asker: Asker | null = null;

/** Who asks the person for the line (the dialog, while it is mounted); null: none, and the act fails as the host said. */
export function askIdentityLineWith(fn: Asker | null): void {
  asker = fn;
}

/** The line the person pasted for this act, or null where they did not (cancelled, or no one to ask). */
export function identityLineFor(why: string): Promise<string | null> {
  return asker ? asker(why) : Promise.resolve(null);
}
