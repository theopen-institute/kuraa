// What a server keeping an identity (docs/decisions/0611-server-held-identities.md) and the devices of its person say to
// each other of it, in one place for the app's host (serverAccount.ts), the server (accounts.ts) and the server's page
// (apps/web auth.ts), so that the three read the same thing (0713, step 5).

/**
 * An act the server keeping an identity signs with it, for a device of its person's (0702: the server as holder, wholly;
 * its key never lent): named by the app as it asks, shown on the server's page as the person's passkey approves it, and
 * nothing else signed for that approval. Removing a device (its key, its name as the app knows it, whether it may be in
 * someone else's hands); adding one (its key and name, and its box key where it names one: its statement as a device);
 * a new name (said with the asking device's own statement, signed anew under it); a passkey of the account's removed;
 * whether a passcode mailed to the account's address may add a passkey; a workspace handed on (0979).
 */
export type AccountAct =
  | { kind: 'revoke'; key: string; name: string | null; lost: boolean }
  | { kind: 'vouch'; key: string; name: string; box?: string }
  | { kind: 'name'; name: string; key: string; box?: string }
  | { kind: 'passkey-remove'; id: string; label: string }
  | { kind: 'email-passkeys'; on: boolean }
  /**
   * A workspace handed on (0979): what the identity signs (handoverText: the workspace, its genesis, to whom, which
   * handover, the signing key making it), and whom it is to by their name, as the page says it.
   */
  | { kind: 'owner'; workspace: string; genesis: string; to: string; n: number; signer: string; name: string };
