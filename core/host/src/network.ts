// A feature's way to the network (0417 §9, its credentials step): `fetch` in a part's base context, and in what checks
// one of its credentials. The platform's own, to a host the feature declares (its manifest's `hosts`, or one of its
// credentials' `hosts`), only where its manifest's `may` has `network`. What this can see is what goes through it: a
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
}

/** This computer, which `http:` may reach (a service run beside Kuraa); anywhere else, `https:` alone. */
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Why an address may not be reached under a rule, or null where it may. */
export function refusal(rule: NetworkRule, url: URL): string | null {
  if (!rule.may()) return `The feature ${rule.id} reaches the network without its manifest saying it may ("may": ["network"]).`;
  const local = LOCAL.has(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) return `The feature ${rule.id} reaches ${url.protocol}//${url.host}: only https is reached (http only on this computer).`;
  if (!hostListed(url.host, rule.hosts())) return `The feature ${rule.id} reaches ${url.host}, which its manifest does not declare ("hosts": ["${url.host}"]).`;
  return null;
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
    const before = refusal(rule, url);
    if (before) throw new NotAllowed(before);
    const res = await platform(url, init);
    const after = res.url && res.url !== url.toString() ? refusal(rule, new URL(res.url)) : null;
    if (after) {
      await res.body?.cancel().catch(() => undefined);
      throw new NotAllowed(`${after} (it was redirected there from ${url.host})`);
    }
    return res;
  };
}
