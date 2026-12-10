// The connection a link to the web page names (`?token=…`, with `?host=…` if it is another server's), and whether the
// person is asked first (M4, 0613): a link may point the page at any server, which could then ask them for what is
// theirs, so a host other than the page's own, and not one this browser already knows, is connected to only once they
// say so.

export interface LinkConnection {
  /** The address and code the link names; none where it names no code (an address alone is ignored). */
  hostUrl?: string;
  token?: string;
  /** The host to ask about before connecting to it (its origin), where this browser does not know it. */
  ask?: string;
}

/**
 * What a link's `host` and `token` say. `page`: the page's origin; `known`: whether this browser knows a host (stored
 * settings, `knownHost`). A host that is not an http(s) address is no connection at all.
 */
export function linkConnection(host: string, token: string, page: string, known: (hostUrl: string) => boolean): LinkConnection {
  // A code is for the server named with it, else for this page's own: an address alone is ignored, so a link can never
  // send a code kept here somewhere else.
  if (!token) return {};
  if (!host) return { hostUrl: page, token };
  let origin: string;
  try {
    const url = new URL(host);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return {};
    origin = url.origin;
  } catch {
    return {};
  }
  return origin === page || known(host) ? { hostUrl: host, token } : { hostUrl: host, token, ask: origin };
}
