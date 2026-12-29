// What an address is told apart by in this browser: a host's own things here are kept by it.

/**
 * The address the workspace last open is kept by: a host on this computer by
 * its name alone, not its port, as the desktop app's host takes another port
 * each time it starts (and the last workspace would otherwise be forgotten).
 * Pages served by different hosts on this computer have storage of their own anyway.
 */
export function keptAs(url: string): string {
  try {
    const u = new URL(url);
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '[::1]') return `${u.protocol}//${u.hostname}`;
  } catch { /* not an address: kept as it is */ }
  return url;
}
