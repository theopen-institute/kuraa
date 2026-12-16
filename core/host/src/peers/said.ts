// What another device said, made fit to log or show (0112, 0121): for the node (node.ts) and the modules that take its
// messages, and for Peers (peers.ts).

/**
 * What another device said, fit to log or show (0112): a string, no control
 * characters (no new lines, no terminal escapes, so no forged log lines), and
 * not long.
 */
export function saidByPeer(x: unknown, max = 200): string {
  // And no characters that turn text around (0121: U+202A–202E, U+2066–2069), which can make a log line read otherwise.
  const s = String(x ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ');
  return s.length > max ? `${s.slice(0, max)}…` : s;
}
