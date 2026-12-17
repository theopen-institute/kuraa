// A feature's way to the network (0417 §9, its credentials step): `fetch` in a part's base context, and in what checks
// one of its credentials. The platform's own, to a host the feature declares (its manifest's `hosts`, or one of its
// credentials' `hosts`) or that an address kept with one of its credentials is on (0873), only where its manifest's
// `may` has `network`. What this can see is what goes through it: a
// part that calls the platform's `fetch` itself, or opens a socket, is not seen here (`kuraa-component check` says so
// of the global `fetch` in its sources).
import { hostListed } from '@kuraa-writer/host-kit';
import { NotAllowed } from './base/errors.js';

/** What a feature's `fetch` is checked against, read as it is called (its manifest may be read after its part is made). */
export interface NetworkRule {
  /** Its id, as the refusals name it. */
  id: string;
  /** Whether its manifest's `may` has `network`. */
  may(): boolean;
  /** The hosts it declares: its manifest's, and its credentials'. */
  hosts(): readonly string[];
  /**
   * The hosts it may reach besides (0873): those of the addresses kept with its credentials whose declaration takes one
   * (`user.address`), read as it is called; none where unsaid.
   */
  reached?(): Promise<readonly string[]>;
}

/** This computer, which `http:` may reach (a service run beside Kuraa); anywhere else, `https:` alone. */
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Why an address may not be reached under a rule, or null where it may. `also`: hosts it may reach besides (`reached`). */
export function refusal(rule: NetworkRule, url: URL, also: readonly string[] = []): string | null {
  if (!rule.may()) return `The feature ${rule.id} reaches the network without its manifest saying it may ("may": ["network"]).`;
  const local = LOCAL.has(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) return `The feature ${rule.id} reaches ${url.protocol}//${url.host}: only https is reached (http only on this computer).`;
  if (!hostListed(url.host, rule.hosts()) && !also.includes(url.host.toLowerCase())) return `The feature ${rule.id} reaches ${url.host}, which its manifest does not declare ("hosts": ["${url.host}"]).`;
  return null;
}

/**
 * An address a person entered with a credential (0873: `user.address`), as it is kept: `https://` where they gave no
 * scheme, `http://` only on this computer, its path kept (a blog in a folder of a site) without its last slash, and
 * no query, fragment or name and password in it. Its host as `URL.host` has it, in lower case. Throws, in words for
 * people, where it is not one.
 */
export function enteredAddress(given: string): { address: string; host: string } {
  const text = given.trim();
  const NOT = `“${text}” is not the address of a site: it starts https:// (as https://example.org).`;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    throw new Error(NOT);
  }
  const local = LOCAL.has(url.hostname);
  if (!(url.protocol === 'https:' || (url.protocol === 'http:' && local)) || !url.hostname || url.username || url.password || url.search || url.hash) throw new Error(NOT);
  const path = url.pathname.replace(/\/+$/, '');
  return { address: `${url.protocol}//${url.host.toLowerCase()}${path}`, host: url.host.toLowerCase() };
}

/** The host of an address kept with a credential, where it is still one (read again, as one from another computer may not be); null otherwise. */
export function hostOfKept(address: unknown): string | null {
  if (typeof address !== 'string') return null;
  try {
    return enteredAddress(address).host;
  } catch {
    return null;
  }
}

/**
 * The platform's `fetch`, checked under a rule: refused (rejecting with NotAllowed, as a part's other refusals do)
 * before anything is sent where the address may not be reached, and after, where the answer came from an address that
 * may not be (a redirect elsewhere): its body is not read.
 */
export function checkedFetch(rule: NetworkRule, platform: typeof fetch = (input, init) => globalThis.fetch(input, init)): (input: string | URL, init?: RequestInit) => Promise<Response> {
  return async (input, init) => {
    let url: URL;
    try {
      url = new URL(String(input));
    } catch {
      throw new NotAllowed(`The feature ${rule.id} reaches ${String(input)}, which is not an address.`);
    }
    const also = (await rule.reached?.().catch(() => [] as readonly string[])) ?? [];
    const before = refusal(rule, url, also);
    if (before) throw new NotAllowed(before);
    const res = await platform(url, init);
    const after = res.url && res.url !== url.toString() ? refusal(rule, new URL(res.url), also) : null;
    if (after) {
      await res.body?.cancel().catch(() => undefined);
      throw new NotAllowed(`${after} (it was redirected there from ${url.host})`);
    }
    return res;
  };
}
