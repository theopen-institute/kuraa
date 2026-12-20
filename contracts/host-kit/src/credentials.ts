// What a component asks the person for to reach something of theirs outside Kuraa (0298, step 3; 0417's credentials
// step): a reference library's key, a device's pairing, a voice service's key, an online copy's token for its site, a
// feature's key for a service it reaches (Header art's Unsplash key). Declared one way by every component, a run
// component's kinds (run-kit re-exports these) and a feature's host part (`HostFeature.credentials`): the core keeps it
// on this computer beside the person's key, never in a workspace; shares it among their computers where they say so
// (0206), sealed; and shows one row for it in Settings, the same for every kind. The component checks what was
// entered, and is given what was kept wherever it reaches the person's things.

/**
 * Whose account a credential reaches, as people know it; and whatever more the component keeps with it.
 * @since kuraa.host.credentials 1.0
 */
export interface CredentialAccount {
  name: string;
  /** What the account's plan keeps from what Kuraa does there, in words, where that matters (a tablet's: 0181), kept with it and shown in its row. */
  limits?: string;
  /**
   * The address entered with it (`user.address`: a site's, `https://example.org`), as the core read and kept it, never
   * as the component's `check` gave it: where the credential is used, and a host the feature's parts may reach (0873).
   * @since kuraa.host.credentials 1.2
   */
  address?: string;
}

/**
 * What the host gives a component checking a credential.
 * @since kuraa.host.credentials 1.0
 */
export interface CredentialContext {
  /** A folder of its own on this computer for what it keeps with the credential (made before it is given), removed with it. */
  cacheDir: string;
  log(message: string): void;
  /**
   * The network, to check what was entered where it is used: for a feature, only the hosts it declares (its manifest's
   * `hosts` and its credentials'), as its parts' `fetch` (0417 §9); for a device, the platform's own, until
   * its own record (0418 §9). The host always gives it; a test's context may leave it out.
   * @may network
   */
  fetch?(input: string | URL, init?: RequestInit): Promise<Response>;
}

/**
 * What a component asks the person for (0298).
 * @since kuraa.host.credentials 1.0
 */
export interface CredentialDeclaration<A extends CredentialAccount = CredentialAccount> {
  /** What is entered ('API key', 'One-time code', 'Token'), an example of one, and how to get one (with which permissions). */
  label: string;
  placeholder?: string;
  help?: string;
  /** What having it lets Kuraa do there, said before it is entered ('read and change everything in your reMarkable cloud'). */
  reach?: string;
  /**
   * What to do where it was made should it be in someone else's hands, said whole, as a sentence: how to take it away
   * there and give Kuraa a new one ('On zotero.org, Settings › Security, delete the API key Kuraa uses, and enter a new
   * one.'). Shown after a lost device is blocked (0454), beside the component's name and the account. Absent: a
   * sentence of the core's, to change it where it was made.
   * @since kuraa.host.credentials 1.1
   */
  revoke?: string;
  /**
   * A name entered with it, where the service takes one (a git host's user name); absent: none is asked. With
   * `address` (0873, 1.2), it is the address of what the credential reaches (a site of the person's own, `https://…`,
   * `http://` only on this computer): refused where it is none; given to `check` as `user`, its host reachable by the
   * `fetch` that checks it; then kept with the account (`account.address`), and while it is kept, its host reachable
   * by the feature's parts as if its `hosts` named it. For a service that lives wherever its owner puts it (a blog),
   * whose hosts cannot be listed beforehand.
   */
  user?: {
    label: string;
    placeholder?: string;
    /** @since kuraa.host.credentials 1.2 */
    address?: boolean;
  };
  /**
   * Whether it may go to the person's other computers (0206), sealed in their settings' store when they say so:
   * `true`, as a key, the same anywhere, may; `'if-allowed'`, only where they allow it first (a pairing the device's
   * account may count as one device, and refuse on another). Absent: no, it stays on the computer it was given to.
   */
  travels?: boolean | 'if-allowed';
  /**
   * One for each site, not one for the component (an online copy's token, by the site its address is on): kept and
   * shown by site, entered where an address of that site is.
   */
  perSite?: boolean;
  /**
   * The hosts it is used at (`api.unsplash.com`; `*.example.org` for any below it): a feature's parts may reach them
   * with `fetch` (0417 §9), beside its manifest's `hosts`. A device's are said, not yet checked.
   */
  hosts?: string[];
  /**
   * Check what was entered: what to keep (what was entered, or what it was exchanged for, as a one-time code is for a
   * pairing), and whose account it is. Throws, in words for people, if it is not one.
   */
  check(entered: { secret: string; user?: string; site?: string }, ctx: CredentialContext): Promise<{ credential: string; account: A }>;
}

/**
 * A credential's name among a feature's (`credential(name)`): lowercase letters, digits and dashes.
 * @since kuraa.host.credentials 1.0
 */
export const CREDENTIAL_NAME = /^[a-z0-9][a-z0-9-]{0,40}$/;

/**
 * A host that a component's `hosts` list (or a credential's) names: a host name in lower case (`api.unsplash.com`), with
 * its port where it is not the scheme's (`localhost:8080`), or `*.` and a name for any host below it (`*.unsplash.com`,
 * not `unsplash.com` itself).
 */
export const HOST_PATTERN = /^(?:\*\.)?[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?)*(?::\d{1,5})?$/;

/** Whether an address's host (`URL.host`: its name, and its port where it names one) is one a list of HOST_PATTERNs names. */
export function hostListed(host: string, patterns: readonly string[]): boolean {
  const h = host.toLowerCase();
  return patterns.some((p) => (p.startsWith('*.') ? h.endsWith(p.slice(1)) && h.length > p.length - 1 : h === p));
}

/**
 * A credential a feature declares (`HostFeature.credentials`): a device's declaration, with its name.
 * @since kuraa.host.credentials 1.0
 */
export interface FeatureCredential<A extends CredentialAccount = CredentialAccount> extends CredentialDeclaration<A> {
  /** Its name among the feature's (CREDENTIAL_NAME), as `credential(name)` asks for it. */
  name: string;
  /**
   * Kept in a server device too (0385, 0427 §5: a tablet's pairing): where a server lets its server devices keep their people's
   * credentials (unless its owner sets the component always off for the people using it, 0950), a person using Kuraa in a browser there enters it in
   * their server device, which keeps it in the server device's own folder on the server and gives it to the feature's parts there; its
   * row says that whoever runs the server can read it. Absent: never kept in a server device, only on the person's own computers.
   */
  serverDevice?: boolean;
}

/**
 * A credential as a part is given it (`credential(name)`): what was kept (the key, the token), and whose account it is.
 * @since kuraa.host.credentials 1.0
 */
export interface GivenCredential {
  secret: string;
  account: CredentialAccount;
}
